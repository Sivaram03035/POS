import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowDownUp,
  Boxes,
  Download,
  Eye,
  FileSpreadsheet,
  Package,
  Pencil,
  Plus,
  SearchX,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore.js'
import { exportProducts } from '../services/excelService.js'
import { stockStatus, STOCK_META, productMovements, movementMeta, stockValue } from '../services/inventoryService.js'
import { fmtINR, fmtQty, rupeesInput } from '../utils/currency.js'
import { formatDateTime } from '../utils/date.js'
import PageHeader from '../components/common/PageHeader.jsx'
import Button from '../components/common/Button.jsx'
import Badge from '../components/common/Badge.jsx'
import SearchInput, { usePagination } from '../components/common/SearchInput.jsx'
import DataTable from '../components/tables/DataTable.jsx'
import Pagination from '../components/common/Pagination.jsx'
import EmptyState from '../components/common/EmptyState.jsx'
import Modal from '../components/common/Modal.jsx'
import ConfirmDialog from '../components/common/ConfirmDialog.jsx'
import Barcode from '../components/common/Barcode.jsx'
import ProductFormModal from '../components/modals/ProductFormModal.jsx'
import MobileAddProductModal from '../components/modals/MobileAddProductModal.jsx'
import { Smartphone } from 'lucide-react'
import { useToast } from '../context/ToastContext.jsx'
import { cx } from '../utils/cx.js'
import { t } from '../utils/language.js'

