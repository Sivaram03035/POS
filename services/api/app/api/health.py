from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.auth import get_current_session, require_admin
from app.hub import hub, get_lan_ips
from app.sanitize import sanitize_for_biller
from app.crud import get_full_state

router = APIRouter()


@router.get("/health")
@router.get("/api/health")
def health(db: Session = Depends(get_db)) -> dict:
    # has_state = any company/product/settings exists
    state = None
    try:
        state = get_full_state(db)
        has_state = bool(state.get("products") or state.get("companies") or state.get("sales"))
    except Exception:
        has_state = False
    return {
        "status": "ok",
        "version": hub.version,
        "has_state": has_state,
        "updated_at": hub.updated_at,
        "lan_ips": get_lan_ips(),
        "terminals": hub.terminal_list(),
    }


@router.get("/api/sync/state", dependencies=[Depends(require_admin)])
def get_admin_state(db: Session = Depends(get_db)) -> dict:
    state = get_full_state(db)
    has_state = bool(state.get("products") or state.get("companies") or state.get("sales") or state.get("settings"))
    if not has_state:
        return {"version": hub.version, "has_state": False, "state": None, "lan_ips": get_lan_ips()}
    return {
        "version": hub.version,
        "has_state": True,
        "updated_at": hub.updated_at,
        "state": state,
        "lan_ips": get_lan_ips(),
    }


@router.get("/api/sync/biller-state", dependencies=[Depends(get_current_session)])
def get_biller_state(db: Session = Depends(get_db)) -> dict:
    state = get_full_state(db)
    has_state = bool(state.get("products") or state.get("companies") or state.get("sales") or state.get("settings"))
    if not has_state:
        return {"version": hub.version, "has_state": False, "state": None, "lan_ips": get_lan_ips()}
    return {
        "version": hub.version,
        "has_state": True,
        "updated_at": hub.updated_at,
        "state": sanitize_for_biller(state),
        "lan_ips": get_lan_ips(),
    }
