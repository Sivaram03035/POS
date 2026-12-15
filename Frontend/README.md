# POS System — Department Store POS (Admin frontend)

An offline, single-browser point-of-sale and business-books UI for a department
store: billing, stock, purchases, returns, reports, parties, expenses, other
income, debts & installments, cash & bank, trade documents, Excel import/export
and invoice printing. Shelf prices are final — the till adds no extra charges.

Built with React 18 + Vite, Tailwind CSS, Zustand, SheetJS and Recharts. All
state persists to this browser's `localStorage`; a JSON backup/restore keeps
the data portable.

---

## Quick start

```bash
cd Frontend
npm install
npm run dev          # http://localhost:5173
```

Production build:

```bash
npm run build        # emits dist/
npm run preview      # serves the built app
```

Requirements: Node 18+ and a Chromium/Edge/Firefox browser. Nothing else is
installed or contacted.

The app opens straight on **Billing / POS** (`#/billing`), so the till is ready
without a click; the Dashboard lives at `#/dashboard`. It boots with a seeded
sample store. Settings → _Reset to sample data_ brings the bundled catalogue,
customers and bills back; Settings → _Backup_ exports or restores JSON.

---

## Scripts

| Script                  | What it does                                                                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`           | Vite dev server with HMR                                                                                                                |
| `npm run build`         | Production build into `dist/`                                                                                                           |
| `npm run preview`       | Serve the production build locally                                                                                                      |
| `npm test`              | Domain tests (money, billing, debts, returns, expenses, parties, cash book, imports, reports, demo data)                                |
| `npm run test:render`   | Server-renders every screen once, so a broken page fails before you click                                                               |
| `npm run test:dom`      | Drives the real app in a headless DOM (billing, debts, purchases, returns, imports, parties, expenses, payments, documents, mobile POS) |
| `npm run test:all`      | All three suites                                                                                                                        |
| `npm run make:template` | Regenerates `sample-data/products-template.xlsx`                                                                                        |

`npm test` uses only Node's `assert` — no test framework to install. The DOM
suite bundles the app with esbuild and runs it in jsdom, so it needs no browser
and no network.

---

## The core POS modules

| Page                      | What actually works                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Dashboard**             | Today's revenue/bills/units, 30-day trend, payment mix, top products, low-stock and expiring lists, recent bills, one-click jumps.                                                                                                                                                                                                                                                                             |
| **Billing / POS**         | Search by name, SKU, barcode or category; USB scanner auto-add; per-line discounts in ₹ or % (a product can carry a default); stock validation; named customers or one-tap **Walk-in customer**; customer name/phone matching and new-customer creation by area; saved customer bill-language preference; cash/UPI/card/split/debt with change; invoice preview, print and WhatsApp PDF sharing (A4 or 80 mm). |
| **Products**              | Full catalogue with English and Tamil names, editable product IDs generated from product names, optional barcode, barcode label preview, stock badges, add/edit modal, delete guard (products with sales history are blocked), pagination, CSV-style search.                                                                                                                                                   |
| **Categories**            | Category cards with SKU counts, revenue contribution and margin; add/rename/delete with re-assignment guard.                                                                                                                                                                                                                                                                                                   |
| **Inventory**             | Stock-in / stock-out / set-to adjustment with reason notes, low-stock and expiry alerts, valuation at cost and retail, full movement ledger per product.                                                                                                                                                                                                                                                       |
| **Purchases**             | Create a purchase from a supplier, add lines at cost, update stock and cost price, purchase history with payment status.                                                                                                                                                                                                                                                                                       |
| **Suppliers**             | Supplier directory with purchase counts and value, add/edit/delete.                                                                                                                                                                                                                                                                                                                                            |
| **Customers**             | Customer directory with lifetime spend, bill count, last visit, name/phone/area and saved English/Tamil bill-language preference, add/edit/delete, quick link to their bills.                                                                                                                                                                                                                                  |
| **Sales History**         | Filter by date/payment/status/search, bill detail with item lines, reprint A4/receipt, share invoice PDFs through WhatsApp, open return flow.                                                                                                                                                                                                                                                                  |
| **Sales Returns**         | Pick a bill, choose quantities up to what is still returnable, reason and refund method; stock restored, refund pro-rated, return history kept and shareable.                                                                                                                                                                                                                                                  |
| **Reports**               | Range tabs (7/30/90/150 days, all time), revenue and profit trend, category mix, payment breakdown, product ranking, hourly heat, Excel export of any report sheet.                                                                                                                                                                                                                                            |
| **Profit & Loss**         | Separate period-based statement for net sales, cost of goods sold, returns, gross profit, expenses and other income; export to Excel.                                                                                                                                                                                                                                                                          |
| **Excel Import / Export** | Template download, drag-and-drop `.xlsx/.xls/.csv`, preview with invalid-row highlighting, duplicate detection, opt-in updates, import summary; seven export sheets.                                                                                                                                                                                                                                           |
| **Settings**              | Store profile, phone/address, invoice prefix and next number, receipt width, low-stock threshold, round-off, thank-you/terms text, backup/restore/reset, storage health. English/Tamil selection is available in the top bar, persists with settings and translates shared application controls and invoices.                                                                                                  |

---

## The business suite

The books a shop needs alongside the till. Company-specific rows carry a
`company_id`; catalogue and parties stay shared, and the active business is
fixed at the primary profile — there is no profile switcher in the shell.

| Page                         | What actually works                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Parties**                  | One address book over customers and suppliers: You'll Get / You'll Give balances, receivables/payables KPIs, current-month purchase/sale/expense/income totals, Parties / Transactions / Items tabs, add/edit/delete, sample device-contact import.                                                                                                                                                                                                                                                                                                               |
| **Expense**                  | Category cards with running totals and voucher counts, Categories / Items tabs, search and period filters, voucher list with edit/duplicate/delete, inline category creation.                                                                                                                                                                                                                                                                                                                                                                                     |
| **Expense form**             | Voucher number, date/time, category search + inline add, billed items with qty × rate, discount/charges, nearest-rupee round-off, split payments with payment-type creation, Save & New, duplicate/print/share/delete.                                                                                                                                                                                                                                                                                                                                            |
| **Other Income**             | Numbered receipts for commission, rent, scrap or interest, with income head, amount, date, payment mode and delete.                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Debts & Installments**     | Credit bills raised with the Debt payment option, advance and part-payments, due dates, overdue flag once a bill is unpaid for more than a week, a top-bar alert, and a collection sheet that clears the balance. Walk-in bills cannot be put on credit.                                                                                                                                                                                                                                                                                                          |
| **Payment-In / Payment-Out** | Manual party payments outside a bill, with mode, reference and notes; both feed the cash book and can be shared through WhatsApp.                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Cash & Bank**              | Cash book derived from sales, purchases, returns, expenses, income, debt collections and manual payments: opening cash/bank, balances, inflow/outflow, account/direction/date/search filters.                                                                                                                                                                                                                                                                                                                                                                     |
| **Trade documents**          | Estimate, proforma, sale order, **delivery order**, purchase order and purchase return / debit note. They register and print but never move stock or post to ledgers. A sale order or delivery order can be **converted to an invoice** — the invoice then moves stock, starts as a credit bill, and the order is stamped _Invoiced_ so it can never be billed twice. The delivery order printout follows the shop's template: store logo, address and phone, customer, a multi-line **To** then **From** address block, the item list, and only the order total. |
| **Mobile POS**               | Touch tile till with the same products, invoice numbers and stock as the desktop counter; cash/UPI/card with change.                                                                                                                                                                                                                                                                                                                                                                                                                                              |

---

## Billing flow

1. Scan a barcode (scanner acts as a keyboard and presses Enter) or type into
   the search box. A scan adds the product immediately; the search box also
   matches SKU and name.
2. Adjust quantity with `+`/`−`, then set a per-line discount as a percentage
   or a flat rupee amount (the ₹ / % button switches mode). A product can carry
   a default line discount from its product form.
3. Choose an existing customer, add a new one by name/phone/area, or tick
   **Walk-in customer** for an anonymous cash sale. Named customers with
   outstanding credit show their debt and flag anything overdue by more than a
   week.
4. `F2` focuses the scanner/search field. `Ctrl+Enter` (or **Pay**) opens the
   payment sheet.
5. Choose Cash, UPI, Card, Split or **Debt / Installment**. Cash shows the
   change due; split requires the tenders to add up exactly. Debt requires a
   named customer: enter an optional advance, pick a due date (default one
   week) and the unpaid balance is tracked as a receivable.
6. **Complete sale** writes the bill, decrements stock, appends stock
   movements, advances the invoice number and opens the invoice preview. A
   credit bill also writes nothing to the cash book except the advance actually
   collected.
7. Print **A4** or **80 mm** (thermal receipt), or share the invoice PDF via
   WhatsApp; then start a new bill. The cart is deliberately _not_ persisted,
   so a reload can never double-charge a half-finished bill.

Invoice content: store name, address and phone from Settings, invoice number,
date/time, cashier, customer (or `Walk-in customer`), line items, discounts,
round-off (if enabled), grand total, payment mode/tenders, thank-you message and
terms.

---

## Excel import

Template: `sample-data/products-template.xlsx` (also downloadable in-app).

| Column                                   | Notes                                                                                              |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `product_id`                             | Unique SKU. Required. Also matches `sku`, `id`, `item_code`.                                       |
| `barcode`                                | Unique when provided. Text-safe: leading zeros survive. Manual product entry does not require one. |
| `product_name`                           | Required.                                                                                          |
| `category`                               | Created on the fly if new.                                                                         |
| `brand`, `unit`                          | `unit` falls back to `Piece`.                                                                      |
| `purchase_price`, `selling_price`, `mrp` | Rupees in the file, stored as integer paise.                                                       |
| `stock_quantity`, `minimum_stock`        | Integers ≥ 0. Import creates an opening-stock movement.                                            |
| `expiry_date`                            | ISO `YYYY-MM-DD`, `DD-MM-YYYY`, or an Excel date cell.                                             |

Import rules:

- Header aliases are tolerated (`price`, `cost`, `stock`, …), but the canonical
  12 columns are what the template ships.
- Invalid rows are highlighted with per-cell errors and are **never** imported.
- Duplicate barcodes or duplicate product IDs inside one file are rejected.
- A row matching an existing product becomes an opt-in **update** — nothing is
  silently overwritten. Updates only apply to the rows you tick.
- Import runs as a single state update: products, categories and opening-stock
  movements land together, followed by a summary (new / updated / skipped /
  invalid).

Exports: Products, Inventory, Sales history, Purchases, Customers, Low stock,
Daily sales, plus the current report tab.

---

## Money rules

- Every amount in the app is stored as **integer paise**. Conversion happens at
  the edges (`toPaise`, `toRupees`, `parseMoneyToPaise`, `fmtINR`).
- Shelf prices are final. Line discounts in ₹ or % are the only price
  adjustments; the amount payable is the sum of the discounted line totals.
- Returns refund `round(line_total × returned_qty / sold_qty)` per line, so a
  fully returned bill refunds exactly the amount collected.
- Credit bills store the invoice total, the amount paid (advance plus later
  collections) and the balance due. The cash book counts only money actually
  received, never the unpaid remainder.
- Round-off is optional (Settings) and kept as its own invoice field.

---

## Demo data

- 100 products. **62 rows** are lifted from the store's own stock list
  (`Aaliya Traders Stock list.pdf`); missing prices and quantities on that list
  are filled with clearly-sample values. **38** additional retail lines
  (grocery, dairy, household, stationery, personal care) round the catalogue
  out to 100.
- 10 customers, 5 suppliers, 10 purchases, 150 days of bills, opening stock and
  a movement ledger that replays exactly to the stock on hand.
- The demo company `Aaliya Traders` is the fixed active business, with seeded
  expenses, income and trade documents. A second profile remains in older
  saved data but is no longer switchable from the shell.
- Sales returns start empty on purpose so the seeded stock ledger stays
  consistent.
- The extracted PDF table is kept at `scripts/pdf-extraction/pdf-products.json`
  for provenance. The original PDF is never modified.

The seeded catalogue can always be restored from Settings → _Reset to sample
data_.

---

## Where the data lives

- `localStorage` key: `aaliya.department-store.v1`.
- Writes are debounced; Settings → _Storage_ shows size, last save and a manual
  **Save now**.
- **Backup** downloads a JSON file (`{ app, version, exportedAt, counts, data }`)
  — validated on restore, with counts shown before it replaces anything.
- **Reset to sample data** reloads the bundled store; **Clear all data** starts
  an empty store.
- Clearing site data in the browser erases the store. Take a backup first.
- Stored data carries a `schemaVersion`. When the shape of the data changes,
  older records are migrated on load (for example, purchase totals written by an
  earlier build are recomputed from their line items instead of being lost).

---

## Project layout

```
Frontend/
├─ sample-data/products-template.xlsx   import template
├─ scripts/
│  ├─ make-template.mjs                 regenerates the template
│  └─ pdf-extraction/pdf-products.json  source rows used by the demo seed
├─ tests/
│  ├─ run-tests.mjs                     domain assertions
│  ├─ smoke-render.mjs                  renders every screen + invoices
│  └─ interaction.mjs                   jsdom click-through suite
└─ src/
   ├─ App.jsx / main.jsx                HashRouter, boot splash, routes
   ├─ config/nav.js                     sidebar groups and page titles
   ├─ config/docTypes.js                non-posting trade document definitions
   ├─ data/demoData.js                  catalogue, customers, 150-day history
   ├─ data/businessData.js              companies, categories, seeded vouchers
   ├─ store/                            Zustand app store + non-persisted cart
   ├─ services/                         billing, debt, inventory, reports, expenses, parties, finance, Excel, storage
   ├─ utils/                            paise money, invoice nos, dates, validation, billing totals
   ├─ hooks/                            debounce, clock, keyboard-wedge scanner
   ├─ components/                       layout, common UI, modals, invoice, tables
   └─ pages/                            every screen and form
