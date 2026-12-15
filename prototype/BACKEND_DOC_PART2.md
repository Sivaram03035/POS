# POS Prototype — Backend Development Guide (Part 2: API Surface & Stock Rules)

## API Design Principles

- Stateless REST over JSON. All monetary values are integer paise.
- Every mutation returns `{ ok: boolean, ...payload }` or `{ ok: false, error: string, fieldErrors?: object }`.
- Concurrency: single writer per company (desktop app). Use optimistic locking via `updated_at` if multiple counters are added later.
- Dates: ISO 8601 strings in storage; `YYYY-MM-DD` for date-picker filters.
- IDs: server-generated UUID-like strings (`uid(prefix)`). Client should never supply IDs for creates.

---

## Base Path

`POST /api/v1/{resource}` for creates, `GET /api/v1/{resource}` for lists, `GET /api/v1/{resource}/{id}` for reads, `PUT /api/v1/{resource}/{id}` for updates, `DELETE /api/v1/{resource}/{id}` for deletes.

Auth: none in prototype (single-user desktop). Backend should add session/token auth when deployed.

---

## Products

### List Products
`GET /api/v1/products?category=X&search=Y&status=low|out|ok`

Response:
```json
{
  "products": [
    {
      "id": "p-0001",
      "product_id": "BEV-001",
      "barcode": "8901210035159",
      "name": "Tea Cup",
      "name_ta": "தேநீர் கோப்பை",
      "category": "Beverages",
      "brand": "Aaliya",
      "unit": "Roll",
      "purchase_price": 2700,
      "selling_price": 3500,
      "mrp": 3675,
      "stock": 100,
      "min_stock": 10,
      "expiry_date": null,
      "discount_type": "percent",
      "discount_value": 0,
      "created_at": "2026-01-01T10:00:00Z",
      "updated_at": "2026-01-01T10:00:00Z"
    }
  ],
  "total": 100
}
```

Status filter computes `stockStatus` server-side:
- `out`: stock ≤ 0
- `low`: stock ≤ min_stock (or global threshold 5)
- `ok`: otherwise

### Create Product
`POST /api/v1/products`

Body:
```json
{
  "product_id": "BEV-001",
  "barcode": "8901210035159",
  "name": "Tea Cup",
  "name_ta": "",
  "category": "Beverages",
  "brand": "Aaliya",
  "unit": "Roll",
  "purchase_price": 2700,
  "selling_price": 3500,
  "mrp": 3675,
  "stock": 100,
  "min_stock": 10,
  "expiry_date": null,
  "discount_type": "percent",
  "discount_value": 0
}
```

Validation: name required, product_id unique, barcode unique if present, selling_price ≥ 0, purchase_price ≥ 0, stock ≥ 0, min_stock ≥ 0, discount_value ≤ 100 if percent.

Response: `{ "ok": true, "product": { ...full product with id, created_at... } }`

### Update Product
`PUT /api/v1/products/{id}`

Body: partial product fields. If `stock` changes, create a stock movement of type `adjustment` with delta = new − old, ref `EDIT`.

Response: `{ "ok": true, "product": {...} }`

### Delete Product
`DELETE /api/v1/products/{id}`

Allowed only if no sales reference it. Returns error otherwise.

---

## Customers

### List Customers
`GET /api/v1/customers?search=X`

Response includes `bills`, `spend`, `units`, `last` computed from sales.

### Create Customer
`POST /api/v1/customers`

Body:
```json
{
  "name": "Ramesh Kumar",
  "name_ta": "",
  "phone": "9840012345",
  "area": "12, Anna Salai, Chennai 600002",
  "preferred_language": "en",
  "email": "",
  "address": "12, Anna Salai,\nChennai 600002",
  "opening_balance": 2500
}
```

Validation: name, phone, area required; phone regex `/^[+]?[\d][\d\s-]{7,15}$/`; email optional.

Response: `{ "ok": true, "customer": { ...with id, code CUST-NNN, created_at } }`

### Update / Delete Customer
`PUT /api/v1/customers/{id}` — partial update.
`DELETE /api/v1/customers/{id}` — blocked if any sale references it.

---

## Suppliers

Same pattern as customers. Fields: name, contact_person, phone, email, address, opening_balance. Code `SUP-NNN`. Blocked delete if purchases reference it.

---

## Sales / Billing

### Record Sale (Complete Bill)
`POST /api/v1/sales`

This is the most important endpoint. It is atomic: validate stock → compute totals → write sale → apply stock movements → record movements → increment invoice counter.

