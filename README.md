# POS — Department Store Point of Sale

A bilingual (English / Tamil) point-of-sale and store-management system for a department store. It covers the counter till, stock and purchases, customers and credit, expenses and other income, cash/bank, trade documents, reports, Excel import/export, printing, and WhatsApp sharing.

The system is split into **two browser terminals** and **one backend API/hub**:

| Terminal | Port | Who uses it | What it can do |
| --- | --- | --- | --- |
| Admin frontend (`frontend/`) | `5173` | Owner / manager | Full system: billing, catalogue, purchases, books, reports, settings, users/counters |
| Biller frontend (`billerfrontend/`) | `5174` | Counter cashier | Billing, touch POS, bills/returns, collections, customers, shift handoff |
| API / sync hub (`services/api/`) | `8000` | Shared backend | FastAPI + PostgreSQL + WebSocket state sync between terminals |

## How it works

```
Admin (5173, React+Vite+Tailwind+Zustand)  <--REST/WS-->  FastAPI (8000, SQLAlchemy+PostgreSQL)
Biller (5174, React+Vite+Tailwind+Zustand) <--REST/WS-->  FastAPI (8000, SQLAlchemy+PostgreSQL)
```

- The **DB-backed API** (`services/api/app.main:app`) is the source of truth. It stores data in PostgreSQL (Alembic migrations) and broadcasts state changes over `/ws/sync`.
- Admin pushes full state snapshots (`POST /api/sync/admin-state`) after changes; biller receives a **sanitized** state (no `purchase_price`, `cost_price`, `opening_cash`, `opening_bank`).
- Biller actions (sales/returns/collections/customers/parked bills) go through sync endpoints and are broadcast to admin.
- Auth is required (admin/biller login). Frontends store tokens in localStorage and send `Authorization: Bearer <token>`.

> `services/api/main.py` is an older prototype (in-memory JSON blob) kept for reference. Use the DB-backed app (`app.main:app`) for real sync/persistence.

## Quick start (development)

### Requirements
- Node.js 18+
- Python 3.12+
- PostgreSQL

### 1. Configure and migrate the database
```powershell
cd services/api
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env   # then set DATABASE_URL (and ADMIN_SETUP_KEY)
alembic upgrade head
```

`services/api/.env` example:
```env
DATABASE_URL=postgresql+psycopg2://postgres:postgres@localhost:5432/pos
ADMIN_SETUP_KEY=POS-SETUP-2026
```

### 2. Start API + frontends
Run each component in its own terminal:

```powershell
# API
cd services/api
.\.venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

# Admin
cd frontend
npm install
npm run dev -- --host 0.0.0.0 --port 5173

# Biller
cd billerfrontend
npm install
npm run dev -- --host 0.0.0.0 --port 5174
```

Or on Windows, use the convenience launcher from repo root (starts API + both frontends):

```powershell
.\start-lan.ps1
```

Open:
- Admin: `http://localhost:5173/#/login`
- Biller: `http://localhost:5174/#/login`

For other devices on the same WiFi/LAN, open `http://<your-machine-ip>:5173` / `:5174` and set the hub URL to `http://<your-machine-ip>:8000` (also shown in the LAN Sync UI). The hub URL is stored as `pos.lan.hubUrl` (legacy `pos_lan_url` also supported).

## Login / setup

- On a fresh install, run **Start Menu → POS → POS Setup Database** once (it requests administrator rights). It asks for the PostgreSQL password only during setup, creates the schema, and saves the connection so normal startup never prompts.
- First admin setup is available via the admin login flow when no admin exists (uses backend `ADMIN_SETUP_KEY` / `/api/auth/setup-admin`).
- Biller users/counters are managed from the admin side (Users/Counters) and log in on the biller app.

## Key features

### Admin (`frontend/`)
- Billing / POS (barcode scan, discounts, cash/UPI/card/split/credit, parked bills, invoice print/share)
- Mobile POS
- Products, categories, inventory adjustments/ledger, purchases/suppliers
- Customers/parties, debts & installments, returns
- Expenses/other income, cash & bank, trade documents
- Reports / Profit & Loss / dashboard
- Excel import/export
- Settings (store profile, invoice numbering, receipt width, round-off, backup/restore)
- Users & counters

### Biller (`billerfrontend/`)
- Billing / POS + touch POS
- Today’s bills, returns, credit collections
- Customers
- Counter shift / handoff
- Real-time sync with admin (sanitized data)

## Store profile (persisted in DB)

Settings -> Store profile fields are stored in the DB `settings` row and synced to all terminals, including:
- Store name, tagline/logo, phone, address
- Cashier/counter name
- Receipt width (58mm/80mm default)
- Thank-you message, terms
- Invoice prefix/next number, round-off, low-stock threshold, language

