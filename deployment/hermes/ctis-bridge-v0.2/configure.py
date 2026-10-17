#!/usr/bin/env python3
from __future__ import annotations

import getpass
import json
import os
import re
import shutil
import ssl
import stat
import subprocess
import sys
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

CONFIG_DIR = Path.home() / ".config" / "ctis-bridge"
CONFIG_FILE = CONFIG_DIR / "config.json"
PRIVATE_KEY = CONFIG_DIR / "telegram-ed25519-private.pem"
PUBLIC_KEY = CONFIG_DIR / "telegram-ed25519-public.pem"
CA_FILE = CONFIG_DIR / "ctis-caddy-root.crt"
TRANSFER_FILE = Path.home() / "ctis-hermes-v02-transfer.json"
CLIENT_ID = "ctis-hermes-telegram-v02"
ISSUER = "hermes-telegram-bridge-v02"
AUDIENCE = "ctis-hermes-gateway-v02"
CLIENT_SECRET_PATTERN = re.compile(r"^[A-Za-z0-9_-]{40,64}$")


def atomic_write(path: Path, data: bytes, mode: int) -> None:
    fd, temp_name = tempfile.mkstemp(prefix=f".{path.name}.", dir=path.parent)
    temp_path = Path(temp_name)
    try:
        os.fchmod(fd, mode)
        with os.fdopen(fd, "wb") as output:
            output.write(data)
            output.flush()
            os.fsync(output.fileno())
        os.replace(temp_path, path)
    except Exception:
        try:
            temp_path.unlink()
        except FileNotFoundError:
            pass
        raise


def validate_https_origin(value: str) -> str:
    parsed = urlsplit(value)
    if (
        parsed.scheme != "https"
        or parsed.hostname != "10.12.10.76"
        or parsed.username
        or parsed.password
        or parsed.path not in ("", "/")
        or parsed.query
        or parsed.fragment
    ):
        raise ValueError("CTIS origin must be the configured HTTPS origin https://10.12.10.76.")
    return f"https://{parsed.netloc}"


def generate_ed25519_keypair() -> None:
    if PUBLIC_KEY.is_symlink():
        raise ValueError("The public-key output path must not be a symbolic link.")
    if PRIVATE_KEY.exists():
        info = PRIVATE_KEY.lstat()
        if not stat.S_ISREG(info.st_mode) or info.st_mode & 0o077 or info.st_uid != os.getuid():
            raise ValueError("The existing signing key must be a regular 0600 file owned by this user.")
        fd, public_temp = tempfile.mkstemp(prefix=".public-key-", dir=CONFIG_DIR)
        os.close(fd)
        subprocess.run(
            ["openssl", "pkey", "-in", str(PRIVATE_KEY), "-pubout", "-out", public_temp],
            check=True,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        os.replace(public_temp, PUBLIC_KEY)
        os.chmod(PUBLIC_KEY, 0o644)
        return

    with tempfile.NamedTemporaryFile(dir=CONFIG_DIR, prefix=".ed25519-", delete=False) as temp_key:
        temp_key_path = Path(temp_key.name)
    os.chmod(temp_key_path, 0o600)
    try:
        subprocess.run(
            ["openssl", "genpkey", "-algorithm", "ED25519", "-out", str(temp_key_path)],
            check=True,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        os.replace(temp_key_path, PRIVATE_KEY)
        subprocess.run(
            ["openssl", "pkey", "-in", str(PRIVATE_KEY), "-pubout", "-out", str(PUBLIC_KEY)],
            check=True,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        os.chmod(PRIVATE_KEY, 0o600)
        os.chmod(PUBLIC_KEY, 0o644)
    finally:
        if temp_key_path.exists():
            temp_key_path.unlink()


def load_client_secret() -> str:
    if TRANSFER_FILE.exists():
        info = TRANSFER_FILE.lstat()
        if not stat.S_ISREG(info.st_mode) or info.st_mode & 0o077 or info.st_uid != os.getuid():
            raise ValueError("The transferred CTIS credential file must be a regular 0600 file owned by this user.")
        transfer = json.loads(TRANSFER_FILE.read_text(encoding="utf-8"))
        if (
            transfer.get("client_id") != CLIENT_ID
            or transfer.get("assertion_issuer") != ISSUER
            or transfer.get("audience") != AUDIENCE
            or not isinstance(transfer.get("client_secret"), str)
        ):
            raise ValueError("The transferred CTIS credential file does not match this plugin.")
        secret = transfer["client_secret"]
    else:
        secret = getpass.getpass("Paste CTIS client secret (input hidden): ").strip()
    if not CLIENT_SECRET_PATTERN.fullmatch(secret):
        raise ValueError("Client secret does not have the expected CSPRNG URL-safe format.")
    return secret


def main() -> int:
    CONFIG_DIR.mkdir(parents=True, exist_ok=True, mode=0o700)
    directory_info = CONFIG_DIR.lstat()
    if (
        not stat.S_ISDIR(directory_info.st_mode)
        or CONFIG_DIR.is_symlink()
        or directory_info.st_uid != os.getuid()
    ):
        raise ValueError("The CTIS Bridge configuration directory must be a real directory owned by this user.")
    os.chmod(CONFIG_DIR, 0o700)

    origin = validate_https_origin(input("CTIS HTTPS origin [https://10.12.10.76]: ").strip() or "https://10.12.10.76")
    default_ca = Path("/tmp/ctis-caddy-root.crt")
    ca_input = input(f"Internal Caddy CA certificate [{default_ca}]: ").strip()
    source_ca = Path(ca_input) if ca_input else default_ca
    if not source_ca.is_file():
        raise ValueError("The verified internal CA certificate file is required; HTTP or insecure TLS fallback is not supported.")
    tls_context = ssl.create_default_context(cafile=str(source_ca))
    if tls_context.verify_mode != ssl.CERT_REQUIRED or not tls_context.check_hostname:
        raise ValueError("TLS certificate and hostname verification could not be enabled.")
    shutil.copyfile(source_ca, CA_FILE)
    os.chmod(CA_FILE, 0o644)

    client_secret = load_client_secret()

    generate_ed25519_keypair()
    config = {
        "base_url": origin,
        "client_id": CLIENT_ID,
        "client_secret": client_secret,
        "assertion_issuer": ISSUER,
        "audience": AUDIENCE,
        "ca_file": str(CA_FILE),
        "private_key_file": str(PRIVATE_KEY),
    }
    atomic_write(CONFIG_FILE, (json.dumps(config, separators=(",", ":")) + "\n").encode(), 0o600)
    if TRANSFER_FILE.exists():
        TRANSFER_FILE.unlink()
    print("CTIS Bridge credentials saved with restrictive local permissions.")
    print(f"Private signing key: {PRIVATE_KEY}")
    print(f"Matching public key for CTIS operator configuration: {PUBLIC_KEY}")
    print("The client secret and private signing key were not printed.")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        print(f"CTIS Bridge configuration failed ({type(error).__name__}).", file=sys.stderr)
        sys.exit(1)