Body:
```json
{
  "clientId": "cart-abc123",
  "customerId": "c-001",
  "cashier": "Counter 1",
  "documentLanguage": "en",
  "billDiscount": { "mode": "pct", "value": 5 },
  "roundOffMode": "nearest",
  "payment": {
    "method": "cash",
    "received": 35000,
    "splits": null,
    "advance": 0,
    "advanceMethod": "cash",
    "dueDate": null
  },
  "lines": [
    {
      "productId": "p-0001",
      "qty": 2,
      "discountMode": "pct",
      "discountValue": 10
    }
  ]
}
```

Line fields: `productId`, `qty`, `discountMode` (`pct`\|`amt`), `discountValue` (number or paise).

Payment validation:
- `cash`: `received` ≥ total; change = received − total
- `upi`/`card`: received = total; change = 0
- `split`: splits array with ≥ 2 tenders (cash/upi/card only), sum = total
- `debt`: requires customerId; `advance` collected now (0 to total); balance_due = total − advance; due_date = today + 7 days; payment_status = `paid`/`partial`/`unpaid`

Stock check: sum qty per productId across lines ≤ current stock. Errors returned as `fieldErrors`.

Response success:
```json
{
  "ok": true,
  "sale": {
    "id": "sale-xyz",
    "client_id": "cart-abc123",
    "invoice_no": "INV-2026-1001",
    "date": "2026-12-15T18:30:00Z",
    "document_language": "en",
    "customer_id": "c-001",
    "cashier": "Counter 1",
    "items": [
      {
        "productId": "p-0001",
        "sku": "BEV-001",
        "barcode": "8901210035159",
        "name": "Tea Cup",
        "name_ta": "",
        "unit": "Roll",
        "qty": 2,
        "price": 3500,
        "mrp": 3675,
        "cost_price": 2700,
        "discount_mode": "pct",
        "discount_value": 10,
        "discount_pct": 10,
        "discount_amount": 700,
        "line_total": 6300
      }
    ],
    "subtotal": 7000,
    "gross_total": 7000,
    "item_discount": 700,
    "bill_discount": 315,
    "bill_discount_mode": "pct",
    "bill_discount_value": 5,
    "bill_discount_pct": 5,
    "round_off": 0,
    "total": 6300,
    "payment": {
      "method": "cash",
      "splits": null,
      "received": 6300,
      "change": 0,
      "advance": 0,
      "advance_method": null,
      "collections": []
    },
    "payment_status": "paid",
    "amount_paid": 6300,
    "balance_due": 0,
    "due_date": null,
    "status": "completed",
    "created_at": "2026-12-15T18:30:00Z",
    "company_id": "co-001"
  },
  "stockMoves": [
    { "productId": "p-0001", "qty": -2, "balance": 98 }
  ]
}
```

Dedupe: if `clientId` matches an existing sale, return that sale (idempotent retry).

### Debt Collection (Installment)
`POST /api/v1/sales/{saleId}/collect`

Body: `{ "amount": 2000, "method": "cash", "date": "2026-12-20T10:00:00Z" }`

Rules: amount > 0, amount ≤ balance_due. Updates `amount_paid`, `balance_due`, `payment_status` (`partial`→`paid` when 0). Appends to `payment.collections`.

Response: `{ "ok": true, "sale": {...}, "collection": { "id", "date", "amount", "method" } }`

### List Sales
`GET /api/v1/sales?from=YYYY-MM-DD&to=YYYY-MM-DD&payment=cash&status=completed&customerId=c-001&search=invoice`

### Get Sale
`GET /api/v1/sales/{id}`

---

## Returns

### Create Return
`POST /api/v1/returns`

Body:
```json
{
  "saleId": "sale-xyz",
  "selections": { "p-0001": 1 },
  "refundMethod": "cash",
  "reason": "Damaged"
}
```

Rules: per product, `selections[productId]` ≤ remaining (qty − already returned). Whole-number qty required unless unit is Kilo/Kg/Litre. Refund = line_total × qty / original qty (rounded). Stock movement type `return` increases stock.

Response: `{ "ok": true, "ret": { "return_no", "refund", "items", "status" } }`

Sale status updates: `returned` if all items fully returned, `partially_returned` otherwise.

---

## Purchases

### Create Purchase
`POST /api/v1/purchases`

Body:
```json
{
  "supplierId": "s-001",
  "date": "2026-12-15T10:00:00Z",
  "notes": "Weekly stock",
  "paymentStatus": "paid",
  "items": [
    { "productId": "p-0001", "name": "Tea Cup", "barcode": "...", "unit": "Roll", "qty": 50, "price": 2700 }
  ]
}
```

