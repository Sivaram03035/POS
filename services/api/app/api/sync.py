from __future__ import annotations

import copy
import hmac
import secrets
import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.auth import get_current_session, require_admin
from app.hub import hub
from app.sanitize import sanitize_for_biller
from app.crud import get_full_state
from app.seed import seed_full_state
from app.sync_ops import record_sale, record_return, record_debt_collect, upsert_customer, replace_parked_bills
from app.schemas import SeedPayload, SalePayload, ReturnPayload, DebtCollectPayload, CustomerPayload, ParkedPayload
from app.utils import now_iso
from app import models

router = APIRouter()


def _has_any_state(db: Session) -> bool:
    # cheap check
    return db.get(models.Settings, "store") is not None or db.execute(select(models.Product.id).limit(1)).first() is not None


def _is_empty_snapshot(state: dict | None) -> bool:
    """True when a client is offering a blank catalogue/ledger.

    Admin clients normally push full snapshots after every local change. A
    blank snapshot usually means the UI has not loaded the saved backend state
    yet (for example, right after an upgrade), so it must never wipe a store
    that already has data. Settings and counters alone are not enough to call
    a snapshot non-empty.
    """
    if not isinstance(state, dict):
        return True
    business_keys = (
        "products", "companies", "customers", "suppliers", "categories",
        "sales", "returns", "stockMovements", "purchases", "expenses",
        "expenseCategories", "incomes", "payments", "documents",
        "parkedBills", "paymentTypes",
    )
    return not any(state.get(key) for key in business_keys)


@router.post("/api/sync/seed", dependencies=[Depends(require_admin)])
async def seed_state(payload: SeedPayload, db: Session = Depends(get_db)) -> dict:
    async with hub.lock:
        if _has_any_state(db) and not payload.force:
            state = get_full_state(db)
            return {"ok": True, "seeded": False, "version": hub.version, "state": state}

        seed_full_state(db, payload.state, force=payload.force)
        db.commit()
        hub.version += 1
        hub.updated_at = now_iso()
        state = get_full_state(db)
        admin_data = {"state": state}
        biller_data = {"state": sanitize_for_biller(state)}

    await hub.broadcast("state_sync", admin_data, biller_data, exclude_client_id=payload.clientId)
    return {"ok": True, "seeded": True, "version": hub.version}


@router.post("/api/sync/admin-state", dependencies=[Depends(require_admin)])
async def push_admin_state(payload: SeedPayload, db: Session = Depends(get_db)) -> dict:
    """Admin pushes updated store state (full snapshot).

    Guard against an unhydrated admin client replacing a populated database
    with its empty default snapshot during startup or immediately after an
    upgrade. An explicit force flag is still available for a deliberate reset.
    """
    async with hub.lock:
        if (
            _has_any_state(db)
            and _is_empty_snapshot(payload.state)
            and not payload.force
        ):
            state = get_full_state(db)
            return {
                "ok": True,
                "skipped": True,
                "reason": "empty_snapshot_ignored",
                "version": hub.version,
                "state": state,
            }

        seed_full_state(db, payload.state, force=True)
        db.commit()
        hub.version += 1
        hub.updated_at = now_iso()
        state = get_full_state(db)
        admin_data = {"state": state}
        biller_data = {"state": sanitize_for_biller(state)}

    await hub.broadcast("state_sync", admin_data, biller_data, exclude_client_id=payload.clientId)
    return {"ok": True, "version": hub.version}


@router.post("/api/sync/sales", dependencies=[Depends(get_current_session)])
async def sync_record_sale(payload: SalePayload, db: Session = Depends(get_db)) -> dict:
    """Atomically validate stock, allocate sequential invoice number, record sale, and broadcast."""
    async with hub.lock:
        if not _has_any_state(db):
            raise HTTPException(status_code=409, detail="Store state not initialized yet. Open the Admin terminal first.")

        sale_out, duplicate = record_sale(db, payload.sale)
        db.commit()
        if duplicate:
            # No version bump / no broadcast on idempotent replay
            return {"ok": True, "duplicate": True, "version": hub.version, "sale": sanitize_sale_for_biller(sale_out)}

        hub.version += 1
        hub.updated_at = now_iso()
        state = get_full_state(db)
        admin_data = {"state": state, "sale": sale_out}
        biller_state = sanitize_for_biller(state)
        biller_sale = sanitize_sale_for_biller(sale_out)
        biller_data = {"state": biller_state, "sale": biller_sale}

    await hub.broadcast("state_sync", admin_data, biller_data, exclude_client_id=payload.clientId)
    return {"ok": True, "version": hub.version, "sale": biller_sale}


def sanitize_sale_for_biller(sale: dict) -> dict:
    sale = copy.deepcopy(sale)
    sale["items"] = [{k: v for k, v in (it or {}).items() if k != "cost_price"} for it in sale.get("items", [])]
    return sale


