from __future__ import annotations

import copy
import uuid
from typing import Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import models
from app.utils import build_invoice_no, build_return_no, now_iso


def _as_float(v: Any, default: float = 0.0) -> float:
    try:
        if v is None or v == "":
            return default
        return float(v)
    except Exception:
        return default


def _as_int(v: Any, default: int = 0) -> int:
    try:
        if v is None or v == "":
            return default
        return int(round(float(v)))
    except Exception:
        return default


def record_sale(db: Session, sale_in: dict[str, Any]) -> tuple[dict[str, Any], bool]:
    """Validate stock, allocate invoice number, record sale + stock movements.

    Returns (sale_out_dict, duplicate).
    """
    sale_in = copy.deepcopy(sale_in)

    # Idempotency by client_id
    client_id = sale_in.get("client_id")
    if client_id:
        existing = db.scalar(select(models.Sale).where(models.Sale.client_id == client_id))
        if existing:
            return _sale_to_dict(db, existing), True

    # Load settings / counters-like next invoice
    settings = db.get(models.Settings, "store")
    if not settings:
        settings = models.Settings(id="store", invoice_prefix="INV", next_invoice_number=1)
        db.add(settings)
        db.flush()

    # Validate products and stock
    items_in = sale_in.get("items") or []
    if not items_in:
        raise HTTPException(status_code=400, detail="Sale has no items")

    # Aggregate requested qty per product
    deltas: dict[str, float] = {}
    for it in items_in:
        pid = it.get("productId") or it.get("product_id")
        qty = _as_float(it.get("qty"), 0)
        if not pid:
            raise HTTPException(status_code=400, detail="Sale item missing productId")
        if qty <= 0:
            raise HTTPException(status_code=400, detail="Sale item quantity must be > 0")
        deltas[pid] = deltas.get(pid, 0.0) + qty

    # Lock rows by loading products
    products: dict[str, models.Product] = {}
    for pid in deltas:
        p = db.get(models.Product, pid)
        if not p:
            # Try lookup by product_id field as fallback? No, frontend uses id.
            raise HTTPException(status_code=409, detail=f"Product {pid} no longer exists.")
        products[pid] = p

    for pid, qty in deltas.items():
        p = products[pid]
        if float(p.stock or 0) < qty:
            raise HTTPException(
                status_code=409,
                detail=f"Insufficient stock for {p.name}: {float(p.stock or 0)} available, {qty} requested.",
            )

    # Allocate invoice number
    prefix = settings.invoice_prefix or "INV"
    next_num = max(1, int(settings.next_invoice_number or 1))
    # ensure uniqueness against DB
    existing_nos = {row[0] for row in db.execute(select(models.Sale.invoice_no)).all()}
    invoice_no = build_invoice_no(prefix, next_num, sale_in.get("date"))
    while invoice_no in existing_nos:
        next_num += 1
        invoice_no = build_invoice_no(prefix, next_num, sale_in.get("date"))

    ts = now_iso()
    sale_in["invoice_no"] = invoice_no
    # company_id fallback
    if not sale_in.get("company_id"):
        # pick primary company
        primary = db.scalar(select(models.Company).where(models.Company.primary == True))  # noqa: E712
        if primary:
            sale_in["company_id"] = primary.id

    sale = models.Sale(
        id=str(sale_in.get("id") or f"sale-{uuid.uuid4().hex[:12]}"),
        client_id=client_id,
        invoice_no=invoice_no,
        date=sale_in.get("date") or ts,
        document_language=sale_in.get("document_language") or "en",
        customer_id=sale_in.get("customer_id"),
        customer_name=sale_in.get("customer_name"),
        cashier=sale_in.get("cashier"),
        company_id=sale_in.get("company_id"),
        subtotal=_as_int(sale_in.get("subtotal")),
        gross_total=_as_int(sale_in.get("gross_total")),
        item_discount=_as_int(sale_in.get("item_discount")),
        bill_discount=_as_int(sale_in.get("bill_discount")),
        bill_discount_mode=sale_in.get("bill_discount_mode") or "pct",
        bill_discount_value=_as_int(sale_in.get("bill_discount_value")),
        bill_discount_pct=_as_float(sale_in.get("bill_discount_pct")),
        round_off=_as_int(sale_in.get("round_off")),
        total=_as_int(sale_in.get("total")),
        amount_paid=_as_int(sale_in.get("amount_paid")),
        balance_due=_as_int(sale_in.get("balance_due")),
        payment_status=sale_in.get("payment_status") or "paid",
        due_date=sale_in.get("due_date") or "",
        status=sale_in.get("status") or "completed",
        payment=sale_in.get("payment") or {},
        created_at=sale_in.get("created_at") or ts,
    )
    db.add(sale)

    # Items + stock moves
    for it in items_in:
        pid = it.get("productId") or it.get("product_id")
        p = products[pid]
        qty = _as_float(it.get("qty"), 0)
        db.add(models.SaleItem(
            id=str(it.get("id") or f"{sale.id}-{pid}-{uuid.uuid4().hex[:6]}"),
            sale_id=sale.id,
            product_id=pid,
            sku=it.get("sku") or p.product_id,
            barcode=it.get("barcode") or p.barcode,
            name=it.get("name") or p.name,
            name_ta=it.get("name_ta") or p.name_ta or "",
            unit=it.get("unit") or p.unit,
            qty=qty,
            price=_as_int(it.get("price")),
            mrp=_as_int(it.get("mrp")),
            cost_price=_as_int(it.get("cost_price") if it.get("cost_price") is not None else p.purchase_price),
            discount_mode=it.get("discount_mode") or "pct",
            discount_value=_as_int(it.get("discount_value")),
            discount_pct=_as_float(it.get("discount_pct")),
            discount_amount=_as_int(it.get("discount_amount")),
            line_total=_as_int(it.get("line_total")),
        ))
        # Apply stock
        new_stock = round(float(p.stock or 0) - qty, 3)
        p.stock = new_stock
        p.updated_at = ts
        db.add(models.StockMovement(
            id=f"mov-{uuid.uuid4().hex[:10]}",
            product_id=pid,
            type="sale",
            qty=-qty,
            balance=new_stock,
            ref=invoice_no,
            note=f"Sold on {invoice_no} ({sale.cashier or 'Counter'})",
            date=ts,
        ))

    settings.next_invoice_number = next_num + 1
    settings.updated_at = ts

    db.flush()
    # refresh to load items relationship
    db.refresh(sale)
    return _sale_to_dict(db, sale), False


