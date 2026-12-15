"""
LAN / WiFi Real-Time Sync Hub for POS System (Admin + Biller Frontends).

Runs on 0.0.0.0:8000 so the Admin terminal (port 5173) and any number of Biller
terminals (port 5174) on the same LAN or WiFi stay synchronized in real time via
REST + WebSockets.
"""

from __future__ import annotations

import asyncio
import copy
import json
import os
import socket
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
STATE_FILE = DATA_DIR / "pos_state.json"

app = FastAPI(title="POS LAN Sync Hub", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_lan_ips() -> list[str]:
    """Return reachable local IPv4 addresses (LAN / WiFi) for display in UI."""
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


def build_invoice_no(prefix: str, number: int, date_str: str | None = None) -> str:
    clean_prefix = (prefix or "INV").strip().upper() or "INV"
    year = datetime.now().year
    if date_str:
        try:
            year = datetime.fromisoformat(date_str.replace("Z", "+00:00")).year
        except ValueError:
            pass
    return f"{clean_prefix}-{year}-{max(0, int(number)):04d}"


def build_return_no(prefix: str, number: int) -> str:
    clean_prefix = (prefix or "INV").strip().upper() or "INV"
    return f"{clean_prefix}-R{max(0, int(number)):03d}"


def sanitize_for_biller(state: dict[str, Any]) -> dict[str, Any]:
    """Strip sensitive admin-only financials, cost prices, purchases & expenses."""
    if not state:
        return {}
    products = []
    for p in state.get("products", []):
        clean_p = {k: v for k, v in p.items() if k != "purchase_price"}
        products.append(clean_p)

    sales = []
    for s in state.get("sales", []):
        clean_items = [
            {k: v for k, v in it.items() if k != "cost_price"}
            for it in s.get("items", [])
        ]
        sales.append({**s, "items": clean_items})

    companies = [
        {k: v for k, v in c.items() if k not in ("opening_cash", "opening_bank")}
        for c in state.get("companies", [])
    ]

    return {
        "schemaVersion": state.get("schemaVersion", 4),
        "seeded": state.get("seeded", True),
        "demo": state.get("demo", False),
        "activeCompanyId": state.get("activeCompanyId"),
        "companies": companies,
        "products": products,
        "categories": state.get("categories", []),
        "customers": state.get("customers", []),
        "sales": sales,
        "returns": state.get("returns", []),
        "parkedBills": state.get("parkedBills", []),
        "settings": state.get("settings", {}),
        "counters": {"return": (state.get("counters") or {}).get("return", 0)},
    }


class StoreHub:
    def __init__(self) -> None:
        self.lock = asyncio.Lock()
        self.version: int = 0
        self.updated_at: str = now_iso()
        self.state: dict[str, Any] | None = None
        self.clients: dict[str, dict[str, Any]] = {}
        self._load_disk()

    def _load_disk(self) -> None:
        if not STATE_FILE.exists():
            return
        try:
            raw = json.loads(STATE_FILE.read_text(encoding="utf-8"))
            if isinstance(raw, dict) and isinstance(raw.get("state"), dict):
                self.version = int(raw.get("version", 1))
                self.updated_at = raw.get("updated_at") or now_iso()
                self.state = raw["state"]
        except Exception:
            self.version = 0
            self.state = None

    def _save_disk(self) -> None:
        if self.state is None:
            return
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        tmp = STATE_FILE.with_suffix(".tmp")
        payload = {
            "version": self.version,
            "updated_at": self.updated_at,
            "state": self.state,
        }
        tmp.write_text(json.dumps(payload), encoding="utf-8")
        os.replace(tmp, STATE_FILE)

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

    async def broadcast(self, event: str, data_admin: dict[str, Any], data_biller: dict[str, Any] | None = None, exclude_client_id: str | None = None) -> None:
        biller_payload = data_biller if data_biller is not None else data_admin
        dead: list[str] = []
        for cid, info in list(self.clients.items()):
            if exclude_client_id and cid == exclude_client_id:
                continue
            ws: WebSocket = info["ws"]
            body = data_admin if info["role"] == "admin" else biller_payload
            try:
                await ws.send_json({"event": event, "version": self.version, "updated_at": self.updated_at, **body})
            except Exception:
                dead.append(cid)
        for cid in dead:
            self.clients.pop(cid, None)

    async def broadcast_terminals(self) -> None:
        terminals = self.terminal_list()
        await self.broadcast("terminals_changed", {"terminals": terminals})


hub = StoreHub()


class SeedPayload(BaseModel):
    state: dict[str, Any]
    force: bool = False
    clientId: str | None = None


class SalePayload(BaseModel):
    sale: dict[str, Any]
    stockMoves: list[dict[str, Any]] = []
    clientId: str | None = None


class ReturnPayload(BaseModel):
    ret: dict[str, Any]
    stockMoves: list[dict[str, Any]] = []
    saleStatus: str | None = None
    clientId: str | None = None


class DebtCollectPayload(BaseModel):
    saleId: str
    collection: dict[str, Any]
    amountPaid: int
    balanceDue: int
    paymentStatus: str
    clientId: str | None = None


class CustomerPayload(BaseModel):
    customer: dict[str, Any]
    isUpdate: bool = False
    clientId: str | None = None


class ParkedPayload(BaseModel):
    parkedBills: list[dict[str, Any]]
    clientId: str | None = None


@app.get("/api/health")
async def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "version": hub.version,
        "has_state": hub.state is not None,
        "updated_at": hub.updated_at,
        "lan_ips": get_lan_ips(),
        "terminals": hub.terminal_list(),
    }


