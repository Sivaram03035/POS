import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Database,
  Download,
  HardDrive,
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
  X,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore.js'
import { useCartStore } from '../store/useCartStore.js'
import {
  backupFilename,
  downloadJSON,
  readJSONFile,
  storageInfo,
} from '../services/storageService.js'
import { UNITS, validateSettings } from '../utils/validation.js'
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
import { t } from '../utils/language.js'

function toForm(settings) {
  return {
    storeName: settings.storeName || '',
    storeLogo: settings.storeLogo || '',
    tagline: settings.tagline || '',
    address: settings.address || '',
    phone: settings.phone || '',
    cashier: settings.cashier || '',
    thankYouMessage: settings.thankYouMessage || '',
    terms: settings.terms || '',
    invoicePrefix: settings.invoicePrefix || 'INV',
    nextInvoiceNumber: String(settings.nextInvoiceNumber ?? 1),
    receiptWidth: String(settings.receiptWidth || '80'),
    enableRoundOff: Boolean(settings.enableRoundOff),
    lowStockThreshold: String(settings.lowStockThreshold ?? 5),
  }
}

const blankErrors = {}

function Toggle({ checked, onChange, label, description, disabled = false }) {
  const handleClick = () => {
    if (!disabled) onChange(!checked)
  }

  return (
    <div
      className={cx('flex items-start gap-3 rounded-lg border border-pos-border px-3 py-2.5', disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:bg-pos-surface-elevated/70')}
      onClick={handleClick}
      role="switch"
      aria-checked={checked}
      aria-disabled={disabled}
      tabIndex={disabled ? -1 : 0}
      onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); handleClick() }}}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        className={cx(
          'relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors',
          checked ? 'bg-pos-primary' : 'bg-pos-border',
        )}
      >
        <span
          className={cx(
            'absolute top-0.5 h-4 w-4 rounded-full bg-pos-surface shadow-sm transition-transform',
            checked ? 'translate-x-[18px]' : 'translate-x-0.5',
          )}
        />
      </button>
      <span className="min-w-0">
        <span className="block text-[12.5px] font-semibold text-pos-text-main">{label}</span>
        {description ? <span className="mt-0.5 block text-[11px] leading-snug text-pos-text-secondary">{description}</span> : null}
      </span>
    </div>
  )
}

