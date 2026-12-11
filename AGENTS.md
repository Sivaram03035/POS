# POS — Project Instructions

## Locked tech stack

Do not substitute these choices. If a task seems to require a different library,
ask first.

| Layer                | Technology            |
| -------------------- | --------------------- |
| Frontend             | React + Vite          |
| UI                   | Tailwind CSS          |
| Desktop application  | Electron              |
| Backend              | Python FastAPI        |
| Database             | PostgreSQL            |
| ORM                  | SQLAlchemy            |
| Real-time updates    | WebSockets            |
| Barcode scanner      | USB HID               |
| Thermal printing     | ESC/POS               |
| Charts               | Recharts              |

## Conventions implied by the stack

- Monorepo layout: `apps/desktop` (Electron main + preload), `apps/web` (React + Vite + Tailwind),
  `services/api` (FastAPI app, SQLAlchemy models/migrations).
- Backend: Python 3.12, `uv`/`pip` with `requirements.txt` or `pyproject.toml`; SQLAlchemy 2.x
  declarative models; Alembic for migrations; single `WebSocket` hub for live sale/stock events.
- Frontend: TypeScript, Vite, Tailwind (no competing CSS framework or component kit unless asked),
  Recharts for all charts; typed API client generated or hand-written under `src/api`.
- Electron: renderer talks to the network directly via `fetch`/WebSocket; privileged work
  (raw ESC/POS bytes, USB HID device access, filesystem) goes through `ipcMain`/`preload`
  with `contextIsolation: true` and `nodeIntegration: false`.
- Barcode scanner: treat as a keyboard-wedge USB HID — no native driver dependency; buffer
  keystrokes in the renderer and terminate on Enter.
- Printing: generate ESC/POS byte commands in the main process; never send raw HTML to printers.

## Working rules

- Record decisions that change the stack in this file.
