# POS Biller Frontend (Counter Terminal)

Dedicated counter-biller web application built from the Admin `Frontend/` design system, with all owner/admin financials (cost prices, margins, purchases, expenses, P&L, Excel import/export, store reset) excluded.

## Included Biller Workflows

- **Billing / POS (`#/billing`)**: USB HID barcode scanner (`F2`), product grid, category chips, per-line & bill discounts, Walk-in or customer lookup/add, parked/held bills, Cash / UPI / Card / Split / Credit payment modal, 80mm thermal & A4 invoice print, WhatsApp PDF share.
- **Touch POS (`#/mobile-pos`)**: Touch-friendly layout for WiFi tablets & phones.
- **Today's Bills (`#/bills`)**: Counter invoice lookup, 80mm/A4 reprint, WhatsApp share, quick jump to returns.
- **Sales Returns (`#/returns`)**: Item return & refund processing with instant stock restoration.
- **Credit Collections (`#/collections`)**: Collect open/overdue customer credit installments.
- **Customers (`#/customers`)**: Search, add, edit phone/area/language preference, start a bill.
- **Counter Shift (`#/shift`)**: Biller/counter identity, opening cash float, live drawer reconciliation, lock screen, and shift handoff.
- **LAN / WiFi Sync**: Connects via WebSocket & REST to `services/api` (`:8000`) so sales, stock, customers, returns, collections, and parked bills sync in real time with the Admin Frontend (`:5173`).

## Running on LAN / WiFi

From the repo root (`d:\Startup projects\POS`), run:

```powershell
.\start-lan.ps1
```

Or run each service separately:

```powershell
# 1. LAN Sync Hub (port 8000, bound to 0.0.0.0)
uvicorn main:app --app-dir services/api --host 0.0.0.0 --port 8000

# 2. Admin Frontend (port 5173, bound to 0.0.0.0)
npm --prefix Frontend run dev

# 3. Biller Frontend (port 5174, bound to 0.0.0.0)
npm --prefix BillerFrontend run dev
```