@router.post("/api/sync/returns", dependencies=[Depends(get_current_session)])
async def sync_record_return(payload: ReturnPayload, db: Session = Depends(get_db)) -> dict:
    async with hub.lock:
        if not _has_any_state(db):
            raise HTTPException(status_code=409, detail="Store state not initialized.")

        ret_out = record_return(db, payload.ret, sale_status=payload.saleStatus)
        db.commit()
        hub.version += 1
        hub.updated_at = now_iso()
        state = get_full_state(db)
        admin_data = {"state": state, "ret": ret_out}
        biller_data = {"state": sanitize_for_biller(state), "ret": ret_out}

    await hub.broadcast("state_sync", admin_data, biller_data, exclude_client_id=payload.clientId)
    return {"ok": True, "version": hub.version, "ret": ret_out}


@router.post("/api/sync/debt-collect", dependencies=[Depends(get_current_session)])
async def sync_debt_collect(payload: DebtCollectPayload, db: Session = Depends(get_db)) -> dict:
    async with hub.lock:
        if not _has_any_state(db):
            raise HTTPException(status_code=409, detail="Store state not initialized.")

        record_debt_collect(db, payload.saleId, payload.collection, payload.amountPaid, payload.balanceDue, payload.paymentStatus)
        db.commit()
        hub.version += 1
        hub.updated_at = now_iso()
        state = get_full_state(db)
        admin_data = {"state": state}
        biller_data = {"state": sanitize_for_biller(state)}

    await hub.broadcast("state_sync", admin_data, biller_data, exclude_client_id=payload.clientId)
    return {"ok": True, "version": hub.version}


@router.post("/api/sync/customers", dependencies=[Depends(get_current_session)])
async def sync_customer(payload: CustomerPayload, db: Session = Depends(get_db)) -> dict:
    async with hub.lock:
        if not _has_any_state(db):
            raise HTTPException(status_code=409, detail="Store state not initialized.")

        cust = upsert_customer(db, payload.customer)
        db.commit()
        hub.version += 1
        hub.updated_at = now_iso()
        state = get_full_state(db)
        admin_data = {"state": state}
        biller_data = {"state": sanitize_for_biller(state)}

    await hub.broadcast("state_sync", admin_data, biller_data, exclude_client_id=payload.clientId)
    return {"ok": True, "version": hub.version, "customer": cust}


@router.post("/api/sync/parked", dependencies=[Depends(get_current_session)])
async def sync_parked(payload: ParkedPayload, db: Session = Depends(get_db)) -> dict:
    async with hub.lock:
        if not _has_any_state(db):
            raise HTTPException(status_code=409, detail="Store state not initialized.")

        replace_parked_bills(db, payload.parkedBills)
        db.commit()
        hub.version += 1
        hub.updated_at = now_iso()
        state = get_full_state(db)
        admin_data = {"state": state}
        biller_data = {"state": sanitize_for_biller(state)}

    await hub.broadcast("state_sync", admin_data, biller_data, exclude_client_id=payload.clientId)
    return {"ok": True, "version": hub.version}


_mobile_product_key: str | None = None


@router.post("/api/mobile-product/start", dependencies=[Depends(require_admin)])
def start_mobile_product() -> dict:
    global _mobile_product_key
    _mobile_product_key = secrets.token_urlsafe(12)
    return {"active": True, "key": _mobile_product_key}


@router.post("/api/mobile-product/stop", dependencies=[Depends(require_admin)])
def stop_mobile_product() -> dict:
    global _mobile_product_key
    _mobile_product_key = None
    return {"active": False}


@router.get("/api/mobile-product/status")
def status_mobile_product(key: str = "") -> dict:
    active = bool(_mobile_product_key and key and hmac.compare_digest(key, _mobile_product_key))
    return {"active": active}


@router.get("/api/mobile-product/list")
def list_mobile_products(key: str = "", db: Session = Depends(get_db)) -> dict:
    if not _mobile_product_key or not hmac.compare_digest(key, _mobile_product_key):
        raise HTTPException(status_code=403, detail="Mobile product session is inactive or key is invalid")
    # Scope products to the active store/company so products are not shared
    # across different stores on the same backend.
    settings = db.get(models.Settings, "store")
    active_company_id = settings.active_company_id if settings else None
    query = db.query(models.Product)
    if active_company_id:
        query = query.filter(models.Product.company_id == active_company_id)
    rows = query.order_by(models.Product.created_at.desc()).limit(200).all()
    return {
        "products": [
            {
                "id": p.id,
                "product_id": p.product_id,
                "barcode": p.barcode,
                "name": p.name,
                "name_ta": p.name_ta,
                "category": p.category,
                "brand": p.brand,
                "unit": p.unit,
                "purchase_price": p.purchase_price,
                "selling_price": p.selling_price,
                "mrp": p.mrp,
                "stock": float(p.stock or 0),
                "min_stock": p.min_stock,
                "expiry_date": p.expiry_date,
                "discount_type": p.discount_type,
                "discount_value": p.discount_value,
                "company_id": p.company_id,
            }
            for p in rows
        ]
    }


