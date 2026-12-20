import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  CalendarRange,
  Download,
  Eye,
  MessageCircle,
  Printer,
  ReceiptText,
  RotateCcw,
  SearchX,
  Wallet,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore.js'
import { filterSales, summarize } from '../services/reportService.js'
import { returnableItems } from '../services/billingService.js'
import { exportSales } from '../services/excelService.js'
import { fmtINR, fmtQty } from '../utils/currency.js'
import { formatDateTime, dateKey, addDays } from '../utils/date.js'
import { paymentLabel, saleStatusMeta } from '../utils/invoice.js'
import { printDocument } from '../utils/print.js'
import { downloadPdf, generatePdf, printPdf } from '../utils/pdf.js'
import PageHeader from '../components/common/PageHeader.jsx'
import Button from '../components/common/Button.jsx'
import Badge from '../components/common/Badge.jsx'
import SearchInput, { usePagination } from '../components/common/SearchInput.jsx'
import DataTable from '../components/tables/DataTable.jsx'
import Pagination from '../components/common/Pagination.jsx'
import EmptyState from '../components/common/EmptyState.jsx'
import Modal from '../components/common/Modal.jsx'
import PrintSheet from '../components/common/PrintSheet.jsx'
import PdfSheet from '../components/common/PdfSheet.jsx'
import InvoiceDocument from '../components/common/InvoiceDocument.jsx'
import PdfIncludeOptions from '../components/common/PdfIncludeOptions.jsx'
import StatCard from '../components/common/StatCard.jsx'
import { useToast } from '../context/ToastContext.jsx'
import { cx } from '../utils/cx.js'
import { saleShareMessage } from '../utils/whatsapp.js'
import { useWhatsAppShare } from '../hooks/useWhatsAppShare.js'
import ShareOptionsModal from '../components/common/ShareOptions.jsx'
import { t } from '../utils/language.js'

const QUICK_RANGES = [
  { label: 'Today', days: 0 },
  { label: '7 days', days: 6 },
  { label: '30 days', days: 29 },
  { label: '90 days', days: 89 },
]

