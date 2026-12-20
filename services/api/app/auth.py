from __future__ import annotations

import hashlib
import hmac
import os
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AuditLog, PosCounter, User, UserSession

PBKDF2_ITERATIONS = 310_000
SESSION_TTL_HOURS = 12

DEFAULT_BILLER_PERMISSIONS: dict[str, bool] = {
    "pos.billing": True,
    "pos.discount": True,
    "pos.return": True,
    "pos.credit_collect": True,
    "pos.customer_create": True,
    "pos.reprint": True,
    "pos.shift": True,
}

ADMIN_PERMISSIONS: dict[str, bool] = {"*": True}


def now_utc_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        scheme, iter_str, salt, expected_hex = stored_hash.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        iterations = int(iter_str)
        dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), iterations)
        return hmac.compare_digest(dk.hex(), expected_hex)
    except Exception:
        return False


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def generate_token() -> str:
    return secrets.token_urlsafe(32)


def session_expiry_iso(hours: int = SESSION_TTL_HOURS) -> str:
    return (datetime.now(timezone.utc) + timedelta(hours=hours)).isoformat()


def serialize_user(user: User) -> dict[str, Any]:
    return {
        "id": user.id,
        "username": user.username,
        "employee_id": user.employee_id,
        "full_name": user.full_name,
        "role": user.role,
        "is_active": user.is_active,
        "assigned_counter_id": user.assigned_counter_id,
        "permissions": user.permissions or {},
        "must_change_password": bool(user.must_change_password),
        "last_login_at": user.last_login_at,
        "created_at": user.created_at,
        "updated_at": user.updated_at,
    }


def serialize_counter(counter: PosCounter) -> dict[str, Any]:
    return {
        "id": counter.id,
        "name": counter.name,
        "code": counter.code,
        "location": counter.location or "",
        "is_active": counter.is_active,
        "assigned_biller_id": counter.assigned_biller_id,
        "created_at": counter.created_at,
        "updated_at": counter.updated_at,
    }


def record_audit(
    db: Session,
    *,
    action: str,
    user: User | None = None,
    target_type: str | None = None,
    target_id: str | None = None,
    details: dict[str, Any] | None = None,
    ip_address: str | None = None,
) -> None:
    entry = AuditLog(
        id=f"aud-{uuid.uuid4().hex[:12]}",
        user_id=user.id if user else None,
        username=user.username if user else None,
        role=user.role if user else None,
        action=action,
        target_type=target_type,
        target_id=target_id,
        details=details or {},
        ip_address=ip_address,
        created_at=now_utc_iso(),
    )
    db.add(entry)


def ensure_default_seed(db: Session) -> None:
    """Seed initial admin, biller, and counter if the users table is empty.

    Packaged production installs set ``POS_DISABLE_DEFAULT_SEED=1`` so no default
    credentials can ever be created. Development/test usage is unchanged.
    If the database is unreachable, return gracefully so login is not blocked.
    """
    if os.getenv("POS_DISABLE_DEFAULT_SEED") == "1":
        return
    try:
        if db.query(User).first() is not None:
            return
    except Exception:  # noqa: BLE001 - DB may be down; don't block login
        return

    now = now_utc_iso()
    admin = User(
        id="usr-admin-1",
        username="admin",
        employee_id="EMP-001",
        full_name="Store Admin",
        password_hash=hash_password("admin123"),
        role="admin",
        is_active=True,
        assigned_counter_id=None,
        permissions=dict(ADMIN_PERMISSIONS),
        must_change_password=False,
        created_at=now,
        updated_at=now,
    )
    biller = User(
        id="usr-biller-1",
        username="biller1",
        employee_id="EMP-002",
        full_name="Counter 1 Biller",
        password_hash=hash_password("biller123"),
        role="biller",
        is_active=True,
        assigned_counter_id="ctr-1",
        permissions=dict(DEFAULT_BILLER_PERMISSIONS),
        must_change_password=False,
        created_at=now,
        updated_at=now,
    )
    db.add(admin)
    db.add(biller)
    db.flush()

    if db.query(PosCounter).first() is None:
        counter = PosCounter(
            id="ctr-1",
            name="Counter 1",
            code="C1",
            location="Main Floor",
            is_active=True,
            assigned_biller_id=biller.id,
            created_at=now,
            updated_at=now,
        )
        db.add(counter)

    db.commit()


def get_current_session(
    request: Request,
    db: Session = Depends(get_db),
) -> tuple[User, UserSession]:
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")

    token = auth_header[7:].strip()
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")

    t_hash = hash_token(token)
    session = db.query(UserSession).filter(UserSession.token_hash == t_hash).first()
    if not session or not session.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired or revoked")

    if session.expires_at <= now_utc_iso():
        session.is_active = False
        session.revoked_at = now_utc_iso()
        db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired")

    user = db.query(User).filter(User.id == session.user_id).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account disabled or not found")

    return user, session


def require_admin(
    auth: tuple[User, UserSession] = Depends(get_current_session),
) -> tuple[User, UserSession]:
    user, _ = auth
    if user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required")
    return auth


def require_permission(perm: str):
    def _dep(auth: tuple[User, UserSession] = Depends(get_current_session)) -> tuple[User, UserSession]:
        user, _ = auth
        if user.role == "admin":
            return auth
        perms = user.permissions or {}
        if not perms.get(perm):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=f"Missing permission: {perm}")
        return auth

    return _dep