def record_return(db: Session, ret_in: dict[str, Any], sale_status: str | None = None) -> dict[str, Any]:
    ret_in = copy.deepcopy(ret_in)
    settings = db.get(models.Settings, "store")
    if not settings:
        settings = models.Settings(id="store", invoice_prefix="INV", next_invoice_number=1)
        db.add(settings)
        db.flush()
    counters = db.get(models.Counters, "counters")
    if not counters:
        counters = models.Counters(id="counters")
        db.add(counters)
        db.flush()

    # Allocate return number
    existing_nos = {row[0] for row in db.execute(select(models.Return.return_no)).all()}
    seq = int(counters.return_seq or 0) + 1
    ret_no = build_return_no(settings.invoice_prefix or "INV", seq)
    while ret_no in existing_nos:
        seq += 1
        ret_no = build_return_no(settings.invoice_prefix or "INV", seq)

    ts = now_iso()
    ret = models.Return(
        id=str(ret_in.get("id") or f"ret-{uuid.uuid4().hex[:10]}"),
        return_no=ret_no,
        sale_id=ret_in.get("sale_id"),
        invoice_no=ret_in.get("invoice_no"),
        customer_id=ret_in.get("customer_id"),
        date=ret_in.get("date") or ts,
        items=ret_in.get("items") or [],
        refund=_as_int(ret_in.get("refund")),
        refund_method=ret_in.get("refund_method") or "cash",
        reason=ret_in.get("reason") or "",
        status=ret_in.get("status") or "partial",
        company_id=ret_in.get("company_id"),
        created_at=ret_in.get("created_at") or ts,
    )
    db.add(ret)

    # Restore stock
    for it in ret.items or []:
        pid = it.get("productId") or it.get("product_id")
        qty = _as_float(it.get("qty"), 0)
        if not pid or qty <= 0:
            continue
        p = db.get(models.Product, pid)
        if not p:
            continue
        new_stock = round(float(p.stock or 0) + qty, 3)
        p.stock = new_stock
        p.updated_at = ts
        db.add(models.StockMovement(
            id=f"mov-{uuid.uuid4().hex[:10]}",
            product_id=pid,
            type="return",
            qty=qty,
            balance=new_stock,
            ref=ret_no,
            note=f"Returned against {ret.invoice_no or ''}",
            date=ts,
        ))

    # Update sale status
    if sale_status and ret.sale_id:
        sale = db.get(models.Sale, ret.sale_id)
        if sale:
            sale.status = sale_status

    counters.return_seq = seq
    db.flush()
    return _return_to_dict(ret)


def record_debt_collect(
    db: Session,
    sale_id: str,
    collection: dict[str, Any],
    amount_paid: int,
    balance_due: int,
    payment_status: str,
) -> dict[str, Any]:
    sale = db.get(models.Sale, sale_id)
    if not sale:
        raise HTTPException(status_code=404, detail="Bill not found.")
    sale.amount_paid = int(amount_paid)
    sale.balance_due = int(balance_due)
    sale.payment_status = payment_status
    pay_obj = dict(sale.payment or {})
    collections = list(pay_obj.get("collections") or [])
    if not any(c.get("id") == collection.get("id") for c in collections):
        collections.append(collection)
    pay_obj["collections"] = collections
    sale.payment = pay_obj
    db.flush()
    return _sale_to_dict(db, sale)


