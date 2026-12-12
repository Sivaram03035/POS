import { useMemo, useState } from 'react'
import {
  CalendarDays,
  Download,
  Eye,
  PackagePlus,
  Plus,
  SearchX,
  ShoppingBag,
  Trash2,
  Truck,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore.js'
import { computeBillTotals } from '../utils/gst.js'
import { exportPurchases } from '../services/excelService.js'
import { fmtINR, fmtQty, parseMoneyToPaise, rupeesInput, toPaise } from '../utils/currency.js'
import { dateKey, formatDateTime, todayKey } from '../utils/date.js'
import PageHeader from '../components/common/PageHeader.jsx'
import Button from '../components/common/Button.jsx'
import Badge from '../components/common/Badge.jsx'
import SearchInput, { usePagination } from '../components/common/SearchInput.jsx'
import DataTable from '../components/tables/DataTable.jsx'
import Pagination from '../components/common/Pagination.jsx'
import EmptyState from '../components/common/EmptyState.jsx'
import Modal from '../components/common/Modal.jsx'
import StatCard from '../components/common/StatCard.jsx'
import { Input, Select, Textarea } from '../components/common/Field.jsx'
import { useToast } from '../context/ToastContext.jsx'
import { cx } from '../utils/cx.js'

function newLine(product) {
  return {
    key: `${product.id}-${Date.now().toString(36)}`,
    productId: product.id,
    name: product.name,
    barcode: product.barcode,
    unit: product.unit,
    gstRate: product.gst_percentage,
    qty: 1,
    price: rupeesInput(product.purchase_price),
  }
}

export default function Purchases() {
  const toast = useToast()
  const purchases = useAppStore((s) => s.purchases)
  const products = useAppStore((s) => s.products)
  const suppliers = useAppStore((s) => s.suppliers)
  const settings = useAppStore((s) => s.settings)
  const createPurchase = useAppStore((s) => s.createPurchase)

  const [query, setQuery] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [detail, setDetail] = useState(null)
  const [supplierId, setSupplierId] = useState('')
  const [date, setDate] = useState(todayKey())
  const [notes, setNotes] = useState('')
  const [paymentStatus, setPaymentStatus] = useState('paid')
  const [lines, setLines] = useState([])
  const [pickId, setPickId] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const supById = useMemo(() => new Map(suppliers.map((s) => [s.id, s])), [suppliers])

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return purchases
      .map((p) => ({
        ...p,
        qty: p.items.reduce((n, i) => n + i.qty, 0),
        supplier_name: p.supplier_name || supById.get(p.supplier_id)?.name || '—',
      }))
      .filter((p) => !q || `${p.purchase_no} ${p.supplier_name} ${p.notes || ''}`.toLowerCase().includes(q))
      .sort((a, b) => new Date(b.date) - new Date(a.date))
  }, [purchases, supById, query])

  const page = usePagination(rows, 10)
  const totalSpend = purchases.reduce((n, p) => n + p.total, 0)
  const totalUnits = purchases.reduce((n, p) => n + p.items.reduce((x, i) => x + i.qty, 0), 0)

  const linesForTotals = lines.map((l) => ({
    price: parseMoneyToPaise(l.price),
    qty: Number(l.qty) || 0,
    gstRate: l.gstRate,
    discountPct: 0,
  }))
  const totals = computeBillTotals(linesForTotals, { inclusive: settings.priceIncludesTax })

  const openCreate = () => {
    setSupplierId(suppliers[0]?.id || '')
    setDate(todayKey())
    setNotes('')
    setPaymentStatus('paid')
    setLines([])
    setPickId('')
    setError('')
    setModalOpen(true)
  }

  const addProduct = (productId) => {
    const product = products.find((p) => p.id === productId)
    if (!product) return
    setLines((ls) => [...ls, newLine(product)])
  }

  const updateLine = (key, patch) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)))
  const removeLine = (key) => setLines((ls) => ls.filter((l) => l.key !== key))

  const submit = () => {
    if (!supplierId) {
      setError('Choose the supplier this stock came from.')
      return
    }
    if (!lines.length) {
      setError('Add at least one product to the purchase.')
      return
    }
    if (lines.some((l) => !(Number(l.qty) > 0) || !(parseMoneyToPaise(l.price) >= 0))) {
      setError('Every line needs a quantity above zero and a valid purchase price.')
      return
    }
    setSaving(true)
    const res = createPurchase({
      supplierId,
      date,
      notes,
      paymentStatus,
      items: lines.map((l) => ({
        productId: l.productId,
        name: l.name,
        barcode: l.barcode,
        unit: l.unit,
        qty: Number(l.qty),
        price: toPaise(l.price),
        gstRate: l.gstRate,
      })),
    })
    setSaving(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    toast.success('Purchase recorded', `${res.purchase.purchase_no} · stock updated for ${lines.length} product(s).`)
    setModalOpen(false)
  }

  const columns = [
    {
      key: 'purchase_no',
      header: 'Purchase',
      cell: (p) => (
        <div>
          <p className="font-mono text-[12px] font-semibold text-slate-900">{p.purchase_no}</p>
          <p className="text-[10.5px] text-slate-400">{formatDateTime(p.date)}</p>
        </div>
      ),
    },
    {
      key: 'supplier',
      header: 'Supplier',
      cell: (p) => (
        <div>
          <p className="text-[12px] font-medium text-slate-800">{p.supplier_name}</p>
          <p className="text-[10.5px] text-slate-400">{supById.get(p.supplier_id)?.contact_person || '—'}</p>
        </div>
      ),
    },
    {
      key: 'items',
      header: 'Items',
      align: 'center',
      cell: (p) => (
        <div className="text-center">
          <p className="num text-[12px] font-semibold text-slate-800">{p.items.length}</p>
          <p className="text-[10px] text-slate-400">{fmtQty(p.qty)} units</p>
        </div>
      ),
    },
    { key: 'tax', header: 'GST', align: 'right', cell: (p) => <span className="num text-[12px] text-slate-600">{fmtINR(p.tax)}</span> },
    { key: 'total', header: 'Total', align: 'right', cell: (p) => <span className="num text-[12.5px] font-semibold text-slate-900">{fmtINR(p.total)}</span> },
    {
      key: 'status',
      header: 'Status',
      cell: (p) => <Badge tone={p.payment_status === 'paid' ? 'green' : 'gold'}>{p.payment_status === 'paid' ? 'Paid' : 'Pending'}</Badge>,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (p) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="btn-icon h-7 w-7" title="View purchase" onClick={() => setDetail(p)}>
            <Eye className="h-3.5 w-3.5" />
          </button>
        </div>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title="Purchases"
        description="Stock received from suppliers. Recording a purchase raises stock and updates each product's cost price."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              icon={Download}
              onClick={() => {
                exportPurchases(purchases, suppliers)
                toast.success('Purchases exported', 'Excel file downloaded.')
              }}
            >
              Export
            </Button>
            <Button variant="primary" size="sm" icon={Plus} onClick={openCreate} disabled={!products.length || !suppliers.length}>
              Record purchase
            </Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Purchase orders" value={fmtQty(purchases.length)} icon={ShoppingBag} hint="All recorded orders" />
        <StatCard label="Total purchased" value={fmtINR(totalSpend)} icon={PackagePlus} accent="brand" hint="Including GST" />
        <StatCard label="Units received" value={fmtQty(totalUnits)} icon={Truck} accent="blue" hint="Added to inventory" />
        <StatCard label="Suppliers" value={fmtQty(suppliers.length)} icon={CalendarDays} accent="gold" hint="Vendors on file" />
      </div>

      {!products.length || !suppliers.length ? (
        <div className="card mb-4 border-amber-200 bg-amber-50/60 px-4 py-3 text-[12px] text-amber-800">
          Add at least one product and one supplier before recording a purchase.
        </div>
      ) : null}

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5">
          <SearchInput value={query} onChange={setQuery} placeholder="Search purchase number, supplier or note…" className="min-w-[240px] flex-1" />
          <span className="text-[11px] text-slate-400">{rows.length} orders</span>
        </div>
        <DataTable
          columns={columns}
          rows={page.pageRows}
          onRowClick={(p) => setDetail(p)}
          empty={
            <EmptyState
              icon={SearchX}
              title={purchases.length ? 'No purchase matches that search' : 'No purchases recorded'}
              description={purchases.length ? 'Try a purchase number or supplier name.' : 'Record stock received from a supplier to build purchase history.'}
              action={<Button variant="primary" size="sm" icon={Plus} onClick={openCreate}>Record purchase</Button>}
            />
          }
        />
        <Pagination page={page.page} totalPages={page.totalPages} onChange={page.setPage} total={page.total} pageSize={10} label="purchases" />
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record purchase"
        description="Stock is added the moment this purchase is saved."
        size="xl"
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" icon={PackagePlus} onClick={submit} loading={saving}>
              Save purchase · {fmtINR(totals.total)}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Select label="Supplier" required value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              <option value="">Choose supplier…</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
            <Input label="Purchase date" type="date" value={date} max={dateKey(new Date())} onChange={(e) => setDate(e.target.value)} />
            <Select label="Payment status" value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value)}>
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
            </Select>
          </div>

          <div className="rounded-lg border border-line">
            <div className="flex flex-wrap items-center gap-2 border-b border-line bg-slate-50/70 px-3 py-2">
              <select className="select input-sm w-auto min-w-[220px] flex-1" value={pickId} onChange={(e) => { setPickId(e.target.value); addProduct(e.target.value); setPickId('') }} aria-label="Add product to purchase">
                <option value="">Add a product…</option>
                {products
                  .slice()
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.product_id} · stock {fmtQty(p.stock)}
                    </option>
                  ))}
              </select>
              <span className="text-[11px] text-slate-400">{lines.length} line{lines.length === 1 ? '' : 's'}</span>
            </div>

            {lines.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-[12.5px] font-medium text-slate-600">No lines yet</p>
                <p className="mt-0.5 text-[11.5px] text-slate-400">Pick a product above to start this purchase.</p>
              </div>
            ) : (
              <div className="divide-y divide-line/70">
                {lines.map((l, i) => (
                  <div key={l.key} className="flex flex-wrap items-center gap-2 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-semibold text-slate-800">{l.name}</p>
                      <p className="text-[10px] text-slate-400">
                        {l.barcode} · GST {l.gstRate}% · current stock {fmtQty(products.find((p) => p.id === l.productId)?.stock ?? 0)}
                      </p>
                    </div>
                    <div className="w-20">
                      <input
                        className="input input-sm num text-center"
                        type="number"
                        min="0"
                        step="1"
                        value={l.qty}
                        onChange={(e) => updateLine(l.key, { qty: e.target.value })}
                        onFocus={(e) => {
                          if (e.currentTarget.value !== '' && Number(e.currentTarget.value) === 0) e.currentTarget.select()
                        }}
                        aria-label={`Quantity for ${l.name}`}
                      />
                    </div>
                    <div className="w-24">
                      <input
                        className="input input-sm num text-right"
                        type="number"
                        min="0"
                        step="0.01"
                        value={l.price}
                        onChange={(e) => updateLine(l.key, { price: e.target.value })}
                        onFocus={(e) => {
                          if (e.currentTarget.value !== '' && Number(e.currentTarget.value) === 0) e.currentTarget.select()
                        }}
                        aria-label={`Purchase price for ${l.name}`}
                      />
                    </div>
                    <p className="num w-24 text-right text-[12px] font-semibold text-slate-900">
                      {fmtINR(totals.lines[i]?.lineTotal || 0)}
                    </p>
                    <button type="button" className="btn-icon h-7 w-7 hover:!border-rose-200 hover:!bg-rose-50 hover:!text-rose-600" onClick={() => removeLine(l.key)} aria-label={`Remove ${l.name}`}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-x-6 gap-y-1 border-t border-line bg-slate-50/70 px-3 py-2 text-[12px]">
              <span className="text-slate-500">
                Taxable <span className="num font-semibold text-slate-800">{fmtINR(totals.taxable)}</span>
              </span>
              <span className="text-slate-500">
                GST <span className="num font-semibold text-slate-800">{fmtINR(totals.tax)}</span>
              </span>
              <span className="text-[13px] font-semibold text-slate-900">
                Total <span className="num text-brand-800">{fmtINR(totals.total)}</span>
              </span>
            </div>
          </div>

          <Textarea label="Notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Invoice reference, transport details, batch numbers…" />

          {error ? <p className="rounded-lg bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700">{error}</p> : null}
        </div>
      </Modal>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.purchase_no}
        description={detail ? `${detail.supplier_name} · ${formatDateTime(detail.date)}` : ''}
        size="lg"
        footer={
          <Button variant="secondary" onClick={() => setDetail(null)}>
            Close
          </Button>
        }
      >
        {detail ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-slate-50/60 px-3 py-2 text-[12px]">
              <Badge tone={detail.payment_status === 'paid' ? 'green' : 'gold'}>{detail.payment_status === 'paid' ? 'Paid' : 'Pending'}</Badge>
              <span className="text-slate-500">Supplier: <span className="font-medium text-slate-800">{detail.supplier_name}</span></span>
              <span className="text-slate-500">Items: <span className="font-medium text-slate-800">{detail.items.length}</span></span>
              <span className="ml-auto num font-semibold text-slate-900">{fmtINR(detail.total)}</span>
            </div>
            <div className="overflow-hidden rounded-lg border border-line">
              <table className="table-shell">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th className="text-center">Qty</th>
                    <th className="text-right">Cost</th>
                    <th className="text-center">GST</th>
                    <th className="text-right">Line total</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.items.map((it) => (
                    <tr key={it.productId}>
                      <td>
                        <p className="text-[12px] font-medium text-slate-800">{it.name}</p>
                        <p className="font-mono text-[10px] text-slate-400">{it.barcode}</p>
                      </td>
                      <td className="num text-center text-[12px]">{fmtQty(it.qty)}</td>
                      <td className="num text-right text-[12px]">{fmtINR(it.purchase_price)}</td>
                      <td className="text-center text-[11px] text-slate-600">{it.gst_rate}%</td>
                      <td className="num text-right text-[12px] font-semibold">{fmtINR(it.line_total)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={4} className="text-right text-[11.5px] font-medium text-slate-500">
                      Taxable {fmtINR(detail.subtotal)} · GST {fmtINR(detail.tax)}
                    </td>
                    <td className="num text-right text-[13px] font-semibold text-slate-900">{fmtINR(detail.total)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            {detail.notes ? (
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11.5px] text-slate-600">
                <span className="font-semibold text-slate-700">Notes: </span>
                {detail.notes}
              </p>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
