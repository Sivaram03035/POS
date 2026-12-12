# POS

Department-store POS prototype (frontend-only, offline) plus the production
architecture notes.

## Run the prototype

```bash
cd prototype
npm install
npm run dev
```

Open http://localhost:5173 — the app starts on **Billing / POS**. Everything is
stored in the browser's `localStorage`; Settings → Backup exports/restores a
JSON file.

- Full feature guide, data model and manual test checklist: [`prototype/README.md`](prototype/README.md)
- Import template: [`prototype/sample-data/products-template.xlsx`](prototype/sample-data/products-template.xlsx)
- Domain tests: `cd prototype && npm test`
- Renders every screen in Node: `cd prototype && npm run test:render`
- Drives the real app in a headless DOM (billing, debts, purchases, parties, expenses, payments, documents, mobile POS): `cd prototype && npm run test:dom`
- All three suites: `cd prototype && npm run test:all`

## Production stack

The locked stack (React + Vite, Tailwind, Electron, FastAPI, PostgreSQL,
SQLAlchemy, WebSockets, ESC/POS, Recharts) is recorded in [`AGENTS.md`](AGENTS.md).
The prototype deliberately stops at the browser boundary: no backend, no auth,
no network calls. Its screens and services map one-to-one onto that stack when
the API and Electron shell are added.

The catalogue seed was derived from the store's own stock list PDF, which lives
in `prototype/` and is never modified.
