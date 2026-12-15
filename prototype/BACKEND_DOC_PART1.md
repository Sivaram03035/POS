# POS Prototype — Backend Development Guide (Part 1: Overview, Entities, Money)

## Overview

The frontend prototype is a frontend-only LocalStorage app (React + Vite + Tailwind + Zustand). All business logic lives in pure JS functions under `src/services/` and `src/utils/`, orchestrated by a single Zustand store at `src/store/useAppStore.js`.

Backend equivalent: replace LocalStorage persistence with a PostgreSQL database and expose REST/WebSocket APIs. Keep all arithmetic identical (integer paise, no GST, proportional bill-discount allocation, stock movements as an append-only ledger).

---

## Money Convention (Critical)

All monetary values are stored as **integer paise** (1/100 INR). Never store floats/decimals for money.

- `toPaise(rupees)` → integer paise (rounds half-up)
- `toRupees(paise)` → rupee number
- `fmtINR(paise)` → formatted string like `₹1,23,456.78`
- `parseMoneyToPaise(input)` → parses user input tolerating `₹`, commas, spaces

Example: ₹350.00 → `35000` paise. GST rate 18% on ₹100 → tax = `round((10000 * 18) / 100)` = `1800` paise.

No GST is currently applied (tax is always 0). The `gst.js` file exists with full GST engine (rates 0/5/12/18/28, inclusive/exclusive) but is not wired into billing — it is available if the backend needs tax support later.

---

## Data Entities

### Product

| Field | Type | Notes |
|-------|------|-------|
| id | string | `uid('p')` → `p-<random>` |
| product_id | string | SKU, e.g. `CUP-001`, unique |
| barcode | string | 13-digit, unique, optional |
| name | string | required |
| name_ta | string | Tamil transliteration, optional |
| category | string | e.g. `Beverages`, `Grocery` |
| brand | string | default `Unbranded` |
| unit | string | `Piece|Packet|Box|Bundle|Roll|Bottle|Kg|Litre|Dozen|Set` |
| purchase_price | int (paise) | cost price |
| selling_price | int (paise) | shelf price |
| mrp | int (paise) | defaults to selling_price |
| stock | int | decimal qty supported (Kg/Litre) |
| min_stock | int | low-stock alert |
| expiry_date | string | `YYYY-MM-DD`, optional |
| discount_type | string | `percent`\|`amount` |
| discount_value | int (paise) or number | if percent: 0-100; if amount: paise |
| created_at | ISO string |
| updated_at | ISO string |
| is_sample | boolean | demo flag |

Stock validation: a sale line cannot exceed current stock. Stock goes negative → error. Movements are append-only (never mutate stock directly).

### Customer

| Field | Type | Notes |
|-------|------|-------|
| id | string | `uid('c')` |
| code | string | `CUST-001`, sequential |
| name | string | required |
| name_ta | string | Tamil name |
| phone | string | required, unique-ish |
| area | string | required |
| preferred_language | `en`\|`ta` |
| email | string | optional |
| address | string | multi-line supported |
| company_id | string | FK to company |
| opening_balance | int (paise) |
| created_at | ISO string |

Validation: name, phone, area required; phone must match `/^[+]?[\d][\d\s-]{7,15}$/`; email optional but validated.

### Supplier

| Field | Type | Notes |
|-------|------|-------|
| id | string | `uid('s')` |
| code | string | `SUP-001` |
| name | string | required |
| contact_person | string |
| phone | string | required |
| email | string | optional |
| address | string |
| company_id | string |
| opening_balance | int (paise) |
| created_at | ISO string |

Cannot delete if purchases reference it.

### Company (multi-tenant profile)

| Field | Type | Notes |
|-------|------|-------|
| id | string | `uid('co')`, e.g. `co-001` |
| name | string | store name |
| tagline | string |
| email | string |
| phone | string |
| address | string |
| opening_cash | int (paise) |
| opening_bank | int (paise) |
| primary | boolean |
| created_at | ISO string |

At least one company must exist; one is primary. Switching company re-points `settings.storeName` to company name.

### Sale (Invoice)

