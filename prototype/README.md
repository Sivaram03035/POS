# Aaliya Traders — Department Store POS (frontend prototype)

A complete, offline, single-browser point-of-sale and store-management UI for a
department store: billing, GST, stock, purchases, returns, reports, Excel
import/export and invoice printing. It runs entirely in the browser — no
backend, no login, no network calls at runtime.

Built with React 18 + Vite, Tailwind CSS, Zustand, SheetJS and Recharts. All
state persists to this browser's `localStorage`; a JSON backup/restore keeps
the data portable.

---

## Quick start

```bash
cd prototype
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
demo store (labelled **SAMPLE DATA** in the sidebar/topbar). Settings → *Demo
data* resets it; Settings → *Backup* exports or restores JSON.

---

## Scripts

| Script                | What it does                                                             |
| --------------------- | ------------------------------------------------------------------------ |
| `npm run dev`         | Vite dev server with HMR                                                 |
| `npm run build`       | Production build into `dist/`                                            |
| `npm run preview`     | Serve the production build locally                                       |
| `npm test`            | Domain tests (money, GST, billing, returns, imports, reports, demo data)  |
| `npm run test:render` | Server-renders every screen once, so a broken page fails before you click |
| `npm run test:dom`    | Drives the real app in a headless DOM (search → bill → pay → return, import, stock adjustment) |
| `npm run test:all`    | All three suites                                                         |
| `npm run make:template` | Regenerates `sample-data/products-template.xlsx`                       |

`npm test` uses only Node's `assert` — no test framework to install. The DOM
suite bundles the app with esbuild and runs it in jsdom, so it needs no browser
and no network.

---

## The 13 modules

| Page | What actually works |
| --- | --- |
| **Dashboard** | Today's revenue/bills/units, 30-day trend, payment mix, top products, low-stock and expiring lists, recent bills, one-click jumps. |
| **Billing / POS** | Search by name, SKU, barcode or category; USB scanner auto-add; line + bill discounts; GST per line; stock validation; cash/UPI/card/split with change; invoice preview and print (A4 or 80 mm). |
| **Products** | Full catalogue with barcode label preview, stock badges, add/edit modal, delete guard (products with sales history are blocked), pagination, CSV-style search. |
| **Categories** | Category cards with SKU counts, revenue contribution and margin; add/rename/delete with re-assignment guard. |
| **Inventory** | Stock-in / stock-out / set-to adjustment with reason notes, low-stock and expiry alerts, valuation at cost and retail, full movement ledger per product. |
| **Purchases** | Create a purchase from a supplier, add lines at cost, GST computed, stock and cost price updated, purchase history with payment status. |
| **Suppliers** | Supplier directory with purchase counts and value, add/edit/delete. |
| **Customers** | Customer directory with lifetime spend, bill count, last visit, add/edit/delete, quick link to their bills. |
| **Sales History** | Filter by date/payment/status/search, bill detail with item lines, reprint A4/receipt, open return flow. |
| **Sales Returns** | Pick a bill, choose quantities up to what is still returnable, reason and refund method; stock restored, refund pro-rated, return history kept. |
| **Reports** | Range tabs (7/30/90/150 days, all time), revenue and profit trend, category mix, GST summary, payment breakdown, product ranking, hourly heat, Excel export of any report sheet. |
| **Excel Import / Export** | Template download, drag-and-drop `.xlsx/.xls/.csv`, preview with invalid-row highlighting, duplicate detection, opt-in updates, import summary; seven export sheets. |
| **Settings** | Store profile, GSTIN/phone/address, invoice prefix and next number, receipt width, price-inclusive tax toggle, low-stock threshold, round-off, thank-you/terms text, backup/restore/reset, storage health. |

---

## Billing flow

1. Scan a barcode (scanner acts as a keyboard and presses Enter) or type into
   the search box. A scan adds the product immediately; the search box also
   matches SKU and name.
2. Adjust quantity with `+`/`−`, set a line discount %, optionally apply a bill
   discount and pick a customer.
3. `F2` focuses the scanner/search field. `Ctrl+Enter` (or **Pay**) opens the
   payment sheet.
4. Choose Cash, UPI, Card or Split. Cash shows the change due; split requires
   the tenders to add up to the bill exactly.
5. **Complete sale** writes the bill, decrements stock, appends stock
   movements, advances the invoice number and opens the invoice preview.
6. Print **A4** (tax invoice) or **80 mm** (thermal receipt), then start a new
   bill. The cart is deliberately *not* persisted, so a reload can never
   double-charge a half-finished bill.

Invoice content: store name, address and GSTIN from Settings, invoice number,
date/time, cashier, customer, line items with HSN-less GST rates, taxable value
and tax per line, GST rate-wise summary, discounts, round-off (if enabled),
grand total, payment mode/tenders, thank-you message and terms.

---

## Excel import

Template: `sample-data/products-template.xlsx` (also downloadable in-app).

| Column | Notes |
| --- | --- |
| `product_id` | Unique SKU. Required. Also matches `sku`, `id`, `item_code`. |
| `barcode` | Unique. Required. Text-safe: leading zeros survive. |
| `product_name` | Required. |
| `category` | Created on the fly if new. |
| `brand`, `unit` | `unit` falls back to `Piece`. |
| `purchase_price`, `selling_price`, `mrp` | Rupees in the file, stored as integer paise. |
| `gst_percentage` | 0/5/12/18/28 typical; unusual values warn but import. |
| `stock_quantity`, `minimum_stock` | Integers ≥ 0. Import creates an opening-stock movement. |
| `expiry_date` | ISO `YYYY-MM-DD`, `DD-MM-YYYY`, or an Excel date cell. |

Import rules:

- Header aliases are tolerated (`price`, `cost`, `gst`, `stock`, …), but the
  canonical 13 columns are what the template ships.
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

## Money & tax rules

- Every amount in the app is stored as **integer paise**. Conversion happens at
  the edges (`toPaise`, `toRupees`, `parseMoneyToPaise`, `fmtINR`).
- GST is exclusive by default. Settings → *Prices include tax* switches every
  calculation to back-calculated inclusive tax (e.g. ₹118 at 18% = ₹100 + ₹18).
- Line discount reduces the taxable value before tax. Bill discount is
  allocated proportionally across lines with the remainder pinned to the last
  line, so the sum of allocations always equals the bill discount exactly.
- Returns refund `round(line_total × returned_qty / sold_qty)` per line, so a
  fully returned bill refunds exactly the amount collected.
- Round-off is optional (Settings) and kept as its own invoice field.

---

## Demo data

- 100 products. **62 rows** are lifted from the store's own stock list
  (`Aaliya Traders Stock list.pdf`); missing prices, GST and quantities on that
  list are filled with clearly-sample values. **38** additional retail lines
  (grocery, dairy, household, stationery, personal care) round the catalogue
  out to 100.
- 10 customers, 5 suppliers, 10 purchases, 150 days of bills, opening stock and
  a movement ledger that replays exactly to the stock on hand.
- Sales returns start empty on purpose so the seeded stock ledger stays
  consistent.
- The extracted PDF table is kept at `scripts/pdf-extraction/pdf-products.json`
  for provenance. The original PDF is never modified.

The **SAMPLE DATA** chip stays visible until you clear all data or import your
own catalogue.

---

## Where the data lives

- `localStorage` key: `aaliya.department-store.v1`.
- Writes are debounced; Settings → *Storage* shows size, last save and a manual
  **Save now**.
- **Backup** downloads a JSON file (`{ app, version, exportedAt, counts, data }`)
  — validated on restore, with counts shown before it replaces anything.
- **Reset demo** reloads the seeded store; **Clear all data** starts an empty
  store.
- Clearing site data in the browser erases the store. Take a backup first.
- Stored data carries a `schemaVersion`. When the shape of the data changes,
  older records are migrated on load (for example, purchase totals written by an
  earlier build are recomputed from their line items instead of being lost).

---

## Project layout

```
prototype/
├─ sample-data/products-template.xlsx   import template
├─ scripts/
│  ├─ make-template.mjs                 regenerates the template
│  └─ pdf-extraction/pdf-products.json  source rows used by the demo seed
├─ tests/
│  ├─ run-tests.mjs                     38 domain assertions
│  └─ smoke-render.mjs                  renders all 13 screens + invoices
└─ src/
   ├─ App.jsx / main.jsx                HashRouter, boot splash, routes
   ├─ config/nav.js                     sidebar groups and page titles
   ├─ data/demoData.js                  catalogue, customers, 150-day history
   ├─ store/                            Zustand app store + non-persisted cart
   ├─ services/                         billing, inventory, reports, Excel, storage
   ├─ utils/                            paise money, GST, invoice nos, dates, validation
   ├─ hooks/                            debounce, clock, keyboard-wedge scanner
   ├─ components/                       layout, common UI, modals, invoice, tables
   └─ pages/                            the 13 screens
