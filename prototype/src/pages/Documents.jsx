import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeftRight,
  CheckCircle2,
  FileText,
  PackageSearch,
  Plus,
  Printer,
  Trash2,
  Truck,
  X,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore.js'
import { DOC_TYPE_OPTIONS, documentType } from '../config/docTypes.js'
import { inCompany } from '../services/expenseService.js'
import { computeBillTotals } from '../utils/gst.js'
import { fmtINR, parseMoneyToPaise, rupeesInput } from '../utils/currency.js'
import { dateKey, formatDate } from '../utils/date.js'
import PageHeader from '../components/common/PageHeader.jsx'
import Button from '../components/common/Button.jsx'
import Badge from '../components/common/Badge.jsx'
import StatCard from '../components/common/StatCard.jsx'
import SearchInput, { usePagination } from '../components/common/SearchInput.jsx'
import DataTable from '../components/tables/DataTable.jsx'
import Pagination from '../components/common/Pagination.jsx'
import EmptyState from '../components/common/EmptyState.jsx'
import Modal from '../components/common/Modal.jsx'
import ConfirmDialog from '../components/common/ConfirmDialog.jsx'
import PrintSheet from '../components/common/PrintSheet.jsx'
import { Input, Select, Textarea } from '../components/common/Field.jsx'
import { useToast } from '../context/ToastContext.jsx'

const STATUS = {
  open: { label: 'Open', tone: 'gold' },
  accepted: { label: 'Accepted', tone: 'green' },
  closed: { label: 'Closed', tone: 'neutral' },
}

