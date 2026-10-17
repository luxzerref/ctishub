from __future__ import annotations

import asyncio
import base64
import json
import logging
import os
import re
import secrets
import ssl
import stat
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any
from urllib.parse import urlencode, urlsplit

LOGGER = logging.getLogger("ctis-bridge")
CONFIG_PATH = Path.home() / ".config" / "ctis-bridge" / "config.json"
CALLBACK_PREFIX = "ctis2:"
LEGACY_DIAGNOSTIC_CALLBACK_PREFIX = "ctis:v1:ping:"
MAX_CALLBACK_DATA_BYTES = 64
MAX_RESPONSE_BYTES = 32_768
MAX_TELEGRAM_TEXT = 3_500
SENSITIVE_FIELD = re.compile(
    r"(?:username|password|credential|secret|token|private.?key|vault|database.?url)",
    re.IGNORECASE,
)
SAFE_ID = re.compile(r"^[A-Za-z0-9_-]{1,52}$")
LINK_CHALLENGE = re.compile(r"^[A-Za-z0-9_-]{32,128}$")


class BridgeError(Exception):
    def __init__(self, status: int, code: str = "") -> None:
        self.status = status
        self.code = code
        super().__init__(code or str(status))


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request: Any, fp: Any, code: int, message: str, headers: Any, new_url: str) -> None:
        return None


def _load_config() -> dict[str, str]:
    try:
        info = CONFIG_PATH.lstat()
        if not stat.S_ISREG(info.st_mode) or info.st_mode & 0o077 or info.st_uid != os.getuid():
            raise BridgeError(503, "CONFIGURATION")
        config = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    except BridgeError:
        raise
    except (OSError, ValueError, json.JSONDecodeError):
        raise BridgeError(503, "CONFIGURATION") from None

    required = (
        "base_url",
        "client_id",
        "client_secret",
        "assertion_issuer",
        "audience",
        "ca_file",
        "private_key_file",
    )
    if not isinstance(config, dict) or any(not isinstance(config.get(key), str) or not config[key] for key in required):
        raise BridgeError(503, "CONFIGURATION")
    parsed_url = urlsplit(config["base_url"])
    if parsed_url.scheme != "https" or not parsed_url.hostname or parsed_url.username or parsed_url.password:
        raise BridgeError(503, "CONFIGURATION")
    if parsed_url.path not in ("", "/") or parsed_url.query or parsed_url.fragment:
        raise BridgeError(503, "CONFIGURATION")
    return config