export default function SalesHistory() {
  const navigate = useNavigate()
  const toast = useToast()
  const shareWhatsApp = useWhatsAppShare()
  const invoicePrintRef = useRef(null)
  const pdfSheetRef = useRef(null)
  const [pdfBusy, setPdfBusy] = useState('')
  const [params, setParams] = useSearchParams()
  const sales = useAppStore((s) => s.sales)
  const customers = useAppStore((s) => s.customers)
  const settings = useAppStore((s) => s.settings)
  const returns = useAppStore((s) => s.returns)

  const [from, setFrom] = useState(() => dateKey(addDays(new Date(), -29)))
  const [to, setTo] = useState(() => dateKey(new Date()))
  const [payment, setPayment] = useState('all')
  const [status, setStatus] = useState('all')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(null)
  const [printMode, setPrintMode] = useState('a4')
  const [pdfInclude, setPdfInclude] = useState({
    customer: true,
    items: true,
    payment: true,
    footer: true,
    prices: true
  })
  const [shareModalOpen, setShareModalOpen] = useState(false)
  const [shareModalData, setShareModalData] = useState(null)

  const custById = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers])

  const filtered = useMemo(
    () =>
      filterSales(sales, {
        from,
        to,
        payment,
        status,
        search,
        customerNameOf: (id) => custById.get(id)?.name || '',
      }),
    [sales, from, to, payment, status, search, custById],
  )
  const sorted = useMemo(
    () => filtered.slice().sort((a, b) => new Date(b.date) - new Date(a.date)),
    [filtered],
  )
  const summary = useMemo(() => summarize(filtered), [filtered])
  const page = usePagination(sorted, 12)

  const buildPdf = async () => {
    if (!selected || !pdfSheetRef.current) return null
    return generatePdf({
      element: pdfSheetRef.current,
      filename: `${selected.invoice_no}.pdf`,
      mode: printMode,
    })
  }

  const handleDownloadPdf = async () => {
    setPdfBusy('download')
    try {
      const pdf = await buildPdf()
      if (!pdf) return
      downloadPdf(pdf.blob, pdf.filename)
      toast.success(t('PDF downloaded'), t('The bill was saved as a PDF file.', settings.language))
    } catch (error) {
      toast.error(t('Could not generate PDF'), error?.message)
    } finally {
      setPdfBusy('')
    }
  }

  const handlePrintPdf = async () => {
    setPdfBusy('print')
    try {
      const pdf = await buildPdf()
      if (!pdf) return
      await printPdf(pdf.blob)
    } catch (error) {
      toast.error(t('Could not print PDF'), error?.message)
    } finally {
      setPdfBusy('')
    }
  }

  // Deep link from the dashboard: open the invoice named in ?invoice=
  useEffect(() => {
    const inv = params.get('invoice')
    if (!inv) return
    const sale = sales.find((s) => s.invoice_no === inv)
    if (sale) {
      setSelected(sale)
      setParams({}, { replace: true })
    }
  }, [params, sales, setParams])

  const applyQuick = (days) => {
    setFrom(dateKey(addDays(new Date(), -days)))
    setTo(dateKey(new Date()))
  }

  const openSale = (s) => {
    setSelected(s)
    setPrintMode('a4')
  }

  const onExport = () => {
    exportSales(sorted, customers)
    toast.success('Sales exported', `${sorted.length} bills written to Excel.`)
  }

  const selectedCustomer = selected ? custById.get(selected.customer_id) : null
  const canReturn = selected ? returnableItems(selected, returns).some((i) => i.remaining > 0) : false

  const columns = [
    {
      key: 'invoice_no',
      header: 'Invoice',
      cell: (s) => (
        <div>
          <p className="font-mono text-[12px] font-semibold text-pos-text-main">{s.invoice_no}</p>
          <p className="text-[10.5px] text-pos-text-muted">{formatDateTime(s.date)}</p>
        </div>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      cell: (s) => {
        const c = custById.get(s.customer_id)
        return (
          <div>
            <p className="text-[12px] font-medium text-pos-text-main">{c?.name || s.customer_name || t('Customer not recorded')}</p>
            {(c?.phone || !s.customer_name) && (
              <p className="text-[10.5px] text-pos-text-muted">{c?.phone || t('No customer details')}</p>
            )}
          </div>
        )
      },
    },
    {
      key: 'items',
      header: 'Items',
      align: 'center',
      cell: (s) => (
        <div className="text-center">
          <p className="num text-[12px] font-semibold text-pos-text-main">{s.items.length}</p>
          <p className="text-[10px] text-pos-text-muted">{fmtQty(s.items.reduce((n, i) => n + i.qty, 0))}{' '}{t("units")}</p>
        </div>
      ),
    },
    {
      key: 'payment',
      header: 'Payment',
      cell: (s) => (
        <div>
          <p className="text-[12px] text-pos-text-secondary">{t(paymentLabel(s.payment?.method))}</p>
          {s.payment?.method === 'split' ? (
            <p className="text-[10px] text-pos-text-muted">{s.payment.splits.map((x) => t(x.method)).join(' + ')}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'discount',
      header: 'Discount',
      align: 'right',
      cell: (s) => <span className="num text-[12px] text-pos-text-secondary">{fmtINR((s.item_discount || 0) + (s.bill_discount || 0))}</span>,
    },
    {
      key: 'total',
      header: 'Total',
      align: 'right',
      cell: (s) => <span className="num text-[12.5px] font-semibold text-pos-text-main">{fmtINR(s.total)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (s) => {
        const meta = saleStatusMeta(s.status)
        return <Badge tone={meta.tone}>{t(meta.label)}</Badge>
      },
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (s) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="btn-icon h-7 w-7" title={t("View invoice")} onClick={() => openSale(s)}>
            <Eye className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            className="btn-icon h-7 w-7"
            title={t("Print invoice")}
            onClick={() => {
              openSale(s)
              setTimeout(() => printDocument('a4', settings.receiptWidth), 220)
            }}
          >
            <Printer className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            className="btn-icon h-7 w-7"
            title={t("Return items")}
            onClick={() => navigate(`/returns?sale=${s.id}`)}
            disabled={!returnableItems(s, returns).some((i) => i.remaining > 0)}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title={t("Sales history")}
        description={t("Every bill recorded on this counter, with discounts, payment mode and return status.")}
        actions={
          <>
            <Button variant="secondary" size="sm" icon={Download} onClick={onExport}>{t("Export")}</Button>
            <Button variant="primary" size="sm" icon={ReceiptText} onClick={() => navigate('/billing')}>{t("New bill")}</Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label={t("Bills in range")} value={fmtQty(summary.bills)} icon={ReceiptText} hint={`${fmtQty(sorted.reduce((n, s) => n + s.items.length, 0))} lines`} />
        <StatCard label={t("Revenue")} value={fmtINR(summary.revenue)} icon={Wallet} accent="brand" hint={t("Total amount collected")} />
        <StatCard label={t("Average bill")} value={fmtINR(summary.avgBill)} icon={CalendarRange} accent="blue" hint={`${summary.margin}% gross margin`} />
        <StatCard label={t("Discounts given")} value={fmtINR(summary.discount)} icon={Download} accent="gold" hint={t("Item + bill discounts")} />
      </div>

      <div className="card overflow-hidden">
        <div className="space-y-2 border-b border-pos-border px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput value={search} onChange={setSearch} placeholder={t("Search invoice number or customer…")} className="min-w-[220px] flex-1" />
            <div className="flex items-center gap-1.5">
              <label className="text-[11px] font-medium text-pos-text-secondary" htmlFor="from-date">{t("From")}</label>
              <input id="from-date" type="date" className="input input-sm w-auto" value={from} onChange={(e) => setFrom(e.target.value)} />
              <label className="text-[11px] font-medium text-pos-text-secondary" htmlFor="to-date">{t("To")}</label>
              <input id="to-date" type="date" className="input input-sm w-auto" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            <select className="select input-sm w-auto" value={payment} onChange={(e) => setPayment(e.target.value)} aria-label={t("Payment filter")}>
              <option value="all">{t("All payments")}</option>
              <option value="cash">{t("Cash")}</option>
              <option value="upi">{t("UPI")}</option>
              <option value="card">{t("Card")}</option>
            </select>
            <select className="select input-sm w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t("Status filter")}>
              <option value="all">{t("All statuses")}</option>
              <option value="completed">{t("Completed")}</option>
              <option value="partially_returned">{t("Partly returned")}</option>
              <option value="returned">{t("Returned")}</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-pos-text-muted">{t("Quick range")}</span>
            {QUICK_RANGES.map((r) => (
              <button
                key={r.label}
                type="button"
                onClick={() => applyQuick(r.days)}
                className={cx(
                  'rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                  from === dateKey(addDays(new Date(), -r.days)) && to === dateKey(new Date())
                    ? 'border-pos-primary bg-pos-primary text-white'
                    : 'border-pos-border text-pos-text-secondary hover:bg-pos-surface-elevated',
                )}
              >
                {t(r.label)}
              </button>
            ))}
            <span className="ml-auto text-[11px] text-pos-text-muted">
              {summary.bills}{' '}{t(summary.bills === 1 ? 'bill' : 'bills')} · {fmtINR(summary.revenue)}
            </span>
          </div>
        </div>

        <DataTable
          columns={columns}
          rows={page.pageRows}
          onRowClick={openSale}
          empty={
            <EmptyState
              icon={SearchX}
              title={t("No bills in this range")}
              description={t("Adjust the dates or filters. New sales appear here automatically.")}
              action={<Button variant="primary" size="sm" onClick={() => navigate('/billing')}>{t("Start a bill")}</Button>}
            />
          }
        />
        <Pagination page={page.page} totalPages={page.totalPages} onChange={page.setPage} total={page.total} pageSize={12} label={t("bills")} />
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? selected.invoice_no : 'Invoice'}
        description={selected ? `${formatDateTime(selected.date)} · ${selected.cashier}` : ''}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelected(null)}>{t("Close")}</Button>
            {canReturn ? (
              <Button
                variant="secondary"
                icon={RotateCcw}
                onClick={() => {
                  const id = selected.id
                  setSelected(null)
                  navigate(`/returns?sale=${id}`)
                }}
              >{t("Return items")}</Button>
            ) : null}
            <Button variant="secondary" icon={Download} loading={pdfBusy === 'download'} onClick={handleDownloadPdf}>{t('Download PDF')}</Button>
            <Button variant="primary" icon={Printer} loading={pdfBusy === 'print'} onClick={handlePrintPdf}>{t('Print PDF')}</Button>
            <Button
              variant="secondary"
              icon={MessageCircle}
              onClick={() => {
                const message = saleShareMessage(selected, selectedCustomer, settings.storeName)
                setShareModalData({
                  defaultMessage: message,
                  defaultFilename: `${selected.invoice_no}.pdf`,
                  elementRef: pdfSheetRef.current,
                  pdfIncludeOptions: pdfInclude,
                })
                setShareModalOpen(true)
              }}
            >{t("Share via WhatsApp")}</Button>
          </>
        }
      >
        {selected ? (
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border border-pos-border bg-pos-surface-elevated p-0.5">
                {[
                  { key: 'a4', label: 'A4 invoice' },
                  { key: 'receipt', label: '80mm receipt' },
                  { key: 'receipt-58', label: '58mm receipt' },
                ].map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setPrintMode(m.key)}
                    className={cx(
                      'rounded-md px-3 py-1 text-[11.5px] font-semibold transition-colors',
                      printMode === m.key ? 'bg-pos-surface text-pos-text-main shadow-sm' : 'text-pos-text-secondary',
                    )}
                  >
                    {t(m.label)}
                  </button>
                ))}
              </div>
              <Badge tone={saleStatusMeta(selected.status).tone}>{t(saleStatusMeta(selected.status).label)}</Badge>
            </div>
            <PdfIncludeOptions options={pdfInclude} onChange={setPdfInclude} showPrices />
            <div
              ref={invoicePrintRef}
              className={cx('mx-auto overflow-x-auto rounded-lg bg-pos-surface', printMode === 'receipt' && 'max-w-[340px]')}
            >
              <InvoiceDocument sale={selected} settings={settings} customer={selectedCustomer} mode={printMode} options={pdfInclude} />
            </div>
          </div>
        ) : null}
      </Modal>

      {selected ? (
        <PrintSheet>
          <InvoiceDocument sale={selected} settings={settings} customer={selectedCustomer} mode={printMode} options={pdfInclude} />
        </PrintSheet>
      ) : null}

      {selected ? (
        <PdfSheet active={Boolean(selected)} mode={printMode}>
          <div ref={pdfSheetRef} className="bg-white">
            <InvoiceDocument sale={selected} settings={settings} customer={selectedCustomer} mode={printMode} options={pdfInclude} />
          </div>
        </PdfSheet>
      ) : null}

      {/* Share Options Modal */}
      <ShareOptionsModal
        isOpen={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        onShare={({ format, content }) => {
          shareWhatsApp({ format, content, element: shareModalData?.elementRef, filename: shareModalData?.defaultFilename, pdfOptions: shareModalData?.pdfIncludeOptions })
        }}
        defaultMessage={shareModalData?.defaultMessage}
        defaultFilename={shareModalData?.defaultFilename}
        elementRef={shareModalData?.elementRef}
        pdfIncludeOptions={shareModalData?.pdfIncludeOptions}
        title={t("Share invoice via WhatsApp")}
      />
    </div>
  )
}
