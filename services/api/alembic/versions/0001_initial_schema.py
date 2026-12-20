"""initial schema

Revision ID: 0001_initial_schema
Revises: 
Create Date: 2026-03-11 00:00:00
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "companies",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("tagline", sa.String(), nullable=True),
        sa.Column("email", sa.String(), nullable=True),
        sa.Column("phone", sa.String(), nullable=True),
        sa.Column("address", sa.String(), nullable=True),
        sa.Column("opening_cash", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("opening_bank", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("primary", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.String(), nullable=True),
    )

    op.create_table(
        "categories",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("name", sa.String(), nullable=False, unique=True),
        sa.Column("description", sa.String(), nullable=True),
        sa.Column("created_at", sa.String(), nullable=True),
    )

    op.create_table(
        "products",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("product_id", sa.String(), nullable=True),
        sa.Column("barcode", sa.String(), nullable=True),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("name_ta", sa.String(), nullable=True),
        sa.Column("category", sa.String(), nullable=True),
        sa.Column("brand", sa.String(), nullable=True),
        sa.Column("unit", sa.String(), nullable=True),
        sa.Column("purchase_price", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("selling_price", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("mrp", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("stock", sa.Numeric(14, 3), nullable=False, server_default="0"),
        sa.Column("min_stock", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("expiry_date", sa.String(), nullable=True),
        sa.Column("discount_type", sa.String(), nullable=True),
        sa.Column("discount_value", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.String(), nullable=True),
        sa.Column("updated_at", sa.String(), nullable=True),
    )
    op.create_index("ix_products_product_id", "products", ["product_id"], unique=True)
    op.create_index("ix_products_barcode", "products", ["barcode"], unique=True)
    op.create_index("ix_products_category", "products", ["category"])

    op.create_table(
        "customers",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("code", sa.String(), nullable=True),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("name_ta", sa.String(), nullable=True),
        sa.Column("phone", sa.String(), nullable=True),
        sa.Column("area", sa.String(), nullable=True),
        sa.Column("preferred_language", sa.String(), nullable=True),
        sa.Column("email", sa.String(), nullable=True),
        sa.Column("address", sa.String(), nullable=True),
        sa.Column("company_id", sa.String(), sa.ForeignKey("companies.id"), nullable=True),
        sa.Column("opening_balance", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.String(), nullable=True),
        sa.Column("updated_at", sa.String(), nullable=True),
    )
    op.create_index("ix_customers_code", "customers", ["code"], unique=True)
    op.create_index("ix_customers_phone", "customers", ["phone"])
    op.create_index("ix_customers_company_id", "customers", ["company_id"])

    op.create_table(
        "suppliers",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("code", sa.String(), nullable=True),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("contact_person", sa.String(), nullable=True),
        sa.Column("phone", sa.String(), nullable=True),
        sa.Column("email", sa.String(), nullable=True),
        sa.Column("address", sa.String(), nullable=True),
        sa.Column("company_id", sa.String(), sa.ForeignKey("companies.id"), nullable=True),
        sa.Column("opening_balance", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.String(), nullable=True),
        sa.Column("updated_at", sa.String(), nullable=True),
    )
    op.create_index("ix_suppliers_code", "suppliers", ["code"], unique=True)
    op.create_index("ix_suppliers_phone", "suppliers", ["phone"])
    op.create_index("ix_suppliers_company_id", "suppliers", ["company_id"])

    op.create_table(
        "settings",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("active_company_id", sa.String(), nullable=True),
        sa.Column("invoice_prefix", sa.String(), nullable=False, server_default="INV"),
        sa.Column("next_invoice_number", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("low_stock_threshold", sa.Integer(), nullable=False, server_default="5"),
        sa.Column("round_off", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("store_name", sa.String(), nullable=True),
        sa.Column("store_phone", sa.String(), nullable=True),
        sa.Column("store_address", sa.String(), nullable=True),
        sa.Column("cashier", sa.String(), nullable=True),
        sa.Column("language", sa.String(), nullable=True),
        sa.Column("store_logo", sa.Text(), nullable=True),
        sa.Column("updated_at", sa.String(), nullable=True),
    )

    op.create_table(
        "counters",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("return_seq", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("purchase_seq", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("expense_seq", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("income_seq", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("payment_in_seq", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("payment_out_seq", sa.Integer(), nullable=False, server_default="0"),
    )

    op.create_table(
        "payment_types",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("name", sa.String(), nullable=False, unique=True),
        sa.Column("account", sa.String(), nullable=False, server_default="cash"),
        sa.Column("created_at", sa.String(), nullable=True),
    )

    op.create_table(
        "expense_categories",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("name", sa.String(), nullable=False, unique=True),
        sa.Column("color", sa.String(), nullable=True),
        sa.Column("custom", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.String(), nullable=True),
    )

    op.create_table(
        "sales",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("client_id", sa.String(), nullable=True),
        sa.Column("invoice_no", sa.String(), nullable=False),
        sa.Column("date", sa.String(), nullable=True),
        sa.Column("document_language", sa.String(), nullable=True),
        sa.Column("customer_id", sa.String(), sa.ForeignKey("customers.id"), nullable=True),
        sa.Column("customer_name", sa.String(), nullable=True),
        sa.Column("cashier", sa.String(), nullable=True),
        sa.Column("company_id", sa.String(), sa.ForeignKey("companies.id"), nullable=True),
        sa.Column("subtotal", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("gross_total", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("item_discount", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("bill_discount", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("bill_discount_mode", sa.String(), nullable=True),
        sa.Column("bill_discount_value", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("bill_discount_pct", sa.Numeric(8, 2), nullable=False, server_default="0"),
        sa.Column("round_off", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("total", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("amount_paid", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("balance_due", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("payment_status", sa.String(), nullable=True),
        sa.Column("due_date", sa.String(), nullable=True),
        sa.Column("status", sa.String(), nullable=True),
        sa.Column("payment", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.String(), nullable=True),
    )
    op.create_index("ix_sales_client_id", "sales", ["client_id"])
    op.create_index("ix_sales_invoice_no", "sales", ["invoice_no"], unique=True)
    op.create_index("ix_sales_date", "sales", ["date"])
    op.create_index("ix_sales_customer_id", "sales", ["customer_id"])
    op.create_index("ix_sales_company_id", "sales", ["company_id"])
    op.create_index("ix_sales_payment_status", "sales", ["payment_status"])

    op.create_table(
        "sale_items",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("sale_id", sa.String(), sa.ForeignKey("sales.id", ondelete="CASCADE"), nullable=False),
        sa.Column("product_id", sa.String(), sa.ForeignKey("products.id"), nullable=True),
        sa.Column("sku", sa.String(), nullable=True),
        sa.Column("barcode", sa.String(), nullable=True),
        sa.Column("name", sa.String(), nullable=True),
        sa.Column("name_ta", sa.String(), nullable=True),
        sa.Column("unit", sa.String(), nullable=True),
        sa.Column("qty", sa.Numeric(14, 3), nullable=False, server_default="0"),
        sa.Column("price", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("mrp", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("cost_price", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("discount_mode", sa.String(), nullable=True),
        sa.Column("discount_value", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("discount_pct", sa.Numeric(8, 2), nullable=False, server_default="0"),
        sa.Column("discount_amount", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("line_total", sa.Integer(), nullable=False, server_default="0"),
    )
    op.create_index("ix_sale_items_sale_id", "sale_items", ["sale_id"])
    op.create_index("ix_sale_items_product_id", "sale_items", ["product_id"])

    op.create_table(
        "returns",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("return_no", sa.String(), nullable=False),
        sa.Column("sale_id", sa.String(), sa.ForeignKey("sales.id"), nullable=True),
        sa.Column("invoice_no", sa.String(), nullable=True),
        sa.Column("customer_id", sa.String(), sa.ForeignKey("customers.id"), nullable=True),
        sa.Column("date", sa.String(), nullable=True),
        sa.Column("items", sa.JSON(), nullable=True),
        sa.Column("refund", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("refund_method", sa.String(), nullable=True),
        sa.Column("reason", sa.String(), nullable=True),
        sa.Column("status", sa.String(), nullable=True),
        sa.Column("company_id", sa.String(), sa.ForeignKey("companies.id"), nullable=True),
        sa.Column("created_at", sa.String(), nullable=True),
    )
    op.create_index("ix_returns_return_no", "returns", ["return_no"], unique=True)
    op.create_index("ix_returns_sale_id", "returns", ["sale_id"])
    op.create_index("ix_returns_date", "returns", ["date"])

    op.create_table(
        "stock_movements",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("product_id", sa.String(), sa.ForeignKey("products.id"), nullable=False),
        sa.Column("type", sa.String(), nullable=False),
        sa.Column("qty", sa.Numeric(14, 3), nullable=False, server_default="0"),
        sa.Column("balance", sa.Numeric(14, 3), nullable=False, server_default="0"),
        sa.Column("ref", sa.String(), nullable=True),
        sa.Column("note", sa.String(), nullable=True),
        sa.Column("date", sa.String(), nullable=True),
    )
    op.create_index("ix_stock_movements_product_id", "stock_movements", ["product_id"])
    op.create_index("ix_stock_movements_type", "stock_movements", ["type"])
    op.create_index("ix_stock_movements_date", "stock_movements", ["date"])

    op.create_table(
        "purchases",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("purchase_no", sa.String(), nullable=False),
        sa.Column("company_id", sa.String(), sa.ForeignKey("companies.id"), nullable=True),
        sa.Column("supplier_id", sa.String(), sa.ForeignKey("suppliers.id"), nullable=True),
        sa.Column("supplier_name", sa.String(), nullable=True),
        sa.Column("date", sa.String(), nullable=True),
        sa.Column("items", sa.JSON(), nullable=True),
        sa.Column("subtotal", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("total", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("notes", sa.String(), nullable=True),
        sa.Column("payment_status", sa.String(), nullable=True),
        sa.Column("created_at", sa.String(), nullable=True),
    )
    op.create_index("ix_purchases_purchase_no", "purchases", ["purchase_no"], unique=True)
    op.create_index("ix_purchases_company_id", "purchases", ["company_id"])
    op.create_index("ix_purchases_supplier_id", "purchases", ["supplier_id"])
    op.create_index("ix_purchases_date", "purchases", ["date"])

    op.create_table(
        "purchase_items",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("purchase_id", sa.String(), sa.ForeignKey("purchases.id", ondelete="CASCADE"), nullable=False),
        sa.Column("product_id", sa.String(), sa.ForeignKey("products.id"), nullable=True),
        sa.Column("name", sa.String(), nullable=True),
        sa.Column("barcode", sa.String(), nullable=True),
        sa.Column("unit", sa.String(), nullable=True),
        sa.Column("qty", sa.Numeric(14, 3), nullable=False, server_default="0"),
        sa.Column("purchase_price", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("line_total", sa.Integer(), nullable=False, server_default="0"),
    )
    op.create_index("ix_purchase_items_purchase_id", "purchase_items", ["purchase_id"])

    op.create_table(
        "expenses",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("voucher_no", sa.String(), nullable=False),
        sa.Column("company_id", sa.String(), sa.ForeignKey("companies.id"), nullable=True),
        sa.Column("category_id", sa.String(), sa.ForeignKey("expense_categories.id"), nullable=True),
        sa.Column("category_name", sa.String(), nullable=True),
        sa.Column("date", sa.String(), nullable=True),
        sa.Column("items", sa.JSON(), nullable=True),
        sa.Column("sub_total", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("discount", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("charges", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("round_off", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("total", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("payment_type", sa.String(), nullable=True),
        sa.Column("payments", sa.JSON(), nullable=True),
        sa.Column("notes", sa.String(), nullable=True),
        sa.Column("created_at", sa.String(), nullable=True),
        sa.Column("updated_at", sa.String(), nullable=True),
    )
    op.create_index("ix_expenses_voucher_no", "expenses", ["voucher_no"], unique=True)
    op.create_index("ix_expenses_company_id", "expenses", ["company_id"])
    op.create_index("ix_expenses_category_id", "expenses", ["category_id"])
    op.create_index("ix_expenses_date", "expenses", ["date"])

    op.create_table(
        "incomes",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("voucher_no", sa.String(), nullable=False),
        sa.Column("company_id", sa.String(), sa.ForeignKey("companies.id"), nullable=True),
        sa.Column("date", sa.String(), nullable=True),
        sa.Column("category", sa.String(), nullable=True),
        sa.Column("amount", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("payment_type", sa.String(), nullable=True),
        sa.Column("payment_type_id", sa.String(), nullable=True),
        sa.Column("account", sa.String(), nullable=True),
        sa.Column("notes", sa.String(), nullable=True),
        sa.Column("created_at", sa.String(), nullable=True),
    )
    op.create_index("ix_incomes_voucher_no", "incomes", ["voucher_no"], unique=True)
    op.create_index("ix_incomes_company_id", "incomes", ["company_id"])
    op.create_index("ix_incomes_date", "incomes", ["date"])

    op.create_table(
        "payments",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("voucher_no", sa.String(), nullable=False),
        sa.Column("company_id", sa.String(), sa.ForeignKey("companies.id"), nullable=True),
        sa.Column("direction", sa.String(), nullable=False),
        sa.Column("date", sa.String(), nullable=True),
        sa.Column("party_id", sa.String(), nullable=True),
        sa.Column("party_name", sa.String(), nullable=True),
        sa.Column("amount", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("method", sa.String(), nullable=True),
        sa.Column("payment_type_id", sa.String(), nullable=True),
        sa.Column("account", sa.String(), nullable=True),
        sa.Column("reference", sa.String(), nullable=True),
        sa.Column("notes", sa.String(), nullable=True),
        sa.Column("created_at", sa.String(), nullable=True),
    )
    op.create_index("ix_payments_voucher_no", "payments", ["voucher_no"], unique=True)
    op.create_index("ix_payments_company_id", "payments", ["company_id"])
    op.create_index("ix_payments_date", "payments", ["date"])

    op.create_table(
        "documents",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("type", sa.String(), nullable=False),
        sa.Column("company_id", sa.String(), sa.ForeignKey("companies.id"), nullable=True),
        sa.Column("doc_no", sa.String(), nullable=False),
        sa.Column("date", sa.String(), nullable=True),
        sa.Column("party_id", sa.String(), nullable=True),
        sa.Column("party_name", sa.String(), nullable=True),
        sa.Column("party_kind", sa.String(), nullable=True),
        sa.Column("items", sa.JSON(), nullable=True),
        sa.Column("subtotal", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("total", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("notes", sa.String(), nullable=True),
        sa.Column("from_addr", sa.String(), nullable=True),
        sa.Column("to_addr", sa.String(), nullable=True),
        sa.Column("status", sa.String(), nullable=True),
        sa.Column("converted_sale_id", sa.String(), nullable=True),
        sa.Column("converted_invoice_no", sa.String(), nullable=True),
        sa.Column("converted_at", sa.String(), nullable=True),
        sa.Column("created_at", sa.String(), nullable=True),
        sa.Column("updated_at", sa.String(), nullable=True),
    )
    op.create_index("ix_documents_type", "documents", ["type"])
    op.create_index("ix_documents_company_id", "documents", ["company_id"])
    op.create_index("ix_documents_doc_no", "documents", ["doc_no"], unique=True)
    op.create_index("ix_documents_date", "documents", ["date"])
    op.create_index("ix_documents_status", "documents", ["status"])

    op.create_table(
        "parked_bills",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("name", sa.String(), nullable=True),
        sa.Column("items", sa.JSON(), nullable=True),
        sa.Column("customer_id", sa.String(), sa.ForeignKey("customers.id"), nullable=True),
        sa.Column("note", sa.String(), nullable=True),
        sa.Column("bill_discount", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.String(), nullable=True),
        sa.Column("updated_at", sa.String(), nullable=True),
    )


def downgrade() -> None:
    op.drop_table("parked_bills")
    op.drop_index("ix_documents_status", table_name="documents")
    op.drop_index("ix_documents_date", table_name="documents")
    op.drop_index("ix_documents_doc_no", table_name="documents")
    op.drop_index("ix_documents_company_id", table_name="documents")
    op.drop_index("ix_documents_type", table_name="documents")
    op.drop_table("documents")
    op.drop_index("ix_payments_date", table_name="payments")
    op.drop_index("ix_payments_company_id", table_name="payments")
    op.drop_index("ix_payments_voucher_no", table_name="payments")
    op.drop_table("payments")
    op.drop_index("ix_incomes_date", table_name="incomes")
    op.drop_index("ix_incomes_company_id", table_name="incomes")
    op.drop_index("ix_incomes_voucher_no", table_name="incomes")
    op.drop_table("incomes")
    op.drop_index("ix_expenses_date", table_name="expenses")
    op.drop_index("ix_expenses_category_id", table_name="expenses")
    op.drop_index("ix_expenses_company_id", table_name="expenses")
    op.drop_index("ix_expenses_voucher_no", table_name="expenses")
    op.drop_table("expenses")
    op.drop_index("ix_purchase_items_purchase_id", table_name="purchase_items")
    op.drop_table("purchase_items")
    op.drop_index("ix_purchases_date", table_name="purchases")
    op.drop_index("ix_purchases_supplier_id", table_name="purchases")
    op.drop_index("ix_purchases_company_id", table_name="purchases")
    op.drop_index("ix_purchases_purchase_no", table_name="purchases")
    op.drop_table("purchases")
    op.drop_index("ix_stock_movements_date", table_name="stock_movements")
    op.drop_index("ix_stock_movements_type", table_name="stock_movements")
    op.drop_index("ix_stock_movements_product_id", table_name="stock_movements")
    op.drop_table("stock_movements")
    op.drop_index("ix_returns_date", table_name="returns")
    op.drop_index("ix_returns_sale_id", table_name="returns")
    op.drop_index("ix_returns_return_no", table_name="returns")
    op.drop_table("returns")
    op.drop_index("ix_sale_items_product_id", table_name="sale_items")
    op.drop_index("ix_sale_items_sale_id", table_name="sale_items")
    op.drop_table("sale_items")
    op.drop_index("ix_sales_payment_status", table_name="sales")
    op.drop_index("ix_sales_company_id", table_name="sales")
    op.drop_index("ix_sales_customer_id", table_name="sales")
    op.drop_index("ix_sales_date", table_name="sales")
    op.drop_index("ix_sales_invoice_no", table_name="sales")
    op.drop_index("ix_sales_client_id", table_name="sales")
    op.drop_table("sales")
    op.drop_table("expense_categories")
    op.drop_table("payment_types")
    op.drop_table("counters")
    op.drop_table("settings")
    op.drop_index("ix_suppliers_company_id", table_name="suppliers")
    op.drop_index("ix_suppliers_phone", table_name="suppliers")
    op.drop_index("ix_suppliers_code", table_name="suppliers")
    op.drop_table("suppliers")
    op.drop_index("ix_customers_company_id", table_name="customers")
    op.drop_index("ix_customers_phone", table_name="customers")
    op.drop_index("ix_customers_code", table_name="customers")
    op.drop_table("customers")
    op.drop_index("ix_products_category", table_name="products")
    op.drop_index("ix_products_barcode", table_name="products")
    op.drop_index("ix_products_product_id", table_name="products")
    op.drop_table("products")
    op.drop_table("categories")
    op.drop_table("companies")