def _b64url(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode("ascii")


def build_assertion(
    update: Any,
    config: dict[str, str],
    *,
    challenge: str | None = None,
) -> str:
    query = getattr(update, "callback_query", None)
    if query is not None:
        user = getattr(query, "from_user", None)
        message = getattr(query, "message", None)
        callback_data = getattr(query, "data", None)
        event_type = "callback_query"
        if (
            not isinstance(callback_data, str)
            or not callback_data
            or len(callback_data.encode("utf-8")) > MAX_CALLBACK_DATA_BYTES
        ):
            raise BridgeError(401, "NATIVE_UPDATE")
    else:
        message = getattr(update, "effective_message", None)
        user = getattr(update, "effective_user", None)
        callback_data = None
        event_type = "message"

    chat = getattr(message, "chat", None)
    user_id = getattr(user, "id", None)
    chat_id = getattr(chat, "id", None)
    chat_type = getattr(chat, "type", None)
    message_id = getattr(message, "message_id", None)
    update_id = getattr(update, "update_id", None)
    if (
        chat_type != "private"
        or user_id is None
        or chat_id is None
        or str(user_id) != str(chat_id)
        or message_id is None
        or update_id is None
    ):
        raise BridgeError(401, "PRIVATE_CHAT_REQUIRED")

    now = int(time.time())
    payload: dict[str, Any] = {
        "iss": config["assertion_issuer"],
        "aud": config["audience"],
        "iat": now,
        "exp": now + 60,
        "jti": secrets.token_urlsafe(24),
        "event_type": event_type,
        "telegram_user_id": str(user_id),
        "chat_id": str(chat_id),
        "chat_type": "private",
        "update_id": str(update_id),
        "message_id": str(message_id),
    }
    if event_type == "message":
        if challenge is None:
            challenge = secrets.token_urlsafe(18)
        if not isinstance(challenge, str) or not challenge or len(challenge) > 128:
            raise BridgeError(401, "NATIVE_UPDATE")
        payload["challenge"] = challenge
    else:
        payload["callback_data"] = callback_data

    key_path = Path(config["private_key_file"])
    try:
        key_info = key_path.lstat()
        if not stat.S_ISREG(key_info.st_mode) or key_info.st_mode & 0o077 or key_info.st_uid != os.getuid():
            raise BridgeError(503, "SIGNING_KEY")
        from cryptography.hazmat.primitives import serialization
        from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

        private_key = serialization.load_pem_private_key(key_path.read_bytes(), password=None)
        if not isinstance(private_key, Ed25519PrivateKey):
            raise BridgeError(503, "SIGNING_KEY")
    except BridgeError:
        raise
    except Exception:
        raise BridgeError(503, "SIGNING_KEY") from None

    header = _b64url(json.dumps({"alg": "EdDSA", "typ": "JWT"}, separators=(",", ":")).encode())
    body = _b64url(json.dumps(payload, separators=(",", ":"), ensure_ascii=True).encode())
    signing_input = f"{header}.{body}".encode("ascii")
    signature = private_key.sign(signing_input)
    return f"{header}.{body}.{_b64url(signature)}"


def _safe_response(response: Any) -> Any:
    if isinstance(response, dict):
        return {
            key: _safe_response(value)
            for key, value in response.items()
            if not SENSITIVE_FIELD.search(str(key))
        }
    if isinstance(response, list):
        return [_safe_response(value) for value in response]
    if isinstance(response, str):
        return "".join(char for char in response if char in "\n\t" or ord(char) >= 32)[:240]
    if response is None or isinstance(response, (bool, int, float)):
        return response
    return ""


def _read_json(response: Any) -> dict[str, Any]:
    payload = response.read(MAX_RESPONSE_BYTES + 1)
    if len(payload) > MAX_RESPONSE_BYTES:
        raise BridgeError(503, "RESPONSE_SIZE")
    try:
        decoded = json.loads(payload.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        raise BridgeError(503, "INVALID_RESPONSE") from None
    if not isinstance(decoded, dict):
        raise BridgeError(503, "INVALID_RESPONSE")
    return decoded


def _api_request(
    update: Any,
    method: str,
    path: str,
    *,
    query: dict[str, str] | None = None,
    body: dict[str, str] | None = None,
    challenge: str | None = None,
) -> Any:
    config = _load_config()
    if not path.startswith("/api/v1/integrations/hermes/v1/") or path.startswith("//"):
        raise BridgeError(503, "CONFIGURATION")
    token = build_assertion(update, config, challenge=challenge)
    url = config["base_url"].rstrip("/") + path
    if query:
        url += "?" + urlencode(query)
    request_body = json.dumps(body, separators=(",", ":")).encode("utf-8") if body is not None else None
    request = urllib.request.Request(
        url,
        data=request_body,
        method=method,
        headers={
            "Accept": "application/json",
            "Cache-Control": "no-store",
            "Content-Type": "application/json",
            "X-CTIS-Client-ID": config["client_id"],
            "X-CTIS-Client-Secret": config["client_secret"],
            "X-CTIS-Telegram-Assertion": token,
        },
    )
    try:
        tls = ssl.create_default_context(cafile=config["ca_file"])
        if tls.verify_mode != ssl.CERT_REQUIRED or not tls.check_hostname:
            raise BridgeError(503, "TLS_CONFIGURATION")
        opener = urllib.request.build_opener(NoRedirect(), urllib.request.HTTPSHandler(context=tls))
        with opener.open(request, timeout=8) as response:
            parsed = _read_json(response)
    except urllib.error.HTTPError as error:
        try:
            parsed = _read_json(error)
            code = parsed.get("error", {}).get("code", "") if isinstance(parsed.get("error"), dict) else ""
        except BridgeError:
            code = ""
        raise BridgeError(error.code, str(code)) from None
    except (urllib.error.URLError, TimeoutError, ssl.SSLError, OSError):
        raise BridgeError(503, "NETWORK") from None

    if "error" in parsed:
        error = parsed["error"]
        code = error.get("code", "") if isinstance(error, dict) else ""
        raise BridgeError(503, str(code))
    if "data" not in parsed:
        raise BridgeError(503, "INVALID_RESPONSE")
    return _safe_response(parsed["data"])


async def _call(update: Any, method: str, path: str, **kwargs: Any) -> Any:
    return await asyncio.to_thread(_api_request, update, method, path, **kwargs)


def _format(value: Any) -> str:
    if isinstance(value, (dict, list)):
        text = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    else:
        text = str(value)
    text = "".join(char for char in text if char in "\n\t" or ord(char) >= 32)
    return text[:MAX_TELEGRAM_TEXT]


def _error_message(error: Exception) -> str:
    if isinstance(error, BridgeError):
        if error.status == 401:
            return "Autentikasi Telegram tidak valid atau sudah kedaluwarsa."
        if error.status == 403:
            return "Akun Telegram belum tertaut atau akun CTIS tidak memiliki izin baca."
        if error.status == 409:
            return "Permintaan sudah digunakan atau bertentangan. Buat permintaan baru."
        if error.status == 503:
            if error.code == "NETWORK":
                return "CTIS tidak dapat dijangkau dengan koneksi TLS yang tervalidasi."
            if error.code == "POLICY_BLOCKED":
                return "Operasi perubahan data dinonaktifkan pada CTIS Bridge v0.2."
            return "Integrasi CTIS belum aktif atau layanan sedang tidak tersedia."
    return "Permintaan CTIS gagal. Coba kembali nanti."


def _log_error(action: str, error: Exception) -> None:
    if isinstance(error, BridgeError):
        LOGGER.warning("CTIS %s failed with status %s (%s).", action, error.status, error.code or "unspecified")
    else:
        LOGGER.warning("CTIS %s failed (%s).", action, type(error).__name__)


def _private_update(update: Any) -> bool:
    query = getattr(update, "callback_query", None)
    user = getattr(query, "from_user", None) if query is not None else getattr(update, "effective_user", None)
    message = getattr(query, "message", None) if query is not None else getattr(update, "effective_message", None)
    chat = getattr(message, "chat", None)
    return (
        getattr(chat, "type", None) == "private"
        and getattr(user, "id", None) is not None
        and str(getattr(user, "id", "")) == str(getattr(chat, "id", ""))
    )


def _native_user_authorized(update: Any, context: Any) -> bool:
    query = getattr(update, "callback_query", None)
    user = getattr(query, "from_user", None) if query is not None else getattr(update, "effective_user", None)
    message = getattr(query, "message", None) if query is not None else getattr(update, "effective_message", None)
    chat = getattr(message, "chat", None)
    user_id = getattr(user, "id", None)
    chat_id = getattr(chat, "id", None)
    chat_type = getattr(chat, "type", None)
    application = getattr(context, "application", None)
    adapter = getattr(application, "adapter", None)
    authorize = getattr(adapter, "_is_callback_user_authorized", None)
    if not callable(authorize) or user_id is None or chat_id is None or chat_type != "private":
        return False
    try:
        return (
            authorize(str(user_id), chat_id=str(chat_id), chat_type=chat_type)
            is True
        )
    except Exception as error:
        LOGGER.warning("Native Telegram authorization failed closed (%s).", type(error).__name__)
        return False


def _inline_button(label: str, callback_data: str) -> Any | None:
    if len(callback_data.encode("utf-8")) > MAX_CALLBACK_DATA_BYTES:
        return None
    from telegram import InlineKeyboardButton

    return InlineKeyboardButton(label, callback_data=callback_data)


def _home_keyboard() -> Any:
    from telegram import InlineKeyboardMarkup

    return InlineKeyboardMarkup(
        [
            [_inline_button("Dashboard CTIS", "ctis2:dashboard")],
            [_inline_button("Stakeholder", "ctis2:stakeholders:1")],
            [
                _inline_button("Kegiatan", "ctis2:activities:1"),
                _inline_button("Jadwal mendatang", "ctis2:upcoming"),
            ],
            [_inline_button("Inventaris VM", "ctis2:vms")],
        ]
    )


def _back_keyboard() -> Any:
    from telegram import InlineKeyboardMarkup

    return InlineKeyboardMarkup([[_inline_button("Menu CTIS", "ctis2:menu")]])


def _entity_keyboard(items: list[dict[str, Any]], entity_type: str, page: int, next_page: bool) -> Any:
    from telegram import InlineKeyboardMarkup

    rows = []
    id_field = "id"
    label_field = "name" if entity_type == "stakeholder" else "title" if entity_type == "activity" else "name"
    for item in items[:5]:
        item_id = item.get(id_field)
        if isinstance(item_id, str) and SAFE_ID.fullmatch(item_id):
            label = _format(item.get(label_field) or item_id)[:50]
            button = _inline_button(label, f"ctis2:{entity_type}:{item_id}")
            if button is not None:
                rows.append([button])
    controls = []
    if page > 1:
        button = _inline_button(
            "Sebelumnya",
            f"ctis2:{'stakeholders' if entity_type == 'stakeholder' else 'activities'}:{page - 1}",
        )
        if button is not None:
            controls.append(button)
    if next_page:
        button = _inline_button(
            "Berikutnya",
            f"ctis2:{'stakeholders' if entity_type == 'stakeholder' else 'activities'}:{page + 1}",
        )
        if button is not None:
            controls.append(button)
    if controls:
        rows.append(controls)
    rows.append([_inline_button("Menu CTIS", "ctis2:menu")])
    return InlineKeyboardMarkup(rows)


def _vm_next_page_button(next_cursor: str | None) -> Any | None:
    if not next_cursor:
        return None
    encoded = _b64url(next_cursor.encode("utf-8"))
    return _inline_button("Berikutnya", f"ctis2:vm-page:{encoded}")


def _vm_keyboard(next_cursor: str | None) -> Any:
    from telegram import InlineKeyboardMarkup

    rows = []
    button = _vm_next_page_button(next_cursor)
    if button is not None:
        rows.append([button])
    rows.append([_inline_button("Menu CTIS", "ctis2:menu")])
    return InlineKeyboardMarkup(rows)


def _require_data_list(value: Any) -> list[dict[str, Any]]:
    if not isinstance(value, dict) or not isinstance(value.get("data"), list):
        raise BridgeError(503, "INVALID_RESPONSE")
    return [item for item in value["data"] if isinstance(item, dict)]


async def _render_dashboard(update: Any) -> tuple[str, Any]:
    result = await _call(update, "GET", "/api/v1/integrations/hermes/v1/dashboard/summary")
    stakeholders = result.get("stakeholders") if isinstance(result, dict) else None
    vm_inventory = result.get("vm_inventory") if isinstance(result, dict) else None
    activities = result.get("activities") if isinstance(result, dict) else None
    lines = ["Dashboard CTIS"]
    if isinstance(stakeholders, dict):
        lines.append(f"Total stakeholder: {_format(stakeholders.get('total', '—'))}")
    if isinstance(activities, dict):
        upcoming = activities.get("upcoming")
        lines.append(f"Kegiatan mendatang: {len(upcoming) if isinstance(upcoming, list) else '—'}")
    if isinstance(vm_inventory, dict):
        lines.append(f"Inventaris VM: {_format(vm_inventory.get('total', '—'))}")
    lines.append(f"Data diperbarui: {_format(result.get('data_updated_at') or '—')}")
    from telegram import InlineKeyboardMarkup

    keyboard = InlineKeyboardMarkup(
        [
            [_inline_button("Stakeholder", "ctis2:stakeholders:1")],
            [
                _inline_button("Kegiatan", "ctis2:activities:1"),
                _inline_button("VM", "ctis2:vms"),
            ],
            [_inline_button("Menu CTIS", "ctis2:menu")],
        ]
    )
    return _format("\n".join(lines)), keyboard


async def _render_stakeholders(update: Any, page: int) -> tuple[str, Any]:
    result = await _call(
        update,
        "GET",
        "/api/v1/integrations/hermes/v1/stakeholders",
        query={"page": str(page), "page_size": "5"},
    )
    items = _require_data_list(result)
    meta = result.get("meta", {})
    total = meta.get("total", 0) if isinstance(meta, dict) else 0
    lines = [f"Stakeholder CTIS · halaman {page} · total {total}"]
    for item in items:
        lines.append(
            f"{_format(item.get('stakeholder_code') or '—')} · {_format(item.get('name') or '—')} · {_format(item.get('status') or '—')}"
        )
    if not items:
        lines.append("Tidak ada data pada halaman ini.")
    next_page = isinstance(total, int) and total > page * 5
    return _format("\n".join(lines)), _entity_keyboard(items, "stakeholder", page, next_page)


async def _render_activities(update: Any, page: int) -> tuple[str, Any]:
    result = await _call(
        update,
        "GET",
        "/api/v1/integrations/hermes/v1/activities",
        query={"page": str(page), "page_size": "5", "sort": "starts_at", "order": "asc"},
    )
    items = _require_data_list(result)
    meta = result.get("meta", {})
    total = meta.get("total", 0) if isinstance(meta, dict) else 0
    lines = [f"Kegiatan CTIS · halaman {page} · total {total}"]
    for item in items:
        lines.append(
            f"{_format(item.get('starts_at') or '—')} · {_format(item.get('title') or '—')} · {_format(item.get('status') or '—')}"
        )
    if not items:
        lines.append("Tidak ada kegiatan pada halaman ini.")
    next_page = isinstance(total, int) and total > page * 5
    return _format("\n".join(lines)), _entity_keyboard(items, "activity", page, next_page)


async def _render_upcoming(update: Any) -> tuple[str, Any]:
    result = await _call(update, "GET", "/api/v1/integrations/hermes/v1/activities/upcoming")
    if not isinstance(result, list):
        raise BridgeError(503, "INVALID_RESPONSE")
    lines = ["Jadwal kegiatan mendatang"]
    for item in result[:10]:
        if isinstance(item, dict):
            lines.append(
                f"{_format(item.get('starts_at') or '—')} · {_format(item.get('title') or '—')} · {_format(item.get('status') or '—')}"
            )
    if len(lines) == 1:
        lines.append("Tidak ada kegiatan mendatang.")
    return _format("\n".join(lines)), _back_keyboard()


async def _render_vms(update: Any, cursor: str | None = None) -> tuple[str, Any]:
    query = {"limit": "5"}
    if cursor:
        query["cursor"] = cursor
    result = await _call(update, "GET", "/api/v1/integrations/hermes/v1/vm-assets", query=query)
    items = _require_data_list(result)
    lines = ["Metadata inventaris VM"]
    from telegram import InlineKeyboardMarkup

    rows = []
    for item in items:
        lines.append(
            f"{_format(item.get('asset_code') or '—')} · {_format(item.get('name') or '—')} · "
            f"{_format(item.get('operating_system') or '—')} · {_format(item.get('environment') or '—')} · "
            f"{_format(item.get('status') or '—')}"
        )
        item_id = item.get("id")
        if isinstance(item_id, str) and SAFE_ID.fullmatch(item_id):
            button = _inline_button(
                _format(item.get("asset_code") or item_id)[:50],
                f"ctis2:vm:{item_id}",
            )
            if button is not None:
                rows.append([button])
    next_cursor = result.get("next_cursor") if isinstance(result, dict) else None
    if isinstance(next_cursor, str) and next_cursor:
        button = _vm_next_page_button(next_cursor)
        if button is not None:
            rows.append([button])
    rows.append([_inline_button("Menu CTIS", "ctis2:menu")])
    if not items:
        lines.append("Tidak ada metadata VM.")
    return _format("\n".join(lines)), InlineKeyboardMarkup(rows)


async def _render_detail(update: Any, entity: str, entity_id: str) -> tuple[str, Any]:
    if not SAFE_ID.fullmatch(entity_id):
        raise BridgeError(400, "INVALID_FIELD")
    path = {
        "stakeholder": f"/api/v1/integrations/hermes/v1/stakeholders/{entity_id}",
        "activity": f"/api/v1/integrations/hermes/v1/activities/{entity_id}",
        "vm": f"/api/v1/integrations/hermes/v1/vm-assets/{entity_id}",
    }[entity]
    result = await _call(update, "GET", path)
    if not isinstance(result, dict):
        raise BridgeError(503, "INVALID_RESPONSE")
    if entity == "stakeholder":
        fields = ("stakeholder_code", "name", "sector", "stakeholder_type", "status", "submitted_at", "implemented_at")
    elif entity == "activity":
        fields = ("title", "activity_type", "starts_at", "ends_at", "status")
    else:
        fields = ("asset_code", "name", "operating_system", "hypervisor", "environment", "v_cpu", "ram_gb", "storage_gb", "status")
    lines = [f"Detail {entity}"]
    for field in fields:
        value = result.get(field)
        if isinstance(value, dict):
            value = value.get("name") or value.get("code") or "—"
        if value is not None:
            lines.append(f"{field.replace('_', ' ')}: {_format(value)}")
    return _format("\n".join(lines)), _back_keyboard()


async def _command(update: Any, context: Any) -> None:
    message = getattr(update, "effective_message", None)
    if message is None:
        return
    if not _private_update(update):
        await message.reply_text("Hermes CTIS hanya dapat digunakan melalui private chat.", parse_mode=None)
        return
    if not _native_user_authorized(update, context):
        return
    args = getattr(context, "args", [])
    if args:
        if len(args) != 2 or args[0] != "link" or not LINK_CHALLENGE.fullmatch(args[1]):
            await message.reply_text("Format: /ctis link <challenge dari CTIS>", parse_mode=None)
            return
        try:
            result = await _call(
                update,
                "POST",
                "/api/v1/integrations/hermes/v1/account-links/complete",
                body={},
                challenge=args[1],
            )
            await message.reply_text(
                "Challenge diterima. Kembali ke CTIS dan setujui tautan ini dari sesi akun Anda.",
                parse_mode=None,
            )
        except Exception as error:
            _log_error("link", error)
            await message.reply_text(_error_message(error), parse_mode=None)
        return

    try:
        status = await _call(update, "GET", "/api/v1/integrations/hermes/v1/account-links/status")
        if not isinstance(status, dict) or status.get("linked") is not True:
            await message.reply_text(
                "Akun CTIS belum tertaut. Login ke CTIS, buat challenge di Administrasi > Hermes, "
                "lalu kirim /ctis link <challenge> di private chat ini.",
                parse_mode=None,
            )
            return
        await message.reply_text(
            "Terhubung ke akun CTIS dengan izin yang berlaku.",
            reply_markup=_home_keyboard(),
            parse_mode=None,
        )
    except Exception as error:
        _log_error("status", error)
        await message.reply_text(_error_message(error), parse_mode=None)


async def _callback(update: Any, context: Any) -> None:
    query = getattr(update, "callback_query", None)
    if query is None:
        return
    if not _private_update(update) or not _native_user_authorized(update, context):
        await query.answer()
        return
    value = getattr(query, "data", "")
    if not isinstance(value, str):
        await query.answer()
        return
    if value.startswith(LEGACY_DIAGNOSTIC_CALLBACK_PREFIX):
        await query.answer(
            "Sesi diagnostik lama telah berakhir. Jalankan /ctis lagi.",
            show_alert=True,
        )
        return
    if not value.startswith(("ctis1:", CALLBACK_PREFIX)):
        await query.answer()
        return
    await query.answer()
    if value.startswith("ctis1:"):
        legacy = value.split(":")
        try:
            if len(legacy) != 4 or legacy[1] not in ("confirm", "cancel") or not SAFE_ID.fullmatch(legacy[2]):
                raise BridgeError(400, "INVALID_FIELD")
            endpoint = "confirm" if legacy[1] == "confirm" else "cancel"
            await _call(
                update,
                "POST",
                f"/api/v1/integrations/hermes/v1/mutation-drafts/{legacy[2]}/{endpoint}",
                body={},
            )
        except Exception as error:
            _log_error("disabled legacy mutation callback", error)
            await query.edit_message_text(_error_message(error), reply_markup=_back_keyboard(), parse_mode=None)
        return
    parts = value.removeprefix(CALLBACK_PREFIX).split(":")
    try:
        action = parts[0]
        if action == "menu":
            await query.edit_message_text("Menu CTIS", reply_markup=_home_keyboard(), parse_mode=None)
            return
        if action == "dashboard" and len(parts) == 1:
            text, keyboard = await _render_dashboard(update)
        elif action == "stakeholders" and len(parts) == 2 and parts[1].isdigit():
            page = int(parts[1])
            if page < 1 or page > 1_000_000:
                raise BridgeError(400, "INVALID_FIELD")
            text, keyboard = await _render_stakeholders(update, page)
        elif action == "activities" and len(parts) == 2 and parts[1].isdigit():
            page = int(parts[1])
            if page < 1 or page > 1_000_000:
                raise BridgeError(400, "INVALID_FIELD")
            text, keyboard = await _render_activities(update, page)
        elif action == "upcoming" and len(parts) == 1:
            text, keyboard = await _render_upcoming(update)
        elif action in ("stakeholder", "activity", "vm") and len(parts) == 2:
            text, keyboard = await _render_detail(update, action, parts[1])
        elif action == "vms" and len(parts) == 1:
            text, keyboard = await _render_vms(update)
        elif action == "vm-page" and len(parts) == 2:
            cursor = base64.urlsafe_b64decode(parts[1] + "=" * (-len(parts[1]) % 4)).decode("utf-8")
            if len(cursor) > 64 or not SAFE_ID.fullmatch(cursor):
                raise BridgeError(400, "INVALID_FIELD")
            text, keyboard = await _render_vms(update, cursor)
        else:
            raise BridgeError(400, "INVALID_FIELD")
        await query.edit_message_text(text, reply_markup=keyboard, parse_mode=None)
    except Exception as error:
        _log_error("read callback", error)
        await query.edit_message_text(_error_message(error), reply_markup=_back_keyboard(), parse_mode=None)


def register(ctx: Any) -> None:
    def safe_command_fallback(raw_args: str) -> str:
        return "CTIS Bridge data access is available only through the native Telegram private-chat handler."

    def wire(application: Any, adapter: Any) -> None:
        from telegram import BotCommand
        from telegram.ext import CallbackQueryHandler, CommandHandler

        application.add_handler(CommandHandler("ctis", _command), group=0)
        application.add_handler(
            CallbackQueryHandler(_callback, pattern=r"^(?:ctis:v1:ping:|ctis(?:1|2):)"),
            group=0,
        )

        async def set_command_menu() -> None:
            try:
                await application.bot.set_my_commands([BotCommand("ctis", "Menu CTIS dan status koneksi")])
            except Exception as error:
                LOGGER.warning("Could not register the CTIS Telegram menu (%s).", type(error).__name__)

        application.create_task(set_command_menu(), name="ctis-bridge-command-menu")

    ctx.register_telegram_handler(wire)
    ctx.register_command(
        "ctis",
        handler=safe_command_fallback,
        description="Menu CTIS dan status koneksi",
    )
