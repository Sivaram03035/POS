/**
 * Debt / installment ledger derived from sales.
 *
 * A debt bill stores the full invoice total on the sale but collects nothing at
 * billing time. `amount_paid` and `balance_due` track later collections, and
 * `due_date` defaults to one week after the invoice. Everything here is pure and
 * works in integer paise.
 */
import { dateKey } from '../utils/date.js'

export const DEBT_TERM_DAYS = 7
const DAY_MS = 24 * 60 * 60 * 1000

/** Default due date: a week after the invoice. */
export function debtDueDate(date = new Date(), days = DEBT_TERM_DAYS) {
  const due = new Date(date)
  due.setDate(due.getDate() + days)
  return due.toISOString()
}

/** Outstanding balance of a sale (0 for a normally paid bill). */
export function saleBalance(sale) {
  if (!sale) return 0
  if (sale.balance_due !== undefined && sale.balance_due !== null) {
    return Math.max(0, Math.round(Number(sale.balance_due) || 0))
  }
  if (sale.payment?.method === 'debt') {
    return Math.max(0, (Number(sale.total) || 0) - (Number(sale.amount_paid) || 0))
  }
  return 0
}

/** True when a bill was billed on credit, settled or not. */
export function isDebtSale(sale) {
  return sale?.payment?.method === 'debt' || Number(sale?.balance_due) > 0
}

export function debtDueFor(sale) {
  if (!sale) return ''
  if (sale.due_date) return sale.due_date
  return sale.date ? debtDueDate(sale.date) : ''
}

/** Whole days since the due date (negative while the debt is still in term). */
export function overdueDays(sale, now = new Date()) {
  const due = debtDueFor(sale)
  if (!due) return 0
  const dueDay = new Date(due)
  dueDay.setHours(0, 0, 0, 0)
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  return Math.floor((today.getTime() - dueDay.getTime()) / DAY_MS)
}

/**
 * Every credit bill with its collection state.
 * `status` is `paid`, `overdue` (past the one-week due date) or `open`.
 */
export function debtRows(sales, { now = new Date() } = {}) {
  return (sales || [])
    .filter((sale) => isDebtSale(sale))
    .map((sale) => {
      const total = Math.max(0, Number(sale.total) || 0)
      const balance = saleBalance(sale)
      const paid = Math.max(0, Math.min(total, total - balance))
      const days = balance > 0 ? overdueDays(sale, now) : 0
      const status = balance <= 0 ? 'paid' : days > 0 ? 'overdue' : 'open'
      return {
        ...sale,
        total,
        paid,
        balance,
        due_date: debtDueFor(sale),
        overdue_days: Math.max(0, days),
        status,
        is_week_overdue: status === 'overdue',
      }
    })
    .sort((a, b) => {
      const rank = { overdue: 0, open: 1, paid: 2 }
      if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status]
      return new Date(b.date) - new Date(a.date)
    })
}

/** Outstanding credit for one customer — shown in the billing screen. */
export function customerDebt(sales, customerId, now = new Date()) {
  if (!customerId) return { balance: 0, bills: 0, overdue: 0, overdueAmount: 0, oldestDue: null }
  const rows = debtRows(
    (sales || []).filter((sale) => sale.customer_id === customerId && saleBalance(sale) > 0),
    { now },
  )
  return {
    balance: rows.reduce((sum, row) => sum + row.balance, 0),
    bills: rows.length,
    overdue: rows.filter((row) => row.status === 'overdue').length,
    overdueAmount: rows
      .filter((row) => row.status === 'overdue')
      .reduce((sum, row) => sum + row.balance, 0),
    oldestDue: rows.reduce(
      (oldest, row) => (!oldest || dateKey(row.due_date) < dateKey(oldest) ? row.due_date : oldest),
      null,
    ),
  }
}

export function debtSummary(rows) {
  const open = (rows || []).filter((row) => row.balance > 0)
  return {
    bills: open.length,
    customers: new Set(open.map((row) => row.customer_id).filter(Boolean)).size,
    outstanding: open.reduce((sum, row) => sum + row.balance, 0),
    collected: (rows || []).reduce((sum, row) => sum + row.paid, 0),
    overdueCount: open.filter((row) => row.status === 'overdue').length,
    overdueAmount: open
      .filter((row) => row.status === 'overdue')
      .reduce((sum, row) => sum + row.balance, 0),
  }
}
