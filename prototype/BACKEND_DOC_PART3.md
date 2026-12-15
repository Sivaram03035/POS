# POS Prototype — Backend Development Guide (Part 3: Frontend Integration, WebSocket, Print, Stickers)

## Frontend Integration Points

The frontend is a Vite + React SPA. It talks to backend via `fetch` (REST) and WebSocket. API client lives under `src/api/` (hand-written or generated). Base URL defaults to same origin; Electron renderer talks directly over `fetch`/WebSocket.

### Auth
Prototype has no auth (single-user desktop). Backend should add session/token auth. Frontend stores token in memory; refresh on reload.

### Base Path
`/api/v1` — all REST endpoints.

---

## WebSocket Real-time Events

Single WebSocket hub for live sale/stock events. Backend broadcasts on every stock-changing mutation. Frontend subscribes and updates zustand store reactively.

### Connect
`ws://<host>/api/v1/ws` (or `wss://`). Send `{ type: "subscribe", channels: ["sales", "stock", "debts"] }` after auth.

### Server → Client Events

| Event | Payload | Trigger |
|-------|---------|---------|
| `sale.created` | `{ sale, stockMoves }` | sale recorded |
| `sale.updated` | `{ sale }` | debt collection / status change |
| `stock.moved` | `{ productId, qty, balance, type, ref }` | any stock movement |
| `debt.updated` | `{ saleId, balanceDue, paymentStatus }` | installment collected |
| `purchase.created` | `{ purchase, stockMoves }` | purchase recorded |
| `return.created` | `{ ret, stockMoves }` | return recorded |
| `settings.updated` | `{ settings }` | settings changed |
| `company.switched` | `{ companyId }` | active company changed |

### Client → Server Messages

| Message | Payload | Purpose |
|---------|---------|---------|
| `subscribe` | `{ channels: string[] }` | join channels |
| `ack` | `{ eventId }` | acknowledge receipt |

Frontend re-renders Billing cart total, Dashboard KPIs, Inventory stock badges, and Debt overdue counts on these events.

---

## Print Formats

