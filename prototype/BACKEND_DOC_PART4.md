# POS Prototype — Backend Development Guide (Part 4: Database Schema, Migrations, Testing)

## Database: PostgreSQL

Single database `pos_db`. Multi-tenant via `company_id` on every transactional table. One `companies` table holds store profiles; `active_company_id` in session context selects which company's data is visible.

## Schema (DDL)

```sql
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Companies (store profiles)
CREATE TABLE companies (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  tagline VARCHAR(255),
  email VARCHAR(255),
  phone VARCHAR(50),
  address TEXT,
  opening_cash BIGINT NOT NULL DEFAULT 0,   -- paise
  opening_bank BIGINT NOT NULL DEFAULT 0,   -- paise
  primary BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Settings (key-value, one row per company or global)
CREATE TABLE settings (
  id VARCHAR(64) PRIMARY KEY DEFAULT 'global',
  company_id VARCHAR(64) REFERENCES companies(id),
  store_name VARCHAR(255),
  tagline VARCHAR(255),
  address TEXT,
  phone VARCHAR(50),
  invoice_prefix VARCHAR(16) DEFAULT 'INV',
  next_invoice_number INTEGER NOT NULL DEFAULT 1,
  receipt_width VARCHAR(4) DEFAULT '80',   -- '80' or '58'
  currency VARCHAR(8) DEFAULT 'INR',
  language VARCHAR(8) DEFAULT 'en',
  low_stock_threshold INTEGER DEFAULT 5,
  cashier VARCHAR(100) DEFAULT 'Counter 1',
  thank_you_message TEXT,
  terms TEXT,
  enable_round_off BOOLEAN DEFAULT FALSE,
  store_logo TEXT,                          -- data URL or file path
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Categories
CREATE TABLE categories (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(name)
);

-- Products
CREATE TABLE products (
  id VARCHAR(64) PRIMARY KEY,
  product_id VARCHAR(64) NOT NULL,
  barcode VARCHAR(64),
  name VARCHAR(255) NOT NULL,
  name_ta TEXT,
  category VARCHAR(100),
  brand VARCHAR(100) DEFAULT 'Unbranded',
  unit VARCHAR(32) DEFAULT 'Piece',
  purchase_price BIGINT NOT NULL DEFAULT 0,   -- paise
  selling_price BIGINT NOT NULL DEFAULT 0,    -- paise
  mrp BIGINT NOT NULL DEFAULT 0,              -- paise
  stock NUMERIC(12,3) NOT NULL DEFAULT 0,     -- decimal ok for Kg/Litre
  min_stock INTEGER NOT NULL DEFAULT 0,
  expiry_date DATE,
  discount_type VARCHAR(16) DEFAULT 'percent',
  discount_value BIGINT NOT NULL DEFAULT 0,   -- paise or percent number
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(product_id),
  UNIQUE(barcode)
);

-- Customers
CREATE TABLE customers (
  id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(32) NOT NULL,
  name VARCHAR(255) NOT NULL,
  name_ta TEXT,
  phone VARCHAR(50) NOT NULL,
  area VARCHAR(255),
  preferred_language VARCHAR(8) DEFAULT 'en',
  email VARCHAR(255),
  address TEXT,
  company_id VARCHAR(64) REFERENCES companies(id),
  opening_balance BIGINT NOT NULL DEFAULT 0,  -- paise
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(code)
);

-- Suppliers
CREATE TABLE suppliers (
  id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(32) NOT NULL,
  name VARCHAR(255) NOT NULL,
  contact_person VARCHAR(255),
  phone VARCHAR(50) NOT NULL,
  email VARCHAR(255),
  address TEXT,
  company_id VARCHAR(64) REFERENCES companies(id),
  opening_balance BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(code)
);

-- Payment types
CREATE TABLE payment_types (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(64) NOT NULL,
  account VARCHAR(16) NOT NULL DEFAULT 'cash',  -- 'cash' or 'bank'
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Expense categories
CREATE TABLE expense_categories (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  color VARCHAR(32) DEFAULT 'slate',
  custom BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(name)
);

-- Sales (invoices)
CREATE TABLE sales (
  id VARCHAR(64) PRIMARY KEY,
  client_id VARCHAR(128),
  invoice_no VARCHAR(64) NOT NULL,
  date TIMESTAMPTZ NOT NULL,
  document_language VARCHAR(8) DEFAULT 'en',
  customer_id VARCHAR(64) REFERENCES customers(id),
  cashier VARCHAR(100),
  subtotal BIGINT NOT NULL DEFAULT 0,      -- paise
  gross_total BIGINT NOT NULL DEFAULT 0,
  item_discount BIGINT NOT NULL DEFAULT 0,
  bill_discount BIGINT NOT NULL DEFAULT 0,
  bill_discount_mode VARCHAR(16) DEFAULT 'pct',
  bill_discount_value BIGINT NOT NULL DEFAULT 0,
  bill_discount_pct NUMERIC(6,2) DEFAULT 0,
  round_off BIGINT NOT NULL DEFAULT 0,
  total BIGINT NOT NULL DEFAULT 0,          -- paise, final charged
  payment_method VARCHAR(16) NOT NULL,      -- cash|upi|card|split|debt
  payment_received BIGINT NOT NULL DEFAULT 0,
  payment_change BIGINT NOT NULL DEFAULT 0,
  payment_advance BIGINT NOT NULL DEFAULT 0,
  payment_advance_method VARCHAR(16),
  payment_status VARCHAR(16) NOT NULL DEFAULT 'paid',
  amount_paid BIGINT NOT NULL DEFAULT 0,
  balance_due BIGINT NOT NULL DEFAULT 0,
  due_date TIMESTAMPTZ,
  status VARCHAR(32) NOT NULL DEFAULT 'completed',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  company_id VARCHAR(64) REFERENCES companies(id),
  UNIQUE(invoice_no)
);

-- Sale line items
CREATE TABLE sale_items (
  id VARCHAR(64) PRIMARY KEY,
  sale_id VARCHAR(64) REFERENCES sales(id) ON DELETE CASCADE,
  product_id VARCHAR(64) REFERENCES products(id),
  sku VARCHAR(64),
  barcode VARCHAR(64),
  name VARCHAR(255),
  name_ta TEXT,
  unit VARCHAR(32),
  qty NUMERIC(12,3) NOT NULL,
  price BIGINT NOT NULL,     -- paise
  mrp BIGINT NOT NULL,
  cost_price BIGINT NOT NULL,
  discount_mode VARCHAR(16),
  discount_value BIGINT NOT NULL DEFAULT 0,
  discount_pct NUMERIC(6,2) DEFAULT 0,
  discount_amount BIGINT NOT NULL DEFAULT 0,
  line_total BIGINT NOT NULL  -- paise
);

-- Payment splits (for split payments)
CREATE TABLE payment_splits (
  id VARCHAR(64) PRIMARY KEY,
  sale_id VARCHAR(64) REFERENCES sales(id) ON DELETE CASCADE,
  method VARCHAR(16) NOT NULL,
  amount BIGINT NOT NULL
);

-- Debt collections (installments)
CREATE TABLE debt_collections (
  id VARCHAR(64) PRIMARY KEY,
  sale_id VARCHAR(64) REFERENCES sales(id) ON DELETE CASCADE,
  date TIMESTAMPTZ NOT NULL,
  amount BIGINT NOT NULL,   -- paise
  method VARCHAR(16) NOT NULL
);

-- Sale returns
CREATE TABLE sale_returns (
  id VARCHAR(64) PRIMARY KEY,
  return_no VARCHAR(64) NOT NULL,
  sale_id VARCHAR(64) REFERENCES sales(id),
  invoice_no VARCHAR(64),
  customer_id VARCHAR(64) REFERENCES customers(id),
  date TIMESTAMPTZ NOT NULL,
  refund BIGINT NOT NULL DEFAULT 0,   -- paise
  refund_method VARCHAR(16),
  reason TEXT,
  status VARCHAR(16) DEFAULT 'partial',  -- full|partial
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  company_id VARCHAR(64) REFERENCES companies(id),
  UNIQUE(return_no)
);

-- Return items
CREATE TABLE return_items (
  id VARCHAR(64) PRIMARY KEY,
  return_id VARCHAR(64) REFERENCES sale_returns(id) ON DELETE CASCADE,
  product_id VARCHAR(64),
  name VARCHAR(255),
  barcode VARCHAR(64),
  unit VARCHAR(32),
  qty NUMERIC(12,3) NOT NULL,
  price BIGINT NOT NULL,
  refund BIGINT NOT NULL
);

-- Purchases
CREATE TABLE purchases (
  id VARCHAR(64) PRIMARY KEY,
  purchase_no VARCHAR(64) NOT NULL,
  company_id VARCHAR(64) REFERENCES companies(id),
  supplier_id VARCHAR(64) REFERENCES suppliers(id),
  supplier_name VARCHAR(255),
  date TIMESTAMPTZ NOT NULL,
  items JSONB NOT NULL DEFAULT '[]',
  subtotal BIGINT NOT NULL DEFAULT 0,
  total BIGINT NOT NULL DEFAULT 0,
  notes TEXT,
  payment_status VARCHAR(32) DEFAULT 'paid',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(purchase_no)
);

-- Stock movements (append-only ledger)
CREATE TABLE stock_movements (
  id VARCHAR(64) PRIMARY KEY,
  product_id VARCHAR(64) REFERENCES products(id),
  date TIMESTAMPTZ NOT NULL,
  type VARCHAR(32) NOT NULL,   -- opening|purchase|sale|return|adjustment|import
  qty NUMERIC(12,3) NOT NULL,  -- signed
  balance NUMERIC(12,3) NOT NULL,
  ref VARCHAR(128),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Expenses
CREATE TABLE expenses (
  id VARCHAR(64) PRIMARY KEY,
  voucher_no VARCHAR(64) NOT NULL,
  company_id VARCHAR(64) REFERENCES companies(id),
  date TIMESTAMPTZ NOT NULL,
  category_id VARCHAR(64) REFERENCES expense_categories(id),
  category_name VARCHAR(100),
  items JSONB NOT NULL DEFAULT '[]',
  sub_total BIGINT NOT NULL DEFAULT 0,
  discount BIGINT NOT NULL DEFAULT 0,
  charges BIGINT NOT NULL DEFAULT 0,
  round_off BIGINT NOT NULL DEFAULT 0,
  total BIGINT NOT NULL DEFAULT 0,
  payment_type VARCHAR(100),
  payments JSONB NOT NULL DEFAULT '[]',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(voucher_no)
);

-- Incomes
CREATE TABLE incomes (
  id VARCHAR(64) PRIMARY KEY,
  voucher_no VARCHAR(64) NOT NULL,
  company_id VARCHAR(64) REFERENCES companies(id),
  date TIMESTAMPTZ NOT NULL,
  category VARCHAR(100) NOT NULL,
  amount BIGINT NOT NULL DEFAULT 0,
  payment_type VARCHAR(100),
  payment_type_id VARCHAR(64),
  account VARCHAR(16) DEFAULT 'cash',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(voucher_no)
);

-- Payments (cash-in/cash-out vouchers)
CREATE TABLE payments (
  id VARCHAR(64) PRIMARY KEY,
  company_id VARCHAR(64) REFERENCES companies(id),
  direction VARCHAR(8) NOT NULL,   -- 'in' or 'out'
  voucher_no VARCHAR(64) NOT NULL,
  date TIMESTAMPTZ NOT NULL,
  party_id VARCHAR(64),
  party_name VARCHAR(255),
  amount BIGINT NOT NULL DEFAULT 0,
  method VARCHAR(64),
  payment_type_id VARCHAR(64),
  account VARCHAR(16) DEFAULT 'cash',
  reference TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(voucher_no)
);

-- Trade documents (non-posting)
CREATE TABLE documents (
  id VARCHAR(64) PRIMARY KEY,
  type VARCHAR(32) NOT NULL,       -- estimate|proforma|sale-order|challan|purchase-order|purchase-return
  doc_no VARCHAR(64) NOT NULL,
  company_id VARCHAR(64) REFERENCES companies(id),
  date TIMESTAMPTZ NOT NULL,
  party_id VARCHAR(64),
  party_name VARCHAR(255),
  party_kind VARCHAR(16),          -- customer|supplier
  items JSONB NOT NULL DEFAULT '[]',
  subtotal BIGINT NOT NULL DEFAULT 0,
  total BIGINT NOT NULL DEFAULT 0,
  notes TEXT,
  from_address TEXT,
  to_address TEXT,
  status VARCHAR(16) DEFAULT 'open',  -- open|closed
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  converted_sale_id VARCHAR(64),
  converted_invoice_no VARCHAR(64)
);

-- Parked bills (cart snapshots)
CREATE TABLE parked_bills (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(255),
  items JSONB NOT NULL DEFAULT '[]',
  customer_id VARCHAR(64) REFERENCES customers(id),
  note TEXT,
  bill_discount JSONB DEFAULT '{"mode":"pct","value":0}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Sticker print jobs (audit, optional)
CREATE TABLE sticker_prints (
  id VARCHAR(64) PRIMARY KEY,
  product_id VARCHAR(64) REFERENCES products(id),
  sheet_width_mm NUMERIC(8,2) NOT NULL,
  sheet_height_mm NUMERIC(8,2) NOT NULL,
  label_width_mm NUMERIC(8,2) NOT NULL,
  count INTEGER NOT NULL,
  sheets INTEGER NOT NULL,
  printed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  company_id VARCHAR(64) REFERENCES companies(id)
);

-- Indexes
CREATE INDEX idx_sales_date ON sales(date);
CREATE INDEX idx_sales_customer ON sales(customer_id);
CREATE INDEX idx_sales_invoice ON sales(invoice_no);
CREATE INDEX idx_sale_items_sale ON sale_items(sale_id);
CREATE INDEX idx_stock_movements_product ON stock_movements(product_id);
CREATE INDEX idx_stock_movements_date ON stock_movements(date);
CREATE INDEX idx_purchases_date ON purchases(date);
CREATE INDEX idx_expenses_date ON expenses(date);
CREATE INDEX idx_incomes_date ON incomes(date);
CREATE INDEX idx_documents_type ON documents(type);
CREATE INDEX idx_debt_collections_sale ON debt_collections(sale_id);
```

