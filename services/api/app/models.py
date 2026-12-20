from __future__ import annotations

from sqlalchemy import Boolean, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import JSON

from app.database import Base


# JSON type that works on PostgreSQL (JSONB) and falls back to generic JSON elsewhere.
# Using with_variant keeps migrations portable while preferring JSONB on Postgres.
JSONPortable = JSON().with_variant(JSONB, "postgresql")


class Company(Base):
    __tablename__ = "companies"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    tagline: Mapped[str | None] = mapped_column(String, default="")
    email: Mapped[str | None] = mapped_column(String, default="")
    phone: Mapped[str | None] = mapped_column(String, default="")
    address: Mapped[str | None] = mapped_column(String, default="")
    opening_cash: Mapped[int] = mapped_column(Integer, default=0)  # paise
    opening_bank: Mapped[int] = mapped_column(Integer, default=0)  # paise
    primary: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[str | None] = mapped_column(String, nullable=True)


class Product(Base):
    __tablename__ = "products"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    product_id: Mapped[str | None] = mapped_column(String, unique=True, index=True, nullable=True)
    barcode: Mapped[str | None] = mapped_column(String, unique=True, index=True, nullable=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    name_ta: Mapped[str | None] = mapped_column(String, default="")
    category: Mapped[str | None] = mapped_column(String, index=True, default="")
    brand: Mapped[str | None] = mapped_column(String, default="")
    unit: Mapped[str | None] = mapped_column(String, default="Piece")
    purchase_price: Mapped[int] = mapped_column(Integer, default=0)  # paise
    selling_price: Mapped[int] = mapped_column(Integer, default=0)   # paise
    mrp: Mapped[int] = mapped_column(Integer, default=0)             # paise
    stock: Mapped[float] = mapped_column(Numeric(14, 3), default=0)   # decimal qty
    min_stock: Mapped[int] = mapped_column(Integer, default=0)
    expiry_date: Mapped[str | None] = mapped_column(String, nullable=True)
    discount_type: Mapped[str | None] = mapped_column(String, default="percent")
    discount_value: Mapped[int] = mapped_column(Integer, default=0)
    company_id: Mapped[str | None] = mapped_column(String, ForeignKey("companies.id"), nullable=True, index=True)
    created_at: Mapped[str | None] = mapped_column(String, nullable=True)
    updated_at: Mapped[str | None] = mapped_column(String, nullable=True)



class Category(Base):
    __tablename__ = "categories"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    description: Mapped[str | None] = mapped_column(String, default="")
    created_at: Mapped[str | None] = mapped_column(String, nullable=True)


class Customer(Base):
    __tablename__ = "customers"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    code: Mapped[str | None] = mapped_column(String, unique=True, index=True, nullable=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    name_ta: Mapped[str | None] = mapped_column(String, default="")
    phone: Mapped[str | None] = mapped_column(String, index=True, default="")
    area: Mapped[str | None] = mapped_column(String, default="")
    preferred_language: Mapped[str | None] = mapped_column(String, default="en")
    email: Mapped[str | None] = mapped_column(String, default="")
    address: Mapped[str | None] = mapped_column(String, default="")
    company_id: Mapped[str | None] = mapped_column(String, ForeignKey("companies.id"), nullable=True, index=True)
    opening_balance: Mapped[int] = mapped_column(Integer, default=0)  # paise
    created_at: Mapped[str | None] = mapped_column(String, nullable=True)
    updated_at: Mapped[str | None] = mapped_column(String, nullable=True)



class Supplier(Base):
    __tablename__ = "suppliers"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    code: Mapped[str | None] = mapped_column(String, unique=True, index=True, nullable=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    contact_person: Mapped[str | None] = mapped_column(String, default="")
    phone: Mapped[str | None] = mapped_column(String, index=True, default="")
    email: Mapped[str | None] = mapped_column(String, default="")
    address: Mapped[str | None] = mapped_column(String, default="")
    company_id: Mapped[str | None] = mapped_column(String, ForeignKey("companies.id"), nullable=True, index=True)
    opening_balance: Mapped[int] = mapped_column(Integer, default=0)  # paise
    created_at: Mapped[str | None] = mapped_column(String, nullable=True)
    updated_at: Mapped[str | None] = mapped_column(String, nullable=True)



class Settings(Base):
    __tablename__ = "settings"

    id: Mapped[str] = mapped_column(String, primary_key=True)  # fixed 'store'
    active_company_id: Mapped[str | None] = mapped_column(String, nullable=True)
    invoice_prefix: Mapped[str] = mapped_column(String, default="INV")
    next_invoice_number: Mapped[int] = mapped_column(Integer, default=1)
    low_stock_threshold: Mapped[int] = mapped_column(Integer, default=5)
    round_off: Mapped[bool] = mapped_column(Boolean, default=True)
    store_name: Mapped[str | None] = mapped_column(String, default="")
    tagline: Mapped[str | None] = mapped_column(String, default="")
    store_phone: Mapped[str | None] = mapped_column(String, default="")
    store_address: Mapped[str | None] = mapped_column(String, default="")
    cashier: Mapped[str | None] = mapped_column(String, default="Counter 1")
    language: Mapped[str | None] = mapped_column(String, default="en")
    store_logo: Mapped[str | None] = mapped_column(Text, nullable=True)
    receipt_width: Mapped[str | None] = mapped_column(String, default="80")
    thank_you_message: Mapped[str | None] = mapped_column(String, default="Thank you for shopping with us.")
    terms: Mapped[str | None] = mapped_column(String, default="")
    updated_at: Mapped[str | None] = mapped_column(String, nullable=True)


class Counters(Base):
    __tablename__ = "counters"

    id: Mapped[str] = mapped_column(String, primary_key=True)  # fixed 'counters'
    return_seq: Mapped[int] = mapped_column(Integer, default=0)
    purchase_seq: Mapped[int] = mapped_column(Integer, default=0)
    expense_seq: Mapped[int] = mapped_column(Integer, default=0)
    income_seq: Mapped[int] = mapped_column(Integer, default=0)
    payment_in_seq: Mapped[int] = mapped_column(Integer, default=0)
    payment_out_seq: Mapped[int] = mapped_column(Integer, default=0)


class PaymentType(Base):
    __tablename__ = "payment_types"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    account: Mapped[str] = mapped_column(String, default="cash")  # cash | bank
    created_at: Mapped[str | None] = mapped_column(String, nullable=True)


class Sale(Base):
    __tablename__ = "sales"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    client_id: Mapped[str | None] = mapped_column(String, index=True, nullable=True)
    invoice_no: Mapped[str] = mapped_column(String, unique=True, index=True, nullable=False)
    date: Mapped[str | None] = mapped_column(String, index=True, nullable=True)
    document_language: Mapped[str | None] = mapped_column(String, default="en")
    customer_id: Mapped[str | None] = mapped_column(String, ForeignKey("customers.id"), index=True, nullable=True)
    customer_name: Mapped[str | None] = mapped_column(String, nullable=True)
    cashier: Mapped[str | None] = mapped_column(String, nullable=True)
    company_id: Mapped[str | None] = mapped_column(String, ForeignKey("companies.id"), index=True, nullable=True)
    subtotal: Mapped[int] = mapped_column(Integer, default=0)
    gross_total: Mapped[int] = mapped_column(Integer, default=0)
    item_discount: Mapped[int] = mapped_column(Integer, default=0)
    bill_discount: Mapped[int] = mapped_column(Integer, default=0)
    bill_discount_mode: Mapped[str | None] = mapped_column(String, default="pct")
    bill_discount_value: Mapped[int] = mapped_column(Integer, default=0)
    bill_discount_pct: Mapped[float] = mapped_column(Numeric(8, 2), default=0)
    round_off: Mapped[int] = mapped_column(Integer, default=0)
    total: Mapped[int] = mapped_column(Integer, default=0)
    amount_paid: Mapped[int] = mapped_column(Integer, default=0)
    balance_due: Mapped[int] = mapped_column(Integer, default=0)
    payment_status: Mapped[str | None] = mapped_column(String, index=True, default="paid")
    due_date: Mapped[str | None] = mapped_column(String, nullable=True)
    status: Mapped[str | None] = mapped_column(String, default="completed")
    payment: Mapped[dict | None] = mapped_column(JSONPortable, nullable=True)
    created_at: Mapped[str | None] = mapped_column(String, nullable=True)

    items: Mapped[list["SaleItem"]] = relationship(
        "SaleItem", back_populates="sale", cascade="all, delete-orphan", lazy="selectin"
    )


class SaleItem(Base):
    __tablename__ = "sale_items"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    sale_id: Mapped[str] = mapped_column(String, ForeignKey("sales.id", ondelete="CASCADE"), index=True)
    product_id: Mapped[str | None] = mapped_column(String, ForeignKey("products.id"), index=True, nullable=True)
    sku: Mapped[str | None] = mapped_column(String, nullable=True)
    barcode: Mapped[str | None] = mapped_column(String, nullable=True)
    name: Mapped[str | None] = mapped_column(String, nullable=True)
    name_ta: Mapped[str | None] = mapped_column(String, nullable=True)
    unit: Mapped[str | None] = mapped_column(String, nullable=True)
    qty: Mapped[float] = mapped_column(Numeric(14, 3), default=0)
    price: Mapped[int] = mapped_column(Integer, default=0)
    mrp: Mapped[int] = mapped_column(Integer, default=0)
    cost_price: Mapped[int] = mapped_column(Integer, default=0)
    discount_mode: Mapped[str | None] = mapped_column(String, default="pct")
    discount_value: Mapped[int] = mapped_column(Integer, default=0)
    discount_pct: Mapped[float] = mapped_column(Numeric(8, 2), default=0)
    discount_amount: Mapped[int] = mapped_column(Integer, default=0)
    line_total: Mapped[int] = mapped_column(Integer, default=0)

    sale: Mapped[Sale] = relationship("Sale", back_populates="items")


class Return(Base):
    __tablename__ = "returns"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    return_no: Mapped[str] = mapped_column(String, unique=True, index=True, nullable=False)
    sale_id: Mapped[str | None] = mapped_column(String, ForeignKey("sales.id"), index=True, nullable=True)
    invoice_no: Mapped[str | None] = mapped_column(String, nullable=True)
    customer_id: Mapped[str | None] = mapped_column(String, ForeignKey("customers.id"), nullable=True)
    date: Mapped[str | None] = mapped_column(String, index=True, nullable=True)
    items: Mapped[list | None] = mapped_column(JSONPortable, default=list)  # JSON list of return lines
    refund: Mapped[int] = mapped_column(Integer, default=0)
    refund_method: Mapped[str | None] = mapped_column(String, default="cash")
    reason: Mapped[str | None] = mapped_column(String, default="")
    status: Mapped[str | None] = mapped_column(String, default="partial")
    company_id: Mapped[str | None] = mapped_column(String, ForeignKey("companies.id"), nullable=True)
    created_at: Mapped[str | None] = mapped_column(String, nullable=True)


class StockMovement(Base):
    __tablename__ = "stock_movements"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    product_id: Mapped[str] = mapped_column(String, ForeignKey("products.id"), index=True)
    type: Mapped[str] = mapped_column(String, index=True)
    qty: Mapped[float] = mapped_column(Numeric(14, 3), default=0)     # signed
    balance: Mapped[float] = mapped_column(Numeric(14, 3), default=0)
    ref: Mapped[str | None] = mapped_column(String, default="")
    note: Mapped[str | None] = mapped_column(String, default="")
    date: Mapped[str | None] = mapped_column(String, index=True, nullable=True)


class Purchase(Base):
    __tablename__ = "purchases"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    purchase_no: Mapped[str] = mapped_column(String, unique=True, index=True, nullable=False)
    company_id: Mapped[str | None] = mapped_column(String, ForeignKey("companies.id"), index=True, nullable=True)
    supplier_id: Mapped[str | None] = mapped_column(String, ForeignKey("suppliers.id"), index=True, nullable=True)
    supplier_name: Mapped[str | None] = mapped_column(String, nullable=True)
    date: Mapped[str | None] = mapped_column(String, index=True, nullable=True)
    items: Mapped[list | None] = mapped_column(JSONPortable, default=list)
    subtotal: Mapped[int] = mapped_column(Integer, default=0)
    total: Mapped[int] = mapped_column(Integer, default=0)
    notes: Mapped[str | None] = mapped_column(String, default="")
    payment_status: Mapped[str | None] = mapped_column(String, default="paid")
    created_at: Mapped[str | None] = mapped_column(String, nullable=True)


class PurchaseItem(Base):
    __tablename__ = "purchase_items"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    purchase_id: Mapped[str] = mapped_column(String, ForeignKey("purchases.id", ondelete="CASCADE"), index=True)
    product_id: Mapped[str | None] = mapped_column(String, ForeignKey("products.id"), nullable=True)
    name: Mapped[str | None] = mapped_column(String, nullable=True)
    barcode: Mapped[str | None] = mapped_column(String, nullable=True)
    unit: Mapped[str | None] = mapped_column(String, nullable=True)
    qty: Mapped[float] = mapped_column(Numeric(14, 3), default=0)
    purchase_price: Mapped[int] = mapped_column(Integer, default=0)
    line_total: Mapped[int] = mapped_column(Integer, default=0)


class ExpenseCategory(Base):
    __tablename__ = "expense_categories"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    color: Mapped[str | None] = mapped_column(String, default="#6b7280")
    custom: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[str | None] = mapped_column(String, nullable=True)


class Expense(Base):
    __tablename__ = "expenses"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    voucher_no: Mapped[str] = mapped_column(String, unique=True, index=True, nullable=False)
    company_id: Mapped[str | None] = mapped_column(String, ForeignKey("companies.id"), index=True, nullable=True)
    category_id: Mapped[str | None] = mapped_column(String, ForeignKey("expense_categories.id"), index=True, nullable=True)
    category_name: Mapped[str | None] = mapped_column(String, nullable=True)
    date: Mapped[str | None] = mapped_column(String, index=True, nullable=True)
    items: Mapped[list | None] = mapped_column(JSONPortable, default=list)
    sub_total: Mapped[int] = mapped_column(Integer, default=0)
    discount: Mapped[int] = mapped_column(Integer, default=0)
    charges: Mapped[int] = mapped_column(Integer, default=0)
    round_off: Mapped[int] = mapped_column(Integer, default=0)
    total: Mapped[int] = mapped_column(Integer, default=0)
    payment_type: Mapped[str | None] = mapped_column(String, nullable=True)
    payments: Mapped[list | None] = mapped_column(JSONPortable, default=list)
    notes: Mapped[str | None] = mapped_column(String, default="")
    created_at: Mapped[str | None] = mapped_column(String, nullable=True)
    updated_at: Mapped[str | None] = mapped_column(String, nullable=True)



class Income(Base):
    __tablename__ = "incomes"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    voucher_no: Mapped[str] = mapped_column(String, unique=True, index=True, nullable=False)
    company_id: Mapped[str | None] = mapped_column(String, ForeignKey("companies.id"), index=True, nullable=True)
    date: Mapped[str | None] = mapped_column(String, index=True, nullable=True)
    category: Mapped[str | None] = mapped_column(String, nullable=True)
    amount: Mapped[int] = mapped_column(Integer, default=0)
    payment_type: Mapped[str | None] = mapped_column(String, nullable=True)
    payment_type_id: Mapped[str | None] = mapped_column(String, nullable=True)
    account: Mapped[str | None] = mapped_column(String, default="cash")
    notes: Mapped[str | None] = mapped_column(String, default="")
    created_at: Mapped[str | None] = mapped_column(String, nullable=True)


class Payment(Base):
    __tablename__ = "payments"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    voucher_no: Mapped[str] = mapped_column(String, unique=True, index=True, nullable=False)
    company_id: Mapped[str | None] = mapped_column(String, ForeignKey("companies.id"), index=True, nullable=True)
    direction: Mapped[str] = mapped_column(String, nullable=False)  # in | out
    date: Mapped[str | None] = mapped_column(String, index=True, nullable=True)
    party_id: Mapped[str | None] = mapped_column(String, nullable=True)
    party_name: Mapped[str | None] = mapped_column(String, nullable=True)
    amount: Mapped[int] = mapped_column(Integer, default=0)
    method: Mapped[str | None] = mapped_column(String, nullable=True)
    payment_type_id: Mapped[str | None] = mapped_column(String, nullable=True)
    account: Mapped[str | None] = mapped_column(String, default="cash")
    reference: Mapped[str | None] = mapped_column(String, nullable=True)
    notes: Mapped[str | None] = mapped_column(String, default="")
    created_at: Mapped[str | None] = mapped_column(String, nullable=True)


class Document(Base):
    __tablename__ = "documents"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    type: Mapped[str] = mapped_column(String, index=True, nullable=False)
    company_id: Mapped[str | None] = mapped_column(String, ForeignKey("companies.id"), index=True, nullable=True)
    doc_no: Mapped[str] = mapped_column(String, unique=True, index=True, nullable=False)
    date: Mapped[str | None] = mapped_column(String, index=True, nullable=True)
    party_id: Mapped[str | None] = mapped_column(String, nullable=True)
    party_name: Mapped[str | None] = mapped_column(String, nullable=True)
    party_kind: Mapped[str | None] = mapped_column(String, nullable=True)  # customer | supplier
    items: Mapped[list | None] = mapped_column(JSONPortable, default=list)
    subtotal: Mapped[int] = mapped_column(Integer, default=0)
    total: Mapped[int] = mapped_column(Integer, default=0)
    notes: Mapped[str | None] = mapped_column(String, default="")
    from_addr: Mapped[str | None] = mapped_column(String, default="")
    to_addr: Mapped[str | None] = mapped_column(String, default="")
    status: Mapped[str | None] = mapped_column(String, default="open", index=True)
    converted_sale_id: Mapped[str | None] = mapped_column(String, nullable=True)
    converted_invoice_no: Mapped[str | None] = mapped_column(String, nullable=True)
    converted_at: Mapped[str | None] = mapped_column(String, nullable=True)
    created_at: Mapped[str | None] = mapped_column(String, nullable=True)
    updated_at: Mapped[str | None] = mapped_column(String, nullable=True)



class ParkedBill(Base):
    __tablename__ = "parked_bills"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str | None] = mapped_column(String, nullable=True)
    items: Mapped[list | None] = mapped_column(JSONPortable, default=list)
    customer_id: Mapped[str | None] = mapped_column(String, ForeignKey("customers.id"), nullable=True)
    note: Mapped[str | None] = mapped_column(String, default="")
    bill_discount: Mapped[dict | None] = mapped_column(JSONPortable, nullable=True)
    created_at: Mapped[str | None] = mapped_column(String, nullable=True)
    updated_at: Mapped[str | None] = mapped_column(String, nullable=True)


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    username: Mapped[str] = mapped_column(String, unique=True, index=True, nullable=False)
    employee_id: Mapped[str] = mapped_column(String, unique=True, index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String, nullable=False)
    password_hash: Mapped[str] = mapped_column(String, nullable=False)
    role: Mapped[str] = mapped_column(String, default="biller", index=True)  # "admin" | "biller"
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    assigned_counter_id: Mapped[str | None] = mapped_column(String, nullable=True)
    permissions: Mapped[dict | None] = mapped_column(JSONPortable, default=dict)
    must_change_password: Mapped[bool] = mapped_column(Boolean, default=False)
    last_login_at: Mapped[str | None] = mapped_column(String, nullable=True)
    created_at: Mapped[str | None] = mapped_column(String, nullable=True)
    updated_at: Mapped[str | None] = mapped_column(String, nullable=True)


class PosCounter(Base):
    __tablename__ = "pos_counters"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    code: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    location: Mapped[str | None] = mapped_column(String, default="")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    assigned_biller_id: Mapped[str | None] = mapped_column(String, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[str | None] = mapped_column(String, nullable=True)
    updated_at: Mapped[str | None] = mapped_column(String, nullable=True)


class UserSession(Base):
    __tablename__ = "user_sessions"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id"), index=True, nullable=False)
    token_hash: Mapped[str] = mapped_column(String, unique=True, index=True, nullable=False)
    role: Mapped[str] = mapped_column(String, nullable=False)
    counter_id: Mapped[str | None] = mapped_column(String, nullable=True)
    app_type: Mapped[str] = mapped_column(String, default="admin")  # "admin" | "biller"
    ip_address: Mapped[str | None] = mapped_column(String, nullable=True)
    user_agent: Mapped[str | None] = mapped_column(String, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    expires_at: Mapped[str] = mapped_column(String, nullable=False)
    created_at: Mapped[str] = mapped_column(String, nullable=False)
    revoked_at: Mapped[str | None] = mapped_column(String, nullable=True)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str | None] = mapped_column(String, index=True, nullable=True)
    username: Mapped[str | None] = mapped_column(String, nullable=True)
    role: Mapped[str | None] = mapped_column(String, nullable=True)
    action: Mapped[str] = mapped_column(String, index=True, nullable=False)
    target_type: Mapped[str | None] = mapped_column(String, nullable=True)
    target_id: Mapped[str | None] = mapped_column(String, nullable=True)
    details: Mapped[dict | None] = mapped_column(JSONPortable, default=dict)
    ip_address: Mapped[str | None] = mapped_column(String, nullable=True)
    created_at: Mapped[str] = mapped_column(String, index=True, nullable=False)
