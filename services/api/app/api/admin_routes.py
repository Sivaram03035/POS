from __future__ import annotations

import uuid
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import desc, or_
from sqlalchemy.orm import Session

from app.auth import (
    ADMIN_PERMISSIONS,
    DEFAULT_BILLER_PERMISSIONS,
    hash_password,
    now_utc_iso,
    record_audit,
    require_admin,
    serialize_counter,
    serialize_user,
)
from app.database import get_db
from app.models import AuditLog, PosCounter, User, UserSession

router = APIRouter(prefix="/api/admin", tags=["admin"])


class CreateUserRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=64)
    employee_id: str = Field(..., min_length=2, max_length=64)
    full_name: str = Field(..., min_length=1, max_length=120)
    password: str = Field(..., min_length=6)
    role: str = Field(default="biller", pattern="^(admin|biller)$")
    assigned_counter_id: str | None = None
    permissions: dict | None = None
    must_change_password: bool = False


class UpdateUserRequest(BaseModel):
    full_name: str | None = None
    role: str | None = Field(default=None, pattern="^(admin|biller)$")
    is_active: bool | None = None
    assigned_counter_id: str | None = None
    permissions: dict | None = None


class AdminResetPasswordRequest(BaseModel):
    new_password: str = Field(..., min_length=6)


class CreateCounterRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    code: str = Field(..., min_length=1, max_length=20)
    location: str | None = ""
    assigned_biller_id: str | None = None


class UpdateCounterRequest(BaseModel):
    name: str | None = None
    code: str | None = None
    location: str | None = None
    is_active: bool | None = None
    assigned_biller_id: str | None = None


