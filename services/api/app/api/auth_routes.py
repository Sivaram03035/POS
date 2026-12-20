from __future__ import annotations

import hmac
import os
import uuid
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.auth import (
    ADMIN_PERMISSIONS,
    ensure_default_seed,
    generate_token,
    get_current_session,
    hash_password,
    hash_token,
    now_utc_iso,
    record_audit,
    require_admin,
    serialize_counter,
    serialize_user,
    session_expiry_iso,
    verify_password,
)
from app.database import get_db
from app.models import PosCounter, User, UserSession

router = APIRouter(prefix="/api/auth", tags=["auth"])


class LoginRequest(BaseModel):
    identifier: str = Field(..., min_length=1, description="Username or Employee ID")
    password: str = Field(..., min_length=1)
    app_type: str = Field(default="admin", pattern="^(admin|biller)$")


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=6)


class ResetPasswordRequest(BaseModel):
    identifier: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=6)


class AdminSetupRequest(BaseModel):
    setup_key: str = Field(..., min_length=1)
    username: str = Field(..., min_length=2, max_length=64)
    employee_id: str = Field(..., min_length=2, max_length=64)
    full_name: str = Field(..., min_length=1, max_length=120)
    password: str = Field(..., min_length=6)


@router.get("/setup-status")
def setup_status(db: Session = Depends(get_db)) -> dict:
    try:
        has_admin = db.query(User).filter(User.role == "admin").first() is not None
    except Exception:  # noqa: BLE001 - DB may be down; report needs setup safely
        has_admin = False
    return {"needs_admin_setup": not has_admin}


@router.post("/setup-admin")
def setup_first_admin(payload: AdminSetupRequest, request: Request, db: Session = Depends(get_db)) -> dict:
    if db.query(User).filter(User.role == "admin").first() is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Admin account already exists")

    expected_key = os.getenv("ADMIN_SETUP_KEY")
    production_mode = os.getenv("POS_DISABLE_DEFAULT_SEED") == "1"
    if not expected_key and production_mode:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Admin setup key is not configured")
    expected_key = expected_key or "POS-SETUP-2026"
    if not hmac.compare_digest(payload.setup_key.strip(), expected_key):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid setup key")

    now = now_utc_iso()
    ip = request.client.host if request.client else None
    ua = request.headers.get("user-agent", "")[:250]

    admin = User(
        id=f"usr-{uuid.uuid4().hex[:10]}",
        username=payload.username.strip(),
        employee_id=payload.employee_id.strip(),
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role="admin",
        is_active=True,
        assigned_counter_id=None,
        permissions=dict(ADMIN_PERMISSIONS),
        must_change_password=False,
        last_login_at=now,
        created_at=now,
        updated_at=now,
    )
    db.add(admin)
    db.flush()

    raw_token = generate_token()
    expires_at = session_expiry_iso()
    session = UserSession(
        id=f"ses-{uuid.uuid4().hex[:12]}",
        user_id=admin.id,
        token_hash=hash_token(raw_token),
        role="admin",
        counter_id=None,
        app_type="admin",
        ip_address=ip,
        user_agent=ua,
        is_active=True,
        expires_at=expires_at,
        created_at=now,
    )
    db.add(session)
    record_audit(
        db,
        user=admin,
        action="auth.admin_setup",
        target_type="user",
        target_id=admin.id,
        ip_address=ip,
    )
    db.commit()

    return {
        "token": raw_token,
        "expires_at": expires_at,
        "session_id": session.id,
        "user": serialize_user(admin),
        "counter": None,
    }


