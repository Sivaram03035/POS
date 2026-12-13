/**
 * Cash & Bank ledger derived from the documents the prototype already stores.
 * No separate manual cashbook: every receipt/payment is traceable to its
 * invoice, voucher or return, and the account split follows the payment type.
 */
import { dateKey } from '../utils/date.js'
import { inCompany } from './expenseService.js'

export function paymentAccount(name) {
  return /cash/i.test(String(name || '')) ? 'cash' : 'bank'
}

const METHOD_LABELS = {
  cash: 'Cash',
  card: 'Card',
  upi: 'UPI',
  cheque: 'Cheque',
  bank: 'Bank',
  'bank transfer': 'Bank Transfer',
}

function saleEntryMethod(method) {
  const raw = String(method || '').trim()
  if (!raw) return 'Bank'
  return METHOD_LABELS[raw.toLowerCase()] || raw
}

export function buildFinanceLedger({
  sales = [],
  purchases = [],
  returns = [],
  expenses = [],
  incomes = [],
  payments = [],
  customers = [],
  suppliers = [],
  companyId = '',
} = {}) {
  const customerById = new Map(customers.map((c) => [c.id, c.name]))
  const supplierById = new Map(suppliers.map((s) => [s.id, s.name]))
  const rows = []

  sales.forEach((sale) => {
    const isCredit = sale.payment?.method === 'debt'
    // A credit bill only reaches the cash book for the advance collected at
    // billing. Later installments arrive as collection rows below.
    const splits = sale.payment?.splits?.length
      ? sale.payment.splits
      : isCredit
        ? []
        : [{ method: sale.payment?.method || 'cash', amount: sale.total }]
    const party = customerById.get(sale.customer_id) || 'Customer not recorded'
    splits.forEach((split, index) => {
      rows.push({
        id: `sale-${sale.id}-${index}`,
        date: sale.date,
        kind: isCredit ? 'Debt advance' : 'Sale receipt',
        ref: sale.invoice_no,
        party,
        method: saleEntryMethod(split.method),
        account: paymentAccount(split.method),
        flow: 'in',
        amount: Number(split.amount) || 0,
      })
    })
    ;(sale.payment?.collections || []).forEach((collection, index) => {
      if (!(Number(collection.amount) > 0)) return
      rows.push({
        id: `sale-${sale.id}-collection-${index}`,
        date: collection.date || sale.date,
        kind: 'Debt collection',
        ref: sale.invoice_no,
        party,
        method: saleEntryMethod(collection.method),
        account: paymentAccount(collection.method),
        flow: 'in',
        amount: Number(collection.amount) || 0,
      })
    })
  })

  purchases.forEach((purchase) => {
    if (purchase.payment_status === 'pending') return
    rows.push({
      id: `purchase-${purchase.id}`,
      date: purchase.date,
      kind: 'Purchase payment',
      ref: purchase.purchase_no,
      party: purchase.supplier_name || supplierById.get(purchase.supplier_id) || 'Supplier',
      method: 'Bank',
      account: 'bank',
      flow: 'out',
      amount: Number(purchase.total) || 0,
    })
  })

  returns.forEach((ret) => {
    rows.push({
      id: `return-${ret.id}`,
      date: ret.date,
      kind: 'Sale refund',
      ref: ret.return_no,
      party: customerById.get(ret.customer_id) || 'Customer not recorded',
      method: ret.refund_method === 'cash' ? 'Cash' : 'Bank',
      account: paymentAccount(ret.refund_method),
      flow: 'out',
      amount: Number(ret.refund) || 0,
    })
  })

  ;(expenses || []).filter((expense) => inCompany(expense, companyId)).forEach((expense) => {
    const payments = expense.payments?.length
      ? expense.payments
      : [{ type_name: expense.payment_type || 'Cash', amount: expense.total }]
    payments.forEach((payment, index) => {
      rows.push({
        id: `expense-${expense.id}-${index}`,
        date: expense.date,
        kind: 'Expense payment',
        ref: expense.voucher_no,
        party: expense.category_name || 'Expense',
        method: payment.type_name || payment.payment_type || 'Cash',
        account: payment.account || paymentAccount(payment.type_name || payment.payment_type),
        flow: 'out',
        amount: Number(payment.amount) || 0,
      })
    })
  })

  ;(incomes || []).filter((income) => inCompany(income, companyId)).forEach((income) => {
    rows.push({
      id: `income-${income.id}`,
      date: income.date,
      kind: 'Other income',
      ref: income.voucher_no,
      party: income.category || 'Other income',
      method: income.payment_type || 'Cash',
      account: income.account || paymentAccount(income.payment_type),
      flow: 'in',
      amount: Number(income.amount) || 0,
    })
  })

  ;(payments || []).filter((payment) => inCompany(payment, companyId)).forEach((payment) => {
    rows.push({
      id: `manual-${payment.id}`,
      date: payment.date,
      kind: payment.direction === 'out' ? 'Payment out' : 'Payment in',
      ref: payment.voucher_no,
      party: payment.party_name || 'Party',
      method: payment.method || 'Cash',
      account: payment.account || paymentAccount(payment.method),
      flow: payment.direction === 'out' ? 'out' : 'in',
      amount: Number(payment.amount) || 0,
    })
  })

  return rows.sort((a, b) => new Date(b.date) - new Date(a.date))
}

export function financeSummary(entries, { openingCash = 0, openingBank = 0 } = {}) {
  let cash = Number(openingCash) || 0
  let bank = Number(openingBank) || 0
  let inflow = 0
  let outflow = 0
  ;(entries || []).forEach((entry) => {
    const amount = Number(entry.amount) || 0
    const sign = entry.flow === 'out' ? -1 : 1
    if (entry.flow === 'out') outflow += amount
    else inflow += amount
    if (entry.account === 'cash') cash += sign * amount
    else bank += sign * amount
  })
  return { cash, bank, inflow, outflow, total: cash + bank }
}

export function filterLedger(entries, { account = 'all', direction = 'all', search = '', from = '', to = '' } = {}) {
  const q = String(search || '').trim().toLowerCase()
  return (entries || []).filter((entry) => {
    if (account !== 'all' && entry.account !== account) return false
    if (direction !== 'all' && entry.flow !== direction) return false
    const day = dateKey(entry.date)
    if (from && day < from) return false
    if (to && day > to) return false
    if (q && !`${entry.ref} ${entry.party} ${entry.kind} ${entry.method}`.toLowerCase().includes(q)) return false
    return true
  })
}

/** Total of a document collection for the current month (paise). */
export function monthTotal(items, dateField = 'date', month = new Date(), amountField = 'total') {
  const prefix = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`
  return (items || []).reduce((sum, item) => {
    if (String(dateKey(item[dateField])).slice(0, 7) !== prefix) return sum
    return sum + (Number(item[amountField]) || 0)
  }, 0)
}