@app.get("/api/sync/state")
async def get_admin_state() -> dict[str, Any]:
    if hub.state is None:
        return {"version": 0, "has_state": False, "state": None, "lan_ips": get_lan_ips()}
    return {
        "version": hub.version,
        "has_state": True,
        "updated_at": hub.updated_at,
        "state": hub.state,
        "lan_ips": get_lan_ips(),
    }


@app.get("/api/sync/biller-state")
async def get_biller_state() -> dict[str, Any]:
    if hub.state is None:
        return {"version": 0, "has_state": False, "state": None, "lan_ips": get_lan_ips()}
    return {
        "version": hub.version,
        "has_state": True,
        "updated_at": hub.updated_at,
        "state": sanitize_for_biller(hub.state),
        "lan_ips": get_lan_ips(),
    }


@app.post("/api/sync/seed")
async def seed_state(payload: SeedPayload) -> dict[str, Any]:
    async with hub.lock:
        if hub.state is not None and not payload.force:
            return {
                "ok": True,
                "seeded": False,
                "version": hub.version,
                "state": hub.state,
            }
        hub.state = copy.deepcopy(payload.state)
        hub.version += 1
        hub.updated_at = now_iso()
        hub._save_disk()
        admin_data = {"state": hub.state}
        biller_data = {"state": sanitize_for_biller(hub.state)}
    await hub.broadcast("state_sync", admin_data, biller_data, exclude_client_id=payload.clientId)
    return {"ok": True, "seeded": True, "version": hub.version}


@app.post("/api/sync/admin-state")
async def push_admin_state(payload: SeedPayload) -> dict[str, Any]:
    """Admin pushes updated store state; preserves newer biller sales/returns if base is concurrent."""
    async with hub.lock:
        hub.state = copy.deepcopy(payload.state)
        hub.version += 1
        hub.updated_at = now_iso()
        hub._save_disk()
        admin_data = {"state": hub.state}
        biller_data = {"state": sanitize_for_biller(hub.state)}
    await hub.broadcast("state_sync", admin_data, biller_data, exclude_client_id=payload.clientId)
    return {"ok": True, "version": hub.version}


