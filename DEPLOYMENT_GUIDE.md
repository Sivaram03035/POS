# POS Desktop Suite — Deployment & Maintenance Guide

## 1. Installation Modes

- **Mode A (Server)**: Installs Admin Desktop, Biller Desktop, `pos-server.exe`, database/service scripts, and configures Windows Firewall (TCP `8000`, Private profile).
- **Mode B (Biller Client)**: Installs Biller Desktop only. Connects to the Server PC over LAN/Wi-Fi.
- **Mode C (Complete)**: Installs all components on a single Windows PC.

## 2. First-run database setup

On a fresh install, run **Start Menu → POS → POS Setup Database** once from the
server PC (the shortcut requests administrator rights so it can save settings
next to `pos-server.exe`). It asks for the PostgreSQL password only at this
time, writes `backend\.env`, creates the database/role if needed, and applies
all Alembic migrations. Normal backend startup then reuses the saved connection
and never prompts again.

## 3. Database Initialization, Backup & Restore

- **Initialize & Migrate**: `database\scripts\init-db.ps1 -DbPassword <password> -PosServerExe <path-to-pos-server.exe>`
- **Backup**: `database\scripts\backup-db.ps1 -DbPassword <password>`
- **Restore**: `database\scripts\restore-db.ps1 -BackupFile <file.dump> -DbPassword <password> -ConfirmRestore`

## 4. Windows Services

- PostgreSQL starts automatically (`POSDatabaseService` in current releases; older installs may use `DepartmentStorePOS_PostgreSQL` or `postgresql-x64-18`).
- The backend runs as `POSBackendService` (WinSW + `pos-server.exe`); older installs may still have `DepartmentStorePOS_API`. `services/backend-service/start-pos-services.ps1` accepts both names and falls back to launching `pos-server.exe` directly.

## 5. Building from Source

```powershell
.\installer\scripts\build-release.ps1
```

Requires Node.js 18+, Python 3.12+ (`services/api/.venv` with PyInstaller), and NSIS (`makensis.exe`) for `release\POS-Setup.exe`.