## Counters (for sequential numbering)

Instead of scanning rows each time, maintain a counters table:

```sql
CREATE TABLE counters (
  id VARCHAR(64) PRIMARY KEY,
  prefix VARCHAR(16) NOT NULL,
  year INTEGER NOT NULL,
  last_number INTEGER NOT NULL DEFAULT 0,
  UNIQUE(prefix, year)
);
```

Invoice number: `PREFIX-YYYY-NNNN` where NNNN = last_number + 1, incremented atomically within a transaction.

## Migrations

Use a migration tool (Flyway, Alembic, or `pg-migrations`). Schema version = 4 (matches frontend `SCHEMA_VERSION`).

Migration strategy:
1. `V1__initial_schema.sql` — all tables above
2. `V2__seed_companies.sql` — default company + settings
3. `V3__seed_data.sql` — 100 products, 10 customers, 5 suppliers, sample sales/purchases/expenses
4. `V4__sticker_prints.sql` — sticker_prints table

On application startup, run pending migrations. Frontend `normalizeState` handles reshaping stored JSON; backend equivalent: `ALTER TABLE` / data migration scripts for schema changes.

## ACID Rules for Sale Recording

Record sale in one transaction:

```
BEGIN;
  -- 1. Lock products for update (prevent oversell)
  SELECT * FROM products WHERE id = ANY(line product_ids) FOR UPDATE;

  -- 2. Validate stock per product
  -- 3. Compute totals (integer paise, proportional bill-discount allocation)
  -- 4. Insert sale row
  -- 5. Insert sale_items
  -- 6. Insert payment_splits (if split)
  -- 7. Insert stock_movements (type=sale, qty negative)
  -- 8. Update products.stock = stock - qty
  -- 9. Increment invoice counter
  -- 10. If debt: insert sale with balance_due, due_date
COMMIT;
```