| Field | Type | Notes |
|-------|------|-------|
| id | string | `sale-<random>` |
| client_id | string | dedupe id for cart |
| invoice_no | string | `INV-YYYY-0001`, sequential per prefix |
| date | ISO string |
| document_language | `en`\|`ta` |
| customer_id | string | nullable (walk-in = null) |
| cashier | string | default `Counter 1` |
| items | array | sale line items |
| subtotal | int (paise) |
| gross_total | int (paise) |
| item_discount | int (paise) |
| bill_discount | int (paise) |
| bill_discount_mode | `pct`\|`amt` |
| bill_discount_value | int |
| bill_discount_pct | number |
| round_off | int (paise) |
| total | int (paise) | final charged amount |
| payment | object | see Payment below |
| payment_status | `paid`\|`partial`\|`unpaid` |
| amount_paid | int (paise) |
| balance_due | int (paise) |
| due_date | ISO string | for debt sales |
| status | `completed`\|`partially_returned`\|`returned` |
| created_at | ISO string |
| company_id | string |

### Sale Line Item

| Field | Type | Notes |
|-------|------|-------|
| productId | string | FK to product |
| sku | string | product_id snapshot |
| barcode | string | snapshot |
| name | string | snapshot |
| name_ta | string | Tamil snapshot |
| unit | string | snapshot |
| qty | number | decimal ok |
| price | int (paise) | selling_price snapshot |
| mrp | int (paise) | snapshot |
| cost_price | int (paise) | purchase_price snapshot |
| discount_mode | `pct`\|`amt` |
| discount_value | int |
| discount_pct | number |
| discount_amount | int (paise) |
| line_total | int (paise) | net after discounts |

### Payment

| Field | Type | Notes |
|-------|------|-------|
| method | `cash`\|`upi`\|`card`\|`split`\|`debt` |
| splits | array | for split: `[{method, amount}]` |
| received | int (paise) | cash tendered |
| change | int (paise) |
| advance | int (paise) | for debt: advance collected at billing |
| advance_method | `cash`\|`upi`\|`card` |
| collections | array | later installment collections `{id, date, amount, method}` |

Payment validation: cash received must cover total; split tenders must sum to total and use only cash/upi/card; debt method requires customer.

### Sale Return

| Field | Type | Notes |
|-------|------|-------|
| id | string | `ret-<random>` |
| return_no | string | `INV-R001` |
| sale_id | string | FK to sale |
| invoice_no | string | source invoice |
| customer_id | string |
| date | ISO string |
| items | array | `{productId, name, barcode, unit, qty, price, refund}` |
| refund | int (paise) | total refund |
| refund_method | `cash`\|`upi`\|`card` |
| reason | string |
| status | `full`\|`partial` |
| created_at | ISO string |
| company_id | string |

Return rule: per product, returned qty ≤ remaining (qty − already returned). Refund apportioned from stored line_total.

### Purchase

| Field | Type | Notes |
|-------|------|-------|
| id | string | `pur-<random>` |
| purchase_no | string | `PUR-YYYY-0001` |
| company_id | string |
| supplier_id | string |
| supplier_name | string |
| date | ISO string |
| items | array | `{productId, name, barcode, unit, qty, purchase_price, line_total}` |
| subtotal | int (paise) |
| total | int (paise) |
| notes | string |
| payment_status | `paid`\|... |
| created_at | ISO string |

Purchase increases stock and updates product.purchase_price. Broken legacy rows (zero totals) are auto-repaired on load.

### Stock Movement (append-only ledger)

| Field | Type | Notes |
|-------|------|-------|
| id | string | `mv-<random>` |
| productId | string | FK |
| date | ISO string |
| type | `opening`\|`purchase`\|`sale`\|`return`\|`adjustment`\|`import` |
| qty | number | signed delta |
| balance | number | stock after move |
| ref | string | invoice_no / purchase_no / ref |
| note | string |

Status: `out` (stock ≤ 0), `low` (stock ≤ min_stock or threshold 5), `ok` otherwise.

### Expense Voucher

| Field | Type | Notes |
|-------|------|-------|
| id | string | `exp-<random>` |
| voucher_no | string | `EXP-YYYY-0001` |
| company_id | string |
| date | ISO string |
| category_id | string |
| category_name | string |
| items | array | `{name, qty, rate, amount}` (rate in paise) |
| sub_total | int (paise) |
| discount | int (paise) |
| charges | int (paise) |
| round_off | int (paise) |
| total | int (paise) |
| payment_type | string |
| payments | array | `{type_id, type_name, account, amount}` |
| notes | string |
| created_at | ISO string |
| updated_at | ISO string |

Payment amounts must sum to total. Account: `cash` or `bank` based on payment type.

### Income

| Field | Type | Notes |
|-------|------|-------|
| id | string | `inc-<random>` |
| voucher_no | string | `INC-YYYY-0001` |
| company_id | string |
| date | ISO string |
| category | string | Commission|Interest|Rent Received|Scrap Sale|Other Income |
| amount | int (paise) |
| payment_type | string |
| payment_type_id | string |
| account | `cash`\|`bank` |
| notes | string |
| created_at | ISO string |

