import { useMemo, useState } from 'react'
import { Minus, Plus, ScanBarcode, ShoppingBag, Smartphone, Trash2, Wallet } from 'lucide-react'
import { useAppStore } from '../store/useAppStore.js'
import { cartTotals } from '../services/billingService.js'
import { fmtINR, fmtQty, parseMoneyToPaise } from '../utils/currency.js'
import PageHeader from '../components/common/PageHeader.jsx'
import Button from '../components/common/Button.jsx'
import Badge from '../components/common/Badge.jsx'
import SearchInput from '../components/common/SearchInput.jsx'
import EmptyState from '../components/common/EmptyState.jsx'
import { Input, Select } from '../components/common/Field.jsx'
import { useToast } from '../context/ToastContext.jsx'
import { cx } from '../utils/cx.js'
import CustomerPicker from '../components/common/CustomerPicker.jsx'
import { t, productName } from '../utils/language.js'

export default function MobilePos() {
  const toast = useToast()
  const products = useAppStore((s) => s.products)
  const customers = useAppStore((s) => s.customers)
  const settings = useAppStore((s) => s.settings)
  const recordSale = useAppStore((s) => s.recordSale)

  const [query, setQuery] = useState('')
  const [lines, setLines] = useState([])
  const [customerId, setCustomerId] = useState('')
  const [method, setMethod] = useState('cash')
  const [received, setReceived] = useState('')
  const [saving, setSaving] = useState(false)
  const language = settings.language || 'en'

  const q = query.trim().toLowerCase()
  const visible = useMemo(
    () =>
      products
        .filter((p) => !q || `${p.name} ${p.name_ta || ''} ${p.barcode} ${p.category}`.toLowerCase().includes(q))
        .slice(0, 24),
    [products, q],
  )

  const totals = useMemo(() => cartTotals(lines, settings), [lines, settings])
  // Blank cash field means "exact amount"; anything typed must actually cover the bill.
  const paid = method === 'cash' ? (received.trim() === '' ? totals.total : parseMoneyToPaise(received)) : totals.total

  const add = (product) => {
    if (product.stock <= 0) {
      toast.warning('Out of stock', `${productName(product, language)} has no stock left.`)
      return
    }
    setLines((current) => {
      const existing = current.find((line) => line.product.id === product.id)
      if (existing) {
        if (existing.qty + 1 > product.stock) {
          toast.warning('Stock limit', `Only ${product.stock} ${product.unit} left.`)
          return current
        }
        return current.map((line) =>
          line.product.id === product.id ? { ...line, qty: line.qty + 1 } : line,
        )
      }
      return [...current, { product, qty: 1, discountPct: 0 }]
    })
  }

  const step = (id, delta) => {
    setLines((current) =>
      current
        .map((line) => {
          if (line.product.id !== id) return line
          const next = line.qty + delta
          if (next > line.product.stock) return line
          return { ...line, qty: next }
        })
        .filter((line) => line.qty > 0),
    )
  }

  const clear = () => {
    setLines([])
    setReceived('')
    setCustomerId('')
  }

  const complete = () => {
    if (!lines.length) {
      toast.warning('Cart is empty', 'Tap a product to start the bill.')
      return
    }
    if (!customerId) {
      toast.warning('Select a customer', 'Choose or add a customer before completing the bill.')
      return
    }
    if (method === 'cash' && paid < totals.total) {
      toast.error('Cash short', 'Cash received is less than the bill total.')
      return
    }
    const customer = customers.find((c) => c.id === customerId)
    setSaving(true)
    const result = recordSale({
      lines: lines.map((line) => ({ ...line, productId: line.product.id })),
      customerId: customerId || null,
      payment:
        method === 'cash'
          ? { method: 'cash', received: paid }
          : { method, received: totals.total },
      // Match the counter: a customer's preferred bill language wins, then the
      // language the till is currently using.
      documentLanguage: customer?.preferred_language || language,
      clientId: `mobile-${Date.now().toString(36)}`,
    })
    setSaving(false)
    if (!result.ok) {
      toast.error('Bill not saved', result.error)
      return
    }
    toast.success('Bill complete', `${result.sale.invoice_no} · ${fmtINR(result.sale.total)}`)
    clear()
  }

  return (
    <div>
      <PageHeader
        title={t("Mobile POS")}
        description={t("A touch-friendly till for phones and tablets. Same stock and invoice numbers as the desktop counter.")}
        actions={<Badge tone="green">{t("Counter mode")}</Badge>}
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder={t("Scan barcode or search products…")}
              className="w-full flex-1 sm:w-auto"
              autoFocus
            />
            <Button variant="secondary" size="sm" icon={ScanBarcode} onClick={() => setQuery('')}>{t("Clear")}</Button>
          </div>
          {visible.length === 0 ? (
            <EmptyState icon={ShoppingBag} title={t("No products match")} description={t("Try a different name or barcode.")} compact />
          ) : (
            <div className="p-3">
              <Select
                aria-label={t("Select product")}
                value=""
                onChange={(e) => {
                  const product = products.find((item) => item.id === e.target.value)
                  if (product) add(product)
                }}
              >
                <option value="">{t("Choose a product to add (")}{visible.length})</option>
                {visible.map((product) => (
                  <option key={product.id} value={product.id} disabled={product.stock <= 0}>
                    {productName(product, language)} · {fmtINR(product.selling_price)} · {fmtQty(product.stock)} {t(product.unit)}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>

        <div className="card flex max-h-[calc(100vh-190px)] flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-3 py-2.5">
            <div className="flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-slate-400" />
              <p className="text-[12.5px] font-semibold text-slate-700">{t("Current bill")}</p>
            </div>
            <span className="text-[11px] text-slate-400">{lines.length}{' '}{t(lines.length === 1 ? "item" : "items")}</span>
          </div>

          <div className="flex-1 overflow-y-auto p-3">
            {lines.length === 0 ? (
              <EmptyState icon={ShoppingBag} title={t("Cart is empty")} description={t("Tap a product tile to add it.")} compact />
            ) : (
              <div className="space-y-2">
                {lines.map((line) => (
                  <div key={line.product.id} className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-semibold text-slate-800">{productName(line.product, language)}</p>
                      <p className="num text-[10.5px] text-slate-400">
                        {fmtINR(line.product.selling_price)} × {line.qty}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => step(line.product.id, -1)} className="btn-icon h-6 w-6" aria-label={t(`Reduce ${productName(line.product, language)}`)}>
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="num w-6 text-center text-[12px] font-semibold">{line.qty}</span>
                      <button type="button" onClick={() => step(line.product.id, 1)} className="btn-icon h-6 w-6" aria-label={t(`Add ${productName(line.product, language)}`)}>
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLines((current) => current.filter((row) => row.product.id !== line.product.id))}
                      className="btn-icon h-6 w-6 hover:!bg-rose-50 hover:!text-rose-600"
                      aria-label={t(`Remove ${productName(line.product, language)}`)}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2.5 border-t border-line bg-slate-50/70 p-3">
            <CustomerPicker customers={customers} selectedCustomerId={customerId} onSelect={setCustomerId} compact />
            <div className="flex items-center justify-between text-[12px] text-slate-600">
              <span>{t("Subtotal")}</span>
              <span className="num">{fmtINR(totals.subtotal)}</span>
            </div>
            {totals.roundOff !== 0 ? (
              <div className="flex items-center justify-between text-[12px] text-slate-600">
                <span>{t("Round off")}</span>
                <span className="num">{fmtINR(totals.roundOff)}</span>
              </div>
            ) : null}
            <div className="flex items-center justify-between border-t border-line pt-2">
              <span className="text-[12px] font-semibold uppercase tracking-wide text-slate-600">{t("Total")}</span>
              <span className="num text-[20px] font-semibold text-slate-900">{fmtINR(totals.total)}</span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {['cash', 'upi', 'card'].map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setMethod(option)}
                  className={cx(
                    'rounded-lg border px-2 py-1.5 text-[12px] font-semibold uppercase tracking-wide transition-colors',
                    method === option
                      ? 'border-brand-700 bg-brand-700 text-white'
                      : 'border-line bg-white text-slate-600 hover:text-slate-900',
                  )}
                >
                  {option}
                </button>
              ))}
            </div>

            {method === 'cash' ? (
              <Input
                aria-label={t("Cash received")}
                inputMode="decimal"
                value={received}
                onChange={(e) => setReceived(e.target.value)}
                placeholder={t("Cash received (₹)")}
              />
            ) : null}

            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={clear} className="flex-1">{t("Clear")}</Button>
              <Button variant="primary" icon={Wallet} onClick={complete} loading={saving} disabled={!customerId} className="flex-[2]">{t("Charge")}{' '}{fmtINR(totals.total)}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