```

`HashRouter` is used so refreshes, `file://` builds and Electron packaging all
work without server rewrites.

---

## Manual acceptance checklist

1. Products → search a barcode; Billing → scan it (or type + Enter) — item is
   added with the right price and GST.
2. Add two lines, set a 10% line discount on one and a 5% bill discount; check
   tax, total and the GST breakdown.
3. Pay by split tender; confirm change/tender validation rejects a short split.
4. Print A4 and 80 mm previews; verify store details and invoice number.
5. Sales History shows the bill; stock on Products/Inventory dropped by the
   sold quantity and a `sale` movement exists.
6. Return one unit; stock returns, refund equals the pro-rated line total, a
   second return cannot exceed the remaining quantity.
7. Reports → 7 days: revenue and GST include the new bill, and the *Daily
   revenue*, *Monthly trend* and *Revenue by hour* charts draw (not just their
   axes).
8. Excel → export Products, edit a row, re-import: existing product is offered
   as an update, not silently replaced.
9. Import a 2,000-row file: preview stays responsive, invalid rows are listed,
   summary is correct.
10. Settings → Backup JSON → Clear all data → Restore the file; everything is
    back. Disconnect the network and repeat 1–8 — nothing breaks.

---

## Scope and limits

- Single browser profile, single till. No auth, roles, sync or multi-device
  state — by design for this prototype.
- Printing goes through the browser's print dialog with dedicated A4 and 80 mm
  `@page` rules. Raw ESC/POS and USB HID device access, plus the FastAPI /
  PostgreSQL backend, belong to the production architecture in `AGENTS.md`,
  not to this frontend prototype.
- The catalogue, prices and GST rates are sample data, not a price list.
- No fonts, icons or analytics are fetched at runtime.
