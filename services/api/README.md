# POS API (FastAPI + SQLAlchemy + PostgreSQL)

DB-backed backend for the POS system. This is the API the admin/biller frontends use for auth, persistence, and real-time LAN/WiFi sync.

> `services/api/main.py` is the older prototype (in-memory JSON blob) kept for reference. The production app is `app/main.py` (`app.main:app`).

## Requirements

- Python 3.12+
- PostgreSQL

## Setup

```powershell
cd services/api
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Edit .env and set DATABASE_URL (+ ADMIN_SETUP_KEY)
```

Example `.env`:
```env
DATABASE_URL=postgresql+psycopg2://postgres:postgres@localhost:5432/pos
ADMIN_SETUP_KEY=POS-SETUP-2026
```

## First-run setup

The packaged server sets up the schema automatically on its first successful
database connection. If PostgreSQL is password-protected, run the interactive
setup once before starting the service:

```powershell
.\dist\pos-server\pos-server.exe --setup
```

It asks for host/port/database/user/password (hidden input), saves the final
`DATABASE_URL` to `.env`, creates the role/database if needed, and runs Alembic.
A `setup_complete.json` marker prevents further password prompts. Normal
startup never asks again; it only re-runs migrations if tables are missing.

Manual migration is still available:

```powershell
# from services/api with venv active and .env configured
alembic upgrade head
# or
python pos_server.py --migrate
```

Current migrations include:
- `0001_initial_schema` (core tables)
- `0002_store_profile_fields` (store profile fields: tagline, receipt_width, thank_you_message, terms)

## Run

```powershell
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

The frontends connect to `http://<server-ip>:8000` (or `http://localhost:8000` in dev). Set the same hub URL on admin and biller clients.

## Auth

- Admin first-time setup: `POST /api/auth/setup-admin` (requires `ADMIN_SETUP_KEY`) when no admin exists.
- Login: `POST /api/auth/login` (admin/biller), session token used as `Authorization: Bearer <token>`.
- Current session: `GET /api/auth/me`, logout: `POST /api/auth/logout`.
- Admin user/counter management endpoints are under `/api/admin/*` (admin role required).

## Sync / data contract

The API keeps the frontend sync contract:

- `GET /api/health` (also `/health`)
- `GET /api/sync/state` (admin, full state)
- `GET /api/sync/biller-state` (sanitized: no purchase_price/cost_price/opening_cash/opening_bank)
- `POST /api/sync/seed` (admin)
- `POST /api/sync/admin-state` (admin full snapshot push; broadcasts to others)
- `POST /api/sync/sales`
- `POST /api/sync/returns`
- `POST /api/sync/debt-collect`
- `POST /api/sync/customers`
- `POST /api/sync/parked`
- `WS  /ws/sync?role=admin|biller&name=...`

WebSocket events include `hello` (initial state/terminals/lan IPs), `state_sync`, and `terminals_changed`.

## Notes

- Monetary values are **integer paise** (1/100 INR). Never use floats for money.
- Stock quantities are decimal (`Numeric(14,3)`) for Kg/Litre units.
- IDs are string primary keys (frontend-generated, e.g. `p-...`, `sale-...`).
- Timestamps are stored as ISO-8601 strings (UTC).
- Store profile is persisted in `settings` (including tagline/phone/address/logo/receipt width/thank-you/terms/language/round-off/invoice numbering) and included in sync state.
- `start-lan.ps1` (repo root) starts this DB-backed app plus both frontends.
