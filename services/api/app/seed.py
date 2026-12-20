from __future__ import annotations

import copy
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app import models
from app.utils import now_iso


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


def _as_str_or_none(v: Any) -> str | None:
    if v is None:
        return None
    s = str(v).strip()
    return s or None


def seed_full_state(db: Session, state: dict[str, Any], *, force: bool = False) -> None:
    """Replace the entire DB contents with the provided frontend-shaped state.

    This matches the prototype's seed/admin-state semantics (full snapshot sync).
    """
    # Wipe in dependency-safe order.
    for model in [
        models.SaleItem,
        models.PurchaseItem,
        models.StockMovement,
        models.Return,
        models.Sale,
        models.Purchase,
        models.Expense,
        models.Income,
        models.Payment,
        models.Document,
        models.ParkedBill,
        models.Product,
        models.Category,
        models.Customer,
        models.Supplier,
        models.ExpenseCategory,
        models.PaymentType,
        models.Settings,
        models.Counters,
        models.Company,
    ]:
        db.execute(delete(model))

    # Companies
    for c in state.get("companies", []) or []:
        db.add(models.Company(
            id=str(c.get("id")),
            name=c.get("name") or "Company",
            tagline=c.get("tagline") or "",
            email=c.get("email") or "",
            phone=c.get("phone") or "",
            address=c.get("address") or "",
            opening_cash=_as_int(c.get("opening_cash")),
            opening_bank=_as_int(c.get("opening_bank")),
            primary=bool(c.get("primary")),
            created_at=c.get("created_at") or now_iso(),
        ))

    # Payment types
    for p in state.get("paymentTypes", []) or []:
        name = (p.get("name") or "Type").strip()
        if not name:
            continue
        db.add(models.PaymentType(
            id=str(p.get("id")),
            name=name,
            account=p.get("account") or "cash",
            created_at=p.get("created_at") or now_iso(),
        ))

    # Categories
    seen_categories: set[str] = set()
    for c in state.get("categories", []) or []:
        name = (c.get("name") or "Category").strip()
        key = name.lower()
        if not name or key in seen_categories:
            continue
        seen_categories.add(key)
        db.add(models.Category(
            id=str(c.get("id")),
            name=name,
            description=c.get("description") or "",
            created_at=c.get("created_at") or now_iso(),
        ))

    # Products
    seen_product_ids: set[str] = set()
    seen_barcodes: set[str] = set()
    for p in state.get("products", []) or []:
        pid_val = _as_str_or_none(p.get("product_id"))
        barcode = _as_str_or_none(p.get("barcode"))
        if pid_val and pid_val.lower() in seen_product_ids:
            pid_val = None
        if barcode and barcode.lower() in seen_barcodes:
            barcode = None
        if pid_val:
            seen_product_ids.add(pid_val.lower())
        if barcode:
            seen_barcodes.add(barcode.lower())
        db.add(models.Product(
            id=str(p.get("id")),
            product_id=pid_val,
            barcode=barcode,
            name=p.get("name") or "Product",
            name_ta=p.get("name_ta") or "",
            category=p.get("category") or "",
            brand=p.get("brand") or "",
            unit=p.get("unit") or "Piece",
            purchase_price=_as_int(p.get("purchase_price")),
            selling_price=_as_int(p.get("selling_price")),
            mrp=_as_int(p.get("mrp")),
            stock=_as_float(p.get("stock")),
            min_stock=_as_int(p.get("min_stock")),
            expiry_date=_as_str_or_none(p.get("expiry_date")),
            discount_type=p.get("discount_type") or "percent",
            discount_value=_as_int(p.get("discount_value")),
            company_id=_as_str_or_none(p.get("company_id")),
            created_at=p.get("created_at") or now_iso(),
            updated_at=p.get("updated_at") or now_iso(),
        ))

    # Customers
    seen_codes: set[str] = set()
    for c in state.get("customers", []) or []:
        code = _as_str_or_none(c.get("code"))
        if code and code.lower() in seen_codes:
            code = None
        if code:
            seen_codes.add(code.lower())
        db.add(models.Customer(
            id=str(c.get("id")),
            code=code,
            name=c.get("name") or "Customer",
            name_ta=c.get("name_ta") or "",
            phone=c.get("phone") or "",
            area=c.get("area") or "",
            preferred_language=c.get("preferred_language") or "en",
            email=c.get("email") or "",
            address=c.get("address") or "",
            company_id=_as_str_or_none(c.get("company_id")),
            opening_balance=_as_int(c.get("opening_balance")),
            created_at=c.get("created_at") or now_iso(),
            updated_at=c.get("updated_at") or now_iso(),
        ))

    # Suppliers
    seen_sup_codes: set[str] = set()
    for s in state.get("suppliers", []) or []:
        code = _as_str_or_none(s.get("code"))
        if code and code.lower() in seen_sup_codes:
            code = None
        if code:
            seen_sup_codes.add(code.lower())
        db.add(models.Supplier(
            id=str(s.get("id")),
            code=code,
            name=s.get("name") or "Supplier",
            contact_person=s.get("contact_person") or "",
            phone=s.get("phone") or "",
            email=s.get("email") or "",
            address=s.get("address") or "",
            company_id=_as_str_or_none(s.get("company_id")),
            opening_balance=_as_int(s.get("opening_balance")),
            created_at=s.get("created_at") or now_iso(),
            updated_at=s.get("updated_at") or now_iso(),
        ))

    # Settings
    st = state.get("settings") or {}
    db.add(models.Settings(
        id="store",
        active_company_id=_as_str_or_none(state.get("activeCompanyId")),
        invoice_prefix=st.get("invoicePrefix") or "INV",
        next_invoice_number=max(1, _as_int(st.get("nextInvoiceNumber"), 1)),
        low_stock_threshold=_as_int(st.get("lowStockThreshold"), 5),
        round_off=bool(st.get("roundOff", st.get("enableRoundOff", True))),
        store_name=st.get("storeName") or "",
        tagline=st.get("tagline") or "",
        store_phone=st.get("storePhone") or st.get("phone") or "",
        store_address=st.get("storeAddress") or st.get("address") or "",
        cashier=st.get("cashier") or "Counter 1",
        language=st.get("language") or "en",
        store_logo=st.get("storeLogo") or st.get("store_logo"),
        receipt_width=str(st.get("receiptWidth") or "80"),
        thank_you_message=st.get("thankYouMessage") or "Thank you for shopping with us.",
        terms=st.get("terms") or "",
        updated_at=st.get("updated_at") or now_iso(),
    ))

    # Counters
    ct = state.get("counters") or {}
    db.add(models.Counters(
        id="counters",
        return_seq=_as_int(ct.get("return")),
        purchase_seq=_as_int(ct.get("purchase")),
        expense_seq=_as_int(ct.get("expense")),
        income_seq=_as_int(ct.get("income")),
        payment_in_seq=_as_int(ct.get("paymentIn")),
        payment_out_seq=_as_int(ct.get("paymentOut")),
    ))

    # Sales + items
    for s in state.get("sales", []) or []:
        sale = models.Sale(
            id=str(s.get("id")),
            client_id=_as_str_or_none(s.get("client_id")),
            invoice_no=s.get("invoice_no") or s.get("invoiceNo") or f"INV-MISSING-{s.get('id')}",
            date=s.get("date"),
            document_language=s.get("document_language") or "en",
            customer_id=_as_str_or_none(s.get("customer_id")),
            customer_name=s.get("customer_name"),
            cashier=s.get("cashier"),
            company_id=_as_str_or_none(s.get("company_id")),
            subtotal=_as_int(s.get("subtotal")),
            gross_total=_as_int(s.get("gross_total")),
            item_discount=_as_int(s.get("item_discount")),
            bill_discount=_as_int(s.get("bill_discount")),
            bill_discount_mode=s.get("bill_discount_mode") or "pct",
            bill_discount_value=_as_int(s.get("bill_discount_value")),
            bill_discount_pct=_as_float(s.get("bill_discount_pct")),
            round_off=_as_int(s.get("round_off")),
            total=_as_int(s.get("total")),
            amount_paid=_as_int(s.get("amount_paid")),
            balance_due=_as_int(s.get("balance_due")),
            payment_status=s.get("payment_status") or "paid",
            due_date=s.get("due_date") or "",
            status=s.get("status") or "completed",
            payment=s.get("payment") or {},
            created_at=s.get("created_at") or now_iso(),
        )
        db.add(sale)
        db.flush()  # ensure sale row exists for FK
        for idx, it in enumerate(s.get("items", []) or []):
            db.add(models.SaleItem(
                id=str(it.get("id") or f"{sale.id}-item-{idx}"),
                sale_id=sale.id,
                product_id=_as_str_or_none(it.get("productId") or it.get("product_id")),
                sku=it.get("sku"),
                barcode=it.get("barcode"),
                name=it.get("name"),
                name_ta=it.get("name_ta") or "",
                unit=it.get("unit"),
                qty=_as_float(it.get("qty")),
                price=_as_int(it.get("price")),
                mrp=_as_int(it.get("mrp")),
                cost_price=_as_int(it.get("cost_price")),
                discount_mode=it.get("discount_mode") or "pct",
                discount_value=_as_int(it.get("discount_value")),
                discount_pct=_as_float(it.get("discount_pct")),
                discount_amount=_as_int(it.get("discount_amount")),
                line_total=_as_int(it.get("line_total")),
            ))

    # Returns
    for r in state.get("returns", []) or []:
        db.add(models.Return(
            id=str(r.get("id")),
            return_no=r.get("return_no") or r.get("returnNo") or f"RET-{r.get('id')}",
            sale_id=_as_str_or_none(r.get("sale_id")),
            invoice_no=r.get("invoice_no"),
            customer_id=_as_str_or_none(r.get("customer_id")),
            date=r.get("date"),
            items=r.get("items") or [],
            refund=_as_int(r.get("refund")),
            refund_method=r.get("refund_method") or "cash",
            reason=r.get("reason") or "",
            status=r.get("status") or "partial",
            company_id=_as_str_or_none(r.get("company_id")),
            created_at=r.get("created_at") or now_iso(),
        ))

    # Stock movements
    for m in state.get("stockMovements", []) or []:
        pid = _as_str_or_none(m.get("productId") or m.get("product_id"))
        if not pid:
            continue
        db.add(models.StockMovement(
            id=str(m.get("id") or f"mov-{pid}-{m.get('date', '')}"),
            product_id=pid,
            type=m.get("type") or "adjustment",
            qty=_as_float(m.get("qty")),
            balance=_as_float(m.get("balance")),
            ref=m.get("ref") or "",
            note=m.get("note") or "",
            date=m.get("date"),
        ))

    # Purchases
    for p in state.get("purchases", []) or []:
        db.add(models.Purchase(
            id=str(p.get("id")),
            purchase_no=p.get("purchase_no") or p.get("purchaseNo") or f"PUR-{p.get('id')}",
            company_id=_as_str_or_none(p.get("company_id")),
            supplier_id=_as_str_or_none(p.get("supplier_id")),
            supplier_name=p.get("supplier_name"),
            date=p.get("date"),
            items=p.get("items") or [],
            subtotal=_as_int(p.get("subtotal")),
            total=_as_int(p.get("total")),
            notes=p.get("notes") or "",
            payment_status=p.get("payment_status") or "paid",
            created_at=p.get("created_at") or now_iso(),
        ))

    # Expense categories
    for c in state.get("expenseCategories", []) or []:
        name = (c.get("name") or "Category").strip()
        if not name:
            continue
        db.add(models.ExpenseCategory(
            id=str(c.get("id")),
            name=name,
            color=c.get("color") or "#6b7280",
            custom=bool(c.get("custom", True)),
            created_at=c.get("created_at") or now_iso(),
        ))

    # Expenses
    for e in state.get("expenses", []) or []:
        db.add(models.Expense(
            id=str(e.get("id")),
            voucher_no=e.get("voucher_no") or e.get("voucherNo") or f"EXP-{e.get('id')}",
            company_id=_as_str_or_none(e.get("company_id")),
            category_id=_as_str_or_none(e.get("category_id")),
            category_name=e.get("category_name"),
            date=e.get("date"),
            items=e.get("items") or [],
            sub_total=_as_int(e.get("sub_total")),
            discount=_as_int(e.get("discount")),
            charges=_as_int(e.get("charges")),
            round_off=_as_int(e.get("round_off")),
            total=_as_int(e.get("total")),
            payment_type=e.get("payment_type"),
            payments=e.get("payments") or [],
            notes=e.get("notes") or "",
            created_at=e.get("created_at") or now_iso(),
            updated_at=e.get("updated_at") or now_iso(),
        ))

    # Incomes
    for i in state.get("incomes", []) or []:
        db.add(models.Income(
            id=str(i.get("id")),
            voucher_no=i.get("voucher_no") or i.get("voucherNo") or f"INC-{i.get('id')}",
            company_id=_as_str_or_none(i.get("company_id")),
            date=i.get("date"),
            category=i.get("category"),
            amount=_as_int(i.get("amount")),
            payment_type=i.get("payment_type"),
            payment_type_id=i.get("payment_type_id"),
            account=i.get("account") or "cash",
            notes=i.get("notes") or "",
            created_at=i.get("created_at") or now_iso(),
        ))

    # Payments
    for p in state.get("payments", []) or []:
        db.add(models.Payment(
            id=str(p.get("id")),
            voucher_no=p.get("voucher_no") or p.get("voucherNo") or f"PAY-{p.get('id')}",
            company_id=_as_str_or_none(p.get("company_id")),
            direction=p.get("direction") or "in",
            date=p.get("date"),
            party_id=_as_str_or_none(p.get("party_id")),
            party_name=p.get("party_name"),
            amount=_as_int(p.get("amount")),
            method=p.get("method"),
            payment_type_id=p.get("payment_type_id"),
            account=p.get("account") or "cash",
            reference=p.get("reference"),
            notes=p.get("notes") or "",
            created_at=p.get("created_at") or now_iso(),
        ))

    # Documents
    for d in state.get("documents", []) or []:
        db.add(models.Document(
            id=str(d.get("id")),
            type=d.get("type") or "estimate",
            company_id=_as_str_or_none(d.get("company_id")),
            doc_no=d.get("doc_no") or d.get("docNo") or f"DOC-{d.get('id')}",
            date=d.get("date"),
            party_id=_as_str_or_none(d.get("party_id")),
            party_name=d.get("party_name"),
            party_kind=d.get("party_kind"),
            items=d.get("items") or [],
            subtotal=_as_int(d.get("subtotal")),
            total=_as_int(d.get("total")),
            notes=d.get("notes") or "",
            from_addr=d.get("from_addr") or "",
            to_addr=d.get("to_addr") or "",
            status=d.get("status") or "open",
            converted_sale_id=_as_str_or_none(d.get("converted_sale_id")),
            converted_invoice_no=d.get("converted_invoice_no"),
            converted_at=d.get("converted_at"),
            created_at=d.get("created_at") or now_iso(),
            updated_at=d.get("updated_at") or now_iso(),
        ))

    # Parked bills
    for p in state.get("parkedBills", []) or []:
        db.add(models.ParkedBill(
            id=str(p.get("id")),
            name=p.get("name"),
            items=p.get("items") or [],
            customer_id=_as_str_or_none(p.get("customer_id")),
            note=p.get("note") or "",
            bill_discount=p.get("bill_discount"),
            created_at=p.get("created_at") or now_iso(),
            updated_at=p.get("updated_at") or now_iso(),
        ))

    db.flush()