Effects: creates purchase record with `PUR-YYYY-NNNN`; increases product stock by qty; updates product.purchase_price to this price; creates stock movement type `purchase`.

Response: `{ "ok": true, "purchase": {...} }`

---

## Stock Movements (Read-only)

`GET /api/v1/stock-movements?productId=p-0001`

Returns movements newest first. Fields: id, productId, date, type, qty, balance, ref, note.

Types: `opening`, `purchase`, `sale`, `return`, `adjustment`, `import`.

### Adjust Stock
`POST /api/v1/products/{id}/adjust`

Body: `{ "mode": "in"\|"out"\|"set", "qty": 10, "note": "Stock take" }`

- `in`: stock += qty
- `out`: stock -= qty (blocked if qty > current)
- `set`: stock = qty

Creates movement type `adjustment`, ref `STOCK-TAKE` or `MANUAL`.

---

## Expenses

### List / Create / Update / Delete Expense
Standard CRUD on `/api/v1/expenses`.

Create body:
```json
{
  "categoryId": "ec-rent",
  "date": "2026-12-15T10:00:00Z",
  "items": [{ "name": "Shop rent", "qty": 1, "rate": 18000 }],
  "discount": 0,
  "charges": 0,
  "roundOff": false,
  "payments": [{ "typeId": "pt-cash", "amount": 18000, "account": "cash" }],
  "notes": "Monthly rent"
}
```

Validation: payments sum must equal total; at least one payment with amount > 0; category must exist.

---

## Incomes

Standard CRUD on `/api/v1/incomes`. Category is a free string from fixed list: Commission, Interest, Rent Received, Scrap Sale, Other Income.

---

## Payment Types & Expense Categories

`GET /api/v1/payment-types`, `POST /api/v1/payment-types`, `DELETE /api/v1/payment-types/{id}` (blocked if used).

Same for `/api/v1/expense-categories`.

---

## Companies (Multi-tenant)

`GET /api/v1/companies`, `POST`, `PUT`, `DELETE` (must keep ≥ 1, cannot delete primary).

`POST /api/v1/companies/{id}/switch` — sets active company; updates `settings.storeName` to company name.

---

## Settings

`GET /api/v1/settings`, `PUT /api/v1/settings`

Fields: storeName, tagline, address, phone, invoicePrefix, nextInvoiceNumber, receiptWidth (`80`\|`58`), currency, language, lowStockThreshold, cashier, thankYouMessage, terms, enableRoundOff, storeLogo.

---

## Trade Documents (Non-posting)

`GET /api/v1/documents?type=estimate`, `POST /api/v1/documents`, `PUT /api/v1/documents/{id}/status`, `DELETE`.

Types: estimate, proforma, sale-order, challan, purchase-order, purchase-return.

`POST /api/v1/documents/{id}/convert-to-sale` — raises a credit sale (`method: debt`), marks document closed, sets `converted_sale_id`.

---

## Stock Reorder

`GET /api/v1/reorder` — returns products where stock ≤ min_stock (or threshold 5), with suggested reorder qty.

---

## Stock Movement Rules (Server must enforce)

1. **Append-only**: never update an existing movement. New movement records the resulting `balance`.
2. **Sale**: qty is negative (out). If any line would drive product below zero → reject entire sale with `fieldErrors`.
3. **Purchase**: qty is positive (in). Updates `product.purchase_price`.
4. **Return**: qty is positive (in). Limited by remaining returnable qty.
5. **Adjustment**: `in` adds, `out` subtracts (blocked if > current), `set` replaces.
6. **Import**: positive qty from Excel import.
7. All movements reference a `ref` (invoice_no, purchase_no, return_no, STOCK-TAKE, MANUAL, EXCEL).

---

## Reports (Read-only Aggregates)

`GET /api/v1/reports/dashboard?from=&to=`

Returns: total bills, revenue, discount, profit, avg bill, margin %, daily series (last 14 days), monthly series (last 6 months), top products, low stock count, expiring count, debt summary.

`GET /api/v1/reports/debt` — all credit bills with balance, overdue status, days overdue.

`GET /api/v1/reports/finance-ledger` — unified cash/bank ledger from sales, purchases, returns, expenses, incomes, payments.

---

## Backup / Restore

`POST /api/v1/backup/download` — returns full JSON dump of all tables.
`POST /api/v1/backup/restore` — accepts JSON file, validates schema, replaces all data.

Schema version: 4. Backend should migrate older schemas on load.

---

## Part 3 will cover frontend integration points, WebSocket real-time events, print formats, and the sticker print flow.