(Apply migrations so the DB has the full store-profile columns: `0002_store_profile_fields`.)

## Printing

- Invoices/bills: print A4 or thermal receipt (80mm / 58mm) from billing and bill/history screens.
- Low stock: print from Inventory with selectable **sheet size** (A4/80mm/58mm) and **language** (English/Tamil).
- Product stickers: printable label sheets (58mm/80mm label widths, configurable sheet/height/count).
- Print templates in the repo (`Invoice_58mm.docx`, `Invoice_80mm.docx`, `Invoice_A4.docx`, `Sticker_58x30mm.docx`, `Sticker_80x30mm.docx`) are layout references; the app prints via HTML/CSS layouts.

### PDF engine

Each frontend has one PDF engine at `src/utils/pdf.js` (built on the installed `html2canvas` + `jsPDF` dependencies). It renders a paper-sized, off-screen `PdfSheet` of the invoice:

- **Download PDF** saves the bill as a real `.pdf` file.
- **Print PDF** loads that PDF into a hidden iframe and sends it to the printer — no "Save as PDF" step and no popup to block.
- A4 bills paginate onto 210 × 297 mm pages; receipts keep their true 80 mm or 58 mm width as a single continuous roll.
- The same engine also produces the PDF attached in WhatsApp sharing. Where the browser implements Web Share with files (mainly mobile browsers, plus a few desktop setups), the native share sheet receives the PDF file itself. Desktop browsers that do not support file sharing cannot attach a local file to WhatsApp Web for security reasons; in that case the app downloads the PDF and opens WhatsApp Web with a message, and you attach the downloaded file manually. Automatic attachment without the share sheet requires the WhatsApp Business API.

These actions are available in both terminals, on the invoice after a sale and on the invoice opened from sales history / today's bills.

## Mobile companion app

`mobile-flutter/` is the Android companion app for adding/editing products from a phone. Build it and publish the APK to the admin frontend's public download folder:

```bash
cd mobile-flutter
flutter build apk --release
cp build/app/outputs/flutter-apk/app-release.apk ../frontend/public/downloads/pos-add-product.apk
```

In **Admin → Items → Add product via Mobile**, both QR codes point at the POS backend origin: `http://<LAN-IP>:8000`. The APK QR downloads `http://<LAN-IP>:8000/downloads/pos-add-product.apk`, and the connection QR carries the session key in its fragment. The admin app runs from `file://` inside Electron, so the QR builder takes the host/port from the configured API URL (not `window.location`) and replaces localhost with the LAN IP reported by `/api/health`. The backend serves the APK with `application/vnd.android.package-archive` so phones save it as `.apk`, not `.zip`. The Vite dev/preview server also serves the APK for browser development, but an installed deployment needs only the backend service. If the app's scanner shows **Camera unavailable**, allow Camera permission in Android **Settings → Apps → POS Add Product → Permissions** (or close another app holding the camera, such as a `flutter run` debug session) and tap **Retry** on the scanner error screen.

## Data / sync API (DB-backed)

Main endpoints:
- `GET /api/health`
- `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`, ...
- `GET /api/sync/state` (admin, full)
- `GET /api/sync/biller-state` (biller, sanitized)
- `POST /api/sync/seed` (admin)
- `POST /api/sync/admin-state` (admin snapshot push)
- `POST /api/sync/sales`, `/api/sync/returns`, `/api/sync/debt-collect`, `/api/sync/customers`, `/api/sync/parked`
- `WS /ws/sync?role=admin|biller&name=...`

See [`services/api/README.md`](services/api/README.md).

## Repo layout

| Path | Purpose |
| --- | --- |
| `frontend/` | Admin React app |
| `billerfrontend/` | Biller React app |
| `services/api/` | FastAPI backend (DB-backed app in `app/`, prototype `main.py`) |
| `services/api/alembic/` | DB migrations |
| `mobile-flutter/` | Companion mobile app for adding products |
| `admin-desktop/`, `biller-desktop/` | Electron desktop wrappers |
| `database/` | DB init/backup/restore scripts |
| `installer/` | Windows installer/build scripts |
| `docs/` | Project docs (including user guide) |
| `start-lan.ps1` | Windows launcher for API + both frontends (dev) |
| `Invoice_*.docx`, `Sticker_*.docx` | Print layout templates/references |

## Documentation

- [User guide](docs/USER_GUIDE.md) — day-to-day usage for admin/cashier (login, billing, printing, sync, shifts).
- [API notes](services/api/README.md)
- [Deployment guide](DEPLOYMENT_GUIDE.md)

## Notes

- Money is stored as integer paise; stock quantities support decimals (Kg/Litre).
- The WebSocket hub is in-process (single API process). For multi-worker deployment, add shared pub/sub.
- Printing uses the generated PDF (`src/utils/pdf.js`) or the browser print dialog for non-invoice documents.
