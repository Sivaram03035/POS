# POS User Guide

This guide covers day-to-day use of the POS system for the **Admin** (owner/manager) and **Biller** (cashier/counter) terminals.

## 1. What you need

- **API server** running and connected to PostgreSQL (the "hub", default port `8000`).
- **Admin app** (web/desktop) for management and full access.
- **Biller app** (web/desktop) for the counter.
- All devices on the same network (WiFi/LAN) if using multiple terminals.

Default local URLs (dev): Admin `http://localhost:5173/#/login`, Biller `http://localhost:5174/#/login`, API `http://localhost:8000`.

## 2. First-time setup (fresh install)

1. **Database setup (server PC, once).** Run **Start Menu → POS → POS Setup Database** (Windows installer) or follow the manual migration steps in `services/api/README.md`. This creates the database/schema and saves the connection.
2. **Start the system.** Start the POS backend service/app, then open the Admin app.
3. **Create the first admin.** On a fresh install the admin login screen offers first-time setup (requires the `ADMIN_SETUP_KEY` configured on the server). Create the owner/admin account.
4. **Set store profile.** In Admin go to **Settings** and fill store name, address, phone, GSTIN (if used), logo, receipt width (58mm/80mm), invoice prefix/next number, round-off, thank-you message/terms, and language. Save. These settings are stored in the DB and sync to the biller terminal.
5. **Create users/counters.** In Admin go to **Users & Counters** and create biller/cashier logins and counters as needed.

## 3. Logging in

- **Admin:** open the Admin app and sign in with the admin credentials.
- **Biller:** open the Biller app and sign in with the biller credentials created by admin.
- If a terminal shows "not connected" or login fails, confirm the API is running and the hub URL is correct (see Troubleshooting).

## 4. Connecting terminals (LAN / WiFi sync)

The biller and admin terminals sync through the API over WebSocket.

1. Find the server machine's LAN IP (e.g. `192.168.1.10`). The LAN Sync UI also shows the hub URL.
2. On each terminal, open the **LAN Sync** / connection control and set the hub URL to `http://<server-ip>:8000`.
3. Status should show connected. Admin pushes catalog/settings changes; biller receives a sanitized view (no purchase cost/margins/opening cash-bank).
4. Biller actions (sales, returns, collections, customers, parked bills) sync back to admin.

The hub URL is stored locally (`pos.lan.hubUrl`). Use the same network and allow port `8000` through the server firewall (the installer configures this for private networks).

## 5. Admin daily workflow

### Products & stock
- **Products / Categories:** add items with name, barcode/SKU, category, unit, sell price, tax, stock. Use barcode scan where supported.
- **Purchases:** record supplier purchases to increase stock and track cost.
- **Inventory:** adjust stock, review movement/valuation, and print low-stock reports (A4/80mm/58mm, English/Tamil).

### Billing (admin counter)
- Open **Billing / POS**.
- Add items by search or barcode scan (USB scanner works as keyboard input; scan then Enter).
- Adjust quantities, line discounts, bill discount as needed.
- Select customer (or walk-in). For credit/udhaar, pick a customer.
- Choose payment: Cash / UPI / Card / Split / Credit.
- Complete sale, then print/share the invoice.

### Customers, credit & returns
- **Customers/Parties:** manage customer details.
- **Debts & Installments / Collections:** record due collections.
- **Sales History / Returns:** find a bill and process a return; stock and books update accordingly.

### Books & reports
- **Expenses / Other Income / Cash & Bank / Trade Documents:** record day-to-day accounting entries.
- **Dashboard / Reports / Profit & Loss:** review sales, margins, dues, and performance.

### Backup
- Use **Settings → Backup/Restore** (and/or DB backup scripts from `database/scripts/`) regularly. Keep backups off the machine.

## 6. Biller daily workflow

1. **Log in** and confirm sync is connected.
2. **Start/open shift** (Counter Shift) and enter opening float if used.
3. **Bill customers** in Billing/POS or Touch POS: scan/search items → set qty/discount → take payment → print/share.
4. **Park/hold bills** when a customer steps away; resume later.
5. **Collections:** record credit payments from customers.
6. **Returns:** process returns from Today's Bills / Returns as permitted.
7. **End shift / handoff:** review counter totals and hand off/lock the shift.

## 7. Printing & sharing

- **Invoices/bills:** print A4 or thermal receipt (80mm/58mm) from billing and bill history.
- **Download/Print PDF:** uses the built-in PDF generator. "Print PDF" sends the PDF to the printer (no Save-as-PDF step).
- **WhatsApp share:** shares a PDF where the device supports file sharing; otherwise the PDF is downloaded and WhatsApp Web opens so you can attach it manually.
- **Stickers / low-stock:** use the admin print tools; pick the correct paper/label size.

For thermal printers, make sure the OS printer is installed and the paper size matches the selected width (58mm/80mm).

## 8. Mobile companion (add products)

The Android companion app (`mobile-flutter/`) can add/edit products by scanning/connecting to the backend.

- In Admin go to **Items → Add product via Mobile**.
- Scan the APK QR to install (served by the backend at `http://<LAN-IP>:8000/downloads/pos-add-product.apk`), then scan the connection QR.
- If the scanner shows camera unavailable, allow Camera permission on Android and retry.

## 9. Troubleshooting

- **Cannot log in / API error:** confirm `pos-server`/API is running and `http://<server-ip>:8000/api/health` responds.
- **Biller not syncing:** check hub URL, WiFi/LAN, firewall (TCP 8000), and that both terminals use the same server.
- **Wrong/missing data after setup:** ensure DB migrations were applied (`alembic upgrade head` or POS Setup Database).
- **Printer output wrong size:** verify 58mm vs 80mm setting in Store Profile and the printer's paper/driver settings.
- **Barcode not detected:** click the billing search/scan field; scanners act as keyboard input and usually send Enter.
- **Need a clean diagnostic:** check backend logs (`services/api/logs` or service logs) and the browser/desktop console.

## 10. Safety notes

- Do not share `.env`, database dumps, or installer secrets.
- Use strong admin/biller passwords and keep the setup key private.
- Take regular database backups before upgrades or large imports.
