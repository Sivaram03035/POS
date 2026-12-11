import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Download,
  Eye,
  IndianRupee,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  ReceiptText,
  SearchX,
  Trash2,
  UserRound,
  Users,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore.js'
import { exportCustomers } from '../services/excelService.js'
import { fmtINR, fmtQty } from '../utils/currency.js'
import { formatDate, formatDateTime } from '../utils/date.js'
import { paymentLabel, saleStatusMeta } from '../utils/invoice.js'
import { validateCustomerForm } from '../utils/validation.js'
import PageHeader from '../components/common/PageHeader.jsx'
import Button from '../components/common/Button.jsx'
import Badge from '../components/common/Badge.jsx'
import SearchInput, { usePagination } from '../components/common/SearchInput.jsx'
import DataTable from '../components/tables/DataTable.jsx'
import Pagination from '../components/common/Pagination.jsx'
import EmptyState from '../components/common/EmptyState.jsx'
import Modal from '../components/common/Modal.jsx'
import ConfirmDialog from '../components/common/ConfirmDialog.jsx'
import StatCard from '../components/common/StatCard.jsx'
import { Input, Textarea } from '../components/common/Field.jsx'
import { useToast } from '../context/ToastContext.jsx'
import { cx } from '../utils/cx.js'

const blank = { name: '', phone: '', email: '', gstin: '', address: '' }

