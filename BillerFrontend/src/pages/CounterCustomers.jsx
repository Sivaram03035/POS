import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Eye,
  HandCoins,
  MapPin,
  Pencil,
  Phone,
  Plus,
  ReceiptText,
  SearchX,
  UserRound,
  Users,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore.js'
import { useCartStore } from '../store/useCartStore.js'
import { customerDebt } from '../services/debtService.js'
import { inCompany } from '../services/expenseService.js'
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
import StatCard from '../components/common/StatCard.jsx'
import { Input, Select, Textarea } from '../components/common/Field.jsx'
import { useToast } from '../context/ToastContext.jsx'
import { t } from '../utils/language.js'
import { transliterateToTamil } from '../utils/transliterate.js'

const blank = { name: '', name_ta: '', phone: '', area: '', email: '', address: '', preferred_language: 'en' }

export default function CounterCustomers() {
  const navigate = useNavigate()
  const toast = useToast()
  const customers = useAppStore((s) => s.customers)
  const sales = useAppStore((s) => s.sales)
  const activeCompanyId = useAppStore((s) => s.activeCompanyId)
  const addCustomer = useAppStore((s) => s.addCustomer)
  const updateCustomer = useAppStore((s) => s.updateCustomer)
  const language = useAppStore((s) => s.settings.language || 'en')

  const [query, setQuery] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(blank)
  const [errors, setErrors] = useState({})
  const [detail, setDetail] = useState(null)
  const [tamilManual, setTamilManual] = useState(false)

  const companySales = useMemo(
    () => sales.filter((s) => inCompany(s, activeCompanyId)),
    [sales, activeCompanyId],
  )

  const stats = useMemo(() => {
    const map = new Map()
    companySales.forEach((s) => {
      if (!s.customer_id) return
      const row = map.get(s.customer_id) || { bills: 0, last: null, units: 0 }
      row.bills += 1
      row.units += s.items.reduce((n, i) => n + i.qty, 0)
      if (!row.last || new Date(s.date) > new Date(row.last)) row.last = s.date
      map.set(s.customer_id, row)
    })
    return map
  }, [companySales])

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return customers
      .filter((c) => !q || `${c.name} ${c.name_ta || ''} ${c.phone} ${c.code} ${c.area || ''}`.toLowerCase().includes(q))
      .map((c) => {
        const st = stats.get(c.id)
        const debt = customerDebt(companySales, c.id)
        return {
          ...c,
          bills: st?.bills || 0,
          units: st?.units || 0,
          last: st?.last || null,
          debtBalance: debt.balance,
          overdue: debt.overdue,
        }
      })
      .sort((a, b) => b.debtBalance - a.debtBalance || b.bills - a.bills || a.name.localeCompare(b.name))
  }, [customers, stats, companySales, query])

  const page = usePagination(rows, 12)
  const withDebtCount = rows.filter((r) => r.debtBalance > 0).length
  const totalOutstanding = rows.reduce((n, r) => n + r.debtBalance, 0)

  const openAdd = () => {
    setEditing(null)
    setTamilManual(false)
    setForm(blank)
    setErrors({})
    setModalOpen(true)
  }

  const openEdit = (c) => {
    setTamilManual(String(c.name_ta || '').trim().length > 0)
    setEditing(c)
    setForm({
      name: c.name,
      name_ta: c.name_ta || '',
      phone: c.phone,
      area: c.area || '',
      email: c.email || '',
      address: c.address || '',
      preferred_language: c.preferred_language || 'en',
    })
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
      toast.success('Customer added', `${form.name} added and synced.`)
    }
    setModalOpen(false)
  }

  const billForCustomer = (customer) => {
    useCartStore.getState().setCustomer(customer.id)
    navigate('/billing')
  }

  const columns = [
    {
      key: 'name',
      header: 'Customer',
      cell: (c) => (
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pos-primary-light text-pos-primary text-[11px] font-bold">
            {c.name.slice(0, 2).toUpperCase()}
          </span>
          <div>
            <p className="text-[12.5px] font-semibold text-pos-text-main">
              {language === 'ta' && c.name_ta ? c.name_ta : c.name}
            </p>
            <p className="text-[10.5px] text-pos-text-muted">{c.code} · {c.area || 'Area not set'}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'phone',
      header: 'Phone',
      cell: (c) => <span className="font-mono text-[11.5px] text-pos-text-secondary">{c.phone}</span>,
    },
    {
      key: 'bills',
      header: 'Bills',
      align: 'center',
      cell: (c) => <span className="num text-[12px] font-semibold text-pos-text-main">{c.bills}</span>,
    },
    {
      key: 'debt',
      header: 'Credit balance',
      align: 'right',
      cell: (c) =>
        c.debtBalance > 0 ? (
          <span className="num text-[12px] font-semibold text-pos-danger">{fmtINR(c.debtBalance)}</span>
        ) : (
          <span className="text-[11px] text-pos-text-muted">—</span>
        ),
    },
    {
      key: 'last',
      header: 'Last visit',
      cell: (c) => (
        <span className="text-[11.5px] text-pos-text-secondary">
          {c.last ? formatDate(c.last) : 'No bills yet'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (c) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button variant="secondary" size="sm" onClick={() => billForCustomer(c)}>
            {t('Select for bill')}
          </Button>
          <button type="button" className="btn-icon h-8 w-8" title={t('View customer')} onClick={() => setDetail(c)}>
            <Eye className="h-3.5 w-3.5" />
          </button>
          <button type="button" className="btn-icon h-8 w-8" title={t('Edit')} onClick={() => openEdit(c)}>
            <Pencil className="h-3.5 w-3.5" />
          </button>
        </div>
      ),
    },
  ]

  const detailBills = useMemo(
    () =>
      detail
        ? companySales
            .filter((s) => s.customer_id === detail.id)
            .slice()
            .sort((a, b) => new Date(b.date) - new Date(a.date))
            .slice(0, 8)
        : [],
    [detail, companySales],
  )

  return (
    <div>
      <PageHeader
        title={t('Customers')}
        description={t('Search customers, update phone or preferred bill language, or start a bill directly for a customer.')}
        actions={
          <Button variant="primary" size="sm" icon={Plus} onClick={openAdd}>
            {t('Add customer')}
          </Button>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-3">
        <StatCard label={t('Customers')} value={fmtQty(customers.length)} icon={Users} />
        <StatCard label={t('With credit balance')} value={fmtQty(withDebtCount)} icon={HandCoins} accent="gold" />
        <StatCard label={t('Open credit total')} value={fmtINR(totalOutstanding)} icon={ReceiptText} accent="brand" />
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-pos-border px-3 py-2.5">
          <SearchInput value={query} onChange={setQuery} placeholder={t('Search customer name, phone, area or code…')} />
        </div>
        <DataTable
          columns={columns}
          rows={page.pageRows}
          onRowClick={setDetail}
          empty={
            <EmptyState
              icon={SearchX}
              title={t('No customers found')}
              description={t('Try another search or add a new customer.')}
              action={<Button variant="primary" size="sm" icon={Plus} onClick={openAdd}>{t('Add customer')}</Button>}
            />
          }
        />
        <Pagination page={page.page} totalPages={page.totalPages} onChange={page.setPage} total={page.total} pageSize={12} label={t('customers')} />
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t('Edit customer') : t('Add customer')}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>{t('Cancel')}</Button>
            <Button variant="primary" onClick={save}>{editing ? t('Save changes') : t('Add customer')}</Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label={t('Name')}
            required
            value={form.name}
            onChange={(e) => {
              const name = e.target.value
              setForm((f) => ({
                ...f,
                name,
                ...(!tamilManual ? { name_ta: transliterateToTamil(name) } : {}),
              }))
            }}
            error={errors.name}
            data-modal-autofocus
          />
          <Input
            label={t('Tamil name')}
            value={form.name_ta}
            onChange={(e) => {
              setTamilManual(true)
              setForm((f) => ({ ...f, name_ta: e.target.value }))
            }}
          />
          <Input label={t('Phone')} required value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} error={errors.phone} />
          <Input label={t('Area')} required value={form.area} onChange={(e) => setForm((f) => ({ ...f, area: e.target.value }))} error={errors.area} />
          <Input label={t('Email')} value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
          <Select label={t('Preferred bill language')} value={form.preferred_language} onChange={(e) => setForm((f) => ({ ...f, preferred_language: e.target.value }))}>
            <option value="en">English</option>
            <option value="ta">தமிழ்</option>
          </Select>
          <div className="sm:col-span-2">
            <Textarea label={t('Address')} rows={2} value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} />
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? detail.name : 'Customer'}
        description={detail ? `${detail.code} · ${detail.phone}` : ''}
        size="md"
        footer={
          detail ? (
            <>
              <Button variant="ghost" onClick={() => setDetail(null)}>{t('Close')}</Button>
              <Button variant="primary" icon={ReceiptText} onClick={() => billForCustomer(detail)}>
                {t('Start bill for customer')}
              </Button>
            </>
          ) : null
        }
      >
        {detail ? (
          <div className="space-y-4">
            <div className="grid gap-2 rounded-lg border border-pos-border bg-pos-surface-elevated/60 p-3 text-[12px] sm:grid-cols-2">
              <div className="flex items-center gap-2">
                <Phone className="h-3.5 w-3.5 text-pos-text-muted" />
                <span>{detail.phone}</span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="h-3.5 w-3.5 text-pos-text-muted" />
                <span>{detail.area || detail.address || 'Area not set'}</span>
              </div>
              <div className="flex items-center gap-2">
                <UserRound className="h-3.5 w-3.5 text-pos-text-muted" />
                <span>Bill language: {detail.preferred_language === 'ta' ? 'தமிழ்' : 'English'}</span>
              </div>
              <div className="flex items-center gap-2">
                <HandCoins className="h-3.5 w-3.5 text-pos-text-muted" />
                <span>Balance due: <strong className="num">{fmtINR(detail.debtBalance)}</strong></span>
              </div>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-pos-text-muted">
                Recent bills ({detailBills.length})
              </p>
              {detailBills.length === 0 ? (
                <p className="text-[12px] text-pos-text-muted">No bills yet for this customer.</p>
              ) : (
                <div className="divide-y divide-pos-border rounded-lg border border-pos-border">
                  {detailBills.map((s) => (
                    <div key={s.id} className="flex items-center justify-between px-3 py-2 text-[12px]">
                      <div>
                        <p className="font-mono font-semibold text-pos-text-main">{s.invoice_no}</p>
                        <p className="text-[10.5px] text-pos-text-muted">{formatDateTime(s.date)} · {paymentLabel(s.payment?.method)}</p>
                      </div>
                      <div className="text-right">
                        <p className="num font-semibold text-pos-text-main">{fmtINR(s.total)}</p>
                        <Badge tone={saleStatusMeta(s.status).tone}>{saleStatusMeta(s.status).label}</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