@router.post("/api/mobile-product/add")
async def add_mobile_product(payload: dict, db: Session = Depends(get_db)) -> dict:
    key = str(payload.get("key") or "")
    if not _mobile_product_key or not hmac.compare_digest(key, _mobile_product_key):
        raise HTTPException(status_code=403, detail="Mobile product session is inactive or key is invalid")

    name = str(payload.get("name") or "").strip()
    if not name:
        raise HTTPException(status_code=400, detail="Product name is required")

    now = now_iso()
    sku = str(payload.get("product_id") or "").strip() or f"SKU-{uuid.uuid4().hex[:6].upper()}"
    prod = models.Product(
        id=f"p-{uuid.uuid4().hex[:10]}",
        product_id=sku,
        barcode=str(payload.get("barcode") or "").strip() or None,
        name=name,
        name_ta=str(payload.get("name_ta") or "").strip(),
        category=str(payload.get("category") or "Uncategorised").strip(),
        brand=str(payload.get("brand") or "").strip(),
        unit=str(payload.get("unit") or "Piece").strip(),
        purchase_price=int(payload.get("purchase_price") or 0),
        selling_price=int(payload.get("selling_price") or 0),
        mrp=int(payload.get("mrp") or payload.get("selling_price") or 0),
        stock=float(payload.get("stock") or 0),
        min_stock=int(payload.get("min_stock") or 5),
        expiry_date=str(payload.get("expiry_date") or "").strip() or None,
        discount_type=str(payload.get("discount_type") or "percent").strip(),
        discount_value=int(payload.get("discount_value") or 0),
        company_id=str(payload.get("company_id") or "").strip() or None,
        created_at=now,
        updated_at=now,
    )
    db.add(prod)
    db.commit()
    db.refresh(prod)

    hub.version += 1
    hub.updated_at = now_iso()
    state = get_full_state(db)
    admin_data = {"state": state}
    biller_data = {"state": sanitize_for_biller(state)}
    await hub.broadcast("state_sync", admin_data, biller_data)

    return {"ok": True, "id": prod.id, "product_id": prod.product_id, "name": prod.name}


@router.put("/api/mobile-product/update/{product_id}")
async def update_mobile_product(product_id: str, payload: dict, db: Session = Depends(get_db)) -> dict:
    key = str(payload.get("key") or "")
    if not _mobile_product_key or not hmac.compare_digest(key, _mobile_product_key):
        raise HTTPException(status_code=403, detail="Mobile product session is inactive or key is invalid")

    prod = db.query(models.Product).filter(models.Product.id == product_id).first()
    if not prod:
        raise HTTPException(status_code=404, detail="Product not found")

    if "name" in payload and str(payload["name"]).strip():
        prod.name = str(payload["name"]).strip()
    if "name_ta" in payload:
        prod.name_ta = str(payload["name_ta"] or "").strip()
    if "product_id" in payload and str(payload["product_id"]).strip():
        prod.product_id = str(payload["product_id"]).strip()
    if "barcode" in payload:
        prod.barcode = str(payload["barcode"] or "").strip() or None
    if "category" in payload:
        prod.category = str(payload["category"] or "Uncategorised").strip()
    if "brand" in payload:
        prod.brand = str(payload["brand"] or "").strip()
    if "unit" in payload:
        prod.unit = str(payload["unit"] or "Piece").strip()
    if "purchase_price" in payload:
        prod.purchase_price = int(payload["purchase_price"] or 0)
    if "selling_price" in payload:
        prod.selling_price = int(payload["selling_price"] or 0)
    if "mrp" in payload:
        prod.mrp = int(payload["mrp"] or prod.selling_price or 0)
    if "discount_type" in payload:
        prod.discount_type = str(payload["discount_type"] or "percent").strip()
    if "discount_value" in payload:
        prod.discount_value = int(payload["discount_value"] or 0)
    if "stock" in payload:
        prod.stock = float(payload["stock"] or 0)
    if "min_stock" in payload:
        prod.min_stock = int(payload["min_stock"] or 5)
    if "expiry_date" in payload:
        prod.expiry_date = str(payload["expiry_date"] or "").strip() or None
    if "company_id" in payload:
        prod.company_id = str(payload["company_id"] or "").strip() or None

    prod.updated_at = now_iso()
    db.commit()

    hub.version += 1
    hub.updated_at = now_iso()
    state = get_full_state(db)
    admin_data = {"state": state}
    biller_data = {"state": sanitize_for_biller(state)}
    await hub.broadcast("state_sync", admin_data, biller_data)

    return {"ok": True, "id": prod.id, "name": prod.name}


@router.delete("/api/mobile-product/delete/{product_id}", dependencies=[Depends(require_admin)])
async def delete_mobile_product(product_id: str, db: Session = Depends(get_db)) -> dict:
    prod = db.query(models.Product).filter(models.Product.id == product_id).first()
    if not prod:
        raise HTTPException(status_code=404, detail="Product not found")

    db.delete(prod)
    db.commit()

    hub.version += 1
    hub.updated_at = now_iso()
    state = get_full_state(db)
    admin_data = {"state": state}
    biller_data = {"state": sanitize_for_biller(state)}
    await hub.broadcast("state_sync", admin_data, biller_data)

    return {"ok": True, "id": product_id}