export default function Customers() {
  const navigate = useNavigate()
  const toast = useToast()
  const customers = useAppStore((s) => s.customers)
  const sales = useAppStore((s) => s.sales)
  const addCustomer = useAppStore((s) => s.addCustomer)
  const updateCustomer = useAppStore((s) => s.updateCustomer)
  const deleteCustomer = useAppStore((s) => s.deleteCustomer)

  const [query, setQuery] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(blank)
  const [errors, setErrors] = useState({})
  const [detail, setDetail] = useState(null)
  const [deleting, setDeleting] = useState(null)

  const stats = useMemo(() => {
    const map = new Map()
    sales.forEach((s) => {
      if (!s.customer_id) return
      const row = map.get(s.customer_id) || { bills: 0, spend: 0, last: null, units: 0 }
      row.bills += 1
      row.spend += s.total
      row.units += s.items.reduce((n, i) => n + i.qty, 0)
      if (!row.last || new Date(s.date) > new Date(row.last)) row.last = s.date
      map.set(s.customer_id, row)
    })
    return map
  }, [sales])

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return customers
      .filter((c) => !q || `${c.name} ${c.phone} ${c.code} ${c.gstin} ${c.email}`.toLowerCase().includes(q))
      .map((c) => {
        const st = stats.get(c.id)
        return { ...c, bills: st?.bills || 0, spend: st?.spend || 0, units: st?.units || 0, last: st?.last || null }
      })
      .sort((a, b) => b.spend - a.spend || a.name.localeCompare(b.name))
  }, [customers, stats, query])

  const page = usePagination(rows, 12)
  const totalSpend = customers.reduce((n, c) => n + (stats.get(c.id)?.spend || 0), 0)
  const activeCount = customers.filter((c) => stats.get(c.id)?.bills).length

  const openAdd = () => {
    setEditing(null)
    setForm(blank)
    setErrors({})
    setModalOpen(true)
  }

  const openEdit = (c) => {
    setEditing(c)
    setForm({ name: c.name, phone: c.phone, email: c.email || '', gstin: c.gstin || '', address: c.address || '' })
    setErrors({})
    setModalOpen(true)
  }

  const save = () => {
    const found = validateCustomerForm(form)
    if (Object.keys(found).length) {
      setErrors(found)
      return
    }
    if (editing) {
      updateCustomer(editing.id, form)
      toast.success('Customer updated', `${form.name} saved.`)
    } else {
      addCustomer(form)
      toast.success('Customer added', `${form.name} can now be billed and tracked.`)
    }
    setModalOpen(false)
  }

  const detailSales = detail
    ? sales.filter((s) => s.customer_id === detail.id).sort((a, b) => new Date(b.date) - new Date(a.date))
    : []
  const detailStats = detail ? stats.get(detail.id) : null

  const columns = [
    {
      key: 'name',
      header: 'Customer',
      cell: (c) => (
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[11px] font-semibold text-brand-700">
            {c.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[12.5px] font-semibold text-slate-900">{c.name}</p>
            <p className="font-mono text-[10px] text-slate-400">{c.code}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Contact',
      cell: (c) => (
        <div>
          <p className="text-[12px] text-slate-700">{c.phone}</p>
          <p className="truncate text-[10.5px] text-slate-400">{c.gstin || c.email || 'No GSTIN'}</p>
        </div>
      ),
    },
    { key: 'bills', header: 'Bills', align: 'center', cell: (c) => <span className="num text-[12px]">{c.bills}</span> },
    {
      key: 'spend',
      header: 'Lifetime spend',
      align: 'right',
      cell: (c) => <span className={cx('num text-[12.5px] font-semibold', c.spend ? 'text-slate-900' : 'text-slate-400')}>{fmtINR(c.spend)}</span>,
    },
    { key: 'last', header: 'Last visit', cell: (c) => <span className="text-[11.5px] text-slate-500">{c.last ? formatDate(c.last) : 'Never'}</span> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (c) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="btn-icon h-7 w-7" title="View customer" onClick={() => setDetail(c)}>
            <Eye className="h-3.5 w-3.5" />
          </button>
          <button type="button" className="btn-icon h-7 w-7" title="Edit customer" onClick={() => openEdit(c)}>
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button type="button" className="btn-icon h-7 w-7 hover:!border-rose-200 hover:!bg-rose-50 hover:!text-rose-600" title="Delete customer" onClick={() => setDeleting(c)}>
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title="Customers"
        description="Customer accounts used for billing, GST invoices and lifetime spend tracking."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              icon={Download}
              onClick={() => {
                exportCustomers(customers, sales)
                toast.success('Customers exported', `${customers.length} accounts downloaded.`)
              }}
            >
              Export
            </Button>
            <Button variant="primary" size="sm" icon={Plus} onClick={openAdd}>
              Add customer
            </Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Customers" value={fmtQty(customers.length)} icon={Users} hint={`${activeCount} have purchased`} />
        <StatCard label="Lifetime revenue" value={fmtINR(totalSpend)} icon={IndianRupee} accent="brand" hint="From identified customers" />
        <StatCard label="Average spend" value={fmtINR(activeCount ? Math.round(totalSpend / activeCount) : 0)} icon={UserRound} accent="blue" hint="Per purchasing customer" />
        <StatCard label="Bills with account" value={fmtQty(sales.filter((s) => s.customer_id).length)} icon={ReceiptText} accent="gold" hint="Rest are walk-in" />
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5">
          <SearchInput value={query} onChange={setQuery} placeholder="Search name, phone, code or GSTIN…" className="min-w-[240px] flex-1" />
          <span className="text-[11px] text-slate-400">{rows.length} of {customers.length} shown</span>
        </div>
        <DataTable
          columns={columns}
          rows={page.pageRows}
          onRowClick={(c) => setDetail(c)}
          empty={
            <EmptyState
              icon={SearchX}
              title={customers.length ? 'No customer matches that search' : 'No customers yet'}
              description={customers.length ? 'Try a phone number or code.' : 'Add a customer to attach bills to a name and GSTIN.'}
              action={<Button variant="primary" size="sm" icon={Plus} onClick={openAdd}>Add customer</Button>}
            />
          }
        />
        <Pagination page={page.page} totalPages={page.totalPages} onChange={page.setPage} total={page.total} pageSize={12} label="customers" />
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit customer' : 'Add customer'}
        description={editing ? editing.code : 'Stored in this browser only.'}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={save}>
              {editing ? 'Save changes' : 'Add customer'}
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Name" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} error={errors.name} autoFocus wrapperClassName="sm:col-span-2" />
          <Input label="Phone" required value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} error={errors.phone} placeholder="98400 12345" />
          <Input label="Email" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} error={errors.email} placeholder="optional" />
          <Input label="GSTIN" value={form.gstin} onChange={(e) => setForm((f) => ({ ...f, gstin: e.target.value }))} error={errors.gstin} placeholder="33ABCDE1234F1Z5" wrapperClassName="sm:col-span-2" />
          <Textarea label="Address" rows={2} value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} wrapperClassName="sm:col-span-2" />
        </div>
      </Modal>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.name}
        description={detail ? `${detail.code} · joined ${formatDate(detail.created_at)}` : ''}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDetail(null)}>
              Close
            </Button>
            <Button
              variant="secondary"
              icon={Pencil}
              onClick={() => {
                openEdit(detail)
                setDetail(null)
              }}
            >
              Edit
            </Button>
            <Button variant="primary" icon={ReceiptText} onClick={() => navigate('/billing')}>
              New bill
            </Button>
          </>
        }
      >
        {detail ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ['Bills', fmtQty(detailStats?.bills || 0)],
                ['Lifetime spend', fmtINR(detailStats?.spend || 0)],
                ['Units bought', fmtQty(detailStats?.units || 0)],
                ['Last visit', detailStats?.last ? formatDate(detailStats.last) : '—'],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg border border-line bg-slate-50/60 px-3 py-2">
                  <p className="text-[9.5px] uppercase tracking-[0.05em] text-slate-400">{k}</p>
                  <p className="num mt-0.5 text-[13.5px] font-semibold text-slate-900">{v}</p>
                </div>
              ))}
            </div>

            <div className="grid gap-2 text-[12px] sm:grid-cols-2">
              <p className="flex items-center gap-2 text-slate-600">
                <Phone className="h-3.5 w-3.5 text-slate-400" /> {detail.phone || '—'}
              </p>
              <p className="flex items-center gap-2 text-slate-600">
                <Mail className="h-3.5 w-3.5 text-slate-400" /> {detail.email || '—'}
              </p>
              <p className="flex items-start gap-2 text-slate-600 sm:col-span-2">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" /> {detail.address || 'No address on file'}
              </p>
              {detail.gstin ? (
                <p className="font-mono text-[11.5px] text-slate-600 sm:col-span-2">GSTIN: {detail.gstin}</p>
              ) : null}
            </div>

            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.07em] text-slate-500">Purchase history</p>
              {detailSales.length ? (
                <div className="overflow-hidden rounded-lg border border-line">
                  <table className="table-shell">
                    <thead>
                      <tr>
                        <th>Invoice</th>
                        <th>Date</th>
                        <th>Payment</th>
                        <th className="text-right">Total</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailSales.slice(0, 10).map((s) => (
                        <tr key={s.id}>
                          <td className="font-mono text-[11.5px] font-semibold">{s.invoice_no}</td>
                          <td className="whitespace-nowrap text-[11px] text-slate-500">{formatDateTime(s.date)}</td>
                          <td className="text-[11px]">{paymentLabel(s.payment?.method)}</td>
                          <td className="num text-right text-[12px] font-semibold">{fmtINR(s.total)}</td>
                          <td>
                            <Badge tone={saleStatusMeta(s.status).tone}>{saleStatusMeta(s.status).label}</Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="rounded-lg border border-dashed border-line px-3 py-5 text-center text-[11.5px] text-slate-400">
                  No bills recorded for this customer yet.
                </p>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={`Delete “${deleting?.name}”?`}
        description={
          deleting && sales.some((s) => s.customer_id === deleting.id)
            ? 'This customer has bills attached and cannot be deleted. Past invoices must keep their customer.'
            : 'The customer account will be removed. Past walk-in bills are not affected.'
        }
        confirmLabel="Delete customer"
        onConfirm={() => {
          const res = deleteCustomer(deleting.id)
          if (!res.ok) {
            toast.error('Cannot delete customer', res.error)
            setDeleting(null)
            return
          }
          toast.success('Customer deleted', `${deleting.name} removed.`)
          setDeleting(null)
        }}
      />
    </div>
  )
}
