from __future__ import annotations

import asyncio
import copy
import json
import os
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import WebSocket


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_lan_ips() -> list[str]:
    """Return reachable local IPv4 addresses (LAN / WiFi) for display in UI."""
    import socket

    ips: list[str] = []
    # Primary outbound interface probe (never sends packets)
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.connect(("8.8.8.8", 80))
        primary = sock.getsockname()[0]
        sock.close()
        if primary and not primary.startswith("127.") and primary not in ips:
            ips.append(primary)
    except OSError:
        pass

    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            addr = info[4][0]
            if (
                addr
                and not addr.startswith("127.")
                and not addr.startswith("169.254.")
                and addr not in ips
            ):
                ips.append(addr)
    except OSError:
        pass
    return ips


class StoreHub:
    """In-memory WebSocket hub. State versioning is authoritative in DB; this tracks connections."""

    def __init__(self) -> None:
        self.lock = asyncio.Lock()
        self.version: int = 0
        self.updated_at: str = now_iso()
        self.clients: dict[str, dict[str, Any]] = {}

    def terminal_list(self) -> list[dict[str, Any]]:
        return [
            {
                "id": cid,
                "role": info["role"],
                "name": info["name"],
                "ip": info["ip"],
                "connected_at": info["connected_at"],
            }
            for cid, info in self.clients.items()
        ]

    async def broadcast(
        self,
        event: str,
        data_admin: dict[str, Any],
        data_biller: dict[str, Any] | None = None,
        exclude_client_id: str | None = None,
    ) -> None:
        biller_payload = data_biller if data_biller is not None else data_admin
        dead: list[str] = []
        for cid, info in list(self.clients.items()):
            if exclude_client_id and cid == exclude_client_id:
                continue
            ws: WebSocket = info["ws"]
            body = data_admin if info["role"] == "admin" else biller_payload
            try:
                await ws.send_json(
                    {
                        "event": event,
                        "version": self.version,
                        "updated_at": self.updated_at,
                        **body,
                    }
                )
            except Exception:
                dead.append(cid)
        for cid in dead:
            self.clients.pop(cid, None)

    async def broadcast_terminals(self) -> None:
        await self.broadcast("terminals_changed", {"terminals": self.terminal_list()})


hub = StoreHub()
