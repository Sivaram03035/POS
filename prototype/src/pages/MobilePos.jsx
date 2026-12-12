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

  const q = query.trim().toLowerCase()
  const visible = useMemo(
    () =>
      products
        .filter((p) => !q || `${p.name} ${p.barcode} ${p.category}`.toLowerCase().includes(q))
        .slice(0, 24),
    [products, q],
  )

  const totals = useMemo(() => cartTotals(lines, settings), [lines, settings])
  const paid = method === 'cash' ? parseMoneyToPaise(received) || totals.total : totals.total

  const add = (product) => {
    if (product.stock <= 0) {
      toast.warning('Out of stock', `${product.name} has no stock left.`)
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
    if (method === 'cash' && paid < totals.total) {
      toast.error('Cash short', 'Cash received is less than the bill total.')
      return
    }
    setSaving(true)
    const result = recordSale({
      lines: lines.map((line) => ({ ...line, productId: line.product.id })),
      customerId: customerId || null,
      payment:
        method === 'cash'
          ? { method: 'cash', received: paid }
          : { method, received: totals.total },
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
        title="Mobile POS"
        description="A touch-friendly till for phones and tablets. Same stock, GST and invoice numbers as the desktop counter."
        actions={<Badge tone="green">Counter mode</Badge>}
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="Scan barcode or search products…"
              className="w-full flex-1 sm:w-auto"
              autoFocus
            />
            <Button variant="secondary" size="sm" icon={ScanBarcode} onClick={() => setQuery('')}>
              Clear
            </Button>
          </div>
          {visible.length === 0 ? (
            <EmptyState icon={ShoppingBag} title="No products match" description="Try a different name or barcode." compact />
          ) : (
            <div className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-3 lg:grid-cols-4">
              {visible.map((product) => (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => add(product)}
                  disabled={product.stock <= 0}
                  className={cx(
                    'flex flex-col items-start gap-1 rounded-xl border border-line bg-white p-3 text-left transition-all hover:border-brand-300 hover:shadow-card active:scale-[0.98]',
                    product.stock <= 0 && 'opacity-50',
                  )}
                >
                  <span className="line-clamp-2 min-h-[32px] text-[12.5px] font-semibold leading-snug text-slate-800">
                    {product.name}
                  </span>
                  <span className="text-[10.5px] text-slate-400">{product.category}</span>
                  <span className="mt-auto flex w-full items-center justify-between">
                    <span className="num text-[13px] font-semibold text-brand-800">{fmtINR(product.selling_price)}</span>
                    <span className={cx('text-[10.5px] font-medium', product.stock <= 0 ? 'text-rose-500' : 'text-slate-400')}>
                      {fmtQty(product.stock)} {product.unit}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="card flex max-h-[calc(100vh-190px)] flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-3 py-2.5">
            <div className="flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-slate-400" />
              <p className="text-[12.5px] font-semibold text-slate-700">Current bill</p>
            </div>
            <span className="text-[11px] text-slate-400">{lines.length} items</span>
          </div>

          <div className="flex-1 overflow-y-auto p-3">
            {lines.length === 0 ? (
              <EmptyState icon={ShoppingBag} title="Cart is empty" description="Tap a product tile to add it." compact />
            ) : (
              <div className="space-y-2">
                {lines.map((line) => (
                  <div key={line.product.id} className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-semibold text-slate-800">{line.product.name}</p>
                      <p className="num text-[10.5px] text-slate-400">
                        {fmtINR(line.product.selling_price)} × {line.qty}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => step(line.product.id, -1)} className="btn-icon h-6 w-6" aria-label={`Reduce ${line.product.name}`}>
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="num w-6 text-center text-[12px] font-semibold">{line.qty}</span>
                      <button type="button" onClick={() => step(line.product.id, 1)} className="btn-icon h-6 w-6" aria-label={`Add ${line.product.name}`}>
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLines((current) => current.filter((row) => row.product.id !== line.product.id))}
                      className="btn-icon h-6 w-6 hover:!bg-rose-50 hover:!text-rose-600"
                      aria-label={`Remove ${line.product.name}`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2.5 border-t border-line bg-slate-50/70 p-3">
            <Select
              aria-label="Customer"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
            >
              <option value="">Walk-in customer</option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name}
                </option>
              ))}
            </Select>
            <div className="flex items-center justify-between text-[12px] text-slate-600">
              <span>Subtotal</span>
              <span className="num">{fmtINR(totals.subtotal)}</span>
            </div>
            <div className="flex items-center justify-between text-[12px] text-slate-600">
              <span>GST</span>
              <span className="num">{fmtINR(totals.tax)}</span>
            </div>
            {totals.roundOff !== 0 ? (
              <div className="flex items-center justify-between text-[12px] text-slate-600">
                <span>Round off</span>
                <span className="num">{fmtINR(totals.roundOff)}</span>
              </div>
            ) : null}
            <div className="flex items-center justify-between border-t border-line pt-2">
              <span className="text-[12px] font-semibold uppercase tracking-wide text-slate-600">Total</span>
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
                aria-label="Cash received"
                inputMode="decimal"
                value={received}
                onChange={(e) => setReceived(e.target.value)}
                placeholder="Cash received (₹)"
              />
            ) : null}

            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={clear} className="flex-1">
                Clear
              </Button>
              <Button variant="primary" icon={Wallet} onClick={complete} loading={saving} className="flex-[2]">
                Charge {fmtINR(totals.total)}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