@router.post("/login")
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)) -> dict:
    ensure_default_seed(db)
    ident = payload.identifier.strip()
    ip = request.client.host if request.client else None
    ua = request.headers.get("user-agent", "")[:250]

    try:
        user = (
            db.query(User)
            .filter(or_(User.username == ident, User.employee_id == ident))
            .first()
        )
    except Exception:  # noqa: BLE001 - DB may be down; avoid leaking a 500
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database unavailable. Please try again shortly.",
        )
    if not user or not verify_password(payload.password, user.password_hash):
        record_audit(
            db,
            action="auth.login_failed",
            details={"identifier": ident, "app_type": payload.app_type},
            ip_address=ip,
        )
        db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username/employee ID or password")

    if not user.is_active:
        record_audit(
            db,
            user=user,
            action="auth.login_blocked_disabled",
            details={"app_type": payload.app_type},
            ip_address=ip,
        )
        db.commit()
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is deactivated. Contact Admin.")

    if payload.app_type == "admin" and user.role != "admin":
        record_audit(
            db,
            user=user,
            action="auth.login_denied_role",
            details={"app_type": payload.app_type},
            ip_address=ip,
        )
        db.commit()
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin role required for Admin portal")

    counter = None
    if user.assigned_counter_id:
        counter = db.query(PosCounter).filter(PosCounter.id == user.assigned_counter_id).first()
        if user.role == "biller" and counter and not counter.is_active:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Assigned counter is deactivated")

    raw_token = generate_token()
    now = now_utc_iso()
    expires_at = session_expiry_iso()
    session = UserSession(
        id=f"ses-{uuid.uuid4().hex[:12]}",
        user_id=user.id,
        token_hash=hash_token(raw_token),
        role=user.role,
        counter_id=user.assigned_counter_id,
        app_type=payload.app_type,
        ip_address=ip,
        user_agent=ua,
        is_active=True,
        expires_at=expires_at,
        created_at=now,
    )
    user.last_login_at = now
    db.add(session)
    record_audit(
        db,
        user=user,
        action="auth.login",
        target_type="session",
        target_id=session.id,
        details={"app_type": payload.app_type, "counter_id": user.assigned_counter_id},
        ip_address=ip,
    )
    db.commit()

    return {
        "token": raw_token,
        "expires_at": expires_at,
        "session_id": session.id,
        "user": serialize_user(user),
        "counter": serialize_counter(counter) if counter else None,
    }


@router.post("/logout")
def logout(
    request: Request,
    auth: tuple[User, UserSession] = Depends(get_current_session),
    db: Session = Depends(get_db),
) -> dict:
    user, session = auth
    ip = request.client.host if request.client else None
    session.is_active = False
    session.revoked_at = now_utc_iso()
    record_audit(
        db,
        user=user,
        action="auth.logout",
        target_type="session",
        target_id=session.id,
        ip_address=ip,
    )
    db.commit()
    return {"ok": True}


@router.get("/me")
def me(
    auth: tuple[User, UserSession] = Depends(get_current_session),
    db: Session = Depends(get_db),
) -> dict:
    user, session = auth
    counter = None
    if user.assigned_counter_id:
        counter = db.query(PosCounter).filter(PosCounter.id == user.assigned_counter_id).first()
    return {
        "user": serialize_user(user),
        "session": {
            "id": session.id,
            "expires_at": session.expires_at,
            "app_type": session.app_type,
            "counter_id": session.counter_id,
        },
        "counter": serialize_counter(counter) if counter else None,
    }


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    auth: tuple[User, UserSession] = Depends(get_current_session),
    db: Session = Depends(get_db),
) -> dict:
    user, _ = auth
    ip = request.client.host if request.client else None
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect")

    user.password_hash = hash_password(payload.new_password)
    user.must_change_password = False
    user.updated_at = now_utc_iso()
    record_audit(
        db,
        user=user,
        action="auth.password_change",
        target_type="user",
        target_id=user.id,
        ip_address=ip,
    )
    db.commit()
    return {"ok": True}


@router.post("/reset-password")
def reset_password_admin(
    payload: ResetPasswordRequest,
    request: Request,
    auth: tuple[User, UserSession] = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    admin_user, _ = auth
    ip = request.client.host if request.client else None
    ident = payload.identifier.strip()
    target = (
        db.query(User)
        .filter(or_(User.username == ident, User.employee_id == ident))
        .first()
    )
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    now = now_utc_iso()
    target.password_hash = hash_password(payload.new_password)
    target.must_change_password = True
    target.updated_at = now

    # Revoke active sessions for target user
    db.query(UserSession).filter(UserSession.user_id == target.id, UserSession.is_active == True).update(
        {"is_active": False, "revoked_at": now}
    )
    record_audit(
        db,
        user=admin_user,
        action="auth.password_reset",
        target_type="user",
        target_id=target.id,
        details={"target_username": target.username},
        ip_address=ip,
    )
    db.commit()
    return {"ok": True}
