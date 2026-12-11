import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  Info,
  Printer,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Store,
  Trash2,
  Upload,
  Users,
  Wallet,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore.js'
import {
  backupFilename,
  downloadJSON,
  readJSONFile,
  storageInfo,
} from '../services/storageService.js'
import { GST_VALUES, UNITS, validateSettings } from '../utils/validation.js'
import { buildInvoiceNo } from '../utils/invoice.js'
import { fmtQty } from '../utils/currency.js'
import { formatDateTime } from '../utils/date.js'
import PageHeader from '../components/common/PageHeader.jsx'
import Button from '../components/common/Button.jsx'
import Badge from '../components/common/Badge.jsx'
import ConfirmDialog from '../components/common/ConfirmDialog.jsx'
import { Input, Select, Textarea } from '../components/common/Field.jsx'
import { useToast } from '../context/ToastContext.jsx'
import { cx } from '../utils/cx.js'

function toForm(settings) {
  return {
    storeName: settings.storeName || '',
    tagline: settings.tagline || '',
    address: settings.address || '',
    phone: settings.phone || '',
    gstin: settings.gstin || '',
    cashier: settings.cashier || '',
    thankYouMessage: settings.thankYouMessage || '',
    terms: settings.terms || '',
    invoicePrefix: settings.invoicePrefix || 'INV',
    nextInvoiceNumber: String(settings.nextInvoiceNumber ?? 1),
    receiptWidth: String(settings.receiptWidth || '80'),
    defaultGst: String(settings.defaultGst ?? 18),
    priceIncludesTax: Boolean(settings.priceIncludesTax),
    enableRoundOff: Boolean(settings.enableRoundOff),
    lowStockThreshold: String(settings.lowStockThreshold ?? 5),
  }
}

const blankErrors = {}

function Toggle({ checked, onChange, label, description, disabled = false }) {
  return (
    <label className={cx('flex items-start gap-3 rounded-lg border border-line px-3 py-2.5', disabled ? 'opacity-60' : 'cursor-pointer hover:bg-slate-50/70')}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          'relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors',
          checked ? 'bg-brand-700' : 'bg-slate-300',
        )}
      >
        <span
          className={cx(
            'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform',
            checked ? 'translate-x-[18px]' : 'translate-x-0.5',
          )}
        />
      </button>
      <span className="min-w-0">
        <span className="block text-[12.5px] font-semibold text-slate-800">{label}</span>
        {description ? <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">{description}</span> : null}
      </span>
    </label>
  )
}

