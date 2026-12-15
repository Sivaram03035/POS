import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Coins, Landmark, Plus, Trash2, Wallet } from 'lucide-react'
import { useAppStore } from '../store/useAppStore.js'
import { INCOME_CATEGORIES } from '../data/businessData.js'
import { inCompany } from '../services/expenseService.js'
import { monthTotal } from '../services/financeService.js'
import { fmtINR, parseMoneyToPaise } from '../utils/currency.js'
import { dateKey, formatDate, formatTime } from '../utils/date.js'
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
import { Input, Select, Textarea } from '../components/common/Field.jsx'
import { useToast } from '../context/ToastContext.jsx'
import { t } from '../utils/language.js'

const blank = (paymentTypeId) => ({
  category: INCOME_CATEGORIES[0],
  amount: '',
  date: dateKey(new Date()),
  paymentTypeId,
  notes: '',
})

export default function Incomes() {
  const location = useLocation()
  const navigate = useNavigate()
  const toast = useToast()
  const incomes = useAppStore((s) => s.incomes)
  const paymentTypes = useAppStore((s) => s.paymentTypes)
  const activeCompanyId = useAppStore((s) => s.activeCompanyId)
  const createIncome = useAppStore((s) => s.createIncome)
  const deleteIncome = useAppStore((s) => s.deleteIncome)

  const [query, setQuery] = useState('')
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState(() => blank(paymentTypes[0]?.id || ''))
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(null)

  useEffect(() => {
    if (location.pathname === '/incomes/new') {
      setForm(blank(paymentTypes[0]?.id || ''))
      setError('')
      setModal(true)
    }
  }, [location.pathname, paymentTypes])

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return incomes
      .filter((income) => inCompany(income, activeCompanyId))
      .filter(
        (income) => !q || `${income.voucher_no} ${income.category} ${income.notes || ''}`.toLowerCase().includes(q),
      )
      .sort((a, b) => new Date(b.date) - new Date(a.date))
  }, [incomes, activeCompanyId, query])

  const month = monthTotal(rows, 'date', new Date(), 'amount')
  const allTime = rows.reduce((sum, income) => sum + (Number(income.amount) || 0), 0)
  const cashShare = rows
    .filter((income) => (income.account || 'cash') === 'cash')
    .reduce((sum, income) => sum + (Number(income.amount) || 0), 0)
  const page = usePagination(rows, 10)

  const close = () => {
    setModal(false)
    if (location.pathname === '/incomes/new') navigate('/incomes', { replace: true })
  }

  const submit = () => {
    if (!form.category) {
      setError('Choose an income category.')
      return
    }
    const amount = parseMoneyToPaise(form.amount)
    if (!(amount > 0)) {
      setError('Enter an amount greater than zero.')
      return
    }
    const result = createIncome({
      category: form.category,
      amount,
      date: new Date(`${form.date}T12:00:00`),
      paymentTypeId: form.paymentTypeId,
      notes: form.notes,
    })
    if (!result.ok) {
      setError(result.error)
      return
    }
    toast.success('Income recorded', `${result.income.voucher_no} · ${fmtINR(result.income.amount)}`)
    setForm(blank(paymentTypes[0]?.id || ''))
    setError('')
    close()
  }

  const confirmDelete = () => {
    if (!deleting) return
    deleteIncome(deleting.id)
    toast.success('Income removed', `${deleting.voucher_no} deleted from the income book.`)
    setDeleting(null)
  }

  return (
    <div>
      <PageHeader
        title={t("Other Income")}
        description={t("Money that is not a sale — commission, scrap, interest or rent received. It flows into the Cash & Bank book.")}
        actions={
          <Button
            variant="primary"
            size="sm"
            icon={Plus}
            onClick={() => {
              setForm(blank(paymentTypes[0]?.id || ''))
              setError('')
              setModal(true)
            }}
          >{t("Add Income")}</Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t("This month")} value={fmtINR(month)} hint={`${rows.length} receipts on record`} icon={Coins} accent="brand" />
        <StatCard label={t("All time")} value={fmtINR(allTime)} hint={t("Other income booked")} icon={Wallet} accent="gold" />
        <StatCard label={t("Received in cash")} value={fmtINR(cashShare)} hint={t("Remaining came into the bank")} icon={Landmark} accent="blue" />
        <StatCard
          label={t("Categories")}
          value={String(new Set(rows.map((row) => row.category)).size)}
          hint={t("Distinct income heads in use")}
          icon={Coins}
          accent="rose"
        />
      </div>

      <div className="mt-5 card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-pos-border px-3 py-2.5">
          <p className="text-[12.5px] font-semibold text-pos-text-secondary">{t("Income receipts")}</p>
          <div className="ml-auto">
            <SearchInput value={query} onChange={setQuery} placeholder={t("Search income…")} className="w-full sm:w-64" />
          </div>
        </div>
        <DataTable
          columns={[
            {
              key: 'voucher',
              header: 'Receipt',
              cell: (income) => (
                <div>
                  <p className="font-mono text-[12px] font-semibold text-pos-text-main">{income.voucher_no}</p>
                  <p className="text-[10.5px] text-pos-text-muted">
                    {formatDate(income.date)} · {formatTime(income.date)}
                  </p>
                </div>
              ),
            },
            { key: 'category', header: 'Category', cell: (income) => <span className="text-[12px] text-pos-text-secondary">{t(income.category)}</span> },
            {
              key: 'notes',
              header: 'Notes',
              cell: (income) => <span className="text-[12px] text-pos-text-secondary">{income.notes || '—'}</span>,
            },
            {
              key: 'payment',
              header: 'Received in',
              cell: (income) => <Badge tone={income.account === 'cash' ? 'gold' : 'blue'}>{income.payment_type}</Badge>,
            },
            {
              key: 'amount',
              header: 'Amount',
              align: 'right',
              cell: (income) => <span className="num text-[12.5px] font-semibold text-pos-primary">+ {fmtINR(income.amount)}</span>,
            },
            {
              key: 'actions',
              header: '',
              align: 'right',
              cell: (income) => (
                <button
                  type="button"
                  onClick={() => setDeleting(income)}
                  className="btn-icon h-7 w-7 hover:!bg-pos-danger-bg hover:!text-pos-danger"
                  aria-label={t('Delete {name}').replace('{name}', income.voucher_no)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              ),
            },
          ]}
          rows={page.pageRows}
          empty={
            <EmptyState
              icon={Coins}
              title={t("No other income yet")}
              description={t("Record commission, rent received or scrap sales so the cash book stays complete.")}
              actionLabel="Add Income"
              onAction={() => setModal(true)}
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
          label={t("receipts")}
        />
      </div>

      <Modal
        open={modal}
        onClose={close}
        title={t("Add other income")}
        description={t("A numbered receipt for money received outside sales invoices.")}
        footer={
          <>
            <Button variant="ghost" onClick={close}>{t("Cancel")}</Button>
            <Button variant="primary" onClick={submit}>{t("Save income")}</Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label={t("Category")}
            required
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
          >
            {INCOME_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {t(category)}
              </option>
            ))}
          </Select>
          <Input
            label={t("Amount (₹)")}
            required
            inputMode="decimal"
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
            placeholder="0.00"
          />
          <Input
            label={t("Date")}
            type="date"
            value={form.date}
            onChange={(e) => setForm({ ...form, date: e.target.value })}
          />
          <Select
            label={t("Received in")}
            value={form.paymentTypeId}
            onChange={(e) => setForm({ ...form, paymentTypeId: e.target.value })}
          >
            {paymentTypes.map((type) => (
              <option key={type.id} value={type.id}>
                {t(type.name)}
              </option>
            ))}
          </Select>
          <Textarea
            label={t("Notes")}
            rows={2}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder={t("Reference or reason for the receipt")}
            wrapperClassName="sm:col-span-2"
          />
          {error ? (
            <p className="rounded-lg border border-pos-danger bg-pos-danger-bg px-3 py-2 text-[12px] font-medium text-pos-danger sm:col-span-2">
              {error}
            </p>
          ) : null}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        title={t('Delete {name}?').replace('{name}', deleting?.voucher_no || t('this receipt'))}
        description={t("The income receipt will be removed from the cash and bank book.")}
        confirmLabel={t("Delete receipt")}
      />
    </div>
  )
}