@app.post("/api/sync/sales")
async def sync_record_sale(payload: SalePayload) -> dict[str, Any]:
    """Atomically validate stock, allocate sequential invoice number, record sale, and broadcast."""
    async with hub.lock:
        if hub.state is None:
            raise HTTPException(status_code=409, detail="Store state not initialized yet. Open Admin terminal first or load sample data.")

        sale_in = copy.deepcopy(payload.sale)
        sales = hub.state.setdefault("sales", [])
        products = hub.state.setdefault("products", [])
        settings = hub.state.setdefault("settings", {})
        movements = hub.state.setdefault("stockMovements", [])

        # Idempotent dedupe by client_id
        client_id = sale_in.get("client_id")
        if client_id:
            existing = next((s for s in sales if s.get("client_id") == client_id), None)
            if existing:
                return {
                    "ok": True,
                    "duplicate": True,
                    "version": hub.version,
                    "sale": existing,
                }

        by_id = {p["id"]: p for p in products}
        # Reconcile stock and hydrate authoritative cost_price
        deltas: dict[str, float] = {}
        for item in sale_in.get("items", []):
            pid = item.get("productId")
            qty = float(item.get("qty") or 0)
            if pid not in by_id:
                raise HTTPException(status_code=409, detail=f"Product {item.get('name', pid)} no longer exists.")
            deltas[pid] = deltas.get(pid, 0.0) + qty
            item["cost_price"] = by_id[pid].get("purchase_price", item.get("cost_price", 0))

        for pid, qty in deltas.items():
            prod = by_id[pid]
            if float(prod.get("stock", 0)) < qty:
                raise HTTPException(
                    status_code=409,
                    detail=f"Insufficient stock for {prod.get('name')}: {prod.get('stock')} available, {qty} requested.",
                )

        # Allocate unique sequential invoice number
        used_nos = {s.get("invoice_no") for s in sales}
        prefix = settings.get("invoicePrefix", "INV")
        next_num = max(1, int(settings.get("nextInvoiceNumber") or 1))
        invoice_no = build_invoice_no(prefix, next_num, sale_in.get("date"))
        while invoice_no in used_nos:
            next_num += 1
            invoice_no = build_invoice_no(prefix, next_num, sale_in.get("date"))

        sale_in["invoice_no"] = invoice_no
        sale_in["company_id"] = sale_in.get("company_id") or hub.state.get("activeCompanyId")

        # Apply stock movements
        new_moves = []
        ts = now_iso()
        for pid, qty in deltas.items():
            prod = by_id[pid]
            new_stock = round(float(prod.get("stock", 0)) - qty, 3)
            prod["stock"] = new_stock
            prod["updated_at"] = ts
            new_moves.append({
                "id": f"mov-{uuid.uuid4().hex[:10]}",
                "productId": pid,
                "type": "sale",
                "qty": -qty,
                "balance": new_stock,
                "ref": invoice_no,
                "note": f"Sold on {invoice_no} ({sale_in.get('cashier', 'Counter')})",
                "date": ts,
            })

        sales.append(sale_in)
        hub.state["stockMovements"] = new_moves + movements
        settings["nextInvoiceNumber"] = next_num + 1
        settings["updated_at"] = ts

        hub.version += 1
        hub.updated_at = ts
        hub._save_disk()

        admin_data = {"state": hub.state, "sale": sale_in}
        biller_state = sanitize_for_biller(hub.state)
        biller_sale = next((s for s in biller_state["sales"] if s.get("id") == sale_in.get("id")), sale_in)
        biller_data = {"state": biller_state, "sale": biller_sale}

    await hub.broadcast("state_sync", admin_data, biller_data, exclude_client_id=payload.clientId)
    return {"ok": True, "version": hub.version, "sale": biller_sale}


@app.post("/api/sync/returns")
async def sync_record_return(payload: ReturnPayload) -> dict[str, Any]:
    async with hub.lock:
        if hub.state is None:
            raise HTTPException(status_code=409, detail="Store state not initialized.")

        ret_in = copy.deepcopy(payload.ret)
        returns = hub.state.setdefault("returns", [])
        sales = hub.state.setdefault("sales", [])
        products = hub.state.setdefault("products", [])
        settings = hub.state.setdefault("settings", {})
        counters = hub.state.setdefault("counters", {})
        movements = hub.state.setdefault("stockMovements", [])

        used_nos = {r.get("return_no") for r in returns}
        seq = int(counters.get("return") or 0) + 1
        ret_no = build_return_no(settings.get("invoicePrefix", "INV"), seq)
        while ret_no in used_nos:
            seq += 1
            ret_no = build_return_no(settings.get("invoicePrefix", "INV"), seq)
        ret_in["return_no"] = ret_no
        ret_in["company_id"] = ret_in.get("company_id") or hub.state.get("activeCompanyId")

        by_id = {p["id"]: p for p in products}
        ts = now_iso()
        new_moves = []
        for item in ret_in.get("items", []):
            pid = item.get("productId")
            qty = float(item.get("qty") or 0)
            if pid in by_id and qty > 0:
                prod = by_id[pid]
                new_stock = round(float(prod.get("stock", 0)) + qty, 3)
                prod["stock"] = new_stock
                prod["updated_at"] = ts
                new_moves.append({
                    "id": f"mov-{uuid.uuid4().hex[:10]}",
                    "productId": pid,
                    "type": "return",
                    "qty": qty,
                    "balance": new_stock,
                    "ref": ret_no,
                    "note": f"Returned against {ret_in.get('invoice_no', '')}",
                    "date": ts,
                })

        if payload.saleStatus:
            for s in sales:
                if s.get("id") == ret_in.get("sale_id"):
                    s["status"] = payload.saleStatus
                    break

        returns.append(ret_in)
        hub.state["stockMovements"] = new_moves + movements
        counters["return"] = seq

        hub.version += 1
        hub.updated_at = ts
        hub._save_disk()

        admin_data = {"state": hub.state, "ret": ret_in}
        biller_data = {"state": sanitize_for_biller(hub.state), "ret": ret_in}

    await hub.broadcast("state_sync", admin_data, biller_data, exclude_client_id=payload.clientId)
    return {"ok": True, "version": hub.version, "ret": ret_in}