### A4 Tax Invoice
- Page: `210mm × 297mm`, margin `12mm`
- Contents: store logo + name + address + tagline, invoice number, date, customer, itemized table (qty, name, price, discount, total), subtotal, discounts, tax (0), round-off, grand total, payment method, cashier, terms, thank-you message
- Language: English or Tamil (store's `document_language`)

### Thermal Receipt (58mm or 80mm)
- Page: `58mm auto` or `80mm auto`, margin `2mm`
- Contents: store name, address, phone, invoice number, date, items (name × qty = total), subtotal, discounts, grand total, payment, cashier, thank-you message
- Width selected in Settings (`receiptWidth`)

### Print Endpoint (optional backend)
Backend does not generate PDF; frontend renders HTML/CSS and calls `window.print()`. If backend PDF generation is needed later, expose `POST /api/v1/print/invoice` accepting `{ saleId, mode: 'a4'\|'receipt', receiptWidth }` returning PDF bytes.

### Print-safe CSS
Frontend adds `data-print='a4'`\|`'receipt'`\|`'sticker'` on `<html>`; print media query hides everything except `#print-root`. Printed output is always white paper/dark ink regardless of dark mode.

---

## Sticker Print Flow (Inventory)

### Endpoint
None currently — frontend computes layout and prints via browser. Backend should store sticker print jobs for audit if required.

### Frontend Layout Logic (`src/utils/stickerLayout.js`)

Label widths: 58mm or 80mm. Sheet size can be any dimension. Grid = `floor(sheetWidth / labelWidth)` columns × `floor(sheetHeight / labelHeight)` rows. Only whole labels placed; final sheet carries only requested count (no placeholders).

Presets:
- A4: 210 × 297 mm → 3 cols × 9 rows = 27 labels (58mm), 2 cols × 9 rows = 18 labels (80mm)
- A5: 148 × 210 mm → 2 cols × 7 rows = 14 labels (58mm)
- 100 × 150 mm → 1 col × 3 rows = 3 labels (58mm)
- 58 × 100 mm roll → 1 col × 3 rows = 3 labels (58mm)
- 80 × 100 mm roll → 1 col × 3 rows = 3 labels (80mm)
- 80 × 150 mm roll → 1 col × 5 rows = 5 labels (80mm)

### Sticker Content (per label)
1. Store logo (or initials fallback mark)
2. Store name (uppercase)
3. Product name (2 lines max, Tamil if language = ta)
4. Barcode (Code 128, scannable, value = product barcode or product_id)
5. MRP (right)
6. Selling price (right, highlighted blue)

### Print invocation
`printStickerSheet({ sheetWidthMm, sheetHeightMm })` sets `@page { size: Wmm Hmm; margin: 0; }`, sets `data-print='sticker'`, calls `window.print()`.

### Backend consideration
If storing sticker print jobs: table `sticker_prints` { id, productId, sheetWidthMm, sheetHeightMm, labelWidthMm, count, sheets, printedAt, companyId }.

---

## Customer Selection at Top (POS & Mobile POS)

### Walk-in checkbox
- Checkbox "Walk-in customer" — when checked, customer picker hidden, `customerId = null`, bill is walk-in
- When unchecked, customer picker shows

### Customer dropdown
- "Select customer" dropdown listing all customers as `Name · Phone`
- Selecting one sets `customerId`, hides walk-in

### Add new customer inline
- Fields: Name (required), Tamil name (optional), Phone (required), Area (required), Preferred bill language (en/ta)
- "Add as new customer" creates and selects automatically

### Selected customer badge
- Shows store name + phone + area; "Change" button to edit
- If language = ta, shows Tamil name

---

## Frontend State Shape (what backend must replicate)

Single zustand store `useAppStore` with these top-level keys:

```
schemaVersion, seeded, demo,
products[], categories[], customers[], suppliers[],
purchases[], sales[], returns[], stockMovements[], parkedBills[],
companies[], activeCompanyId,
expenseCategories[], paymentTypes[],
expenses[], incomes[], documents[], payments[],
settings, counters, meta
```

Every mutation writes to LocalStorage (debounced 250ms). Backend equivalent: write to PostgreSQL transactionally, then broadcast WebSocket event.

---

## API Client Conventions (frontend)

- All money sent/received as integer paise
- Dates as ISO strings
- Empty arrays `[]` not `null` for collections
- Errors: `{ ok: false, error: "message", fieldErrors: { field: "message" } }`
- Success: `{ ok: true, ...payload }`

---

## Sample Data (Deterministic)

100 products, 10 customers, 5 suppliers, mixed recent sales (paid/partial/unpaid debt), mixed purchases, expenses, incomes. All monetary values in paise. Backend seed script should produce identical dataset for demo.

### Customers (sample)
| Name | Phone | Address | Language | Opening Balance |
|------|-------|---------|----------|-----------------|
| Ramesh Kumar | 9840012345 | 12, Anna Salai, Chennai 600002 | ta | ₹2,500 |
| Fathima Begum | 9841122334 | 4/77, Big Street, Triplicane | ta | ₹0 |
| Suresh Menon | 9445566778 | 22, NSC Bose Road | en | ₹4,800 |
| Anitha Store | 9789012345 | 88, Bazaar Road, Mylapore | ta | ₹12,000 |
| Mohammed Irfan | 9600123456 | 5, Peters Road, Royapettah | ta | ₹0 |
| Lakshmi Narayanan | 9444332211 | 17, Gandhi Nagar, Adyar | ta | ₹0 |
| Priya Darshini | 9884455667 | 3A, Lake View Road, Nungambakkam | en | ₹800 |
| Hotel Saravana | 9840099887 | 45, Usman Road, T. Nagar | ta | ₹22,000 |
| Karthik Raja | 9500778899 | 9, Kamaraj Salai, Saidapet | en | ₹0 |
| Deepa Traders | 9789900112 | 120, Mint Street, Sowcarpet | ta | ₹6,000 |

### Suppliers (sample)
Sri Balaji Packaging, Chennai Paper Mart, Southern Foods Dist., Aaliya Wholesale, Clean Home Supplies.

---

## Part 4 will cover database schema (DDL), migration strategy, and testing approach.
