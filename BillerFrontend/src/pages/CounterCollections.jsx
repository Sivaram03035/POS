import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Banknote,
  CalendarClock,
  CheckCircle2,
  HandCoins,
  SearchX,
  Wallet,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore.js'
import { inCompany } from '../services/expenseService.js'
import { debtRows, debtSummary, overdueDays } from '../services/debtService.js'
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
import { Input, Select } from '../components/common/Field.jsx'
import { useToast } from '../context/ToastContext.jsx'
import { cx } from '../utils/cx.js'
import { t } from '../utils/language.js'

const STATUS_META = {
  overdue: { label: 'Overdue', tone: 'red' },
  open: { label: 'Open', tone: 'gold' },
  paid: { label: 'Paid', tone: 'green' },
}

function todayInput() {
  return dateKey(new Date())
}

export default function CounterCollections() {
  const toast = useToast()
  const sales = useAppStore((s) => s.sales)
  const customers = useAppStore((s) => s.customers)
  const activeCompanyId = useAppStore((s) => s.activeCompanyId)
  const collectDebt = useAppStore((s) => s.collectDebt)

  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('open')
  const [collecting, setCollecting] = useState(null)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({ amount: '', date: todayInput(), method: 'cash' })
  const [formError, setFormError] = useState('')

  const customerById = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers])
  const rows = useMemo(
    () => debtRows(sales.filter((sale) => inCompany(sale, activeCompanyId))),
    [sales, activeCompanyId],
  )
  const summary = useMemo(() => debtSummary(rows), [rows])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows.filter((row) => {
      if (status === 'overdue' && row.status !== 'overdue') return false
      if (status === 'open' && row.balance <= 0) return false
      if (status === 'paid' && row.status !== 'paid') return false
      if (!q) return true
      const customer = customerById.get(row.customer_id)
      return `${row.invoice_no} ${customer?.name || ''} ${customer?.phone || ''}`
        .toLowerCase()
        .includes(q)
    })
  }, [rows, status, query, customerById])

  const page = usePagination(filtered, 12)

  const openCollect = (row) => {
    setCollecting(row)
    setFormError('')
    setForm({
      amount: rupeesInput(row.balance),
      date: todayInput(),
      method: 'cash',
    })
  }

  const submitCollect = async () => {
    const paise = parseMoneyToPaise(form.amount)
    if (!(paise > 0)) {
      setFormError('Enter an amount greater than zero.')
      return
    }
    if (paise > (collecting?.balance || 0)) {
      setFormError(`The balance on this bill is ${fmtINR(collecting.balance)}.`)
      return
    }
    setSaving(true)
    const res = await collectDebt(collecting.id, paise, {
      date: form.date ? new Date(`${form.date}T12:00:00`) : new Date(),
      method: form.method,
    })
    setSaving(false)
    if (!res.ok) {
      setFormError(res.error)
      return
    }
    const left = Math.max(0, Number(res.sale.balance_due) || 0)
    toast.success(
      left > 0 ? 'Part-payment recorded' : 'Credit bill cleared',
      `${res.sale.invoice_no} · ${fmtINR(paise)} collected. Balance ${fmtINR(left)}.`,
    )
    setCollecting(null)
  }

  const columns = [
    {
      key: 'invoice',
      header: 'Bill',
      cell: (row) => (
        <div>
          <p className="font-mono text-[11.5px] font-semibold text-pos-text-main">{row.invoice_no}</p>
          <p className="text-[10.5px] text-pos-text-muted">{formatDate(row.date)}</p>
        </div>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      cell: (row) => {
        const customer = customerById.get(row.customer_id)
        return (
          <div>
            <p className="text-[12px] font-semibold text-pos-text-main">{customer?.name || t('Walk-in customer')}</p>
            <p className="text-[10.5px] text-pos-text-muted">{customer?.phone || '—'}</p>
          </div>
        )
      },
    },
    {
      key: 'due',
      header: 'Due date',
      cell: (row) => {
        const days = row.balance > 0 ? overdueDays(row) : 0
        return (
          <div>
            <p className="text-[11.5px] text-pos-text-secondary">{formatDate(row.due_date)}</p>
            {days > 0 ? (
              <p className="text-[10px] font-semibold text-pos-danger">{days}d overdue</p>
            ) : row.balance > 0 ? (
              <p className="text-[10px] text-pos-text-muted">In term</p>
            ) : null}
          </div>
        )
      },
    },
    {
      key: 'total',
      header: 'Bill total',
      align: 'right',
      cell: (row) => <span className="num text-[12px] text-pos-text-secondary">{fmtINR(row.total)}</span>,
    },
    {
      key: 'paid',
      header: 'Collected',
      align: 'right',
      cell: (row) => <span className="num text-[12px] text-pos-success">{fmtINR(row.paid)}</span>,
    },
    {
      key: 'balance',
      header: 'Balance',
      align: 'right',
      cell: (row) => (
        <span className={cx('num text-[12.5px] font-semibold', row.balance > 0 ? 'text-pos-danger' : 'text-pos-text-muted')}>
          {fmtINR(row.balance)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => {
        const meta = STATUS_META[row.status] || STATUS_META.open
        return <Badge tone={meta.tone}>{t(meta.label)}</Badge>
      },
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) =>
        row.balance > 0 ? (
          <Button variant="primary" size="sm" icon={Banknote} onClick={() => openCollect(row)}>
            {t('Collect')}
          </Button>
        ) : (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-pos-success">
            <CheckCircle2 className="h-3.5 w-3.5" /> {t('Settled')}
          </span>
        ),
    },
  ]

  return (
    <div>
      <PageHeader
        title={t('Credit Collections')}
        description={t('Collect pending or overdue credit bills from customers at the counter. Payments sync live with Admin.')}
        actions={
          <Link to="/billing" className="btn btn-secondary btn-sm">
            {t('Back to Billing')}
          </Link>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label={t('Open credit bills')} value={String(summary.bills)} icon={HandCoins} hint={`${summary.customers} customers`} />
        <StatCard label={t('Total receivable')} value={fmtINR(summary.outstanding)} icon={Wallet} accent="gold" hint={t('Pending balance')} />
        <StatCard label={t('Overdue bills')} value={String(summary.overdueCount)} icon={AlertTriangle} accent="red" hint={fmtINR(summary.overdueAmount)} />
        <StatCard label={t('Already collected')} value={fmtINR(summary.collected)} icon={CalendarClock} accent="brand" hint={t('Across credit bills')} />
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-pos-border px-3 py-2.5">
          <SearchInput value={query} onChange={setQuery} placeholder={t('Search bill number or customer…')} className="min-w-[220px] flex-1" />
          <div className="flex items-center gap-1">
            {[
              { key: 'open', label: 'Open' },
              { key: 'overdue', label: 'Overdue' },
              { key: 'paid', label: 'Settled' },
              { key: 'all', label: 'All' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatus(tab.key)}
                className={cx(
                  'rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                  status === tab.key
                    ? 'border-pos-primary bg-pos-primary text-white'
                    : 'border-pos-border text-pos-text-secondary hover:bg-pos-surface-elevated',
                )}
              >
                {t(tab.label)}
              </button>
            ))}
          </div>
        </div>

        <DataTable
          columns={columns}
          rows={page.pageRows}
          empty={
            <EmptyState
              icon={SearchX}
              title={t('No credit bills here')}
              description={t('Credit bills raised with Debt payment appear here for collection.')}
              compact
            />
          }
        />
        <Pagination page={page.page} totalPages={page.totalPages} onChange={page.setPage} total={page.total} pageSize={12} label={t('credit bills')} />
      </div>

      <Modal
        open={Boolean(collecting)}
        onClose={() => setCollecting(null)}
        title={collecting ? `Collect payment · ${collecting.invoice_no}` : 'Collect payment'}
        description={collecting ? `Remaining balance ${fmtINR(collecting.balance)}` : ''}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCollecting(null)} disabled={saving}>{t('Cancel')}</Button>
            <Button variant="primary" icon={Banknote} onClick={submitCollect} loading={saving}>
              {t('Record collection')}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Input
            label={t('Amount received (₹)')}
            inputMode="decimal"
            value={form.amount}
            onChange={(e) => {
              setForm((f) => ({ ...f, amount: e.target.value }))
              setFormError('')
            }}
            data-modal-autofocus
          />
          <Select
            label={t('Payment method')}
            value={form.method}
            onChange={(e) => setForm((f) => ({ ...f, method: e.target.value }))}
          >
            <option value="cash">{t('Cash')}</option>
            <option value="upi">{t('UPI')}</option>
            <option value="card">{t('Card')}</option>
          </Select>
          <Input
            label={t('Collection date')}
            type="date"
            value={form.date}
            onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
          />
          {formError ? <p className="text-[12px] font-medium text-pos-danger">{formError}</p> : null}
        </div>
      </Modal>
    </div>
  )
}
