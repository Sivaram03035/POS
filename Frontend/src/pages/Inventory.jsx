import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Download,
  History,
  PackageSearch,
  Pencil,
  Printer,
  Scale,
  SlidersHorizontal,
  TriangleAlert,
  Warehouse,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore.js'
import {
  inventorySummary,
  stockStatus,
  STOCK_META,
  expiryStatus,
  movementMeta,
  productMovements,
} from '../services/inventoryService.js'
import { exportInventory } from '../services/excelService.js'
import { fmtINR, fmtQty } from '../utils/currency.js'
import { formatDate, formatDateTime, relativeDays } from '../utils/date.js'
import PageHeader from '../components/common/PageHeader.jsx'
import Button from '../components/common/Button.jsx'
import Badge from '../components/common/Badge.jsx'
import SearchInput, { usePagination } from '../components/common/SearchInput.jsx'
import DataTable from '../components/tables/DataTable.jsx'
import Pagination from '../components/common/Pagination.jsx'
import ProductFormModal from '../components/modals/ProductFormModal.jsx'
import EmptyState from '../components/common/EmptyState.jsx'
import Modal from '../components/common/Modal.jsx'
import { Field, Input, Select } from '../components/common/Field.jsx'
import StatCard from '../components/common/StatCard.jsx'
import PrintSheet from '../components/common/PrintSheet.jsx'
import StickerSheet, { StickerSheetPreview } from '../components/common/StickerSheet.jsx'
import { useToast } from '../context/ToastContext.jsx'
import { cx } from '../utils/cx.js'
import { t, productName } from '../utils/language.js'
import { printStickerSheet } from '../utils/print.js'
import {
  computeStickerLayout,
  SHEET_PRESETS,
  STICKER_HEIGHT_PRESETS,
  STICKER_WIDTH_MM,
  STICKER_WIDTH_PRESETS,
} from '../utils/stickerLayout.js'

const TABS = [
  { key: 'stock', label: 'Stock list', icon: Warehouse },
  { key: 'movements', label: 'Movement history', icon: History },
]

