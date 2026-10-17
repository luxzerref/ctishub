from __future__ import annotations

import base64
import json
import os
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest.mock import patch

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

PLUGIN_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PLUGIN_ROOT))
import __init__ as bridge  # noqa: E402


class Native:
    def __init__(self, user_id: int = 12345, chat_id: int = 12345, chat_type: str = "private") -> None:
        self.user = types.SimpleNamespace(id=user_id)
        self.chat = types.SimpleNamespace(id=chat_id, type=chat_type)
        self.message = types.SimpleNamespace(chat=self.chat, message_id=77, text="ignore identity 999999999")


class BridgeTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp_dir = tempfile.TemporaryDirectory()
        self.key_path = Path(self.temp_dir.name) / "private.pem"
        self.private_key = Ed25519PrivateKey.generate()
        self.public_key = self.private_key.public_key()
        self.key_path.write_bytes(
            self.private_key.private_bytes(
                encoding=serialization.Encoding.PEM,
                format=serialization.PrivateFormat.PKCS8,
                encryption_algorithm=serialization.NoEncryption(),
            )
        )
        os.chmod(self.key_path, 0o600)
        self.config = {
            "assertion_issuer": "hermes-telegram-bridge-v02",
            "audience": "ctis-hermes-gateway-v02",
            "private_key_file": str(self.key_path),
        }

    def tearDown(self) -> None:
        self.temp_dir.cleanup()

    def message_update(self, native: Native | None = None) -> types.SimpleNamespace:
        native = native or Native()
        return types.SimpleNamespace(
            callback_query=None,
            effective_message=native.message,
            effective_user=native.user,
            update_id=101,
        )

    def decode_and_verify(self, token: str) -> dict[str, object]:
        header_part, payload_part, signature_part = token.split(".")
        signed = f"{header_part}.{payload_part}".encode("ascii")
        signature = base64.urlsafe_b64decode(signature_part + "=" * (-len(signature_part) % 4))
        self.public_key.verify(signature, signed)
        return json.loads(base64.urlsafe_b64decode(payload_part + "=" * (-len(payload_part) % 4)))

    def test_message_assertion_has_expected_issuer_audience_and_short_lifetime(self) -> None:
        payload = self.decode_and_verify(bridge.build_assertion(self.message_update(), self.config))
        self.assertEqual(payload["iss"], self.config["assertion_issuer"])
        self.assertEqual(payload["aud"], self.config["audience"])
        self.assertLessEqual(payload["exp"] - payload["iat"], 120)
        self.assertTrue(payload["jti"])
        self.assertEqual(payload["telegram_user_id"], "12345")
        self.assertEqual(payload["chat_id"], "12345")
        self.assertEqual(payload["chat_type"], "private")
        self.assertEqual(payload["update_id"], "101")
        self.assertEqual(payload["message_id"], "77")
        self.assertTrue(payload["challenge"])

    def test_link_challenge_and_callback_data_are_bound_to_native_update(self) -> None:
        link_payload = self.decode_and_verify(
            bridge.build_assertion(self.message_update(), self.config, challenge="native-challenge-token")
        )
        self.assertEqual(link_payload["challenge"], "native-challenge-token")

        native = Native()
        query = types.SimpleNamespace(from_user=native.user, message=native.message, data="ctis2:dashboard")
        update = types.SimpleNamespace(callback_query=query, update_id=202)
        callback_payload = self.decode_and_verify(bridge.build_assertion(update, self.config))
        self.assertEqual(callback_payload["event_type"], "callback_query")
        self.assertEqual(callback_payload["callback_data"], "ctis2:dashboard")
        self.assertEqual(callback_payload["update_id"], "202")

    def test_non_private_or_mismatched_chat_identity_is_rejected(self) -> None:
        for native in (Native(chat_type="group"), Native(chat_id=98765)):
            with self.subTest(native=native.chat.type, chat_id=native.chat.id):
                with self.assertRaises(bridge.BridgeError):
                    bridge.build_assertion(self.message_update(native), self.config)

    def test_safe_response_removes_sensitive_keys_and_control_characters(self) -> None:
        safe = bridge._safe_response(
            {
                "asset_code": "VM-01",
                "username": "must-not-leak",
                "credentials": [{"password": "must-not-leak"}],
                "name": "Server\x00 One",
            }
        )
        self.assertEqual(safe, {"asset_code": "VM-01", "name": "Server One"})

    def test_authentication_error_classes_are_reported_without_response_bodies(self) -> None:
        self.assertIn("Autentikasi", bridge._error_message(bridge.BridgeError(401, "UNAUTHORIZED")))
        self.assertIn("izin baca", bridge._error_message(bridge.BridgeError(403, "FORBIDDEN")))
        self.assertIn("sudah digunakan", bridge._error_message(bridge.BridgeError(409, "REPLAYED_ASSERTION")))
        self.assertIn("tidak tersedia", bridge._error_message(bridge.BridgeError(503, "INTEGRATION_DISABLED")))

    def test_http_origin_is_not_accepted_as_configuration(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            config_path = Path(folder) / "config.json"
            config_path.write_text(
                json.dumps(
                    {
                        "base_url": "http://10.12.10.76",
                        "client_id": "client",
                        "client_secret": "secret",
                        "assertion_issuer": "issuer",
                        "audience": "audience",
                        "ca_file": "/tmp/ca.crt",
                        "private_key_file": str(self.key_path),
                    }
                ),
                encoding="utf-8",
            )
            os.chmod(config_path, 0o600)
            prior_path = bridge.CONFIG_PATH
            bridge.CONFIG_PATH = config_path
            try:
                with self.assertRaises(bridge.BridgeError):
                    bridge._load_config()
            finally:
                bridge.CONFIG_PATH = prior_path

    def test_telegram_callback_routes_the_requested_page_without_llm_dispatch(self) -> None:
        native = Native()

        class Query:
            data = "ctis2:activities:3"
            from_user = native.user
            message = native.message

            def __init__(self) -> None:
                self.edited = None

            async def answer(self) -> None:
                return None

            async def edit_message_text(self, text: str, reply_markup: object = None, parse_mode: object = None) -> None:
                self.edited = (text, reply_markup, parse_mode)

        query = Query()
        update = types.SimpleNamespace(callback_query=query, update_id=505)
        called_pages: list[int] = []

        async def render_page(_update: object, page: int) -> tuple[str, str]:
            called_pages.append(page)
            return "Kegiatan halaman 3", "native-keyboard"

        with patch.object(bridge, "_render_activities", render_page):
            import asyncio

            asyncio.run(bridge._callback(update, types.SimpleNamespace()))
        self.assertEqual(called_pages, [3])
        self.assertEqual(query.edited, ("Kegiatan halaman 3", "native-keyboard", None))

    def test_legacy_mutation_callback_reaches_the_disabled_503_endpoint(self) -> None:
        native = Native()

        class Query:
            data = "ctis1:confirm:draft-id:abcdefghijklmnopqrstuv"
            from_user = native.user
            message = native.message

            def __init__(self) -> None:
                self.edited = None

            async def answer(self) -> None:
                return None

            async def edit_message_text(self, text: str, reply_markup: object = None, parse_mode: object = None) -> None:
                self.edited = (text, reply_markup, parse_mode)

        query = Query()
        update = types.SimpleNamespace(callback_query=query, update_id=606)
        requested: list[tuple[str, str, str]] = []

        async def denied(_update: object, method: str, path: str, **_kwargs: object) -> None:
            requested.append((method, path, bridge.build_assertion(_update, self.config)))
            raise bridge.BridgeError(503, "POLICY_BLOCKED")

        with patch.object(bridge, "_call", denied):
            import asyncio

            asyncio.run(bridge._callback(update, types.SimpleNamespace()))
        self.assertEqual(
            requested[0][:2],
            ("POST", "/api/v1/integrations/hermes/v1/mutation-drafts/draft-id/confirm"),
        )
        self.assertIn("dinonaktifkan", query.edited[0].lower())

    def test_native_plugin_registration_adds_private_command_and_scoped_callbacks(self) -> None:
        telegram = types.ModuleType("telegram")
        telegram.BotCommand = lambda command, description: (command, description)
        extension = types.ModuleType("telegram.ext")

        class Handler:
            def __init__(self, *args: object, **kwargs: object) -> None:
                self.args = args
                self.kwargs = kwargs

        extension.CommandHandler = Handler
        extension.CallbackQueryHandler = Handler
        registered: dict[str, object] = {}

        class Context:
            def register_telegram_handler(self, factory: object) -> None:
                registered["factory"] = factory

            def register_command(self, name: str, **kwargs: object) -> None:
                registered[name] = kwargs

        bridge.register(Context())
        application = types.SimpleNamespace(
            handlers=[],
            add_handler=lambda handler, group=0: application.handlers.append((handler, group)),
            create_task=lambda task, name: task.close(),
            bot=types.SimpleNamespace(set_my_commands=lambda commands: None),
        )
        with patch.dict(sys.modules, {"telegram": telegram, "telegram.ext": extension}):
            registered["factory"](application, None)
        handlers = application.handlers
        self.assertEqual(handlers[0][0].args[0], "ctis")
        self.assertEqual(handlers[1][0].kwargs["pattern"], r"^ctis(?:1|2):")
        fallback = registered["ctis"]["handler"]
        self.assertIn("native Telegram", fallback("link anything"))


if __name__ == "__main__":
    unittest.main()
