from __future__ import annotations

import time
import uuid

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.hub import hub, get_lan_ips
from app.sanitize import sanitize_for_biller
from app.crud import get_full_state
from app.utils import now_iso

router = APIRouter()


def _load_state_for_role(role: str) -> tuple[bool, dict | None]:
    db: Session = SessionLocal()
    try:
        state = get_full_state(db)
        has_state = bool(state.get("products") or state.get("companies") or state.get("sales") or state.get("settings"))
        if not has_state:
            return False, None
        if role == "admin":
            return True, state
        return True, sanitize_for_biller(state)
    finally:
        db.close()


@router.websocket("/ws/sync")
async def ws_sync(websocket: WebSocket, role: str = "biller", name: str = "Terminal") -> None:
    await websocket.accept()
    client_id = uuid.uuid4().hex[:12]
    clean_role = "admin" if role == "admin" else "biller"
    client_ip = websocket.client.host if websocket.client else "unknown"
    hub.clients[client_id] = {
        "ws": websocket,
        "role": clean_role,
        "name": name[:40],
        "ip": client_ip,
        "connected_at": now_iso(),
    }

    try:
        has_state, state_payload = _load_state_for_role(clean_role)

        await websocket.send_json({
            "event": "hello",
            "client_id": client_id,
            "role": clean_role,
            "version": hub.version,
            "has_state": has_state,
            "state": state_payload,
            "lan_ips": get_lan_ips(),
            "terminals": hub.terminal_list(),
        })
        await hub.broadcast_terminals()

        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_json({"event": "pong", "ts": time.time()})
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        hub.clients.pop(client_id, None)
        try:
            await hub.broadcast_terminals()
        except Exception:
            pass
