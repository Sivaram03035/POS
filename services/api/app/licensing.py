"""Offline-capable commercial licensing module for POS Backend.

Verifies signed license payloads using an embedded Ed25519 public key.
No private/master signing secret is ever stored in the backend or desktop apps.
"""
from __future__ import annotations

import base64
import json
import os
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

# Placeholder Ed25519 public key (32 bytes base64) for offline signature verification.
# Replace with your production public key; keep the private signing key offline.
DEFAULT_PUBLIC_KEY_B64 = os.getenv("POS_LICENSE_PUBLIC_KEY_B64", "")


def _license_file_path() -> Path:
    custom = os.getenv("POS_LICENSE_FILE")
    if custom:
        return Path(custom)
    program_data = Path(os.getenv("PROGRAMDATA", str(Path.cwd())))
    return program_data / "POS" / "license.json"


def get_or_create_installation_id() -> str:
    path = _license_file_path().parent / "installation_id"
    if path.exists():
        val = path.read_text(encoding="utf-8").strip()
        if val:
            return val
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        new_id = str(uuid.uuid4())
        path.write_text(new_id, encoding="utf-8")
        return new_id
    except PermissionError:
        fallback = Path.cwd() / "installation_id"
        if fallback.exists():
            return fallback.read_text(encoding="utf-8").strip()
        new_id = str(uuid.uuid4())
        fallback.write_text(new_id, encoding="utf-8")
        return new_id


def verify_license_payload(payload: dict[str, Any], signature_b64: str, public_key_b64: str = DEFAULT_PUBLIC_KEY_B64) -> tuple[bool, str]:
    """Verify Ed25519 signature and expiration on a license payload."""
    if not public_key_b64:
        # Development / unconfigured public key: accept structural check only if explicitly allowed
        if os.getenv("POS_ALLOW_UNSIGNED_LICENSE", "0") == "1":
            return True, "unsigned-dev"
        return False, "License public key not configured"

    try:
        pub_bytes = base64.b64decode(public_key_b64)
        pub_key = Ed25519PublicKey.from_public_bytes(pub_bytes)
        sig_bytes = base64.b64decode(signature_b64)
        canonical = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
        pub_key.verify(sig_bytes, canonical)
    except (InvalidSignature, ValueError, Exception) as exc:
        return False, f"Invalid license signature: {exc}"

    expires_at = payload.get("expires_at")
    if expires_at:
        try:
            exp_dt = datetime.fromisoformat(str(expires_at).replace("Z", "+00:00"))
            if exp_dt < datetime.now(timezone.utc):
                return False, "License has expired"
        except ValueError:
            return False, "Invalid expiration date format"

    return True, "valid"


def get_license_status() -> dict[str, Any]:
    install_id = get_or_create_installation_id()
    lic_path = _license_file_path()
    if not lic_path.exists():
        return {
            "active": False,
            "status": "unlicensed",
            "installation_id": install_id,
            "edition": "trial",
            "max_terminals": 1,
            "message": "No license file installed",
        }

    try:
        data = json.loads(lic_path.read_text(encoding="utf-8"))
        payload = data.get("payload", {})
        signature = data.get("signature", "")
        ok, reason = verify_license_payload(payload, signature)
        return {
            "active": ok,
            "status": "active" if ok else "invalid",
            "installation_id": install_id,
            "customer_id": payload.get("customer_id"),
            "license_key": payload.get("license_key"),
            "edition": payload.get("edition", "standard"),
            "max_terminals": int(payload.get("max_terminals", 1)),
            "expires_at": payload.get("expires_at"),
            "message": reason,
        }
    except Exception as exc:
        return {
            "active": False,
            "status": "error",
            "installation_id": install_id,
            "edition": "unknown",
            "max_terminals": 0,
            "message": f"Failed to read license: {exc}",
        }


def save_license(payload: dict[str, Any], signature_b64: str) -> dict[str, Any]:
    ok, reason = verify_license_payload(payload, signature_b64)
    if not ok:
        raise ValueError(reason)
    lic_path = _license_file_path()
    lic_path.parent.mkdir(parents=True, exist_ok=True)
    lic_path.write_text(
        json.dumps({"payload": payload, "signature": signature_b64}, indent=2),
        encoding="utf-8",
    )
    return get_license_status()
