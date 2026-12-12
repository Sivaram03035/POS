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

const STATUS_META = {
  overdue: { label: 'Overdue', tone: 'red' },
  open: { label: 'Open', tone: 'gold' },
  paid: { label: 'Paid', tone: 'green' },
}

function todayInput() {
  return dateKey(new Date())
}

export default function Debts() {
  const toast = useToast()
  const sales = useAppStore((s) => s.sales)
  const customers = useAppStore((s) => s.customers)
  const activeCompanyId = useAppStore((s) => s.activeCompanyId)
  const collectDebt = useAppStore((s) => s.collectDebt)

  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('open')
  const [collecting, setCollecting] = useState(null)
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

  const submitCollect = () => {
    const paise = parseMoneyToPaise(form.amount)
    if (!(paise > 0)) {
      setFormError('Enter an amount greater than zero.')
      return
    }
    if (paise > (collecting?.balance || 0)) {
      setFormError(`The balance on this bill is ${fmtINR(collecting.balance)}.`)
      return
    }
    const res = collectDebt(collecting.id, paise, {
      date: form.date ? new Date(form.date) : new Date(),
      method: form.method,
    })
    if (!res.ok) {
      setFormError(res.error)
      return
    }
    toast.success(
      remaining(res.sale) > 0 ? 'Part-payment recorded' : 'Debt cleared',
      `${res.sale.invoice_no} · ${fmtINR(paise)} collected. Balance ${fmtINR(remaining(res.sale))}.`,
    )
    setCollecting(null)
  }

  const columns = [
    {
      key: 'invoice',
      header: 'Bill',
      cell: (row) => (
        <div>
          <p className="font-mono text-[11.5px] font-semibold text-slate-800">{row.invoice_no}</p>
          <p className="text-[10.5px] text-slate-400">{formatDate(row.date)}</p>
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
            <p className="text-[12.5px] font-medium text-slate-800">{customer?.name || 'Walk-in customer'}</p>
            <p className="text-[10.5px] text-slate-400">{customer?.phone || 'No phone on file'}</p>
          </div>
        )
      },
    },
    {
      key: 'due',
      header: 'Due',
      cell: (row) => {
        const late = overdueDays(row)
        return (
          <div>
            <p className="text-[11.5px] text-slate-700">{formatDate(row.due_date)}</p>
            {row.balance > 0 && late > 0 ? (
              <p className="text-[10.5px] font-medium text-rose-600">{late} day{late === 1 ? '' : 's'} late</p>
            ) : row.balance > 0 ? (
              <p className="text-[10.5px] text-slate-400">Within term</p>
            ) : null}
          </div>
        )
      },
    },
    {
      key: 'total',
      header: 'Bill',
      align: 'right',
      cell: (row) => <span className="num text-[12px] text-slate-600">{fmtINR(row.total)}</span>,
    },
    {
      key: 'paid',
      header: 'Collected',
      align: 'right',
      cell: (row) => <span className="num text-[12px] text-slate-600">{fmtINR(row.paid)}</span>,
    },
    {
      key: 'balance',
      header: 'Balance',
      align: 'right',
      cell: (row) => (
        <span className={cx('num text-[13px] font-semibold', row.balance > 0 ? 'text-slate-900' : 'text-brand-700')}>
          {fmtINR(row.balance)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => (
        <Badge tone={STATUS_META[row.status].tone}>
          {row.status === 'overdue' ? `Overdue ${row.overdue_days}d` : STATUS_META[row.status].label}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) =>
        row.balance > 0 ? (
          <Button variant="secondary" size="sm" icon={Banknote} onClick={() => openCollect(row)}>
            Collect
          </Button>
        ) : (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-700">
            <CheckCircle2 className="h-3.5 w-3.5" /> Settled
          </span>
        ),
    },
  ]

  return (
    <div>
      <PageHeader
        title="Debts & Installments"
        description="Credit bills, part-payments and overdue balances. A bill is flagged when it stays unpaid for more than a week past its due date."
        actions={
          <Link to="/billing">
            <Button variant="primary" size="sm" icon={HandCoins}>
              New bill
            </Button>
          </Link>
        }
      />

      {summary.overdueCount > 0 ? (
        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-rose-800">
              {summary.overdueCount} bill{summary.overdueCount === 1 ? '' : 's'} unpaid for more than a week
            </p>
            <p className="text-[11.5px] text-rose-700">
              {fmtINR(summary.overdueAmount)} is overdue across these customers. Follow up or record a collection below.
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Outstanding debt"
          value={fmtINR(summary.outstanding)}
          hint={`${summary.bills} open bill${summary.bills === 1 ? '' : 's'} · ${summary.customers} customer${summary.customers === 1 ? '' : 's'}`}
          icon={HandCoins}
          accent="gold"
        />
        <StatCard
          label="Overdue over a week"
          value={fmtINR(summary.overdueAmount)}
          hint={`${summary.overdueCount} bill${summary.overdueCount === 1 ? '' : 's'} past due`}
          icon={CalendarClock}
          accent="rose"
        />
        <StatCard
          label="Collected to date"
          value={fmtINR(summary.collected)}
          hint="Advances and installments received"
          icon={Wallet}
          accent="brand"
        />
        <StatCard
          label="Delivery value on credit"
          value={fmtINR(rows.reduce((sum, row) => sum + row.total, 0))}
          hint="Bills raised as debt / installment"
          icon={Banknote}
          accent="blue"
        />
      </div>

      <div className="mt-5 card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5">
          <HandCoins className="h-4 w-4 text-slate-400" />
          <p className="text-[12.5px] font-semibold text-slate-700">Credit register</p>
          <span className="text-[11px] text-slate-400">{filtered.length} bills</span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Select
              className="!w-auto !py-1.5 text-[12.5px]"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              aria-label="Filter debt status"
            >
              <option value="open">Open &amp; overdue</option>
              <option value="overdue">Overdue only</option>
              <option value="paid">Paid</option>
              <option value="all">All credit bills</option>
            </Select>
            <SearchInput value={query} onChange={setQuery} placeholder="Search invoice or customer…" className="w-full sm:w-60" />
          </div>
        </div>

        <DataTable
          columns={columns}
          rows={page.pageRows}
          empty={
            <EmptyState
              icon={SearchX}
              title={rows.length ? 'No credit bills match' : 'No credit bills yet'}
              description={
                rows.length
                  ? 'Clear the filters to see every credit bill.'
                  : 'Complete a bill with the Debt / Installment payment option and it will appear here.'
              }
              compact
            />
          }
        />
        <Pagination
          page={page.page}
          totalPages={page.totalPages}
          onChange={page.setPage}
          total={page.total}
          pageSize={12}
          label="bills"
        />
      </div>

      <Modal
        open={Boolean(collecting)}
        onClose={() => setCollecting(null)}
        title="Collect debt payment"
        description={
          collecting
            ? `${collecting.invoice_no} · ${customerById.get(collecting.customer_id)?.name || 'Walk-in customer'} · balance ${fmtINR(collecting.balance)}`
            : ''
        }
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCollecting(null)}>
              Cancel
            </Button>
            <Button variant="primary" icon={Banknote} onClick={submitCollect}>
              Record collection
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Input
            label="Amount received (₹)"
            inputMode="decimal"
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
            autoFocus
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Received on"
              type="date"
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
            />
            <Select
              label="Tender"
              value={form.method}
              onChange={(e) => setForm({ ...form, method: e.target.value })}
            >
              <option value="cash">Cash</option>
              <option value="upi">UPI</option>
              <option value="card">Card</option>
            </Select>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[0.25, 0.5, 1].map((share) => (
              <Button
                key={share}
                variant="secondary"
                size="sm"
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    amount: rupeesInput(Math.round((collecting?.balance || 0) * share)),
                  }))
                }
              >
                {share === 1 ? 'Full balance' : `${share * 100}%`}
              </Button>
            ))}
          </div>
          {formError ? (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700">{formError}</p>
          ) : null}
        </div>
      </Modal>
    </div>
  )
}

function remaining(sale) {
  return Math.max(0, Number(sale?.balance_due) || 0)
}
