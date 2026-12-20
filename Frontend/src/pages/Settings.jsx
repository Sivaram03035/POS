import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  Printer,
  ReceiptText,
  Save,
  Store,
  Upload,
  X,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore.js'
import { UNITS, validateSettings } from '../utils/validation.js'
import { buildInvoiceNo } from '../utils/invoice.js'
import { formatDateTime } from '../utils/date.js'
import PageHeader from '../components/common/PageHeader.jsx'
import Button from '../components/common/Button.jsx'
import Badge from '../components/common/Badge.jsx'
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
            'absolute left-0 top-0.5 h-4 w-4 rounded-full bg-pos-surface shadow-sm transition-transform',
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
  const updateSettings = useAppStore((s) => s.updateSettings)

  const [form, setForm] = useState(() => toForm(settings))
  const [errors, setErrors] = useState(blankErrors)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [logoPreview, setLogoPreview] = useState(settings.storeLogo || '')

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [])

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
    setSaving(false)
    setDirty(false)
    toast.success('Settings saved', 'New bills and invoices use these details immediately.')
  }

  const previewNo = buildInvoiceNo({
    prefix: form.invoicePrefix || 'INV',
    number: Math.max(1, Number(form.nextInvoiceNumber) || 1),
  })

  return (
    <div>
      <PageHeader
        title={t("Settings")}
        description={t("Store identity, invoice numbering and the data stored in this browser. Changes apply to the next bill immediately.")}
        actions={
          <>
            {dirty ? <Badge tone="gold">{t("Unsaved changes")}</Badge> : <Badge tone="green">{t("All changes saved")}</Badge>}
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
        </div>
      </div>
    </div>
  )
}
