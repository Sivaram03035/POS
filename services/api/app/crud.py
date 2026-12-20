from __future__ import annotations

import copy
from typing import Any, Iterable

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app import models
from app.utils import now_iso


# ---------- helpers ----------

def _model_to_dict(obj: Any) -> dict[str, Any]:
    return {c.key: getattr(obj, c.key) for c in obj.__table__.columns}


def _coerce_float(v: Any, default: float = 0.0) -> float:
    try:
        if v is None or v == "":
            return default
        return float(v)
    except Exception:
        return default


def _coerce_int(v: Any, default: int = 0) -> int:
    try:
        if v is None or v == "":
            return default
        return int(round(float(v)))
    except Exception:
        return default


# ---------- state assembly (DB -> frontend-shaped blob) ----------

def get_full_state(db: Session) -> dict[str, Any]:
    """Return the full admin state blob in the exact shape the frontend expects."""
    companies = [_company_out(c) for c in db.scalars(select(models.Company)).all()]
    products = [_product_out(p) for p in db.scalars(select(models.Product)).all()]
    categories = [_category_out(c) for c in db.scalars(select(models.Category)).all()]
    customers = [_customer_out(c) for c in db.scalars(select(models.Customer)).all()]
    suppliers = [_supplier_out(s) for s in db.scalars(select(models.Supplier)).all()]
    sales = [_sale_out(s) for s in db.scalars(select(models.Sale)).all()]
    returns = [_return_out(r) for r in db.scalars(select(models.Return)).all()]
    movements = [_movement_out(m) for m in db.scalars(select(models.StockMovement)).all()]
    purchases = [_purchase_out(p) for p in db.scalars(select(models.Purchase)).all()]
    expenses = [_expense_out(e) for e in db.scalars(select(models.Expense)).all()]
    expense_categories = [_expense_category_out(c) for c in db.scalars(select(models.ExpenseCategory)).all()]
    incomes = [_income_out(i) for i in db.scalars(select(models.Income)).all()]
    payments = [_payment_out(p) for p in db.scalars(select(models.Payment)).all()]
    documents = [_document_out(d) for d in db.scalars(select(models.Document)).all()]
    parked = [_parked_out(p) for p in db.scalars(select(models.ParkedBill)).all()]
    settings = _settings_out(db.get(models.Settings, "store"))
    counters = _counters_out(db.get(models.Counters, "counters"))
    payment_types = [_payment_type_out(p) for p in db.scalars(select(models.PaymentType)).all()]

    # activeCompanyId: prefer explicit setting, else primary company
    settings_row = db.get(models.Settings, "store")
    active = (settings_row.active_company_id if settings_row and settings_row.active_company_id else None)
    if not active:
        active = next((c["id"] for c in companies if c.get("primary")), companies[0]["id"] if companies else None)

    return {
        "schemaVersion": 4,
        "seeded": True,
        "demo": False,
        "activeCompanyId": active,
        "companies": companies,
        "products": products,
        "categories": categories,
        "customers": customers,
        "suppliers": suppliers,
        "sales": sales,
        "returns": returns,
        "stockMovements": movements,
        "purchases": purchases,
        "expenses": expenses,
        "expenseCategories": expense_categories,
        "incomes": incomes,
        "payments": payments,
        "documents": documents,
        "parkedBills": parked,
        "settings": settings,
        "counters": counters,
        "paymentTypes": payment_types,
    }


def _company_out(c: models.Company) -> dict[str, Any]:
    return {
        "id": c.id,
        "name": c.name,
        "tagline": c.tagline or "",
        "email": c.email or "",
        "phone": c.phone or "",
        "address": c.address or "",
        "opening_cash": c.opening_cash or 0,
        "opening_bank": c.opening_bank or 0,
        "primary": bool(c.primary),
        "created_at": c.created_at,
    }


def _product_out(p: models.Product) -> dict[str, Any]:
    return {
        "id": p.id,
        "product_id": p.product_id,
        "barcode": p.barcode,
        "name": p.name,
        "name_ta": p.name_ta or "",
        "category": p.category or "",
        "brand": p.brand or "",
        "unit": p.unit or "Piece",
        "purchase_price": p.purchase_price or 0,
        "selling_price": p.selling_price or 0,
        "mrp": p.mrp or 0,
        "stock": float(p.stock or 0),
        "min_stock": p.min_stock or 0,
        "expiry_date": p.expiry_date,
        "discount_type": p.discount_type or "percent",
        "discount_value": p.discount_value or 0,
        "created_at": p.created_at,
        "updated_at": p.updated_at,
    }


def _category_out(c: models.Category) -> dict[str, Any]:
    return {"id": c.id, "name": c.name, "description": c.description or "", "created_at": c.created_at}


def _customer_out(c: models.Customer) -> dict[str, Any]:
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


def _supplier_out(s: models.Supplier) -> dict[str, Any]:
    return {
        "id": s.id,
        "code": s.code,
        "name": s.name,
        "contact_person": s.contact_person or "",
        "phone": s.phone or "",
        "email": s.email or "",
        "address": s.address or "",
        "company_id": s.company_id,
        "opening_balance": s.opening_balance or 0,
        "created_at": s.created_at,
        "updated_at": s.updated_at,
    }