function blankLine(product, saleSide) {
  return {
    key: `${product.id}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    productId: product.id,
    name: product.name,
    unit: product.unit,
    qty: '1',
    price: rupeesInput(saleSide ? product.selling_price : product.purchase_price),
    gstRate: product.gst_percentage,
  }
}

export default function Documents({ type = 'estimate' }) {
  const navigate = useNavigate()
  const toast = useToast()
  const config = documentType(type)

  const documents = useAppStore((s) => s.documents)
  const products = useAppStore((s) => s.products)
  const customers = useAppStore((s) => s.customers)
  const suppliers = useAppStore((s) => s.suppliers)
  const companies = useAppStore((s) => s.companies)
  const activeCompanyId = useAppStore((s) => s.activeCompanyId)
  const createDocument = useAppStore((s) => s.createDocument)
  const updateDocumentStatus = useAppStore((s) => s.updateDocumentStatus)
  const deleteDocument = useAppStore((s) => s.deleteDocument)

  const activeCompany = companies.find((company) => company.id === activeCompanyId) || companies[0]
  const saleSide = config.party === 'customer'
  const parties = saleSide ? customers : suppliers

  const [query, setQuery] = useState('')
  const [modal, setModal] = useState(false)
  const [partyId, setPartyId] = useState('')
  const [date, setDate] = useState(dateKey(new Date()))
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState([])
  const [pickId, setPickId] = useState('')
  const [error, setError] = useState('')
  const [detail, setDetail] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [printing, setPrinting] = useState(null)

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return documents
      .filter((doc) => doc.type === type && inCompany(doc, activeCompanyId))
      .filter((doc) => !q || `${doc.doc_no} ${doc.party_name} ${doc.notes || ''}`.toLowerCase().includes(q))
      .sort((a, b) => new Date(b.date) - new Date(a.date))
  }, [documents, type, activeCompanyId, query])

  const page = usePagination(rows, 10)
  const openValue = rows.filter((doc) => doc.status === 'open').reduce((sum, doc) => sum + (Number(doc.total) || 0), 0)
  const totalValue = rows.reduce((sum, doc) => sum + (Number(doc.total) || 0), 0)

  const lineTotals = useMemo(
    () =>
      computeBillTotals(
        lines.map((line) => ({
          price: parseMoneyToPaise(line.price),
          qty: Number(line.qty) || 0,
          gstRate: line.gstRate,
          discountPct: 0,
        })),
        { inclusive: false },
      ),
    [lines],
  )

  const openCreate = () => {
    setPartyId(parties[0]?.id || '')
    setDate(dateKey(new Date()))
    setNotes('')
    setLines([])
    setPickId('')
    setError('')
    setModal(true)
  }

  const addProduct = (productId) => {
    const product = products.find((p) => p.id === productId)
    if (!product) return
    setLines((current) => [...current, blankLine(product, saleSide)])
  }

  const updateLine = (key, patch) =>
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)))
  const removeLine = (key) => setLines((current) => current.filter((line) => line.key !== key))

  const submit = () => {
    if (!partyId) {
      setError(`Choose a ${config.party}.`)
      return
    }
    if (!lines.length) {
      setError('Add at least one item.')
      return
    }
    if (lines.some((line) => !(Number(line.qty) > 0))) {
      setError('Every line needs a quantity above zero.')
      return
    }
    const result = createDocument({
      type,
      partyId,
      date: new Date(`${date}T12:00:00`),
      notes,
      items: lines.map((line) => ({
        productId: line.productId,
        name: line.name,
        qty: Number(line.qty) || 0,
        price: parseMoneyToPaise(line.price),
        gstRate: line.gstRate,
      })),
    })
    if (!result.ok) {
      setError(result.error)
      return
    }
    toast.success(`${config.short} saved`, `${result.document.doc_no} · ${fmtINR(result.document.total)}`)
    setModal(false)
  }

  const confirmDelete = () => {
    if (!deleting) return
    deleteDocument(deleting.id)
    toast.success('Document deleted', `${deleting.doc_no} removed from the register.`)
    setDeleting(null)
  }

  const print = (doc) => {
    setDetail(null)
    setPrinting(doc)
  }

  useEffect(() => {
    if (!printing) return undefined
    const timer = setTimeout(() => {
      try {
        window.print()
      } catch {
        /* jsdom / unsupported */
      }
      setPrinting(null)
    }, 60)
    return () => clearTimeout(timer)
  }, [printing])

  return (
    <div>
      <PageHeader
        title={config.label}
        description={`${config.description} Documents here never move stock or post to the ledgers.`}
        actions={
          <>
            <Select
              className="!w-auto !py-1.5 text-[12.5px]"
              value={type}
              onChange={(e) => navigate(`/documents/${e.target.value}`)}
              aria-label="Switch document type"
            >
              {DOC_TYPE_OPTIONS.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </Select>
            <Button variant="primary" size="sm" icon={Plus} onClick={openCreate}>
              New {config.short}
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Documents" value={String(rows.length)} hint={`${config.short} register`} icon={FileText} accent="brand" />
        <StatCard label="Open value" value={fmtINR(openValue)} hint={`${rows.filter((doc) => doc.status === 'open').length} awaiting action`} icon={ArrowLeftRight} accent="gold" />
        <StatCard label="Total value" value={fmtINR(totalValue)} hint="All documents of this type" icon={PackageSearch} accent="blue" />
        <StatCard
          label={saleSide ? 'Customers' : 'Suppliers'}
          value={String(parties.length)}
          hint="Available parties"
          icon={saleSide ? Truck : PackageSearch}
          accent="rose"
        />
      </div>

      <div className="mt-5 card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5">
          <p className="text-[12.5px] font-semibold text-slate-700">{config.short} register</p>
          <div className="ml-auto">
            <SearchInput value={query} onChange={setQuery} placeholder={`Search ${config.short.toLowerCase()}…`} className="w-full sm:w-64" />
          </div>
        </div>
        <DataTable
          columns={[
            {
              key: 'doc_no',
              header: 'Number',
              cell: (doc) => (
                <div>
                  <p className="font-mono text-[12px] font-semibold text-slate-900">{doc.doc_no}</p>
                  <p className="text-[10.5px] text-slate-400">{formatDate(doc.date)}</p>
                </div>
              ),
            },
            { key: 'party', header: config.party === 'customer' ? 'Customer' : 'Supplier', cell: (doc) => <span className="text-[12.5px] text-slate-700">{doc.party_name}</span> },
            {
              key: 'items',
              header: 'Items',
              cell: (doc) => (
                <span className="text-[12px] text-slate-500">
                  {(doc.items || []).length} line{(doc.items || []).length === 1 ? '' : 's'} ·{' '}
                  {(doc.items || []).reduce((n, item) => n + (Number(item.qty) || 0), 0)} qty
                </span>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              cell: (doc) => <Badge tone={STATUS[doc.status]?.tone || 'neutral'}>{STATUS[doc.status]?.label || doc.status}</Badge>,
            },
            { key: 'total', header: 'Total', align: 'right', cell: (doc) => <span className="num text-[12.5px] font-semibold text-slate-900">{fmtINR(doc.total)}</span> },
            {
              key: 'actions',
              header: '',
              align: 'right',
              cell: (doc) => (
                <div className="flex justify-end gap-1">
                  <button type="button" onClick={() => setDetail(doc)} className="btn-icon h-7 w-7" aria-label={`Open ${doc.doc_no}`}>
                    <FileText className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => print(doc)} className="btn-icon h-7 w-7" aria-label={`Print ${doc.doc_no}`}>
                    <Printer className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleting(doc)}
                    className="btn-icon h-7 w-7 hover:!bg-rose-50 hover:!text-rose-600"
                    aria-label={`Delete ${doc.doc_no}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ),
            },
          ]}
          rows={page.pageRows}
          empty={
            <EmptyState
              icon={FileText}
              title={`No ${config.short.toLowerCase()} yet`}
              description={config.description}
              actionLabel={`New ${config.short}`}
              onAction={openCreate}
              compact
            />
          }
        />
        <Pagination
          page={page.page}
          totalPages={page.totalPages}
          onChange={page.setPage}
          total={page.total}
          pageSize={10}
          label="documents"
        />
      </div>

      <Modal
        open={modal}
        onClose={() => setModal(false)}
        title={`New ${config.short}`}
        description={config.description}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setModal(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={submit}>
              Save {config.short}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Select label={config.party === 'customer' ? 'Customer' : 'Supplier'} required value={partyId} onChange={(e) => setPartyId(e.target.value)}>
              <option value="">Choose…</option>
              {parties.map((party) => (
                <option key={party.id} value={party.id}>
                  {party.name}
                </option>
              ))}
            </Select>
            <Input label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <Select
              label="Add item"
              value={pickId}
              onChange={(e) => {
                addProduct(e.target.value)
                setPickId('')
              }}
            >
              <option value="">Pick a product…</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="table-shell">
              <thead>
                <tr>
                  <th>Item</th>
                  <th className="w-20 text-right">Qty</th>
                  <th className="w-28 text-right">Rate (₹)</th>
                  <th className="w-28 text-right">Amount</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody>
                {lines.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="!border-0 px-3 py-6 text-center text-[12px] text-slate-400">
                      Pick a product to add the first line.
                    </td>
                  </tr>
                ) : (
                  lines.map((line) => (
                    <tr key={line.key}>
                      <td className="text-[12.5px] text-slate-700">{line.name}</td>
                      <td>
                        <input
                          className="input !py-1.5 text-right text-[12px]"
                          inputMode="decimal"
                          value={line.qty}
                          aria-label={`Quantity for ${line.name}`}
                          onChange={(e) => updateLine(line.key, { qty: e.target.value })}
                        />
                      </td>
                      <td>
                        <input
                          className="input !py-1.5 text-right text-[12px]"
                          inputMode="decimal"
                          value={line.price}
                          aria-label={`Rate for ${line.name}`}
                          onChange={(e) => updateLine(line.key, { price: e.target.value })}
                        />
                      </td>
                      <td className="num text-right text-[12px] font-semibold">
                        {fmtINR(Math.round(parseMoneyToPaise(line.price) * (Number(line.qty) || 0)))}
                      </td>
                      <td className="text-right">
                        <button
                          type="button"
                          onClick={() => removeLine(line.key)}
                          className="btn-icon h-7 w-7"
                          aria-label={`Remove ${line.name}`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3} className="text-right text-[12px] font-semibold text-slate-600">
                    Subtotal / GST / Total
                  </td>
                  <td className="num text-right text-[11.5px] text-slate-600">
                    {fmtINR(lineTotals.subtotal)} / {fmtINR(lineTotals.tax)} /{' '}
                    <span className="text-[12.5px] font-semibold text-slate-900">{fmtINR(lineTotals.total)}</span>
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>

          <Textarea
            label="Notes / terms"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Validity, delivery terms, reference…"
          />

          {error ? (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700">{error}</p>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `${config.short} ${detail.doc_no}` : ''}
        description={detail ? `${detail.party_name} · ${formatDate(detail.date)}` : ''}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDetail(null)}>
              Close
            </Button>
            {detail && detail.status !== 'accepted' ? (
              <Button
                variant="secondary"
                icon={CheckCircle2}
                onClick={() => {
                  updateDocumentStatus(detail.id, 'accepted')
                  setDetail({ ...detail, status: 'accepted' })
                  toast.success('Document accepted', `${detail.doc_no} marked as accepted.`)
                }}
              >
                Mark accepted
              </Button>
            ) : null}
            <Button variant="primary" icon={Printer} onClick={() => print(detail)}>
              Print
            </Button>
          </>
        }
      >
        {detail ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Badge tone={STATUS[detail.status]?.tone || 'neutral'}>{STATUS[detail.status]?.label || detail.status}</Badge>
              <Badge tone="neutral">{detail.items.length} items</Badge>
            </div>
            <div className="overflow-hidden rounded-lg border border-line">
              <table className="table-shell">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th className="text-right">Qty</th>
                    <th className="text-right">Rate</th>
                    <th className="text-right">Tax</th>
                    <th className="text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.items.map((item, index) => (
                    <tr key={`${item.name}-${index}`}>
                      <td className="text-[12.5px] text-slate-700">{item.name}</td>
                      <td className="num text-right text-[12px]">{item.qty}</td>
                      <td className="num text-right text-[12px]">{fmtINR(item.price)}</td>
                      <td className="num text-right text-[12px]">{fmtINR(item.tax)}</td>
                      <td className="num text-right text-[12.5px] font-semibold">{fmtINR(item.line_total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="ml-auto w-64 space-y-1 text-[12.5px]">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="num">{fmtINR(detail.subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>GST</span>
                <span className="num">{fmtINR(detail.tax)}</span>
              </div>
              <div className="flex justify-between border-t border-line pt-1 text-[14px] font-semibold text-slate-900">
                <span>Total</span>
                <span className="num">{fmtINR(detail.total)}</span>
              </div>
            </div>
            {detail.notes ? <p className="text-[12px] text-slate-500">{detail.notes}</p> : null}
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        title={`Delete ${deleting?.doc_no || 'this document'}?`}
        description="The document will be removed from the register. Stock and ledgers were never affected."
        confirmLabel="Delete document"
      />

      <PrintSheet active={Boolean(printing)}>
        {printing ? (
          <div className="sheet mx-auto max-w-[186mm] bg-white p-8 text-slate-900">
            <div className="flex items-start justify-between border-b border-slate-300 pb-4">
              <div>
                <p className="text-[18px] font-semibold">{activeCompany?.name || 'Business'}</p>
                <p className="text-[11.5px] text-slate-600">{activeCompany?.address}</p>
                <p className="text-[11.5px] text-slate-600">{activeCompany?.phone}</p>
              </div>
              <div className="text-right">
                <p className="text-[14px] font-semibold uppercase tracking-wide">{config.label}</p>
                <p className="font-mono text-[11.5px]">{printing.doc_no}</p>
                <p className="text-[11.5px]">{formatDate(printing.date)}</p>
              </div>
            </div>
            <p className="mt-3 text-[12px]">
              <span className="font-semibold">{config.party === 'customer' ? 'Customer' : 'Supplier'}:</span>{' '}
              {printing.party_name}
            </p>
            <table className="mt-3 w-full text-[11.5px]">
              <thead>
                <tr className="border-b border-slate-300 text-left">
                  <th className="py-1.5">Item</th>
                  <th className="py-1.5 text-right">Qty</th>
                  <th className="py-1.5 text-right">Rate</th>
                  <th className="py-1.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {printing.items.map((item, index) => (
                  <tr key={`${item.name}-${index}`} className="border-b border-slate-100">
                    <td className="py-1.5">{item.name}</td>
                    <td className="py-1.5 text-right">{item.qty}</td>
                    <td className="py-1.5 text-right">{fmtINR(item.price)}</td>
                    <td className="py-1.5 text-right">{fmtINR(item.line_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-3 ml-auto w-64 space-y-1 text-[11.5px]">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{fmtINR(printing.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>GST</span>
                <span>{fmtINR(printing.tax)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-300 pt-1 text-[13px] font-semibold">
                <span>Total</span>
                <span>{fmtINR(printing.total)}</span>
              </div>
            </div>
            {printing.notes ? <p className="mt-4 text-[10.5px] text-slate-500">{printing.notes}</p> : null}
          </div>
        ) : null}
      </PrintSheet>
    </div>
  )
}