@router.get("/users")
def list_users(
    q: str = Query(default=""),
    role: str = Query(default=""),
    active: str = Query(default=""),
    _: tuple[User, UserSession] = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    query = db.query(User)
    if q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(
            or_(User.username.ilike(like), User.employee_id.ilike(like), User.full_name.ilike(like))
        )
    if role in ("admin", "biller"):
        query = query.filter(User.role == role)
    if active == "true":
        query = query.filter(User.is_active == True)
    elif active == "false":
        query = query.filter(User.is_active == False)

    users = query.order_by(User.created_at.asc()).all()
    return {"users": [serialize_user(u) for u in users]}


@router.post("/users")
def create_user(
    payload: CreateUserRequest,
    request: Request,
    auth: tuple[User, UserSession] = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    admin_user, _ = auth
    ip = request.client.host if request.client else None

    if db.query(User).filter(User.username == payload.username.strip()).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username already exists")
    if db.query(User).filter(User.employee_id == payload.employee_id.strip()).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Employee ID already exists")

    now = now_utc_iso()
    perms = payload.permissions
    if perms is None:
        perms = dict(ADMIN_PERMISSIONS) if payload.role == "admin" else dict(DEFAULT_BILLER_PERMISSIONS)

    user = User(
        id=f"usr-{uuid.uuid4().hex[:10]}",
        username=payload.username.strip(),
        employee_id=payload.employee_id.strip(),
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role=payload.role,
        is_active=True,
        assigned_counter_id=payload.assigned_counter_id,
        permissions=perms,
        must_change_password=payload.must_change_password,
        created_at=now,
        updated_at=now,
    )
    db.add(user)
    if payload.assigned_counter_id:
        ctr = db.query(PosCounter).filter(PosCounter.id == payload.assigned_counter_id).first()
        if ctr:
            ctr.assigned_biller_id = user.id
            ctr.updated_at = now

    record_audit(
        db,
        user=admin_user,
        action="user.create",
        target_type="user",
        target_id=user.id,
        details={"username": user.username, "role": user.role},
        ip_address=ip,
    )
    db.commit()
    return {"user": serialize_user(user)}


@router.patch("/users/{user_id}")
def update_user(
    user_id: str,
    payload: UpdateUserRequest,
    request: Request,
    auth: tuple[User, UserSession] = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    admin_user, _ = auth
    ip = request.client.host if request.client else None
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    now = now_utc_iso()
    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.role is not None:
        user.role = payload.role
    if payload.is_active is not None:
        if user.id == admin_user.id and not payload.is_active:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot deactivate your own account")
        user.is_active = payload.is_active
        if not payload.is_active:
            db.query(UserSession).filter(UserSession.user_id == user.id, UserSession.is_active == True).update(
                {"is_active": False, "revoked_at": now}
            )
    if payload.assigned_counter_id is not None:
        user.assigned_counter_id = payload.assigned_counter_id or None
    if payload.permissions is not None:
        user.permissions = payload.permissions
    user.updated_at = now

    record_audit(
        db,
        user=admin_user,
        action="user.update",
        target_type="user",
        target_id=user.id,
        details=payload.model_dump(exclude_none=True),
        ip_address=ip,
    )
    db.commit()
    return {"user": serialize_user(user)}


@router.post("/users/{user_id}/reset-password")
def admin_reset_password(
    user_id: str,
    payload: AdminResetPasswordRequest,
    request: Request,
    auth: tuple[User, UserSession] = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    admin_user, _ = auth
    ip = request.client.host if request.client else None
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    now = now_utc_iso()
    user.password_hash = hash_password(payload.new_password)
    user.must_change_password = True
    user.updated_at = now
    db.query(UserSession).filter(UserSession.user_id == user.id, UserSession.is_active == True).update(
        {"is_active": False, "revoked_at": now}
    )
    record_audit(
        db,
        user=admin_user,
        action="user.password_reset",
        target_type="user",
        target_id=user.id,
        ip_address=ip,
    )
    db.commit()
    return {"ok": True}


@router.get("/counters")
def list_counters(
    _: tuple[User, UserSession] = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    counters = db.query(PosCounter).order_by(PosCounter.code.asc()).all()
    active_sessions = db.query(UserSession).filter(UserSession.is_active == True).all()
    session_counts: dict[str, int] = {}
    for s in active_sessions:
        if s.counter_id:
            session_counts[s.counter_id] = session_counts.get(s.counter_id, 0) + 1

    result = []
    for c in counters:
        data = serialize_counter(c)
        data["active_sessions"] = session_counts.get(c.id, 0)
        result.append(data)
    return {"counters": result}


@router.post("/counters")
def create_counter(
    payload: CreateCounterRequest,
    request: Request,
    auth: tuple[User, UserSession] = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    admin_user, _ = auth
    ip = request.client.host if request.client else None
    if db.query(PosCounter).filter(or_(PosCounter.name == payload.name.strip(), PosCounter.code == payload.code.strip())).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Counter name or code already exists")

    now = now_utc_iso()
    ctr = PosCounter(
        id=f"ctr-{uuid.uuid4().hex[:8]}",
        name=payload.name.strip(),
        code=payload.code.strip(),
        location=(payload.location or "").strip(),
        is_active=True,
        assigned_biller_id=payload.assigned_biller_id or None,
        created_at=now,
        updated_at=now,
    )
    db.add(ctr)
    if ctr.assigned_biller_id:
        biller = db.query(User).filter(User.id == ctr.assigned_biller_id).first()
        if biller:
            biller.assigned_counter_id = ctr.id
            biller.updated_at = now

    record_audit(
        db,
        user=admin_user,
        action="counter.create",
        target_type="counter",
        target_id=ctr.id,
        details={"name": ctr.name, "code": ctr.code},
        ip_address=ip,
    )
    db.commit()
    return {"counter": serialize_counter(ctr)}


@router.patch("/counters/{counter_id}")
def update_counter(
    counter_id: str,
    payload: UpdateCounterRequest,
    request: Request,
    auth: tuple[User, UserSession] = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    admin_user, _ = auth
    ip = request.client.host if request.client else None
    ctr = db.query(PosCounter).filter(PosCounter.id == counter_id).first()
    if not ctr:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Counter not found")

    now = now_utc_iso()
    if payload.name is not None:
        ctr.name = payload.name.strip()
    if payload.code is not None:
        ctr.code = payload.code.strip()
    if payload.location is not None:
        ctr.location = payload.location.strip()
    if payload.is_active is not None:
        ctr.is_active = payload.is_active
    if payload.assigned_biller_id is not None:
        ctr.assigned_biller_id = payload.assigned_biller_id or None
        if ctr.assigned_biller_id:
            biller = db.query(User).filter(User.id == ctr.assigned_biller_id).first()
            if biller:
                biller.assigned_counter_id = ctr.id
                biller.updated_at = now
    ctr.updated_at = now

    record_audit(
        db,
        user=admin_user,
        action="counter.update",
        target_type="counter",
        target_id=ctr.id,
        details=payload.model_dump(exclude_none=True),
        ip_address=ip,
    )
    db.commit()
    return {"counter": serialize_counter(ctr)}


@router.get("/sessions")
def list_sessions(
    active_only: bool = Query(default=False),
    _: tuple[User, UserSession] = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    query = db.query(UserSession)
    if active_only:
        query = query.filter(UserSession.is_active == True)
    sessions = query.order_by(desc(UserSession.created_at)).limit(100).all()
    users_by_id = {u.id: u for u in db.query(User).all()}
    return {
        "sessions": [
            {
                "id": s.id,
                "user_id": s.user_id,
                "username": users_by_id[s.user_id].username if s.user_id in users_by_id else "",
                "full_name": users_by_id[s.user_id].full_name if s.user_id in users_by_id else "",
                "role": s.role,
                "counter_id": s.counter_id,
                "app_type": s.app_type,
                "ip_address": s.ip_address,
                "is_active": s.is_active,
                "expires_at": s.expires_at,
                "created_at": s.created_at,
                "revoked_at": s.revoked_at,
            }
            for s in sessions
        ]
    }


@router.post("/sessions/{session_id}/revoke")
def revoke_session(
    session_id: str,
    request: Request,
    auth: tuple[User, UserSession] = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    admin_user, _ = auth
    ip = request.client.host if request.client else None
    ses = db.query(UserSession).filter(UserSession.id == session_id).first()
    if not ses:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")

    ses.is_active = False
    ses.revoked_at = now_utc_iso()
    record_audit(
        db,
        user=admin_user,
        action="session.revoke",
        target_type="session",
        target_id=ses.id,
        ip_address=ip,
    )
    db.commit()
    return {"ok": True}


@router.get("/audit-logs")
def list_audit_logs(
    limit: int = Query(default=100, ge=1, le=500),
    _: tuple[User, UserSession] = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    logs = db.query(AuditLog).order_by(desc(AuditLog.created_at)).limit(limit).all()
    return {
        "logs": [
            {
                "id": l.id,
                "user_id": l.user_id,
                "username": l.username,
                "role": l.role,
                "action": l.action,
                "target_type": l.target_type,
                "target_id": l.target_id,
                "details": l.details or {},
                "ip_address": l.ip_address,
                "created_at": l.created_at,
            }
            for l in logs
        ]
    }
