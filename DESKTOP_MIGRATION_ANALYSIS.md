# Desktop Migration Analysis

## 1. Current Architecture

The POS system is a split-terminal, LAN-synchronized Point of Sale application:

- **Admin Frontend (`frontend/`)**: React 18 + Vite 6 + Tailwind CSS 3 + Zustand 5 + Recharts (`:5173`). Handles full store management, billing, inventory, purchases, reports, settings, and user/counter management.
- **Biller Frontend (`billerfrontend/`)**: React 18 + Vite 6 + Tailwind CSS 3 + Zustand 5 (`:5174`). Handles counter billing, touch POS, returns, collections, customers, and shift handoff.
- **Backend (`services/api/`)**: Python 3.12 + FastAPI + Uvicorn (`:8000`) + SQLAlchemy 2.x + Alembic + PostgreSQL (`psycopg2`).
  - Entry point for development: `uvicorn app.main:app --host 0.0.0.0 --port 8000`
  - Existing PyInstaller launcher: `services/api/pos_server.py` + `services/api/pos-server.spec`
- **Communication**: REST APIs (`/api/auth/*`, `/api/admin/*`, `/api/sync/*`, `/health`) and WebSocket (`/ws/sync`).

## 2. Existing Folder Structure

```text
POS/
├── frontend/               # Admin React + Vite app (port 5173, base: './')
├── billerfrontend/         # Biller React + Vite app (port 5174, base: './')
├── services/api/           # FastAPI backend, Alembic migrations, pos_server.py, pos-server.spec
├── mobile-flutter/         # Companion mobile app
├── playwright-tests/       # E2E tests
└── AGENTS.md               # Project conventions
```

## 3. Build Dependencies

- **Node.js**: `v26.13.1`, **npm**: `12.2.3`
- **Python**: `3.12.10` with `pyinstaller.exe` installed
- **PostgreSQL**: PostgreSQL 18 (`psql.exe` present)
- **Missing on host (to be installed/bundled as needed)**: Electron (`electron` / `electron-builder`), NSIS (`makensis`), WinSW (`winsw.exe`).

## 4. API & WebSocket Configuration

- Both `frontend/` and `billerfrontend/` store the backend hub URL in `localStorage` under `pos.lan.hubUrl` (and legacy `pos_lan_url`) via `src/services/lanSyncService.js`, `src/store/useAppStore.js`, and `src/store/useAuthStore.js`.
- Both `vite.config.js` files already set `base: './'`, which is compatible with Electron `file://` loading.
- HashRouter (`/#/login`) is used, so client-side routing works cleanly with `file://` without needing a local HTTP server for static assets.
- For Electron desktop mode, we will inject/read persistent configuration via `preload.js` IPC (`window.posDesktop`) so the hub URL, terminal ID, and connection settings persist outside `localStorage` as well.

## 5. Database Initialization & Migrations

- Database: PostgreSQL (`DATABASE_URL` in `services/api/.env`).
- Migrations: Alembic (`services/api/alembic/` + `alembic.ini`).
- `services/api/pos_server.py` already includes `--migrate` mode and `wait_for_database()` retry logic.
- Backup/restore will use `pg_dump.exe` and `pg_restore.exe` / `psql.exe` before any upgrade migration.

## 6. Packaging Risks & Mitigations

1. **PyInstaller hidden imports**: FastAPI, Uvicorn, SQLAlchemy, psycopg2, Alembic, and cryptography require explicit `hiddenimports` in `pos-server.spec`.
2. **Electron + `file://` CORS/WebSocket**: When loaded from `file://`, origin is `null`. Backend `CORSMiddleware` currently has `allow_origins=["*"]` with `allow_credentials=False`, which works with Bearer token auth.
3. **LAN Discovery**: UDP broadcast can be blocked on some Wi-Fi networks, so we will support UDP broadcast discovery **plus** manual server IP/port entry and saved configuration.
4. **Windows Services**: Closing Admin or Biller must never stop `POSBackendService` or `POSDatabaseService`. WinSW will wrap `pos-server.exe` with `POSDatabaseService` as a dependency.
5. **Licensing**: License validation must run on the FastAPI backend (`services/api`) and not rely solely on hardware IDs or client-side checks.

## 7. Deployment Architecture

- **Mode A (Server)**: Admin Desktop + Biller Desktop + `POSBackendService` (FastAPI) + `POSDatabaseService` (PostgreSQL) + Windows Firewall rule (port 8000 Private).
- **Mode B (Biller Client)**: Biller Desktop only + LAN discovery / saved server IP configuration.
- **Mode C (Complete)**: All components on a single Windows PC.