export default function Settings() {
  const toast = useToast()
  const settings = useAppStore((s) => s.settings)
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
  const [logoPreview, setLogoPreview] = useState(settings.storeLogo || '')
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
    setLogoPreview(useAppStore.getState().settings.storeLogo || '')
    refreshStorage()
  }

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.error('Invalid file', 'Please upload an image (PNG, JPG, WebP, SVG).')
      return
    }
    const maxBytes = 500 * 1024
    if (file.size > maxBytes) {
      toast.error('File too large', 'Logo must be under 500 KB.')
      return
    }
    const reader = new FileReader()
    reader.onload = (ev) => {
      const dataUrl = ev.target.result
      setLogoPreview(dataUrl)
      setForm((f) => ({ ...f, storeLogo: dataUrl }))
      setDirty(true)
    }
    reader.readAsDataURL(file)
    e.target.value = ''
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
      storeLogo: form.storeLogo || undefined,
      storeName: form.storeName.trim(),
      invoicePrefix: (form.invoicePrefix || 'INV').trim().toUpperCase(),
      nextInvoiceNumber: Math.max(1, Math.floor(Number(form.nextInvoiceNumber) || 1)),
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
        title={t("Settings")}
        description={t("Store identity, invoice numbering, tax behaviour and the data stored in this browser. Changes apply to the next bill immediately.")}
        actions={
          <>
            {dirty ? <Badge tone="gold">{t("Unsaved changes")}</Badge> : <Badge tone="green">{t("All changes saved")}</Badge>}
            <Button variant="secondary" size="sm" icon={Download} onClick={onDownloadBackup}>{t("Download backup")}</Button>
            <Button variant="primary" size="sm" icon={Save} onClick={save} loading={saving} disabled={!dirty}>{t("Save changes")}</Button>
          </>
        }
      />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <section className="card overflow-hidden">
            <div className="flex items-center gap-2.5 border-b border-pos-border px-4 py-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-pos-primary-light text-pos-primary">
                <Store className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-[14px] font-semibold text-pos-text-main">{t("Store profile")}</h2>
                <p className="text-[11.5px] text-pos-text-secondary">{t("Printed on every 80mm receipt and A4 invoice.")}</p>
              </div>
            </div>
            <div className="grid gap-3 px-4 py-4 sm:grid-cols-2">
              <Input
                label={t("Store name")}
                required
                value={form.storeName}
                onChange={(e) => set('storeName', e.target.value)}
                error={errors.storeName}
                placeholder={t("Aaliya Traders")}
              />
              <div className="sm:col-span-2">
                <label className="block text-[12px] font-semibold text-pos-text-secondary mb-1">{t("Store logo")}</label>
                <div className="flex items-center gap-3">
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleLogoUpload}
                    className="sr-only"
                  />
                  <button
                    type="button"
                    onClick={() => document.querySelector('input[type="file"][accept*="image"]').click()}
                    className="flex items-center gap-2 rounded-lg border border-dashed border-pos-border px-4 py-3 text-[12px] font-medium text-pos-text-secondary hover:border-pos-primary-light hover:text-pos-primary transition-colors"
                  >
                    <Upload className="h-4 w-4" />
                    {t("Upload logo")}
                  </button>
                  {logoPreview ? (
                    <div className="relative">
                      <img
                        src={logoPreview}
                        alt="Store logo"
                        className="h-12 w-12 rounded-lg border border-pos-border bg-pos-surface object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setLogoPreview('')
                          setForm((f) => ({ ...f, storeLogo: '' }))
                          setDirty(true)
                        }}
                        className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-pos-danger-bg text-pos-danger flex items-center justify-center text-[10px]"
                        aria-label={t("Remove logo")}
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  ) : null}
                </div>
                <p className="mt-1 text-[10.5px] text-pos-text-secondary">{t("PNG, JPG, WebP or SVG. Max 500 KB. Shown on invoices, bills and the sidebar.")}</p>
              </div>
              <Input
                label={t("Tagline")}
                value={form.tagline}
                onChange={(e) => set('tagline', e.target.value)}
                placeholder={t("Department Store · Wholesale & Retail")}
              />
              <Input
                label={t("Phone")}
                value={form.phone}
                onChange={(e) => set('phone', e.target.value)}
                error={errors.phone}
                placeholder="044-2528 4410"
              />
              <Textarea
                label={t("Address")}
                rows={2}
                value={form.address}
                onChange={(e) => set('address', e.target.value)}
                wrapperClassName="sm:col-span-2"
                placeholder={t("Street, area, city, PIN")}
              />
              <Input
                label={t("Cashier / counter name")}
                value={form.cashier}
                onChange={(e) => set('cashier', e.target.value)}
                placeholder={t("Counter 1")}
                hint={t("Printed on bills and stored on each sale.")}
              />
              <Select
                label={t("Receipt width")}
                value={form.receiptWidth}
                onChange={(e) => set('receiptWidth', e.target.value)}
                error={errors.receiptWidth}
                hint={t("58mm for portable printers, 80mm for counter printers.")}
              >
                <option value="80">{t("80 mm thermal")}</option>
                <option value="58">{t("58 mm thermal")}</option>
              </Select>
              <Textarea
                label={t("Thank-you message")}
                rows={2}
                value={form.thankYouMessage}
                onChange={(e) => set('thankYouMessage', e.target.value)}
                wrapperClassName="sm:col-span-2"
              />
              <Textarea
                label={t("Invoice terms")}
                rows={2}
                value={form.terms}
                onChange={(e) => set('terms', e.target.value)}
                wrapperClassName="sm:col-span-2"
              />
            </div>
          </section>

          <section className="card overflow-hidden">
            <div className="flex items-center gap-2.5 border-b border-pos-border px-4 py-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-pos-primary-light text-pos-primary">
                <ReceiptText className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-[14px] font-semibold text-pos-text-main">{t("Invoice")}</h2>
                <p className="text-[11.5px] text-pos-text-secondary">{t("Invoice numbering and receipt format.")}</p>
              </div>
            </div>
            <div className="space-y-3 px-4 py-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <Input
                  label={t("Invoice prefix")}
                  value={form.invoicePrefix}
                  onChange={(e) => set('invoicePrefix', e.target.value.toUpperCase())}
                  maxLength={8}
                  className="font-mono uppercase"
                />
                <Input
                  label={t("Next invoice number")}
                  type="number"
                  min="1"
                  step="1"
                  value={form.nextInvoiceNumber}
                  onChange={(e) => set('nextInvoiceNumber', e.target.value)}
                  error={errors.nextInvoiceNumber}
                  className="num"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-pos-border bg-pos-surface-elevated/60 px-3 py-2 text-[11.5px] text-pos-text-secondary">
                <Printer className="h-3.5 w-3.5 text-pos-text-muted" />{t("Next bill will be numbered")}<span className="font-mono text-[12px] font-semibold text-pos-text-main">{previewNo}</span>
                <span className="text-pos-text-muted">·</span>
                <span>{form.receiptWidth}{t("mm receipt")}</span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <Toggle
                  checked={form.enableRoundOff}
                  onChange={(v) => set('enableRoundOff', v)}
                  label={t("Round off totals")}
                  description={t("Round the payable amount to the nearest rupee on bills.")}
                />
              </div>
            </div>
          </section>

          <section className="card overflow-hidden">
            <div className="flex items-center gap-2.5 border-b border-pos-border px-4 py-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-pos-warning-bg text-pos-warning">
                <AlertTriangle className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-[14px] font-semibold text-pos-text-main">{t("Inventory alerts")}</h2>
                <p className="text-[11.5px] text-pos-text-secondary">{t("When a product should appear on the reorder list.")}</p>
              </div>
            </div>
            <div className="grid gap-3 px-4 py-4 sm:grid-cols-2">
              <Input
                label={t("Low stock threshold")}
                type="number"
                min="0"
                step="1"
                value={form.lowStockThreshold}
                onChange={(e) => set('lowStockThreshold', e.target.value)}
                className="num"
                hint={t("Applies to products whose own minimum stock is not set higher.")}
              />
              <div className="rounded-lg border border-pos-border bg-pos-surface-elevated/60 px-3 py-2">
                <p className="text-[11px] font-medium text-pos-text-secondary">{t("Unit names available on products")}</p>
                <p className="mt-1 text-[11.5px] text-pos-text-secondary">{UNITS.map((u) => t(u)).join(' · ')}</p>
              </div>
            </div>
          </section>

          <section className="card overflow-hidden">
            <div className="flex items-center gap-2.5 border-b border-pos-border px-4 py-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-pos-danger-bg text-pos-danger">
                <Database className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-[14px] font-semibold text-pos-text-main">{t("Backup & data")}</h2>
                <p className="text-[11.5px] text-pos-text-secondary">{t("Everything lives in this browser. Keep a JSON backup before big changes.")}</p>
              </div>
            </div>
            <div className="divide-y divide-pos-border/70">
              <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Download className="h-4 w-4 shrink-0 text-pos-text-muted" />
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] font-semibold text-pos-text-main">{t("Download a full backup")}</p>
                  <p className="text-[11px] text-pos-text-secondary">{t("Products, sales, returns, purchases, customers and settings as one JSON file.")}</p>
                </div>
                <Button variant="secondary" size="sm" onClick={onDownloadBackup}>{t("Download")}</Button>
              </div>
              <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Upload className="h-4 w-4 shrink-0 text-pos-text-muted" />
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] font-semibold text-pos-text-main">{t("Restore from backup")}</p>
                  <p className="text-[11px] text-pos-text-secondary">{t("Replaces the current store with the contents of the file you choose.")}</p>
                </div>
                <Button variant="secondary" size="sm" loading={restoring} onClick={() => restoreRef.current?.click()}>{t("Choose file")}</Button>
                <input
                  ref={restoreRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => onRestore(e.target.files?.[0])}
                />
              </div>
              <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                <RotateCcw className="h-4 w-4 shrink-0 text-pos-text-muted" />
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] font-semibold text-pos-text-main">{t("Reset to sample data")}</p>
                  <p className="text-[11px] text-pos-text-secondary">{t("Clears this browser's store and reloads the latest bundled sample products, customers and bills.")}</p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setResetOpen(true)}>{t("Reset sample data")}</Button>
              </div>
              <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Trash2 className="h-4 w-4 shrink-0 text-pos-text-muted" />
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] font-semibold text-pos-danger">{t("Clear all data")}</p>
                  <p className="text-[11px] text-pos-text-secondary">{t("Empties the browser store for a real trading start. Download a backup first.")}</p>
                </div>
                <Button variant="danger" size="sm" onClick={() => setClearOpen(true)}>{t("Clear data")}</Button>
              </div>
            </div>
          </section>
        </div>

        <div className="space-y-4">
          <section className="card overflow-hidden">
            <div className="border-b border-pos-border px-4 py-3">
              <h2 className="flex items-center gap-2 text-[14px] font-semibold text-pos-text-main">
                <HardDrive className="h-4 w-4 text-pos-primary" />{' '}{t("Browser storage")}</h2>
              <p className="text-[11.5px] text-pos-text-secondary">{t("Store data is saved locally in this browser.")}</p>
            </div>
            <div className="px-4 py-3">
              <div className="flex items-baseline justify-between">
                <span className="num text-[20px] font-semibold text-pos-text-main">{storage.kb}{' '}{t("KB")}</span>
                <span className="text-[11px] text-pos-text-muted">{t("of ~")}{storage.approxLimitMb}{' '}{t("MB")}</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-pos-border">
                <div
                  className={cx('h-full rounded-full', storage.percent > 80 ? 'bg-pos-danger' : storage.percent > 55 ? 'bg-pos-warning' : 'bg-pos-primary-hover')}
                  style={{ width: `${Math.max(2, storage.percent)}%` }}
                />
              </div>
              <p className="mt-1.5 text-[10.5px] text-pos-text-muted">
                {storage.percent}{t("% used · Last saved")}{' '}{settings.updated_at ? formatDateTime(settings.updated_at) : '—'}
              </p>

              <dl className="mt-3 space-y-1.5 border-t border-pos-border pt-3 text-[11.5px]">
                {counts.map(([label, value, Icon]) => (
                  <div key={label} className="flex items-center gap-2">
                    <Icon className="h-3 w-3 text-pos-text-muted" />
                    <dt className="flex-1 text-pos-text-secondary">{t(label)}</dt>
                    <dd className="num font-semibold text-pos-text-main">{fmtQty(value)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          <section className="card p-4">
            <h3 className="flex items-center gap-2 text-[12.5px] font-semibold text-pos-text-main">
              <ShieldCheck className="h-3.5 w-3.5 text-pos-primary" />{' '}{t("Privacy")}</h3>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-pos-text-secondary">{t("No server, no account, no upload. Products, bills and customer details never leave this machine — they are stored in this browser profile only.")}</p>
            <ul className="mt-2 space-y-1 text-[11px] text-pos-text-secondary">
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-pos-primary" />{' '}{t("Works fully offline.")}</li>
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-pos-primary" />{' '}{t("Export Excel and JSON backups any time.")}</li>
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-pos-primary" />{' '}{t("Clearing browser data erases the store — back up first.")}</li>
            </ul>
          </section>

          <section className="card border-pos-warning bg-pos-warning-bg p-4">
            <h3 className="text-[12.5px] font-semibold text-pos-warning">{t("Need a real database?")}</h3>
            <p className="mt-1 text-[11.5px] leading-relaxed text-pos-warning/80">{t("This prototype is deliberately frontend-only. The same screens map one-to-one onto the FastAPI + PostgreSQL stack recorded in")}{' '}<span className="font-mono text-[10.5px]">{t("AGENTS.md")}</span>{' '}{t("when you are ready to go multi-counter.")}</p>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title={t("Reset to sample data?")}
        description={t("Every product, bill, return, customer and supplier currently stored will be replaced with the bundled sample store. Download a backup first if you need to keep this data.")}
        confirmLabel={t("Reset sample data")}
        onConfirm={() => {
          const res = resetDemo()
          useCartStore.getState().clear()
          syncFromStore()
          setResetOpen(false)
          if (!res.ok) {
            toast.error('Sample data loaded in memory only', res.error)
            return
          }
          toast.success('Sample data restored', 'The bundled catalogue, customers and bills are back.')
        }}
      />

      <ConfirmDialog
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        title={t("Clear all store data?")}
        description={t("Products, sales, returns, purchases, customers, suppliers and settings will all be deleted from this browser. This cannot be undone without a JSON backup.")}
        confirmLabel={t("Clear everything")}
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