If any validation fails → ROLLBACK, return `fieldErrors`.

## Debt Collection Transaction

```
BEGIN;
  -- Lock sale row
  -- amount <= balance_due
  -- Update amount_paid += amount, balance_due -= amount
  -- payment_status = 'paid' if balance_due = 0 else 'partial'
  -- Insert debt_collections row
COMMIT;
```

## Stock Movement Constraints

- `stock_movements.qty` is signed: negative for sale/out, positive for purchase/in/return/adjustment-in
- `balance` = stock after applying this movement
- Never update an existing movement; append new rows only
- A sale that drives stock below 0 is rejected entirely

## Testing Approach

### Unit Tests (pure functions, no DB)
Mirror frontend test structure:
- `calcLine` / `computeBillTotals` — line discounts, bill discounts, round-off, no tax
- `validatePayment` — cash received, split sum, debt validation
- `validateStock` — per-product stock check
- `stockStatus` — out/low/ok thresholds
- `debtRows` / `customerDebt` — overdue calculation (7-day term)
- `buildSale` / `buildReturn` — atomic sale/return construction
- `applyStockMoves` — negative stock guard
- Invoice numbering — `PREFIX-YYYY-NNNN`, uniqueness

### Integration Tests (with test DB)
- Record sale → verify stock decreased, movements appended, invoice counter incremented
- Record sale with insufficient stock → 400 error, stock unchanged
- Debt collection → balance_due decreases, payment_status flips to `paid` at zero
- Return → remaining qty enforced, refund computed, sale status updated
- Purchase → stock increased, purchase_price updated
- Duplicate `clientId` → returns existing sale (idempotent)

### Contract Tests (frontend ↔ backend)
Verify JSON field names match frontend expectations exactly:
- `payment_status`, `amount_paid`, `balance_due`, `due_date`
- `bill_discount_mode`, `bill_discount_value`, `bill_discount_pct`
- `document_language`, `name_ta`
- All amounts in paise (integers)

### Performance
- Stock movements table grows fast; index on `(product_id, date)`
- Sales index on `(date, customer_id)` for reports
- Consider archiving movements older than 2 years

---

## Part 5 will cover deployment (Docker, environment variables), Electron printing/USB HID considerations, and go-live checklist.
