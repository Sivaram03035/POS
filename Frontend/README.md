# POS Admin Frontend

Admin/manager web app for the POS system (billing + full back office). Built with React 18 + Vite + Tailwind CSS + Zustand.

## What it includes

- Billing / POS (barcode scan, cart, line/bill discounts, cash/UPI/card/split/credit, parked bills, invoice print/share)
- Mobile POS
- Products & categories, inventory (adjustments, valuation, movement ledger)
- Purchases & suppliers
- Customers/parties, debts & installments, sales history, returns
- Expenses, other income, cash & bank, trade documents
- Dashboard, reports, profit & loss
- Excel import/export
- Settings (store profile, invoice numbering/receipt width/round-off/thank-you/terms, backup/restore)
- Users & counters (admin)
- LAN/WiFi sync status and reconnect

## Run

```bash
cd frontend
npm install
npm run dev -- --host 0.0.0.0 --port 5173
```

Build/preview:
```bash
npm run build
npm run preview
```

Open `http://localhost:5173/#/login`.

## Backend connection (DB sync)

The admin app uses the DB-backed FastAPI server (`services/api/app.main:app`).

1. Start the API (and run migrations) — see [`../services/api/README.md`](../services/api/README.md).
2. Log in as admin.
3. If the frontend and API are on different hosts, set the hub URL in the LAN Sync UI to `http://<server-ip>:8000`.

The app derives the default hub URL from the current host (`:8000`) and stores overrides in `localStorage` (`pos.lan.hubUrl`, legacy `pos_lan_url`). Auth token is stored as `pos_admin_token`.

When connected, admin changes are pushed to `/api/sync/admin-state` and broadcast to biller terminals; on login/start the app also pulls `/api/sync/state`.

## Store profile & printing

- Store profile fields (name, tagline, logo, phone, address, cashier, receipt width, thank-you message, terms, invoice prefix/next number, round-off, low-stock threshold, language) are saved to backend DB settings and sync across browsers/terminals.
- Bills/invoices print as A4 or thermal receipts (80mm/58mm). Sales history/billing print flows support size selection.
- Low-stock report printing supports sheet size (A4/80mm/58mm) and language (English/Tamil).
- Sticker printing supports label/sheet sizing (58mm/80mm label widths). Template DOCX files in the repo root are layout references; printing is HTML/CSS based.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Production build to `dist/` |
| `npm run preview` | Serve built app |
| `npm run make:template` | Generate Excel product template |