def _settings_out(s: models.Settings | None) -> dict[str, Any]:
    if not s:
        return {
            "invoicePrefix": "INV",
            "nextInvoiceNumber": 1,
            "lowStockThreshold": 5,
            "roundOff": True,
            "enableRoundOff": True,
            "storeName": "My Business",
            "tagline": "",
            "phone": "",
            "address": "",
            "storePhone": "",
            "storeAddress": "",
            "cashier": "Counter 1",
            "language": "en",
            "storeLogo": None,
            "receiptWidth": "80",
            "thankYouMessage": "Thank you for shopping with us.",
            "terms": "",
            "updated_at": None,
        }
    round_off = bool(s.round_off)
    return {
        "invoicePrefix": s.invoice_prefix,
        "nextInvoiceNumber": s.next_invoice_number,
        "lowStockThreshold": s.low_stock_threshold,
        "roundOff": round_off,
        "enableRoundOff": round_off,
        "storeName": s.store_name or "",
        "tagline": s.tagline or "",
        "phone": s.store_phone or "",
        "address": s.store_address or "",
        "storePhone": s.store_phone or "",
        "storeAddress": s.store_address or "",
        "cashier": s.cashier or "Counter 1",
        "language": s.language or "en",
        "storeLogo": s.store_logo,
        "receiptWidth": s.receipt_width or "80",
        "thankYouMessage": s.thank_you_message or "Thank you for shopping with us.",
        "terms": s.terms or "",
        "updated_at": s.updated_at,
    }


def _counters_out(c: models.Counters | None) -> dict[str, Any]:
    if not c:
        return {"return": 0, "purchase": 0, "expense": 0, "income": 0, "paymentIn": 0, "paymentOut": 0}
    return {
        "return": c.return_seq or 0,
        "purchase": c.purchase_seq or 0,
        "expense": c.expense_seq or 0,
        "income": c.income_seq or 0,
        "paymentIn": c.payment_in_seq or 0,
        "paymentOut": c.payment_out_seq or 0,
    }


def _payment_type_out(p: models.PaymentType) -> dict[str, Any]:
    return {"id": p.id, "name": p.name, "account": p.account, "created_at": p.created_at}


def _sale_out(s: models.Sale) -> dict[str, Any]:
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
        "items": [_sale_item_out(it) for it in (s.items or [])],
    }


def _sale_item_out(it: models.SaleItem) -> dict[str, Any]:
    return {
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


def _return_out(r: models.Return) -> dict[str, Any]:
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


def _movement_out(m: models.StockMovement) -> dict[str, Any]:
    return {
        "id": m.id,
        "productId": m.product_id,
        "type": m.type,
        "qty": float(m.qty or 0),
        "balance": float(m.balance or 0),
        "ref": m.ref or "",
        "note": m.note or "",
        "date": m.date,
    }


def _purchase_out(p: models.Purchase) -> dict[str, Any]:
    return {
        "id": p.id,
        "purchase_no": p.purchase_no,
        "company_id": p.company_id,
        "supplier_id": p.supplier_id,
        "supplier_name": p.supplier_name,
        "date": p.date,
        "items": p.items or [],
        "subtotal": p.subtotal or 0,
        "total": p.total or 0,
        "notes": p.notes or "",
        "payment_status": p.payment_status or "paid",
        "created_at": p.created_at,
    }


def _expense_out(e: models.Expense) -> dict[str, Any]:
    return {
        "id": e.id,
        "voucher_no": e.voucher_no,
        "company_id": e.company_id,
        "category_id": e.category_id,
        "category_name": e.category_name,
        "date": e.date,
        "items": e.items or [],
        "sub_total": e.sub_total or 0,
        "discount": e.discount or 0,
        "charges": e.charges or 0,
        "round_off": e.round_off or 0,
        "total": e.total or 0,
        "payment_type": e.payment_type,
        "payments": e.payments or [],
        "notes": e.notes or "",
        "created_at": e.created_at,
        "updated_at": e.updated_at,
    }


def _expense_category_out(c: models.ExpenseCategory) -> dict[str, Any]:
    return {"id": c.id, "name": c.name, "color": c.color, "custom": bool(c.custom), "created_at": c.created_at}


def _income_out(i: models.Income) -> dict[str, Any]:
    return {
        "id": i.id,
        "voucher_no": i.voucher_no,
        "company_id": i.company_id,
        "date": i.date,
        "category": i.category,
        "amount": i.amount or 0,
        "payment_type": i.payment_type,
        "payment_type_id": i.payment_type_id,
        "account": i.account or "cash",
        "notes": i.notes or "",
        "created_at": i.created_at,
    }


def _payment_out(p: models.Payment) -> dict[str, Any]:
    return {
        "id": p.id,
        "voucher_no": p.voucher_no,
        "company_id": p.company_id,
        "direction": p.direction,
        "date": p.date,
        "party_id": p.party_id,
        "party_name": p.party_name,
        "amount": p.amount or 0,
        "method": p.method,
        "payment_type_id": p.payment_type_id,
        "account": p.account or "cash",
        "reference": p.reference,
        "notes": p.notes or "",
        "created_at": p.created_at,
    }


def _document_out(d: models.Document) -> dict[str, Any]:
    return {
        "id": d.id,
        "type": d.type,
        "company_id": d.company_id,
        "doc_no": d.doc_no,
        "date": d.date,
        "party_id": d.party_id,
        "party_name": d.party_name,
        "party_kind": d.party_kind,
        "items": d.items or [],
        "subtotal": d.subtotal or 0,
        "total": d.total or 0,
        "notes": d.notes or "",
        "from_addr": d.from_addr or "",
        "to_addr": d.to_addr or "",
        "status": d.status or "open",
        "converted_sale_id": d.converted_sale_id,
        "converted_invoice_no": d.converted_invoice_no,
        "converted_at": d.converted_at,
        "created_at": d.created_at,
        "updated_at": d.updated_at,
    }


def _parked_out(p: models.ParkedBill) -> dict[str, Any]:
    return {
        "id": p.id,
        "name": p.name,
        "items": p.items or [],
        "customer_id": p.customer_id,
        "note": p.note or "",
        "bill_discount": p.bill_discount,
        "created_at": p.created_at,
        "updated_at": p.updated_at,
    }