def upsert_customer(db: Session, customer: dict[str, Any]) -> dict[str, Any]:
    cust = copy.deepcopy(customer)
    cid = str(cust.get("id"))
    existing = db.get(models.Customer, cid) if cid else None
    if existing:
        for field in ["code", "name", "name_ta", "phone", "area", "preferred_language", "email", "address", "company_id", "opening_balance", "updated_at"]:
            if field in cust:
                setattr(existing, field, cust[field] if field != "opening_balance" else _as_int(cust[field]))
        if not cust.get("updated_at"):
            existing.updated_at = now_iso()
        db.flush()
        return _customer_to_dict(existing)
    else:
        row = models.Customer(
            id=cid or f"c-{uuid.uuid4().hex[:8]}",
            code=cust.get("code"),
            name=cust.get("name") or "Customer",
            name_ta=cust.get("name_ta") or "",
            phone=cust.get("phone") or "",
            area=cust.get("area") or "",
            preferred_language=cust.get("preferred_language") or "en",
            email=cust.get("email") or "",
            address=cust.get("address") or "",
            company_id=cust.get("company_id"),
            opening_balance=_as_int(cust.get("opening_balance")),
            created_at=cust.get("created_at") or now_iso(),
            updated_at=cust.get("updated_at") or now_iso(),
        )
        db.add(row)
        db.flush()
        return _customer_to_dict(row)


def replace_parked_bills(db: Session, parked_bills: list[dict[str, Any]]) -> None:
    db.execute(delete(models.ParkedBill))
    for p in parked_bills or []:
        db.add(models.ParkedBill(
            id=str(p.get("id") or f"park-{uuid.uuid4().hex[:8]}"),
            name=p.get("name"),
            items=p.get("items") or [],
            customer_id=p.get("customer_id"),
            note=p.get("note") or "",
            bill_discount=p.get("bill_discount"),
            created_at=p.get("created_at") or now_iso(),
            updated_at=p.get("updated_at") or now_iso(),
        ))
    db.flush()


# ---------- dict converters (local, to avoid circular imports) ----------

def _sale_to_dict(db: Session, s: models.Sale) -> dict[str, Any]:
    # Ensure items loaded
    items = list(s.items) if s.items is not None else []
    return {
        "id": s.id,
        "client_id": s.client_id,
        "invoice_no": s.invoice_no,
        "date": s.date,
        "document_language": s.document_language or "en",
        "customer_id": s.customer_id,
        "customer_name": s.customer_name,
        "cashier": s.cashier,
        "company_id": s.company_id,
        "subtotal": s.subtotal or 0,
        "gross_total": s.gross_total or 0,
        "item_discount": s.item_discount or 0,
        "bill_discount": s.bill_discount or 0,
        "bill_discount_mode": s.bill_discount_mode or "pct",
        "bill_discount_value": s.bill_discount_value or 0,
        "bill_discount_pct": float(s.bill_discount_pct or 0),
        "round_off": s.round_off or 0,
        "total": s.total or 0,
        "amount_paid": s.amount_paid or 0,
        "balance_due": s.balance_due or 0,
        "payment_status": s.payment_status or "paid",
        "due_date": s.due_date or "",
        "status": s.status or "completed",
        "payment": s.payment or {},
        "created_at": s.created_at,
        "items": [
            {
                "id": it.id,
                "productId": it.product_id,
                "sku": it.sku,
                "barcode": it.barcode,
                "name": it.name,
                "name_ta": it.name_ta or "",
                "unit": it.unit,
                "qty": float(it.qty or 0),
                "price": it.price or 0,
                "mrp": it.mrp or 0,
                "cost_price": it.cost_price or 0,
                "discount_mode": it.discount_mode or "pct",
                "discount_value": it.discount_value or 0,
                "discount_pct": float(it.discount_pct or 0),
                "discount_amount": it.discount_amount or 0,
                "line_total": it.line_total or 0,
            }
            for it in items
        ],
    }


def _return_to_dict(r: models.Return) -> dict[str, Any]:
    return {
        "id": r.id,
        "return_no": r.return_no,
        "sale_id": r.sale_id,
        "invoice_no": r.invoice_no,
        "customer_id": r.customer_id,
        "date": r.date,
        "items": r.items or [],
        "refund": r.refund or 0,
        "refund_method": r.refund_method or "cash",
        "reason": r.reason or "",
        "status": r.status or "partial",
        "company_id": r.company_id,
        "created_at": r.created_at,
    }


def _customer_to_dict(c: models.Customer) -> dict[str, Any]:
    return {
        "id": c.id,
        "code": c.code,
        "name": c.name,
        "name_ta": c.name_ta or "",
        "phone": c.phone or "",
        "area": c.area or "",
        "preferred_language": c.preferred_language or "en",
        "email": c.email or "",
        "address": c.address or "",
        "company_id": c.company_id,
        "opening_balance": c.opening_balance or 0,
        "created_at": c.created_at,
        "updated_at": c.updated_at,
    }
