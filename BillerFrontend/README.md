# POS Biller Frontend (Counter Terminal)

Counter-facing billing app for the POS system. Built with the same stack as admin (React 18 + Vite + Tailwind CSS + Zustand) but scoped to counter workflows and sanitized data.

## What it includes

- Billing / POS (`#/billing`): barcode/scan/search, cart, discounts, walk-in or customer, parked bills, Cash/UPI/Card/Split/Credit, A4/80mm/58mm print, WhatsApp share
- Touch POS (`#/mobile-pos`)
- Today's Bills (`#/bills`): lookup, reprint (A4/80mm/58mm), share, return
- Sales Returns (`#/returns`)
- Credit Collections (`#/collections`)
- Customers (`#/customers`)
- Counter Shift (`#/shift`): opening float, handoff/lock
- LAN/WiFi sync with admin

Owner/admin-only features (purchases, suppliers, expenses, other income, P&L, cost/margins, Excel import/export, store reset) are intentionally excluded. Synced state is sanitized (no purchase cost/margins/opening cash-bank).

## Run

```bash
cd billerfrontend
npm install
npm run dev -- --host 0.0.0.0 --port 5174
```

Build/preview:
```bash
npm run build
npm run preview
```

Open `http://localhost:5174/#/login`.

## Backend connection (DB sync)

The biller app uses the DB-backed FastAPI server (`services/api/app.main:app`).

1. Start the API (and run migrations) — see [`../services/api/README.md`](../services/api/README.md).
2. Log in with a biller user (created/managed in Admin -> Users & Counters).
3. Set the hub URL to `http://<server-ip>:8000` in the LAN Sync UI when using another device.

The app derives the default hub URL from the current host (`:8000`) and stores overrides in `localStorage` (`pos.lan.hubUrl`, legacy `pos_lan_url`). Auth token is stored as `pos_biller_token`.

Biller pulls `/api/sync/biller-state` and receives live `state_sync` updates over WebSocket; counter actions post to sync endpoints (`/api/sync/sales`, `/returns`, `/debt-collect`, `/customers`, `/parked`).

## LAN / WiFi

For a full local stack on Windows, use the repo-root script:

```powershell
.\start-lan.ps1
```

It starts the DB-backed API (`:8000`) plus admin (`:5173`) and biller (`:5174`) dev servers. Open the biller URL from a phone/tablet on the same network using the machine IP.
