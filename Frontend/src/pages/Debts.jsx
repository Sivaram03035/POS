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
      date: form.date ? new Date(`${form.date}T12:00:00`) : new Date(),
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
            <p className="text-[12.5px] font-medium text-pos-text-main">{customer?.name || t('Customer not recorded')}</p>
            <p className="text-[10.5px] text-pos-text-muted">{customer?.phone || t('No phone on file')}</p>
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
            <p className="text-[11.5px] text-pos-text-secondary">{formatDate(row.due_date)}</p>
            {row.balance > 0 && late > 0 ? (
              <p className="text-[10.5px] font-medium text-pos-danger">{late}{' '}{t(late === 1 ? 'day late' : 'days late')}</p>
            ) : row.balance > 0 ? (
              <p className="text-[10.5px] text-pos-text-muted">{t("Within term")}</p>
            ) : null}
          </div>
        )
      },
    },
    {
      key: 'total',
      header: 'Bill',
      align: 'right',
      cell: (row) => <span className="num text-[12px] text-pos-text-secondary">{fmtINR(row.total)}</span>,
    },
    {
      key: 'paid',
      header: 'Collected',
      align: 'right',
      cell: (row) => <span className="num text-[12px] text-pos-text-secondary">{fmtINR(row.paid)}</span>,
    },
    {
      key: 'balance',
      header: 'Balance',
      align: 'right',
      cell: (row) => (
        <span className={cx('num text-[13px] font-semibold', row.balance > 0 ? 'text-pos-text-main' : 'text-pos-primary')}>
          {fmtINR(row.balance)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => (
        <Badge tone={STATUS_META[row.status].tone}>
          {row.status === 'overdue' ? t(`Overdue ${row.overdue_days}d`) : t(STATUS_META[row.status].label)}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) =>
        row.balance > 0 ? (
          <Button variant="secondary" size="sm" icon={Banknote} onClick={() => openCollect(row)}>{t("Collect")}</Button>
        ) : (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-pos-primary">
            <CheckCircle2 className="h-3.5 w-3.5" />{' '}{t("Settled")}</span>
        ),
    },
  ]

  return (
    <div>
      <PageHeader
        title={t("Debts & Installments")}
        description={t("Credit bills, part-payments and overdue balances. A bill is flagged when it stays unpaid for more than a week past its due date.")}
        actions={
          <Link to="/billing">
            <Button variant="primary" size="sm" icon={HandCoins}>{t("New bill")}</Button>
          </Link>
        }
      />

      {summary.overdueCount > 0 ? (
        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-pos-danger bg-pos-danger-bg px-4 py-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-pos-danger" />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-pos-danger">
              {summary.overdueCount === 1
                ? t('1 bill unpaid for more than a week')
                : t('{count} bills unpaid for more than a week').replace('{count}', String(summary.overdueCount))}
            </p>
            <p className="text-[11.5px] text-pos-danger">
              {t('{amount} is overdue across these customers. Follow up or record a collection below.').replace(
                '{amount}',
                fmtINR(summary.overdueAmount),
              )}
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t("Outstanding debt")}
          value={fmtINR(summary.outstanding)}
          hint={`${summary.bills} ${t(summary.bills === 1 ? 'open bill' : 'open bills')} · ${summary.customers} ${t(summary.customers === 1 ? 'customer' : 'customers')}`}
          icon={HandCoins}
          accent="gold"
        />
        <StatCard
          label={t("Overdue over a week")}
          value={fmtINR(summary.overdueAmount)}
          hint={`${summary.overdueCount} ${t(summary.overdueCount === 1 ? 'bill' : 'bills')} ${t('past due')}`}
          icon={CalendarClock}
          accent="rose"
        />
        <StatCard
          label={t("Collected to date")}
          value={fmtINR(summary.collected)}
          hint={t("Advances and installments received")}
          icon={Wallet}
          accent="brand"
        />
        <StatCard
          label={t("Delivery value on credit")}
          value={fmtINR(rows.reduce((sum, row) => sum + row.total, 0))}
          hint={t("Bills raised as debt / installment")}
          icon={Banknote}
          accent="blue"
        />
      </div>

      <div className="mt-5 card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-pos-border px-3 py-2.5">
          <HandCoins className="h-4 w-4 text-pos-text-muted" />
          <p className="text-[12.5px] font-semibold text-pos-text-secondary">{t("Credit register")}</p>
          <span className="text-[11px] text-pos-text-muted">{filtered.length}{' '}{t(filtered.length === 1 ? "bill" : "bills")}</span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Select
              className="!w-auto !py-1.5 text-[12.5px]"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              aria-label={t("Filter debt status")}
            >
              <option value="open">{t("Open & overdue")}</option>
              <option value="overdue">{t("Overdue only")}</option>
              <option value="paid">{t("Paid")}</option>
              <option value="all">{t("All credit bills")}</option>
            </Select>
            <SearchInput value={query} onChange={setQuery} placeholder={t("Search invoice or customer…")} className="w-full sm:w-60" />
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
          label={t("bills")}
        />
      </div>

      <Modal
        open={Boolean(collecting)}
        onClose={() => setCollecting(null)}
        title={t("Collect debt payment")}
        description={
          collecting
            ? t(`${collecting.invoice_no} · ${customerById.get(collecting.customer_id)?.name || t('Customer not recorded')} · ${t('balance')} ${fmtINR(collecting.balance)}`)
            : ''
        }
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCollecting(null)}>{t("Cancel")}</Button>
            <Button variant="primary" icon={Banknote} onClick={submitCollect}>{t("Record collection")}</Button>
          </>
        }
      >
        <div className="space-y-3">
          <Input
            label={t("Amount received (₹)")}
            inputMode="decimal"
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
            autoFocus
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label={t("Received on")}
              type="date"
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
            />
            <Select
              label={t("Tender")}
              value={form.method}
              onChange={(e) => setForm({ ...form, method: e.target.value })}
            >
              <option value="cash">{t("Cash")}</option>
              <option value="upi">{t("UPI")}</option>
              <option value="card">{t("Card")}</option>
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
            <p className="rounded-lg bg-pos-danger-bg px-3 py-2 text-[12px] font-medium text-pos-danger">{formError}</p>
          ) : null}
        </div>
      </Modal>
    </div>
  )
}

function remaining(sale) {
  return Math.max(0, Number(sale?.balance_due) || 0)
}