```

`HashRouter` is used so refreshes, `file://` builds and Electron packaging all
work without server rewrites.

---

## Manual acceptance checklist

1. Products → search a barcode; Billing → scan it (or type + Enter) — item is
   added at its shelf price.
2. Add two lines, set a 10% line discount on one and a flat ₹5 discount on the
   other (toggle ₹ / %); check the totals.
3. Tick **Walk-in customer**, pay by split tender and complete the sale. The
   invoice says `Walk-in customer`; change/tender validation rejects a short
   split.
4. Pick a named customer and pay by **Debt / Installment** with no advance. The
   bill appears under Debts & Installments with a due date; collect part of it,
   then the rest, and confirm the balance clears and the cash book only shows the
   collections.
5. Print A4 and 80 mm previews; verify store details and invoice number.
6. Sales History shows the bill; stock on Products/Inventory dropped by the
   sold quantity and a `sale` movement exists.
7. Return one unit; stock returns, refund equals the pro-rated line total, a
   second return cannot exceed the remaining quantity.
8. Reports → 7 days: revenue includes the new bill, and the _Daily revenue_,
   _Monthly trend_ and _Revenue by hour_ charts draw (not just their axes).
9. Excel → export Products, edit a row, re-import: existing product is offered
   as an update, not silently replaced.
