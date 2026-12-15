# POS Prototype — Backend Development Guide (Part 5: Deployment, Hardware, Go-Live)

## Deployment

### Stack
- Backend: Python 3.12 + FastAPI + SQLAlchemy 2.x + Alembic
- Database: PostgreSQL (local or managed)
- Real-time: WebSocket (FastAPI) — single hub for sale/stock events
- Frontend: React + Vite build served as static files (or Electron loads `file://`)

### Environment Variables

| Variable | Default | Notes |
|----------|---------|-------|
| DATABASE_URL | `postgresql://pos:pos@localhost:5432/pos_db` | PostgreSQL connection |
| API_BASE_URL | `http://localhost:8000` | Frontend API base |
| WS_BASE_URL | `ws://localhost:8000` | WebSocket URL |
| PORT | `8000` | Backend port |
| SESSION_SECRET | required | Session/signing secret |
| STORAGE_PATH | `./data` | Logo/image uploads |
| MAX_LOGO_BYTES | `524288` | 500 KB max logo |

### Docker Compose (suggested)

```yaml
services:
  db:
    image: postgres:16
    environment:
      POSTGRES_DB: pos_db
      POSTGRES_USER: pos
      POSTGRES_PASSWORD: pos
    volumes:
      - pos_db_data:/var/lib/postgresql/data
  api:
    build: ./services/api
    environment:
      - DATABASE_URL=postgresql://pos:pos@db:5432/pos_db
      - PORT=8000
    ports:
      - "8000:8000"
    depends_on:
      - db
volumes:
  pos_db_data:
```

### Running Migrations

```bash
alembic upgrade head
```

Run on every deploy before starting the API.

### Seed Data (Demo)

Run seed script on fresh DB to create 100 products, 10 customers, 5 suppliers, sample sales/purchases/expenses. All monetary values in paise. Deterministic — same output every run.

---

## Hardware Integration (Electron)

### Barcode Scanner (USB HID keyboard wedge)
- Scanner acts as a keyboard; no native driver needed
- Frontend buffers keystrokes in the renderer, terminates on Enter
- Electron preload: `contextIsolation: true`, `nodeIntegration: false`
- Scanner input goes to the focused search input; no backend involvement

### Thermal Printing (ESC/POS)
- Backend does **not** generate PDF or send raw bytes
- Frontend renders HTML/CSS to `#print-root`, calls `window.print()`
- Print modes: A4 invoice (`210mm × 297mm`, margin 12mm), thermal receipt (`58mm` or `80mm`, margin 2mm)
- Print-safe CSS: `data-print='a4'`\|`'receipt'`\|`'sticker'` hides all except print root; output always white paper/dark ink

If ESC/POS raw bytes are required later:
- Generate ESC/POS commands in Electron `ipcMain` (privileged process)
- Send to USB/serial printer via `node-escpos` or `node-usb`
- Never send raw HTML to the printer from the renderer

### Sticker Printing (58mm / 80mm labels)
- Frontend computes grid layout (columns × rows) from sheet size
- Prints via browser `window.print()` with `@page { size: Wmm Hmm; margin: 0; }`
- Each label: store logo, store name, product name, barcode (Code 128), MRP, selling price
- Backend optional audit table: `sticker_prints`

---

## WebSocket Hub Design

```python
# FastAPI WebSocket manager
class ConnectionManager:
    def __init__(self):
        self.active: list[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active.append(websocket)

    def disconnect(self, websocket: WebSocket):
        self.active.remove(websocket)

    async def broadcast(self, event: dict):
        for connection in self.active:
            await connection.send_json(event)
```

Events fired from API route handlers after DB commit:
- `sale.created` → broadcast to all connections
- `stock.moved` → broadcast productId + new balance
- `debt.updated` → broadcast saleId + balanceDue
- `settings.updated` → broadcast new settings

Frontend reconnects with exponential backoff; missed events reconciled by polling `/api/v1/sales?since=` on reconnect.

---

## Security

- All monetary values validated server-side (never trust frontend totals)
- Stock locked with `FOR UPDATE` during sale recording to prevent oversell
- Invoice numbers unique per prefix; generated server-side
- Customer/supplier deletion blocked if referenced by sales/purchases
- Logo upload: validate MIME type (image/*), max 500 KB, store as file or data URL
- SQLAlchemy ORM with parameterized queries — no raw SQL string interpolation
- Rate limiting on `/api/v1/sales` to prevent double-charge on rapid clicks

---

## Go-Live Checklist

- [ ] PostgreSQL provisioned, migrations run (`alembic upgrade head`)
- [ ] Seed data loaded (or start empty for real trading)
- [ ] WebSocket hub tested: sale created in one tab, stock updates in another
- [ ] Print tested: A4 invoice and 58/80mm receipt render correctly
- [ ] Barcode scanner HID wedge tested in search input
- [ ] Stock oversell rejected with `fieldErrors`
- [ ] Debt installment collection updates `balance_due` and `payment_status`
- [ ] Return qty limited to remaining returnable quantity
- [ ] Backup/restore JSON endpoint tested
- [ ] LocalStorage data migrated (if existing prototype users): export JSON from frontend, import via `/api/v1/backup/restore`
- [ ] Monitoring: DB connections, failed payments, WebSocket disconnects

---

## Files Reference (Frontend → Backend Mapping)

| Frontend file | Backend equivalent |
|---------------|-------------------|
| `src/store/useAppStore.js` | SQLAlchemy models + service layer |
| `src/services/billingService.js` | `POST /api/v1/sales` |
| `src/services/inventoryService.js` | `GET/POST /api/v1/stock-movements` |
| `src/services/debtService.js` | `POST /api/v1/sales/{id}/collect` |
| `src/services/purchaseService.js` | `POST /api/v1/purchases` |
| `src/services/reportService.js` | `GET /api/v1/reports/*` |
| `src/services/expenseService.js` | `POST /api/v1/expenses` |
| `src/services/financeService.js` | `GET /api/v1/reports/finance-ledger` |
| `src/services/storageService.js` | `POST /api/v1/backup/download\|restore` |
| `src/utils/billing.js` | billing calculation logic |
| `src/utils/gst.js` | GST engine (optional future tax) |
| `src/utils/invoice.js` | invoice numbering service |
| `src/utils/validation.js` | request validation schemas |
| `src/utils/currency.js` | paise/rupee conversion (backend: store as BIGINT) |
| `src/config/docTypes.js` | document type definitions |
| `src/utils/print.js` | print page setup (frontend only) |
| `src/utils/stickerLayout.js` | sticker grid math (frontend only) |

End of backend development guide.