export default function Settings() {
  const toast = useToast()
  const settings = useAppStore((s) => s.settings)
  const demo = useAppStore((s) => s.demo)
  const products = useAppStore((s) => s.products)
  const sales = useAppStore((s) => s.sales)
  const customers = useAppStore((s) => s.customers)
  const suppliers = useAppStore((s) => s.suppliers)
  const purchases = useAppStore((s) => s.purchases)
  const stockMovements = useAppStore((s) => s.stockMovements)
  const updateSettings = useAppStore((s) => s.updateSettings)
  const saveNow = useAppStore((s) => s.saveNow)
  const createBackup = useAppStore((s) => s.createBackup)
  const restoreBackup = useAppStore((s) => s.restoreBackup)
  const resetDemo = useAppStore((s) => s.resetDemo)
  const clearAllData = useAppStore((s) => s.clearAllData)

  const [form, setForm] = useState(() => toForm(settings))
  const [errors, setErrors] = useState(blankErrors)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [restoring, setRestoring] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)
  const [clearOpen, setClearOpen] = useState(false)
  const [storage, setStorage] = useState(() => storageInfo())
  const restoreRef = useRef(null)

  const refreshStorage = () => setStorage(storageInfo())

  useEffect(() => {
    refreshStorage()
  }, [products.length, sales.length, purchases.length, customers.length, stockMovements.length])

  const set = (field, value) => {
    setForm((f) => ({ ...f, [field]: value }))
    setErrors((e) => ({ ...e, [field]: undefined }))
    setDirty(true)
  }

  const syncFromStore = () => {
    setForm(toForm(useAppStore.getState().settings))
    setErrors(blankErrors)
    setDirty(false)
    refreshStorage()
  }

  const save = () => {
    const found = validateSettings(form)
    if (Object.keys(found).length) {
      setErrors(found)
      toast.error('Check the highlighted fields', 'Settings were not saved.')
      return
    }
    setSaving(true)
    updateSettings({
      ...form,
      storeName: form.storeName.trim(),
      gstin: form.gstin.trim().toUpperCase(),
      invoicePrefix: (form.invoicePrefix || 'INV').trim().toUpperCase(),
      nextInvoiceNumber: Math.max(1, Math.floor(Number(form.nextInvoiceNumber) || 1)),
      defaultGst: Number(form.defaultGst) || 0,
      lowStockThreshold: Math.max(0, Math.floor(Number(form.lowStockThreshold) || 0)),
      receiptWidth: String(form.receiptWidth),
    })
    const write = saveNow()
    setSaving(false)
    setDirty(false)
    refreshStorage()
    if (!write.ok) {
      toast.error('Saved in memory only', write.error)
      return
    }
    toast.success('Settings saved', 'New bills and invoices use these details immediately.')
  }

  const onDownloadBackup = () => {
    const backup = createBackup()
    downloadJSON(backupFilename(), backup)
    toast.success('Backup downloaded', `${backup.counts.products} products, ${backup.counts.sales} bills and all history in one JSON file.`)
  }

  const onRestore = async (file) => {
    if (!file) return
    // Clear the picker now so retrying with the same file still fires a change.
    if (restoreRef.current) restoreRef.current.value = ''
    setRestoring(true)
    try {
      const obj = await readJSONFile(file)
      const res = restoreBackup(obj)
      if (!res.ok) {
        toast.error('Backup could not be restored', res.error)
        setRestoring(false)
        return
      }
      syncFromStore()
      toast.success('Backup restored', 'Products, bills, history and settings are back in place.')
    } catch (err) {
      toast.error('Could not read that file', err.message)
    }
    setRestoring(false)
  }

  const previewNo = buildInvoiceNo({
    prefix: form.invoicePrefix || 'INV',
    number: Math.max(1, Number(form.nextInvoiceNumber) || 1),
  })

  const counts = [
    ['Products', products.length, Database],
    ['Sales', sales.length, ReceiptText],
    ['Customers', customers.length, Users],
    ['Suppliers', suppliers.length, Building2],
    ['Purchases', purchases.length, Wallet],
    ['Stock movements', stockMovements.length, RefreshCw],
  ]

  return (
    <div>
      <PageHeader
        title="Settings"
        description="Store identity, invoice numbering, tax behaviour and the data stored in this browser. Changes apply to the next bill immediately."
        actions={
          <>
            {dirty ? <Badge tone="gold">Unsaved changes</Badge> : <Badge tone="green">All changes saved</Badge>}
            <Button variant="secondary" size="sm" icon={Download} onClick={onDownloadBackup}>
              Download backup
            </Button>
            <Button variant="primary" size="sm" icon={Save} onClick={save} loading={saving} disabled={!dirty}>
              Save changes
            </Button>
          </>
        }
      />

      {demo ? (
        <div className="mb-4 flex flex-wrap items-start gap-2.5 rounded-lg border border-gold-200 bg-gold-50/70 px-3.5 py-2.5 text-[12px] text-gold-800">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="flex-1">
            This store is running on <span className="font-semibold">sample data</span> so every screen has something to show.
            Import your own catalogue in Excel, then use <span className="font-semibold">Clear all data</span> below to start
            billing for real.
          </p>
        </div>
      ) : null}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <section className="card overflow-hidden">
            <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                <Store className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-[14px] font-semibold text-slate-900">Store profile</h2>
                <p className="text-[11.5px] text-slate-500">Printed on every 80mm receipt and A4 invoice.</p>
              </div>
            </div>
            <div className="grid gap-3 px-4 py-4 sm:grid-cols-2">
              <Input
                label="Store name"
                required
                value={form.storeName}
                onChange={(e) => set('storeName', e.target.value)}
                error={errors.storeName}
                placeholder="Aaliya Traders"
              />
              <Input
                label="Tagline"
                value={form.tagline}
                onChange={(e) => set('tagline', e.target.value)}
                placeholder="Department Store · Wholesale & Retail"
              />
              <Input
                label="Phone"
                value={form.phone}
                onChange={(e) => set('phone', e.target.value)}
                error={errors.phone}
                placeholder="044-2528 4410"
              />
              <Input
                label="GSTIN"
                value={form.gstin}
                onChange={(e) => set('gstin', e.target.value.toUpperCase())}
                error={errors.gstin}
                placeholder="33AAECA3456F1Z7"
                className="font-mono"
              />
              <Textarea
                label="Address"
                rows={2}
                value={form.address}
                onChange={(e) => set('address', e.target.value)}
                wrapperClassName="sm:col-span-2"
                placeholder="Street, area, city, PIN"
              />
              <Input
                label="Cashier / counter name"
                value={form.cashier}
                onChange={(e) => set('cashier', e.target.value)}
                placeholder="Counter 1"
                hint="Printed on bills and stored on each sale."
              />
              <Select
                label="Receipt width"
                value={form.receiptWidth}
                onChange={(e) => set('receiptWidth', e.target.value)}
                error={errors.receiptWidth}
                hint="58mm for portable printers, 80mm for counter printers."
              >
                <option value="80">80 mm thermal</option>
                <option value="58">58 mm thermal</option>
              </Select>
              <Textarea
                label="Thank-you message"
                rows={2}
                value={form.thankYouMessage}
                onChange={(e) => set('thankYouMessage', e.target.value)}
                wrapperClassName="sm:col-span-2"
              />
              <Textarea
                label="Invoice terms"
                rows={2}
                value={form.terms}
                onChange={(e) => set('terms', e.target.value)}
                wrapperClassName="sm:col-span-2"
              />
            </div>
          </section>

          <section className="card overflow-hidden">
            <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
                <ReceiptText className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-[14px] font-semibold text-slate-900">Invoice & tax</h2>
                <p className="text-[11.5px] text-slate-500">Numbering, GST defaults and how prices are stored.</p>
              </div>
            </div>
            <div className="space-y-3 px-4 py-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <Input
                  label="Invoice prefix"
                  value={form.invoicePrefix}
                  onChange={(e) => set('invoicePrefix', e.target.value.toUpperCase())}
                  maxLength={8}
                  className="font-mono uppercase"
                />
                <Input
                  label="Next invoice number"
                  type="number"
                  min="1"
                  step="1"
                  value={form.nextInvoiceNumber}
                  onChange={(e) => set('nextInvoiceNumber', e.target.value)}
                  error={errors.nextInvoiceNumber}
                  className="num"
                />
                <Select label="Default GST %" value={form.defaultGst} onChange={(e) => set('defaultGst', e.target.value)}>
                  {GST_VALUES.map((v) => (
                    <option key={v} value={String(v)}>
                      {v}%
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-line bg-slate-50/60 px-3 py-2 text-[11.5px] text-slate-500">
                <Printer className="h-3.5 w-3.5 text-slate-400" />
                Next bill will be numbered
                <span className="font-mono text-[12px] font-semibold text-slate-800">{previewNo}</span>
                <span className="text-slate-400">·</span>
                <span>{form.receiptWidth}mm receipt</span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <Toggle
                  checked={form.priceIncludesTax}
                  onChange={(v) => set('priceIncludesTax', v)}
                  label="Prices include GST"
                  description="Selling prices are tax-inclusive; GST is back-calculated from the line total."
                />
                <Toggle
                  checked={form.enableRoundOff}
                  onChange={(v) => set('enableRoundOff', v)}
                  label="Round off totals"
                  description="Round the payable amount to the nearest rupee on bills."
                />
              </div>
            </div>
          </section>

          <section className="card overflow-hidden">
            <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                <AlertTriangle className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-[14px] font-semibold text-slate-900">Inventory alerts</h2>
                <p className="text-[11.5px] text-slate-500">When a product should appear on the reorder list.</p>
              </div>
            </div>
            <div className="grid gap-3 px-4 py-4 sm:grid-cols-2">
              <Input
                label="Low stock threshold"
                type="number"
                min="0"
                step="1"
                value={form.lowStockThreshold}
                onChange={(e) => set('lowStockThreshold', e.target.value)}
                className="num"
                hint="Applies to products whose own minimum stock is not set higher."
              />
              <div className="rounded-lg border border-line bg-slate-50/60 px-3 py-2">
                <p className="text-[11px] font-medium text-slate-500">Unit names available on products</p>
                <p className="mt-1 text-[11.5px] text-slate-700">{UNITS.join(' · ')}</p>
              </div>
            </div>
          </section>

          <section className="card overflow-hidden">
            <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
                <Database className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-[14px] font-semibold text-slate-900">Backup & data</h2>
                <p className="text-[11.5px] text-slate-500">Everything lives in this browser. Keep a JSON backup before big changes.</p>
              </div>
            </div>
            <div className="divide-y divide-line/70">
              <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Download className="h-4 w-4 shrink-0 text-slate-400" />
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] font-semibold text-slate-800">Download a full backup</p>
                  <p className="text-[11px] text-slate-500">Products, sales, returns, purchases, customers and settings as one JSON file.</p>
                </div>
                <Button variant="secondary" size="sm" onClick={onDownloadBackup}>
                  Download
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Upload className="h-4 w-4 shrink-0 text-slate-400" />
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] font-semibold text-slate-800">Restore from backup</p>
                  <p className="text-[11px] text-slate-500">Replaces the current store with the contents of the file you choose.</p>
                </div>
                <Button variant="secondary" size="sm" loading={restoring} onClick={() => restoreRef.current?.click()}>
                  Choose file
                </Button>
                <input
                  ref={restoreRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => onRestore(e.target.files?.[0])}
                />
              </div>
              <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                <RotateCcw className="h-4 w-4 shrink-0 text-slate-400" />
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] font-semibold text-slate-800">Reset sample data</p>
                  <p className="text-[11px] text-slate-500">Restores the original demo products, customers, suppliers and bills.</p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setResetOpen(true)}>
                  Reset
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Trash2 className="h-4 w-4 shrink-0 text-rose-400" />
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] font-semibold text-rose-700">Clear all data</p>
                  <p className="text-[11px] text-slate-500">Empties the browser store for a real trading start. Download a backup first.</p>
                </div>
                <Button variant="danger" size="sm" onClick={() => setClearOpen(true)}>
                  Clear data
                </Button>
              </div>
            </div>
          </section>
        </div>

        <div className="space-y-4">
          <section className="card overflow-hidden">
            <div className="border-b border-line px-4 py-3">
              <h2 className="flex items-center gap-2 text-[14px] font-semibold text-slate-900">
                <HardDrive className="h-4 w-4 text-brand-700" /> Browser storage
              </h2>
              <p className="text-[11.5px] text-slate-500">LocalStorage is the only database in this demo.</p>
            </div>
            <div className="px-4 py-3">
              <div className="flex items-baseline justify-between">
                <span className="num text-[20px] font-semibold text-slate-900">{storage.kb} KB</span>
                <span className="text-[11px] text-slate-400">of ~{storage.approxLimitMb} MB</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className={cx('h-full rounded-full', storage.percent > 80 ? 'bg-rose-500' : storage.percent > 55 ? 'bg-amber-500' : 'bg-brand-600')}
                  style={{ width: `${Math.max(2, storage.percent)}%` }}
                />
              </div>
              <p className="mt-1.5 text-[10.5px] text-slate-400">
                {storage.percent}% used · Last saved {settings.updated_at ? formatDateTime(settings.updated_at) : '—'}
              </p>

              <dl className="mt-3 space-y-1.5 border-t border-line pt-3 text-[11.5px]">
                {counts.map(([label, value, Icon]) => (
                  <div key={label} className="flex items-center gap-2">
                    <Icon className="h-3 w-3 text-slate-400" />
                    <dt className="flex-1 text-slate-500">{label}</dt>
                    <dd className="num font-semibold text-slate-800">{fmtQty(value)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          <section className="card p-4">
            <h3 className="flex items-center gap-2 text-[12.5px] font-semibold text-slate-800">
              <ShieldCheck className="h-3.5 w-3.5 text-brand-700" /> Privacy
            </h3>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-500">
              No server, no account, no upload. Products, bills and customer details never leave this machine — they are stored in
              this browser profile only.
            </p>
            <ul className="mt-2 space-y-1 text-[11px] text-slate-500">
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-brand-600" /> Works fully offline.
              </li>
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-brand-600" /> Export Excel and JSON backups any time.
              </li>
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-brand-600" /> Clearing browser data erases the store — back up first.
              </li>
            </ul>
          </section>

          <section className="card border-gold-200 bg-gold-50/50 p-4">
            <h3 className="text-[12.5px] font-semibold text-gold-800">Need a real database?</h3>
            <p className="mt-1 text-[11.5px] leading-relaxed text-gold-800/80">
              This prototype is deliberately frontend-only. The same screens map one-to-one onto the FastAPI + PostgreSQL stack
              recorded in <span className="font-mono text-[10.5px]">AGENTS.md</span> when you are ready to go multi-counter.
            </p>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset to sample data?"
        description="Every product, bill, return, customer and supplier currently stored will be replaced with the original demo dataset. Download a backup first if you need to keep this store."
        confirmLabel="Reset demo data"
        onConfirm={() => {
          const res = resetDemo()
          syncFromStore()
          setResetOpen(false)
          if (!res.ok) {
            toast.error('Sample data loaded in memory only', res.error)
            return
          }
          toast.success('Sample data restored', 'The demo catalogue and bills are back.')
        }}
      />

      <ConfirmDialog
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        title="Clear all store data?"
        description="Products, sales, returns, purchases, customers, suppliers and settings will all be deleted from this browser. This cannot be undone without a JSON backup."
        confirmLabel="Clear everything"
        onConfirm={() => {
          const res = clearAllData()
          syncFromStore()
          setClearOpen(false)
          if (!res.ok) {
            toast.error('Data cleared in memory only', res.error)
            return
          }
          toast.success('Store cleared', 'Fresh settings are in place — import your catalogue to begin.')
        }}
      />
    </div>
  )
}
