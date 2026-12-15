import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CalendarDays,
  Copy,
  Layers,
  Pencil,
  Plus,
  ReceiptText,
  SearchX,
  Trash2,
  Wallet,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore.js'
import { inCompany, expenseCategoryTotals, flattenExpenseItems } from '../services/expenseService.js'
import { monthTotal as expenseMonthTotal } from '../services/financeService.js'
import { fmtINR, fmtQty, parseMoneyToPaise } from '../utils/currency.js'
import { addDays, dateKey, formatDate, formatTime } from '../utils/date.js'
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
import { Input, Select } from '../components/common/Field.jsx'
import { useToast } from '../context/ToastContext.jsx'
import { cx } from '../utils/cx.js'
import { t } from '../utils/language.js'

const COLORS = {
  brand: 'bg-pos-primary-light text-pos-primary',
  gold: 'bg-pos-warning-bg text-pos-warning',
  blue: 'bg-pos-primary-light text-pos-primary',
  rose: 'bg-pos-danger-bg text-pos-danger',
  slate: 'bg-pos-surface-elevated text-pos-text-secondary',
}

const PERIODS = [
  { key: 'month', label: 'This month' },
  { key: '30d', label: 'Last 30 days' },
  { key: 'all', label: 'All time' },
]

function inPeriod(value, period) {
  const day = dateKey(value)
  if (period === 'all') return true
  if (period === '30d') return day >= dateKey(addDays(new Date(), -30))
  return day.slice(0, 7) === dateKey(new Date()).slice(0, 7)
}