### Payment Type

| Field | Type | Notes |
|-------|------|-------|
| id | string | `pt-<random>` |
| name | string | Cash|UPI|Card|Bank Transfer|Cheque |
| account | `cash`\|`bank` |
| created_at | ISO string |

Cannot delete if used by saved documents.

### Expense Category

| Field | Type | Notes |
|-------|------|-------|
| id | string | `ec-<random>` |
| name | string | unique |
| color | string | tailwind tone |
| custom | boolean |
| created_at | ISO string |

Cannot delete if expenses reference it.

### Trade Document (non-posting: estimate, proforma, sale-order, challan, purchase-order, purchase-return)

| Field | Type | Notes |
|-------|------|-------|
| id | string | `doc-<random>` |
| type | string | key from DOC_TYPES |
| doc_no | string | prefixed sequential |
| company_id | string |
| date | ISO string |
| party_id | string | customer or supplier FK |
| party_name | string |
| party_kind | `customer`\|`supplier` |
| items | array | `{productId, name, qty, price, line_total}` |
| subtotal | int (paise) |
| total | int (paise) |
| notes | string |
| from | string | challan from-address |
| to | string | challan to-address |
| status | `open`\|`closed` |
| created_at | ISO string |
| converted_sale_id | string | when invoiced |
| converted_invoice_no | string |

Documents never move stock. `convertDocumentToSale` raises a credit sale (`method: debt`) and marks document closed.

### Parked Bill (cart snapshot)

| Field | Type | Notes |
|-------|------|-------|
| id | string | `parked-<random>` |
| name | string | label |
| items | array | cart line items |
| customerId | string | nullable |
| note | string |
| billDiscount | object | `{mode, value}` |
| createdAt | ISO string |
| updatedAt | ISO string |

Not persisted to sales until completed. Cart itself is in-memory only (cleared on refresh).

---

## Settings

| Field | Type | Default | Notes |
|-------|------|---------|-------|
| storeName | string | `Aaliya Traders` | printed on invoices |
| tagline | string | `Department Store · Wholesale & Retail` |
| address | string | multi-line | printed on invoices |
| phone | string | `044-2528 4410` |
| invoicePrefix | string | `INV` |
| nextInvoiceNumber | int | 1001 |
| receiptWidth | `80`\|`58` | `80` |
| currency | string | `INR` |
| language | `en`\|`ta` | `en` |
| lowStockThreshold | int | 5 |
| cashier | string | `Counter 1` |
| thankYouMessage | string | |
| terms | string | |
| enableRoundOff | boolean | false |
| storeLogo | string | data URL |
| partiesBannerDismissed | boolean | false |
| created_at | ISO |
| updated_at | ISO |

---

## ID Sequencing

- `uid(prefix)` → `<prefix>-<date.now().toString(36)><4-digit random>`
- Invoice: `PREFIX-YYYY-NNNN` where NNNN runs from `settings.nextInvoiceNumber` (never resets by year)
- Voucher: `PREFIX-YYYY-NNNN` scanned from existing values on load
- Customer code: `CUST-NNN` sequential by count
- Product `product_id`: `<category prefix>-NNN` (e.g. `BEV-001`)

---

## File Reference

- `src/store/useAppStore.js` — single source of truth, all CRUD, persistence (LocalStorage), normalize/validate on load
- `src/services/billingService.js` — `buildSale`, `buildReturn`, `cartTotals`, `validatePayment`, `validateStock`
- `src/utils/billing.js` — `calcLine`, `computeBillTotals` (no tax)
- `src/utils/gst.js` — full GST engine (currently unused)
- `src/services/inventoryService.js` — `applyStockMoves`, `stockStatus`, `inventorySummary`
- `src/services/debtService.js` — `debtRows`, `customerDebt`, `saleBalance`
- `src/services/purchaseService.js` — `recomputePurchaseTotals`, `repairPurchases`
- `src/services/storageService.js` — LocalStorage backup/restore schema
- `src/utils/validation.js` — form validation
- `src/utils/currency.js` — paise/rupee conversion
- `src/utils/invoice.js` — invoice numbering, payment methods
- `src/utils/date.js` — ISO timestamps, date keys, clamping
- `src/config/docTypes.js` — document type definitions
- `src/data/demoData.js` — deterministic seed (100 products, 10 customers, 5 suppliers)

Part 2 will cover API surface, request/response shapes, and stock movement rules.