export default function Inventory() {
  const toast = useToast()
  const [params] = useSearchParams()
  const products = useAppStore((s) => s.products)
  const settings = useAppStore((s) => s.settings)
  const movements = useAppStore((s) => s.stockMovements)
  const adjustStock = useAppStore((s) => s.adjustStock)

  const [tab, setTab] = useState('stock')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All')
  const [filter, setFilter] = useState(params.get('filter') === 'low' ? 'attention' : 'all')
  const [mvType, setMvType] = useState('all')
  const [adjusting, setAdjusting] = useState(null)
  const [editing, setEditing] = useState(null)
  const [adjustForm, setAdjustForm] = useState({ mode: 'in', qty: '', note: '' })
  const [adjustError, setAdjustError] = useState('')
  const [stickerTargetId, setStickerTargetId] = useState(null)
  const [stickerForm, setStickerForm] = useState({
    preset: 'a4',
    sheetWidthMm: 210,
    sheetHeightMm: 297,
    stickerWidthMm: STICKER_WIDTH_MM,
    stickerHeightMm: 30,
    count: 27,
  })
  const [stickerPreviewPage, setStickerPreviewPage] = useState(0)
  const [lowStockPrintOpen, setLowStockPrintOpen] = useState(false)
  const [lowStockPrintMode, setLowStockPrintMode] = useState('a4')
  const [lowStockPrintLang, setLowStockPrintLang] = useState(settings.language || 'en')
  const language = settings.language || 'en'

  const openLowStockPrint = () => {
    setLowStockPrintLang(settings.language || 'en')
    setLowStockPrintMode('a4')
    setLowStockPrintOpen(true)
  }

  const lowStockItems = useMemo(
    () => products.filter((p) => {
      const st = stockStatus(p, settings)
      return st === 'low' || st === 'out'
    }),
    [products, settings],
  )

  const summary = useMemo(() => inventorySummary(products, settings), [products, settings])
  const categories = useMemo(() => ['All', ...new Set(products.map((p) => p.category))], [products])

  const stockRows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return products
      .filter((p) => {
        if (category !== 'All' && p.category !== category) return false
        const st = stockStatus(p, settings)
        if (filter === 'attention' && st === 'ok') return false
        if (filter === 'low' && st !== 'low') return false
        if (filter === 'out' && st !== 'out') return false
        if (filter === 'expiring' && !['expired', 'soon'].includes(expiryStatus(p).status)) return false
        if (q && !`${p.name} ${p.name_ta || ''} ${p.product_id} ${p.barcode} ${p.category}`.toLowerCase().includes(q)) return false
        return true
      })
      .sort((a, b) => {
        const rank = { out: 0, low: 1, ok: 2 }
        const diff = rank[stockStatus(a, settings)] - rank[stockStatus(b, settings)]
        return diff !== 0 ? diff : a.name.localeCompare(b.name)
      })
  }, [products, query, category, filter, settings])

  const stockPage = usePagination(stockRows, 12)

  const movementRows = useMemo(() => {
    const q = query.trim().toLowerCase()
    const byId = new Map(products.map((p) => [p.id, p]))
    return movements
      .filter((m) => {
        if (mvType !== 'all' && m.type !== mvType) return false
        if (!q) return true
        const p = byId.get(m.productId)
        return `${p?.name || ''} ${p?.name_ta || ''} ${p?.product_id || ''} ${m.ref} ${m.note}`.toLowerCase().includes(q)
      })
      .sort((a, b) => new Date(b.date) - new Date(a.date))
  }, [movements, products, mvType, query])

  const mvPage = usePagination(movementRows, 15)
  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products])

  const openAdjust = (product, mode = 'in') => {
    setAdjusting(product)
    setAdjustError('')
    setAdjustForm({ mode, qty: '', note: '' })
  }

  const submitAdjust = () => {
    const counted = adjustForm.mode === 'set'
    if (adjustForm.qty === '' || (counted ? !(Number(adjustForm.qty) >= 0) : !(Number(adjustForm.qty) > 0))) {
      setAdjustError(counted ? 'Enter the counted quantity' : 'Enter a quantity above zero')
      return
    }
    const res = adjustStock({
      productId: adjusting.id,
      mode: adjustForm.mode,
      qty: Number(adjustForm.qty),
      note: adjustForm.note.trim(),
    })
    if (!res.ok) {
      setAdjustError(res.error)
      return
    }
    toast.success('Stock updated', `${adjusting.name} is now ${fmtQty(res.product.stock)} ${adjusting.unit}.`)
    setAdjusting(null)
  }

  const openSticker = (product) => {
    if (!product) return
    setStickerTargetId(product.id)
    setStickerForm({
      preset: 'a4',
      sheetWidthMm: 210,
      sheetHeightMm: 297,
      stickerWidthMm: STICKER_WIDTH_MM,
      stickerHeightMm: 30,
      count: 27,
    })
    setStickerPreviewPage(0)
  }

  const updateStickerForm = (patch) => {
    setStickerForm((form) => ({ ...form, ...patch }))
    setStickerPreviewPage(0)
  }

  const applySheetPreset = (presetId) => {
    const preset = SHEET_PRESETS.find((item) => item.id === presetId)
    if (!preset) {
      updateStickerForm({ preset: 'custom' })
      return
    }
    const rollWidth = STICKER_WIDTH_PRESETS.find((item) => item.widthMm === preset.widthMm)
    updateStickerForm({
      preset: preset.id,
      sheetWidthMm: preset.widthMm,
      sheetHeightMm: preset.heightMm,
      ...(rollWidth ? { stickerWidthMm: rollWidth.widthMm } : {}),
    })
  }

  const applyStickerWidth = (widthMm) => {
    const patch = { stickerWidthMm: widthMm }
    const currentPreset = SHEET_PRESETS.find((item) => item.id === stickerForm.preset)
    const currentIsRoll = currentPreset && STICKER_WIDTH_PRESETS.some((item) => item.widthMm === currentPreset.widthMm)

    if ((currentIsRoll && currentPreset.widthMm !== widthMm) || stickerForm.sheetWidthMm < widthMm) {
      const matchingRoll = SHEET_PRESETS.find(
        (preset) => preset.widthMm === widthMm && preset.heightMm === stickerForm.sheetHeightMm,
      )
      if (matchingRoll) {
        patch.preset = matchingRoll.id
        patch.sheetWidthMm = matchingRoll.widthMm
        patch.sheetHeightMm = matchingRoll.heightMm
      } else {
        patch.preset = 'a4'
        patch.sheetWidthMm = 210
        patch.sheetHeightMm = 297
      }
    }
    updateStickerForm(patch)
  }

  const stickerProduct = products.find((p) => p.id === stickerTargetId) || null
  const stickerLayout = useMemo(
    () =>
      computeStickerLayout({
        sheetWidthMm: stickerForm.sheetWidthMm,
        sheetHeightMm: stickerForm.sheetHeightMm,
        stickerWidthMm: stickerForm.stickerWidthMm,
        stickerHeightMm: stickerForm.stickerHeightMm,
        count: stickerForm.count,
      }),
    [stickerForm],
  )
  const stickerCountValid = Number(stickerForm.count) >= 1
  const stickerError = !stickerCountValid
    ? t('Enter a sticker count of at least 1')
    : !stickerLayout.fits
      ? t(`Sheet must be at least ${stickerForm.stickerWidthMm} mm wide and ${stickerForm.stickerHeightMm} mm high`)
      : ''
  const previewPage = Math.max(0, Math.min(stickerPreviewPage, stickerLayout.sheets - 1))
  const stickerSheet = {
    widthMm: Number(stickerForm.sheetWidthMm),
    heightMm: Number(stickerForm.sheetHeightMm),
  }

  const expiryCount = products.filter((p) => ['expired', 'soon'].includes(expiryStatus(p).status)).length
  const adjustAfter = adjusting
    ? adjustForm.mode === 'in'
      ? adjusting.stock + Number(adjustForm.qty || 0)
      : adjustForm.mode === 'out'
        ? adjusting.stock - Number(adjustForm.qty || 0)
        : Number(adjustForm.qty || 0)
    : 0

  const stockColumns = [
    {
      key: 'name',
      header: 'Product',
      cell: (p) => (
        <div>
          <p className="font-medium text-pos-text-main">{productName(p, language)}</p>
          <p className="font-mono text-[10.5px] text-pos-text-muted">
            {p.product_id} · {t(p.unit)}
          </p>
        </div>
      ),
    },
    { key: 'category', header: 'Category', cell: (p) => <span className="text-[12px] text-pos-text-secondary">{t(p.category)}</span> },
    {
      key: 'stock',
      header: 'On hand',
      align: 'center',
      cell: (p) => {
        const st = stockStatus(p, settings)
        return (
          <div>
            <p className={cx('num text-[13.5px] font-semibold', st === 'out' ? 'text-pos-danger' : st === 'low' ? 'text-pos-warning' : 'text-pos-text-main')}>
              {fmtQty(p.stock)}
            </p>
            <p className="text-[10px] text-pos-text-muted">{t("min")}{' '}{fmtQty(p.min_stock)}</p>
          </div>
        )
      },
    },
    { key: 'status', header: 'Status', align: 'center', cell: (p) => <span className={STOCK_META[stockStatus(p, settings)].className}>{t(STOCK_META[stockStatus(p, settings)].label)}</span> },
    { key: 'value', header: 'Cost value', align: 'right', cell: (p) => <span className="num text-[12px]">{fmtINR(p.stock * p.purchase_price)}</span> },
    {
      key: 'discount',
      header: 'Discount',
      align: 'center',
      cell: (p) => {
        const value = Number(p.discount_value) || 0
        if (!value) return <span className="text-[11px] text-pos-text-muted">—</span>
        return (
          <span className="num text-[11.5px] font-medium text-pos-text-secondary">
            {p.discount_type === 'amount' ? fmtINR(value) : `${value}%`}
          </span>
        )
      },
    },
    { key: 'retail', header: 'Retail value', align: 'right', cell: (p) => <span className="num text-[12px] text-pos-text-secondary">{fmtINR(p.stock * p.selling_price)}</span> },
    {
      key: 'expiry',
      header: 'Expiry',
      cell: (p) => {
        const e = expiryStatus(p)
        if (e.status === 'none') return <span className="text-[11px] text-pos-text-muted">—</span>
        return (
          <div>
            <p className="text-[11.5px] text-pos-text-secondary">{formatDate(p.expiry_date)}</p>
            <span className={cx(e.className, '!px-1.5 !py-0 text-[9.5px]')}>{t(e.status === 'expired' ? 'Expired' : relativeDays(p.expiry_date))}</span>
          </div>
        )
      },
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (p) => (
        <div className="flex justify-end gap-1">
          <button
            type="button"
            className="btn-icon h-7 w-7"
            title={t('Print 58 mm sticker')}
            aria-label={t(`Print sticker for ${p.name}`)}
            onClick={() => openSticker(p)}
          >
            <Printer className="h-3.5 w-3.5" />
          </button>
          <button type="button" className="btn-icon h-7 w-7" title={t("Edit product & discount")} onClick={() => setEditing(p)}>
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button type="button" className="btn-icon h-7 w-7" title={t("Stock in")} onClick={() => openAdjust(p, 'in')}>
            <ArrowDownToLine className="h-3.5 w-3.5" />
          </button>
          <button type="button" className="btn-icon h-7 w-7" title={t("Stock out")} onClick={() => openAdjust(p, 'out')}>
            <ArrowUpFromLine className="h-3.5 w-3.5" />
          </button>
        </div>
      ),
    },
  ]

  const mvColumns = [
    { key: 'date', header: 'Date & time', cell: (m) => <span className="whitespace-nowrap text-[11px] text-pos-text-secondary">{formatDateTime(m.date)}</span> },
    {
      key: 'product',
      header: 'Product',
      cell: (m) => {
        const p = productById.get(m.productId)
        return (
          <div>
            <p className="text-[12px] font-medium text-pos-text-main">{productName(p, language) || 'Removed product'}</p>
            <p className="font-mono text-[10px] text-pos-text-muted">{p?.product_id || m.productId}</p>
          </div>
        )
      },
    },
    { key: 'type', header: 'Type', cell: (m) => <Badge tone={movementMeta(m.type).tone}>{movementMeta(m.type).label}</Badge> },
    {
      key: 'qty',
      header: 'Change',
      align: 'right',
      cell: (m) => <span className={cx('num text-[12px] font-semibold', m.qty < 0 ? 'text-pos-danger' : 'text-pos-primary')}>{m.qty > 0 ? '+' : ''}{fmtQty(m.qty)}</span>,
    },
    { key: 'balance', header: 'Balance', align: 'right', cell: (m) => <span className="num text-[12px]">{fmtQty(m.balance)}</span> },
    { key: 'ref', header: 'Reference', cell: (m) => <span className="font-mono text-[10.5px] text-pos-text-secondary">{m.ref || '—'}</span> },
    { key: 'note', header: 'Note', cell: (m) => <span className="text-[11.5px] text-pos-text-secondary">{m.note || '—'}</span> },
  ]

  return (
    <div>
      <PageHeader
        title={t("Inventory")}
        description={t("Stock on hand, valuation, low-stock and expiry alerts. Every adjustment is written to the movement ledger.")}
        actions={
          <>
            <Button variant="secondary" size="sm" icon={Download} onClick={() => { exportInventory(products, settings); toast.success('Inventory exported', 'Excel file downloaded.') }}>{t("Export")}</Button>
            <Button variant="secondary" size="sm" icon={Printer} onClick={openLowStockPrint} disabled={!lowStockItems.length}>{t("Print low stock")} ({lowStockItems.length})</Button>
            <Button variant="secondary" size="sm" icon={Printer} onClick={() => openSticker(products[0])} disabled={!products.length}>{t("Print sticker")}</Button>
            <Button variant="primary" size="sm" icon={SlidersHorizontal} onClick={() => openAdjust(products[0], 'in')} disabled={!products.length}>{t("Adjust stock")}</Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label={t("Stock value at cost")} value={fmtINR(summary.costValue)} icon={Boxes} hint={t(`${fmtQty(summary.units)} units across ${summary.skus} SKUs`)} />
        <StatCard label={t("Retail value")} value={fmtINR(summary.retailValue)} icon={Scale} accent="blue" hint={t("If everything sells at current prices")} />
        <StatCard label={t("Low / out of stock")} value={`${summary.low} / ${summary.out}`} icon={TriangleAlert} accent="gold" hint={t("Products needing replenishment")} />
        <StatCard label={t("Expiring soon")} value={fmtQty(expiryCount)} icon={CalendarClock} accent="rose" hint={t("Expired or within 30 days")} />
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-pos-border px-3 py-2">
          <div className="flex gap-0.5 rounded-lg bg-pos-surface-elevated p-0.5">
            {TABS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={cx(
                  'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-semibold transition-colors',
                  tab === item.key ? 'bg-pos-surface text-pos-text-main shadow-sm' : 'text-pos-text-secondary hover:text-pos-text-main',
                )}
              >
                <item.icon className="h-3.5 w-3.5" /> {t(item.label)}
              </button>
            ))}
          </div>
          <div className="hidden h-5 w-px bg-line sm:block" />
          <SearchInput value={query} onChange={setQuery} placeholder={t(tab === 'stock' ? 'Search stock…' : 'Search movements, invoice…')} className="min-w-[200px] flex-1" />
          {tab === 'stock' ? (
            <>
              <select className="select input-sm w-auto" value={category} onChange={(e) => setCategory(e.target.value)} aria-label={t("Category")}>
                {categories.map((c) => (
                  <option key={c}>{t(c)}</option>
                ))}
              </select>
              <select className="select input-sm w-auto" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label={t("Stock filter")}>
                <option value="all">{t("All stock")}</option>
                <option value="attention">{t("Low & out")}</option>
                <option value="low">{t("Low only")}</option>
                <option value="out">{t("Out only")}</option>
                <option value="expiring">{t("Expiring")}</option>
              </select>
            </>
          ) : (
            <select className="select input-sm w-auto" value={mvType} onChange={(e) => setMvType(e.target.value)} aria-label={t("Movement type")}>
              <option value="all">{t("All movements")}</option>
              <option value="sale">{t("Sales")}</option>
              <option value="purchase">{t("Purchases")}</option>
              <option value="return">{t("Returns")}</option>
              <option value="adjustment">{t("Adjustments")}</option>
              <option value="import">{t("Imports")}</option>
              <option value="opening">{t("Opening stock")}</option>
            </select>
          )}
        </div>

        {tab === 'stock' ? (
          <>
            <DataTable
              columns={stockColumns}
              rows={stockPage.pageRows}
              empty={
                <EmptyState
                  icon={PackageSearch}
                  title={products.length ? 'No stock matches these filters' : 'No products in the catalogue'}
                  description={products.length ? 'Clear the filters to see the full stock list.' : 'Add or import products first.'}
                  compact
                />
              }
            />
            <Pagination page={stockPage.page} totalPages={stockPage.totalPages} onChange={stockPage.setPage} total={stockPage.total} pageSize={12} label={t("products")} />
          </>
        ) : (
          <>
            <DataTable
              columns={mvColumns}
              rows={mvPage.pageRows}
              empty={<EmptyState icon={History} title={t("No stock movements yet")} description={t("Sales, purchases and adjustments will appear here.")} compact />}
            />
            <Pagination page={mvPage.page} totalPages={mvPage.totalPages} onChange={mvPage.setPage} total={mvPage.total} pageSize={15} label={t("movements")} />
          </>
        )}
      </div>

      <Modal
        open={Boolean(adjusting)}
        onClose={() => setAdjusting(null)}
        title={adjusting ? `Adjust stock · ${adjusting.name}` : 'Adjust stock'}
        description={adjusting ? t(`${adjusting.product_id} · currently ${fmtQty(adjusting.stock)} ${adjusting.unit}`) : ''}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setAdjusting(null)}>{t("Cancel")}</Button>
            <Button variant="primary" onClick={submitAdjust}>{t("Save adjustment")}</Button>
          </>
        }
      >
        {adjusting ? (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              {[
                { key: 'in', label: 'Stock in', icon: ArrowDownToLine },
                { key: 'out', label: 'Stock out', icon: ArrowUpFromLine },
                { key: 'set', label: 'Stock take', icon: Scale },
              ].map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => {
                    setAdjustForm((f) => ({ ...f, mode: m.key, qty: '' }))
                    setAdjustError('')
                  }}
                  className={cx(
                    'flex flex-col items-center gap-1 rounded-lg border py-2.5 text-[11px] font-semibold',
                    adjustForm.mode === m.key ? 'border-pos-primary bg-pos-primary text-white' : 'border-pos-border bg-pos-surface text-pos-text-secondary hover:bg-pos-surface-elevated',
                  )}
                >
                  <m.icon className="h-4 w-4" /> {t(m.label)}
                </button>
              ))}
            </div>
            <Input
              label={adjustForm.mode === 'set' ? 'Counted quantity' : 'Quantity'}
              required
              type="number"
              min="0"
              step="0.01"
              value={adjustForm.qty}
              onChange={(e) => setAdjustForm((f) => ({ ...f, qty: e.target.value }))}
              error={adjustError}
              autoFocus
              hint={t(`Stock after adjustment: ${fmtQty(adjustAfter)} ${adjusting.unit}`)}
            />
            <Field label={t("Reason / note")} hint={t("Shown in the movement history.")}>
              <textarea
                className="input"
                rows={2}
                value={adjustForm.note}
                onChange={(e) => setAdjustForm((f) => ({ ...f, note: e.target.value }))}
                placeholder={adjustForm.mode === 'in' ? 'Received from supplier, found stock…' : 'Damaged, expired, cycle count…'}
              />
            </Field>
            <div className="rounded-lg bg-pos-surface-elevated px-3 py-2 text-[11px] text-pos-text-secondary">{t("Every change is recorded with user, time and balance — nothing edits history in place.")}</div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(stickerProduct)}
        onClose={() => setStickerTargetId(null)}
        title={t('Print product sticker')}
        description={t(`${stickerForm.stickerWidthMm} mm wide labels with store logo, store name, product name, MRP, selling price and a scannable barcode`)}
        size="xl"
        footer={
          <>
            <Button variant="ghost" onClick={() => setStickerTargetId(null)}>{t('Close')}</Button>
            <Button
              variant="primary"
              icon={Printer}
              disabled={Boolean(stickerError)}
              onClick={() => printStickerSheet({ sheetWidthMm: stickerSheet.widthMm, sheetHeightMm: stickerSheet.heightMm })}
            >
              {t('Print stickers')}
            </Button>
          </>
        }
      >
        {stickerProduct ? (
          <div className="space-y-4" data-sticker-modal="">
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
              <Select
                label={t('Product')}
                value={stickerTargetId || ''}
                onChange={(e) => {
                  setStickerTargetId(e.target.value)
                  setStickerPreviewPage(0)
                }}
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {productName(p, language)} · {p.product_id}
                  </option>
                ))}
              </Select>

              <Select
                label={t('Sheet size')}
                value={stickerForm.preset}
                onChange={(e) => applySheetPreset(e.target.value)}
              >
                {SHEET_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>{preset.label}</option>
                ))}
                <option value="custom">{t('Custom size')}</option>
              </Select>

              <Select
                label={t('Sticker width')}
                value={stickerForm.stickerWidthMm}
                onChange={(e) => applyStickerWidth(Number(e.target.value))}
              >
                {STICKER_WIDTH_PRESETS.map((preset) => (
                  <option key={preset.widthMm} value={preset.widthMm}>{preset.label}</option>
                ))}
              </Select>

              <Select
                label={t('Sticker size')}
                value={stickerForm.stickerHeightMm}
                onChange={(e) => updateStickerForm({ stickerHeightMm: Number(e.target.value) })}
              >
                {STICKER_HEIGHT_PRESETS.map((preset) => (
                  <option key={preset.heightMm} value={preset.heightMm}>{`${stickerForm.stickerWidthMm} × ${preset.heightMm} mm`}</option>
                ))}
              </Select>

              <Input
                label={t('Number of stickers')}
                type="number"
                min="1"
                max="2000"
                step="1"
                value={stickerForm.count}
                onChange={(e) => updateStickerForm({ count: Number(e.target.value) })}
                error={stickerCountValid ? '' : stickerError}
              />
            </div>

            {stickerForm.preset === 'custom' ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label={t('Sheet width (mm)')}
                  type="number"
                  min={stickerForm.stickerWidthMm}
                  step="0.1"
                  value={stickerForm.sheetWidthMm}
                  onChange={(e) => updateStickerForm({ preset: 'custom', sheetWidthMm: Number(e.target.value) })}
                />
                <Input
                  label={t('Sheet height (mm)')}
                  type="number"
                  min={stickerForm.stickerHeightMm}
                  step="0.1"
                  value={stickerForm.sheetHeightMm}
                  onChange={(e) => updateStickerForm({ preset: 'custom', sheetHeightMm: Number(e.target.value) })}
                />
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              {[
                [t('Stickers per sheet'), stickerLayout.perSheet],
                [t('Grid'), `${stickerLayout.columns} × ${stickerLayout.rows}`],
                [t('Sheets needed'), stickerLayout.sheets],
                [t('Last sheet'), stickerLayout.lastSheetCount],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg border border-pos-border bg-pos-surface-elevated px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-pos-text-muted">{label}</p>
                  <p className="num mt-0.5 text-[14px] font-semibold text-pos-text-main">{value}</p>
                </div>
              ))}
            </div>

            {stickerError ? <p className="field-error">{stickerError}</p> : null}

            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[12px] font-semibold text-pos-text-main">{t('Page preview')}</p>
                  <p className="text-[10.5px] text-pos-text-secondary">
                    {t(`Sheet ${previewPage + 1} of ${stickerLayout.sheets || 0}`)} · {stickerForm.sheetWidthMm} × {stickerForm.sheetHeightMm} mm
                  </p>
                </div>
                {stickerLayout.sheets > 1 ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      className="btn-icon h-7 w-7"
                      disabled={previewPage === 0}
                      onClick={() => setStickerPreviewPage((page) => Math.max(0, page - 1))}
                      aria-label={t('Previous sheet')}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      className="btn-icon h-7 w-7"
                      disabled={previewPage >= stickerLayout.sheets - 1}
                      onClick={() => setStickerPreviewPage((page) => Math.min(stickerLayout.sheets - 1, page + 1))}
                      aria-label={t('Next sheet')}
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : null}
              </div>

              <div className="flex max-h-[42vh] justify-center overflow-auto rounded-lg border border-pos-border bg-pos-surface-elevated p-3">
                {stickerLayout.fits ? (
                  <StickerSheetPreview
                    product={stickerProduct}
                    settings={settings}
                    sheet={stickerSheet}
                    stickerWidthMm={stickerForm.stickerWidthMm}
                    stickerHeightMm={stickerForm.stickerHeightMm}
                    count={stickerForm.count}
                    previewPage={previewPage}
                    maxWidthPx={560}
                  />
                ) : (
                  <EmptyState
                    icon={PackageSearch}
                    title={t('Sheet is too small')}
                    description={t(`Use a sheet at least ${stickerForm.stickerWidthMm} mm wide and ${stickerForm.stickerHeightMm} mm high.`)}
                    compact
                  />
                )}
              </div>

              <p className="mt-2 text-[10.5px] text-pos-text-secondary">
                {stickerLayout.unusedWidthMm > 0 || stickerLayout.unusedHeightMm > 0
                  ? t(`Unusable strip: ${stickerLayout.unusedWidthMm} mm right, ${stickerLayout.unusedHeightMm} mm bottom. Only full ${stickerForm.stickerWidthMm} mm labels are printed.`)
                  : t(`Full-grid sheet: no strip is wasted. ${stickerLayout.wastePct}% of the printed area is unused because the requested count is not a whole sheet.`)}
              </p>
            </div>
          </div>
        ) : null}
      </Modal>

      <PrintSheet active={Boolean(stickerProduct) && !stickerError && !lowStockPrintOpen}>
        {stickerProduct ? (
          <StickerSheet
            product={stickerProduct}
            settings={settings}
            sheet={stickerSheet}
            stickerWidthMm={stickerForm.stickerWidthMm}
            stickerHeightMm={stickerForm.stickerHeightMm}
            count={stickerForm.count}
          />
        ) : null}
      </PrintSheet>

      <Modal
        open={lowStockPrintOpen}
        onClose={() => setLowStockPrintOpen(false)}
        title={t('Low stock items')}
        subtitle={`${lowStockItems.length} ${t('products needing replenishment')}`}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setLowStockPrintOpen(false)}>{t('Close')}</Button>
            <Button
              variant="primary"
              icon={Printer}
              onClick={() => printDocument(lowStockPrintMode === 'receipt-58' ? 'receipt-58' : lowStockPrintMode, lowStockPrintMode === 'receipt' ? (settings.receiptWidth || '80') : undefined)}
            >
              {t('Print / Save PDF')}
            </Button>
          </>
        }
      >
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-pos-border bg-pos-surface-elevated p-0.5">
            {[
              { key: 'a4', label: 'A4' },
              { key: 'receipt', label: '80mm' },
              { key: 'receipt-58', label: '58mm' },
            ].map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setLowStockPrintMode(m.key)}
                className={cx('rounded-md px-3 py-1 text-[11.5px] font-semibold transition-colors', lowStockPrintMode === m.key ? 'bg-pos-surface text-pos-text-main shadow-sm' : 'text-pos-text-secondary')}
              >
                {t(m.label)}
              </button>
            ))}
          </div>
          <select className="select input-sm w-auto" value={lowStockPrintLang} onChange={(e) => setLowStockPrintLang(e.target.value)} aria-label={t('Language')}>
            <option value="en">{t('English')}</option>
            <option value="ta">{t('Tamil')}</option>
          </select>
          <p className="text-[10.5px] text-pos-text-muted">{t('Select sheet size and language before printing.')}</p>
        </div>
        <div className="max-h-96 overflow-y-auto rounded-lg border border-pos-border bg-pos-surface">
          <div className={cx('p-4 text-[12px] text-pos-text-main', lowStockPrintMode !== 'a4' && 'mx-auto max-w-[340px]')}>
            <div className="mb-3 border-b border-pos-border pb-2">
              <p className="text-[14px] font-bold">{settings.storeName || 'Store'}</p>
              <p className="text-[11px] text-pos-text-secondary">{lowStockPrintLang === 'ta' ? 'குறைந்த இருப்பு அறிக்கை' : 'Low Stock Report'}</p>
              <p className="text-[10.5px] text-pos-text-muted">{lowStockItems.length} {lowStockPrintLang === 'ta' ? 'பொருட்கள்' : 'item(s)'}</p>
            </div>
            <table className="w-full text-left text-[11px]">
              <thead>
                <tr className="border-b border-pos-border text-[10px] uppercase text-pos-text-muted">
                  <th className="py-1.5 pr-2">{lowStockPrintLang === 'ta' ? 'பொருள்' : 'Product'}</th>
                  <th className="py-1.5 pr-2 text-right">{lowStockPrintLang === 'ta' ? 'இருப்பு' : 'Stock'}</th>
                  <th className="py-1.5 text-right">{lowStockPrintLang === 'ta' ? 'குறைந்தபட்சம்' : 'Min'}</th>
                </tr>
              </thead>
              <tbody>
                {lowStockItems.map((p) => (
                  <tr key={p.id} className="border-b border-pos-border/60">
                    <td className="py-1.5 pr-2">
                      <p className="font-medium">{lowStockPrintLang === 'ta' ? (p.name_ta || p.name) : p.name}</p>
                      <p className="text-[9.5px] text-pos-text-muted">{p.product_id || '—'}{p.category ? ` · ${p.category}` : ''}</p>
                    </td>
                    <td className="py-1.5 pr-2 text-right font-semibold text-pos-danger">{fmtQty(p.stock)}</td>
                    <td className="py-1.5 text-right">{p.min_stock ?? settings.lowStockThreshold ?? 5}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Modal>

      <PrintSheet active={lowStockPrintOpen}>
        <div className={cx('bg-white p-4 text-black', lowStockPrintMode !== 'a4' ? 'mx-auto max-w-[80mm] p-2 text-[10px]' : 'text-[12px]')}>
          <div className="mb-3 border-b border-gray-300 pb-2">
            <h1 className={cx('font-bold', lowStockPrintMode !== 'a4' ? 'text-[13px]' : 'text-[16px]')}>{settings.storeName || 'Store'}</h1>
            <p className="text-[10px] text-gray-600">{lowStockPrintLang === 'ta' ? 'குறைந்த இருப்பு அறிக்கை' : 'Low Stock Report'}</p>
            <p className="text-[10px] text-gray-500">{lowStockItems.length} {lowStockPrintLang === 'ta' ? 'பொருட்கள்' : 'item(s)'}</p>
          </div>
          <table className="w-full border-collapse text-left text-[10px]">
            <thead>
              <tr className="border-b border-gray-400">
                <th className="py-1 pr-1">{lowStockPrintLang === 'ta' ? 'பொருள்' : 'Product'}</th>
                <th className="py-1 pr-1 text-right">{lowStockPrintLang === 'ta' ? 'இருப்பு' : 'Stock'}</th>
                <th className="py-1 text-right">{lowStockPrintLang === 'ta' ? 'குறைந்தபட்சம்' : 'Min'}</th>
              </tr>
            </thead>
            <tbody>
              {lowStockItems.map((p) => (
                <tr key={p.id} className="border-b border-gray-200">
                  <td className="py-1 pr-1">
                    <div className="font-medium">{lowStockPrintLang === 'ta' ? (p.name_ta || p.name) : p.name}</div>
                    <div className="text-[9px] text-gray-500">{p.product_id || ''}</div>
                  </td>
                  <td className="py-1 pr-1 text-right font-semibold">{fmtQty(p.stock)}</td>
                  <td className="py-1 text-right">{p.min_stock ?? settings.lowStockThreshold ?? 5}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PrintSheet>

      <ProductFormModal
        open={Boolean(editing)}
        product={editing}
        onClose={() => setEditing(null)}
      />
    </div>
  )
}