export default function Expenses() {
  const navigate = useNavigate()
  const toast = useToast()
  const expenses = useAppStore((s) => s.expenses)
  const expenseCategories = useAppStore((s) => s.expenseCategories)
  const activeCompanyId = useAppStore((s) => s.activeCompanyId)
  const addExpenseCategory = useAppStore((s) => s.addExpenseCategory)
  const deleteExpense = useAppStore((s) => s.deleteExpense)
  const duplicateExpense = useAppStore((s) => s.duplicateExpense)

  const [tab, setTab] = useState('categories')
  const [query, setQuery] = useState('')
  const [period, setPeriod] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [categoryModal, setCategoryModal] = useState(false)
  const [categoryName, setCategoryName] = useState('')
  const [categoryError, setCategoryError] = useState('')
  const [deleting, setDeleting] = useState(null)

  const companyExpenses = useMemo(
    () => expenses.filter((expense) => inCompany(expense, activeCompanyId)),
    [expenses, activeCompanyId],
  )

  const q = query.trim().toLowerCase()
  const visible = useMemo(
    () =>
      companyExpenses
        .filter((expense) => inPeriod(expense.date, period))
        .filter((expense) => !categoryFilter || expense.category_id === categoryFilter)
        .filter((expense) => {
          if (!q) return true
          const text = `${expense.voucher_no} ${expense.category_name} ${expense.notes || ''} ${(expense.items || [])
            .map((item) => item.name)
            .join(' ')}`
          return text.toLowerCase().includes(q)
        })
        .sort((a, b) => new Date(b.date) - new Date(a.date)),
    [companyExpenses, period, categoryFilter, q],
  )

  const rowTotals = useMemo(() => {
    const total = visible.reduce((sum, expense) => sum + (Number(expense.total) || 0), 0)
    const units = visible.reduce(
      (sum, expense) => sum + (expense.items || []).reduce((n, item) => n + (Number(item.qty) || 0), 0),
      0,
    )
    return { total, units }
  }, [visible])

  const monthTotal = expenseMonthTotal(companyExpenses, 'date', new Date(), 'total')
  const allTime = companyExpenses.reduce((sum, expense) => sum + (Number(expense.total) || 0), 0)
  const categoryCards = useMemo(
    () => expenseCategoryTotals(companyExpenses, expenseCategories),
    [companyExpenses, expenseCategories],
  )
  const topCategory = categoryCards[0]

  const lineItems = useMemo(
    () =>
      flattenExpenseItems(visible)
        .filter((item) => {
          if (!q) return true
          return `${item.name} ${item.category_name} ${item.voucher_no}`.toLowerCase().includes(q)
        })
        .sort((a, b) => new Date(b.date) - new Date(a.date)),
    [visible, q],
  )

  const page = usePagination(visible, 10)
  const itemPage = usePagination(lineItems, 12)

  const saveCategory = () => {
    try {
      const category = addExpenseCategory({ name: categoryName })
      toast.success('Category added', `${category.name} is ready for expense vouchers.`)
      setCategoryFilter(category.id)
      setCategoryModal(false)
      setCategoryName('')
      setCategoryError('')
    } catch (err) {
      setCategoryError(err.message)
    }
  }

  const confirmDelete = () => {
    if (!deleting) return
    deleteExpense(deleting.id)
    toast.success('Voucher deleted', `${deleting.voucher_no} removed from the expense book.`)
    setDeleting(null)
  }

  const duplicate = (expense) => {
    const result = duplicateExpense(expense.id)
    if (!result.ok) {
      toast.error('Could not duplicate', result.error)
      return
    }
    toast.success('Voucher duplicated', `${result.expense.voucher_no} created as a copy.`)
  }

  return (
    <div className="pb-4">
      <PageHeader
        title={t("Expenses")}
        description={t("Every business cost, filed by category with voucher numbers and split payments.")}
        actions={
          <>
            <Button variant="secondary" size="sm" icon={Layers} onClick={() => setCategoryModal(true)}>{t("Add category")}</Button>
            <Button variant="primary" size="sm" icon={Plus} onClick={() => navigate('/expenses/new')}>{t("Add Expenses")}</Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t("This month")} value={fmtINR(monthTotal)} hint={t("Expense spend in the current month")} icon={CalendarDays} accent="brand" />
        <StatCard label={t("All time")} value={fmtINR(allTime)} hint={`${companyExpenses.length} vouchers on record`} icon={Wallet} accent="gold" />
        <StatCard label={t("Shown total")} value={fmtINR(rowTotals.total)} hint={`${visible.length} vouchers · ${fmtQty(rowTotals.units)} units`} icon={ReceiptText} accent="blue" />
        <StatCard
          label={t("Top category")}
          value={topCategory ? t(topCategory.name) : '—'}
          hint={topCategory ? t(`${fmtINR(topCategory.total)} across ${topCategory.count} vouchers`) : t('Add your first voucher')}
          icon={Layers}
          accent="rose"
        />
      </div>

      <div className="mt-5 card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-pos-border px-3 py-2.5">
          <div className="flex rounded-lg bg-pos-surface-elevated p-0.5">
            {[
              { key: 'categories', label: 'Categories' },
              { key: 'items', label: 'Items' },
            ].map((entry) => (
              <button
                key={entry.key}
                type="button"
                onClick={() => setTab(entry.key)}
                className={cx(
                  'rounded-md px-3 py-1.5 text-[12.5px] font-semibold transition-colors',
                  tab === entry.key ? 'bg-pos-surface text-pos-text-main shadow-card' : 'text-pos-text-secondary hover:text-pos-text-main',
                )}
              >
                {t(entry.label)}
              </button>
            ))}
          </div>

          <div className="ml-auto flex flex-1 flex-wrap items-center justify-end gap-2">
            <Select
              className="!w-auto !py-1.5 text-[12.5px]"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label={t("Filter by category")}
            >
              <option value="">{t("All categories")}</option>
              {expenseCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {t(category.name)}
                </option>
              ))}
            </Select>
            <Select
              className="!w-auto !py-1.5 text-[12.5px]"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              aria-label={t("Filter by period")}
            >
              {PERIODS.map((entry) => (
                <option key={entry.key} value={entry.key}>
                  {t(entry.label)}
                </option>
              ))}
            </Select>
            <SearchInput value={query} onChange={setQuery} placeholder={t("Search vouchers, items…")} className="w-full sm:w-60" />
          </div>
        </div>

        {tab === 'categories' ? (
          <>
            <div className="grid gap-2.5 border-b border-pos-border bg-pos-surface-elevated/60 p-3 sm:grid-cols-2 xl:grid-cols-4">
              {categoryCards.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => navigate(`/expenses/new?category=${category.id}`)}
                  className={cx(
                    'flex items-center gap-2.5 rounded-lg border bg-pos-surface px-3 py-2.5 text-left transition-all hover:shadow-card',
                    categoryFilter === category.id ? 'border-pos-primary ring-2 ring-brand-500/15' : 'border-pos-border',
                  )}
                >
                  <span
                    className={cx(
                      'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                      COLORS[category.color] || COLORS.slate,
                    )}
                  >
                    <ReceiptText className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] font-semibold text-pos-text-main">{t(category.name)}</span>
                    <span className="block text-[10.5px] text-pos-text-muted">{category.count}{' '}{t("vouchers")}</span>
                  </span>
                  <span className="num text-[12px] font-semibold text-pos-text-main">{fmtINR(category.total)}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => setCategoryModal(true)}
                className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-pos-border bg-pos-surface px-3 py-2.5 text-[12.5px] font-semibold text-pos-text-secondary transition-colors hover:border-pos-primary hover:text-pos-primary"
              >
                <Plus className="h-4 w-4" />{t("New category")}</button>
            </div>

            <DataTable
              columns={[
                {
                  key: 'voucher',
                  header: 'Voucher',
                  cell: (expense) => (
                    <div>
                      <p className="font-mono text-[12px] font-semibold text-pos-text-main">{expense.voucher_no}</p>
                      <p className="text-[10.5px] text-pos-text-muted">
                        {formatDate(expense.date)} · {formatTime(expense.date)}
                      </p>
                    </div>
                  ),
                },
                {
                  key: 'category',
                  header: 'Category',
                  cell: (expense) => <span className="text-[12px] text-pos-text-secondary">{t(expense.category_name)}</span>,
                },
                {
                  key: 'items',
                  header: 'Billed items',
                  cell: (expense) => (
                    <div className="max-w-[220px]">
                      <p className="truncate text-[12px] text-pos-text-secondary">
                        {(expense.items || [])[0]?.name || t('No item')}
                        {(expense.items || []).length > 1 ? ` +${expense.items.length - 1}` : ''}
                      </p>
                      <p className="text-[10.5px] text-pos-text-muted">
                        {(expense.items || []).reduce((n, item) => n + (Number(item.qty) || 0), 0)}{' '}{t("qty")}</p>
                    </div>
                  ),
                },
                {
                  key: 'payment',
                  header: 'Payment',
                  cell: (expense) => <Badge tone="neutral">{expense.payment_type || 'Cash'}</Badge>,
                },
                {
                  key: 'total',
                  header: 'Total',
                  align: 'right',
                  cell: (expense) => <span className="num text-[12.5px] font-semibold text-pos-text-main">{fmtINR(expense.total)}</span>,
                },
                {
                  key: 'actions',
                  header: '',
                  align: 'right',
                  cell: (expense) => (
                    <div className="flex justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => navigate(`/expenses/${expense.id}/edit`)}
                        className="btn-icon h-7 w-7"
                        aria-label={t('Edit {name}').replace('{name}', expense.voucher_no)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicate(expense)}
                        className="btn-icon h-7 w-7"
                        aria-label={t('Duplicate {name}').replace('{name}', expense.voucher_no)}
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleting(expense)}
                        className="btn-icon h-7 w-7 hover:!bg-pos-danger-bg hover:!text-pos-danger"
                        aria-label={t('Delete {name}').replace('{name}', expense.voucher_no)}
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
                  icon={SearchX}
                  title={t("No expense vouchers match")}
                  description={t("Clear the filters or record a new expense voucher.")}
                  actionLabel="Add Expenses"
                  onAction={() => navigate('/expenses/new')}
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
              label={t("vouchers")}
            />
          </>
        ) : (
          <>
            <DataTable
              columns={[
                {
                  key: 'name',
                  header: 'Item',
                  cell: (item) => (
                    <div>
                      <p className="text-[12.5px] font-semibold text-pos-text-main">{item.name}</p>
                      <p className="text-[10.5px] text-pos-text-muted">{t(item.category_name)}</p>
                    </div>
                  ),
                },
                {
                  key: 'voucher',
                  header: 'Voucher',
                  cell: (item) => (
                    <div>
                      <p className="font-mono text-[11.5px] text-pos-text-secondary">{item.voucher_no}</p>
                      <p className="text-[10.5px] text-pos-text-muted">{formatDate(item.date)}</p>
                    </div>
                  ),
                },
                { key: 'qty', header: 'Qty', align: 'right', cell: (item) => <span className="num text-[12px]">{fmtQty(item.qty)}</span> },
                { key: 'rate', header: 'Rate', align: 'right', cell: (item) => <span className="num text-[12px]">{fmtINR(item.rate)}</span> },
                {
                  key: 'amount',
                  header: 'Amount',
                  align: 'right',
                  cell: (item) => <span className="num text-[12.5px] font-semibold text-pos-text-main">{fmtINR(item.amount)}</span>,
                },
                { key: 'payment', header: 'Paid by', cell: (item) => <Badge tone="neutral">{item.payment_type || 'Cash'}</Badge> },
              ]}
              rows={itemPage.pageRows}
              empty={
                <EmptyState
                  icon={SearchX}
                  title={t("No billed items match")}
                  description={t("Expense line items appear here once a voucher is saved.")}
                  compact
                />
              }
            />
            <Pagination
              page={itemPage.page}
              totalPages={itemPage.totalPages}
              onChange={itemPage.setPage}
              total={itemPage.total}
              pageSize={12}
              label={t("items")}
            />
          </>
        )}
      </div>

      <Modal
        open={categoryModal}
        onClose={() => setCategoryModal(false)}
        title={t("Add expense category")}
        description={t("Categories group vouchers for the expense report and category totals.")}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCategoryModal(false)}>{t("Cancel")}</Button>
            <Button variant="primary" onClick={saveCategory}>{t("Add category")}</Button>
          </>
        }
      >
        <Input
          label={t("Category name")}
          required
          value={categoryName}
          onChange={(e) => setCategoryName(e.target.value)}
          placeholder={t("e.g. Electricity, Rent, Petrol")}
          error={categoryError}
          autoFocus
        />
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        title={t('Delete {name}?').replace('{name}', deleting?.voucher_no || t('this voucher'))}
        description={t("The expense voucher and its category totals will be removed. This cannot be undone.")}
        confirmLabel={t("Delete voucher")}
      />
    </div>
  )
}