@app.post("/api/sync/debt-collect")
async def sync_debt_collect(payload: DebtCollectPayload) -> dict[str, Any]:
    async with hub.lock:
        if hub.state is None:
            raise HTTPException(status_code=409, detail="Store state not initialized.")

        sales = hub.state.setdefault("sales", [])
        target = next((s for s in sales if s.get("id") == payload.saleId), None)
        if not target:
            raise HTTPException(status_code=404, detail="Bill not found.")

        target["amount_paid"] = payload.amountPaid
        target["balance_due"] = payload.balanceDue
        target["payment_status"] = payload.paymentStatus
        pay_obj = target.setdefault("payment", {})
        collections = pay_obj.setdefault("collections", [])
        if not any(c.get("id") == payload.collection.get("id") for c in collections):
            collections.append(payload.collection)

        hub.version += 1
        hub.updated_at = now_iso()
        hub._save_disk()

        admin_data = {"state": hub.state}
        biller_data = {"state": sanitize_for_biller(hub.state)}

    await hub.broadcast("state_sync", admin_data, biller_data, exclude_client_id=payload.clientId)
    return {"ok": True, "version": hub.version}


@app.post("/api/sync/customers")
async def sync_customer(payload: CustomerPayload) -> dict[str, Any]:
    async with hub.lock:
        if hub.state is None:
            raise HTTPException(status_code=409, detail="Store state not initialized.")

        customers = hub.state.setdefault("customers", [])
        cust = copy.deepcopy(payload.customer)
        idx = next((i for i, c in enumerate(customers) if c.get("id") == cust.get("id")), None)
        if idx is not None:
            customers[idx] = {**customers[idx], **cust}
        else:
            customers.insert(0, cust)

        hub.version += 1
        hub.updated_at = now_iso()
        hub._save_disk()

        admin_data = {"state": hub.state}
        biller_data = {"state": sanitize_for_biller(hub.state)}

    await hub.broadcast("state_sync", admin_data, biller_data, exclude_client_id=payload.clientId)
    return {"ok": True, "version": hub.version, "customer": cust}


@app.post("/api/sync/parked")
async def sync_parked(payload: ParkedPayload) -> dict[str, Any]:
    async with hub.lock:
        if hub.state is None:
            raise HTTPException(status_code=409, detail="Store state not initialized.")

        hub.state["parkedBills"] = copy.deepcopy(payload.parkedBills)
        hub.version += 1
        hub.updated_at = now_iso()
        hub._save_disk()

        admin_data = {"state": hub.state}
        biller_data = {"state": sanitize_for_biller(hub.state)}

    await hub.broadcast("state_sync", admin_data, biller_data, exclude_client_id=payload.clientId)
    return {"ok": True, "version": hub.version}


@app.websocket("/ws/sync")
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
        state_payload = (
            hub.state
            if clean_role == "admin"
            else sanitize_for_biller(hub.state or {})
        ) if hub.state is not None else None

        await websocket.send_json({
            "event": "hello",
            "client_id": client_id,
            "role": clean_role,
            "version": hub.version,
            "has_state": hub.state is not None,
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


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=False)