export default function Products() {
  const navigate = useNavigate()
  const toast = useToast()
  const products = useAppStore((s) => s.products)
  const categories = useAppStore((s) => s.categories)
  const settings = useAppStore((s) => s.settings)
  const movements = useAppStore((s) => s.stockMovements)
  const deleteProduct = useAppStore((s) => s.deleteProduct)

  const [query, setQuery] = useState('')
  const [searchParams] = useSearchParams()
  const [category, setCategory] = useState(() => searchParams.get('category') || 'All')
  const [brand, setBrand] = useState('All')
  const [stockFilter, setStockFilter] = useState('all')
  const [sort, setSort] = useState('name')
  const [formOpen, setFormOpen] = useState(false)
  const [mobileQrOpen, setMobileQrOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [detail, setDetail] = useState(null)
  const [deleting, setDeleting] = useState(null)

  const categoriesList = useMemo(() => [...new Set([...categories.map((c) => c.name), ...products.map((p) => p.category)])].sort(), [categories, products])
  const brandsList = useMemo(() => [...new Set(products.map((p) => p.brand).filter(Boolean))].sort(), [products])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    let list = products.filter((p) => {
      if (category !== 'All' && p.category !== category) return false
      if (brand !== 'All' && p.brand !== brand) return false
      if (stockFilter !== 'all' && stockStatus(p, settings) !== stockFilter) return false
      if (q && !`${p.name} ${p.name_ta || ''} ${p.product_id} ${p.barcode} ${p.brand} ${p.category}`.toLowerCase().includes(q)) return false
      return true
    })
    list = list.slice().sort((a, b) => {
      if (sort === 'stock') return a.stock - b.stock
      if (sort === 'value') return b.stock * b.purchase_price - a.stock * a.purchase_price
      if (sort === 'price') return b.selling_price - a.selling_price
      return a.name.localeCompare(b.name)
    })
    return list
  }, [products, query, category, brand, stockFilter, sort, settings])

  const { page, setPage, pageRows, totalPages, total } = usePagination(filtered, 12)
  const lowCount = products.filter((p) => stockStatus(p, settings) === 'low').length
  const outCount = products.filter((p) => stockStatus(p, settings) === 'out').length
  const detailMovements = detail ? productMovements(movements, detail.id).slice(0, 6) : []

  const onExport = () => {
    exportProducts(filtered)
    toast.success('Excel export ready', `${filtered.length} product rows downloaded.`)
  }

  const columns = [
    {
      key: 'name',
      header: 'Product',
      cell: (p) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-pos-text-main">{settings.language === 'ta' && p.name_ta ? p.name_ta : p.name}</p>
          {p.name_ta && settings.language !== 'ta' ? (
            <p className="truncate text-[10px] text-pos-text-secondary">{p.name_ta}</p>
          ) : null}
          <p className="font-mono text-[10.5px] text-pos-text-muted">
            {p.product_id} · {p.barcode}
          </p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      cell: (p) => (
        <div>
          <p className="text-[12px] text-pos-text-main">{t(p.category)}</p>
          <p className="text-[10.5px] text-pos-text-secondary">{p.brand}</p>
        </div>
      ),
    },
    { key: 'unit', header: 'Unit', cell: (p) => <span className="text-[12px] text-pos-text-secondary">{t(p.unit)}</span> },
    {
      key: 'purchase',
      header: 'Purchase',
      align: 'right',
      cell: (p) => <span className="num text-[12px]">{fmtINR(p.purchase_price)}</span>,
    },
    {
      key: 'selling',
      header: 'Selling',
      align: 'right',
      cell: (p) => (
        <div className="text-right">
          <p className="num text-[12px] font-semibold text-pos-text-main">{fmtINR(p.selling_price)}</p>
          <p className="text-[10px] text-pos-text-muted">{t("MRP")}{' '}{fmtINR(p.mrp)}</p>
        </div>
      ),
    },
    {
      key: 'stock',
      header: 'Stock',
      align: 'center',
      cell: (p) => {
        const st = stockStatus(p, settings)
        return (
          <div className="flex flex-col items-center gap-1">
            <span className={cx('num text-[12.5px] font-semibold', st === 'out' ? 'text-pos-danger' : st === 'low' ? 'text-pos-warning' : 'text-pos-text-main')}>
              {fmtQty(p.stock)}
            </span>
            <span className={`${STOCK_META[st].className} !px-1.5 !py-0`}>{t(STOCK_META[st].label)}</span>
          </div>
        )
      },
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (p) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="btn-icon h-7 w-7" title={t("View")} onClick={() => setDetail(p)}>
            <Eye className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            className="btn-icon h-7 w-7"
            title={t("Edit")}
            onClick={() => {
              setEditing(p)
              setFormOpen(true)
            }}
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button type="button" className="btn-icon h-7 w-7 hover:!border-pos-danger hover:!bg-pos-danger-bg hover:!text-pos-danger" title={t("Delete")} onClick={() => setDeleting(p)}>
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title={t("Products")}
        description={t("The full catalogue — pricing, stock levels and barcodes. Changes apply immediately to billing.")}
        actions={
          <>
            <Button variant="secondary" size="sm" icon={FileSpreadsheet} onClick={() => navigate('/excel')}>{t("Import")}</Button>
            <Button variant="secondary" size="sm" icon={Smartphone} onClick={() => setMobileQrOpen(true)}>{t("Add product via Mobile")}</Button>
            <Button variant="secondary" size="sm" icon={Download} onClick={onExport}>{t("Export (")}{filtered.length})
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={Plus}
              onClick={() => {
                setEditing(null)
                setFormOpen(true)
              }}
            >{t("Add product")}</Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Total SKUs', value: fmtQty(products.length), icon: Package, tone: 'text-pos-primary bg-pos-primary-light' },
          { label: 'Stock value', value: fmtINR(stockValue(products)), icon: Boxes, tone: 'text-pos-primary bg-pos-primary-light' },
          { label: 'Low stock', value: fmtQty(lowCount), icon: TriangleAlert, tone: 'text-pos-warning bg-pos-warning-bg' },
          { label: 'Out of stock', value: fmtQty(outCount), icon: SearchX, tone: 'text-pos-danger bg-pos-danger-bg' },
        ].map((s) => (
          <div key={s.label} className="card flex items-center gap-3 px-4 py-3">
            <span className={cx('flex h-9 w-9 items-center justify-center rounded-lg', s.tone)}>
              <s.icon className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-pos-text-secondary">{t(s.label)}</p>
              <p className="num text-[15px] font-semibold text-pos-text-main">{s.value}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-pos-border px-3 py-2.5">
          <SearchInput value={query} onChange={setQuery} placeholder={t("Search name, SKU, barcode, brand…")} className="min-w-[220px] flex-1" />
          <select className="select input-sm w-auto" value={category} onChange={(e) => setCategory(e.target.value)} aria-label={t("Filter category")}>
            <option value="All">{t("All categories")}</option>
            {categoriesList.map((c) => (
              <option key={c}>{t(c)}</option>
            ))}
          </select>
          <select className="select input-sm w-auto" value={brand} onChange={(e) => setBrand(e.target.value)} aria-label={t("Filter brand")}>
            <option value="All">{t("All brands")}</option>
            {brandsList.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
          <select className="select input-sm w-auto" value={stockFilter} onChange={(e) => setStockFilter(e.target.value)} aria-label={t("Filter stock")}>
            <option value="all">{t("Any stock")}</option>
            <option value="ok">{t("In stock")}</option>
            <option value="low">{t("Low stock")}</option>
            <option value="out">{t("Out of stock")}</option>
          </select>
          <div className="relative">
            <ArrowDownUp className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-pos-text-muted" />
            <select className="select input-sm w-auto pl-7" value={sort} onChange={(e) => setSort(e.target.value)} aria-label={t("Sort")}>
              <option value="name">{t("Name A–Z")}</option>
              <option value="stock">{t("Lowest stock")}</option>
              <option value="value">{t("Highest stock value")}</option>
              <option value="price">{t("Highest price")}</option>
            </select>
          </div>
          {(query || category !== 'All' || brand !== 'All' || stockFilter !== 'all') && (
            <button
              type="button"
              className="text-[11.5px] font-semibold text-pos-primary hover:underline"
              onClick={() => {
                setQuery('')
                setCategory('All')
                setBrand('All')
                setStockFilter('all')
              }}
            >{t("Clear filters")}</button>
          )}
        </div>

        <DataTable
          columns={columns}
          rows={pageRows}
          onRowClick={(p) => setDetail(p)}
          empty={
            <EmptyState
              icon={Package}
              title={products.length ? 'No products match these filters' : 'Your catalogue is empty'}
              description={products.length ? 'Adjust the search or filters to see more products.' : 'Add a product manually or import a whole catalogue from Excel.'}
              action={
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" onClick={() => { setEditing(null); setFormOpen(true) }}>{t("Add product")}</Button>
                  <Button variant="primary" size="sm" onClick={() => navigate('/excel')}>{t("Import Excel")}</Button>
                </div>
              }
            />
          }
        />
        <Pagination page={page} totalPages={totalPages} onChange={setPage} total={total} pageSize={12} label={t("products")} />
      </div>

      <MobileAddProductModal open={mobileQrOpen} onClose={() => setMobileQrOpen(false)} />
      <ProductFormModal
        open={formOpen}
        onClose={() => { setFormOpen(false); setEditing(null) }}
        product={editing}
        onSaved={() => setEditing(null)}
      />

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.name}
        description={detail ? `${detail.product_id} · ${t(detail.category)} · ${detail.brand}` : ''}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDetail(null)}>{t("Close")}</Button>
            <Button
              variant="secondary"
              icon={Pencil}
              onClick={() => {
                setEditing(detail)
                setDetail(null)
                setFormOpen(true)
              }}
            >{t("Edit product")}</Button>
          </>
        }
      >
        {detail ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-pos-border bg-pos-surface/60 px-3 py-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.07em] text-pos-text-muted">{t("Selling price")}</p>
                <p className="num text-[20px] font-semibold text-pos-text-main">{fmtINR(detail.selling_price)}</p>
                <p className="text-[10.5px] text-pos-text-secondary">{t("MRP")}{' '}{fmtINR(detail.mrp)}</p>
              </div>
              {detail.barcode ? <Barcode value={detail.barcode} height={30} /> : <span className="text-[11px] text-pos-text-muted">{t("No barcode assigned")}</span>}
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[12px] sm:grid-cols-3">
              {[
                ['Purchase price', fmtINR(detail.purchase_price)],
                ['Margin', `${detail.selling_price ? Math.round(((detail.selling_price - detail.purchase_price) / detail.selling_price) * 1000) / 10 : 0}%`],
                ['Stock on hand', `${fmtQty(detail.stock)} ${t(detail.unit)}`],
                ['Minimum stock', fmtQty(detail.min_stock)],
                ['Stock value', fmtINR(detail.stock * detail.purchase_price)],
                ['Expiry', detail.expiry_date || '—'],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-[10px] uppercase tracking-[0.05em] text-pos-text-muted">{t(k)}</dt>
                  <dd className="mt-0.5 font-medium text-pos-text-main">{v}</dd>
                </div>
              ))}
            </dl>
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.07em] text-pos-text-secondary">{t("Recent stock movements")}</p>
              {detailMovements.length ? (
                <ul className="divide-y divide-pos-border/70 rounded-lg border border-pos-border">
                  {detailMovements.map((m) => (
                    <li key={m.id} className="flex items-center gap-2 px-3 py-1.5 text-[11.5px]">
                      <Badge tone={movementMeta(m.type).tone}>{movementMeta(m.type).label}</Badge>
                      <span className="flex-1 truncate text-pos-text-secondary">{m.note}</span>
                      <span className={cx('num font-semibold', m.qty < 0 ? 'text-pos-danger' : 'text-pos-primary')}>
                        {m.qty > 0 ? '+' : ''}
                        {fmtQty(m.qty)}
                      </span>
                      <span className="hidden text-[10px] text-pos-text-muted sm:block">{formatDateTime(m.date)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-lg border border-dashed border-pos-border px-3 py-4 text-center text-[11.5px] text-pos-text-muted">{t("No movements recorded yet.")}</p>
              )}
            </div>
            <div className="flex items-center justify-between rounded-lg bg-pos-surface px-3 py-2 text-[11px] text-pos-text-secondary">
              <span>{t("Stock status")}</span>
              <Badge tone={stockStatus(detail, settings) === 'ok' ? 'green' : stockStatus(detail, settings) === 'low' ? 'gold' : 'red'}>
                {t(STOCK_META[stockStatus(detail, settings)].label)}
              </Badge>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={`Delete “${deleting?.name}”?`}
        description={t("The product will be removed from the catalogue and cannot be billed. Past invoices keep their own copy of the item, so old bills and reports stay intact.")}
        confirmLabel={t("Delete product")}
        onConfirm={() => {
          deleteProduct(deleting.id)
          toast.success('Product deleted', `${deleting.name} removed from the catalogue.`)
          setDeleting(null)
        }}
      />

      <p className="mt-3 text-[11px] text-pos-text-muted">{t("Tip: open")}{' '}<Link to="/excel" className="font-medium text-pos-primary hover:underline">{t("Excel Import / Export")}</Link>{' '}{t("to add thousands of products at once, or")}{' '}
        <Link to="/inventory" className="font-medium text-pos-primary hover:underline">{t("Inventory")}</Link>{' '}{t("to adjust stock.")}</p>
    </div>
  )
}