10. Import a 2,000-row file: preview stays responsive, invalid rows are listed,
    summary is correct.
11. Parties → add a party; it appears in Customers/Suppliers and can be billed.
    Confirm the sidebar shows **POS System** and has no business-profile
    switcher.
12. Expenses → add a voucher, a line item, round-off and a split payment; edit
    it, duplicate it, print it, then delete it. Category totals update at each
    step.
13. Other Income → add a receipt; Payment-In → record a customer payment.
    Cash & Bank shows both, with the right cash/bank split.
14. Sale → Estimate: save a document and confirm product stock is unchanged.
    Sale → Delivery Order: enter a multi-line From/To address, save, print (only
    the total amount appears), then **Convert to Invoice** — a credit invoice
    opens, stock drops, and the order shows _Invoiced_ on return. Mobile POS: tap
    a product and charge it; stock drops and the invoice number advances.
15. Settings → Backup JSON → Clear all data → Restore the file; everything is
    back. Disconnect the network and repeat 1–14 — nothing breaks.

---

## Scope and limits

- Single browser profile, single till. No auth, roles or multi-device state —
  by design for this frontend.
- Printing goes through the browser's print dialog with dedicated A4 and 80 mm
  `@page` rules. Raw ESC/POS and USB HID device access, plus the FastAPI /
  PostgreSQL backend, belong to the production architecture in `AGENTS.md`,
  not to this frontend.
- The catalogue and prices are sample data, not a price list.
- No analytics are fetched at runtime
