/**
 * Expense voucher maths.
 *
 * Every amount here is integer paise. The UI keeps rate / discount / charge
 * inputs as rupee strings and converts once, here, so totals can never drift
 * between the form preview, the saved document and the list.
 */
import { mulPaise } from '../utils/currency.js'
import { padNumber } from '../utils/invoice.js'

/** Build EXP-2026-0001 style voucher numbers. */
export function buildVoucherNo(prefix, number, date = new Date()) {
  const year = new Date(date).getFullYear()
  return `${String(prefix || 'EXP').trim().toUpperCase()}-${year}-${padNumber(number, 4)}`
}

/**
 * Find the next free voucher number for a document collection.
 * Numbers are scanned from the stored values so imports / restores never clash.
 */
export function nextVoucherNumber(items, { field = 'voucher_no', prefix = 'EXP', date = new Date(), ignoreId = null } = {}) {
  const used = new Set()
  let max = 0
  ;(items || []).forEach((item) => {
    if (ignoreId && item.id === ignoreId) return
    const value = item?.[field]
    if (typeof value !== 'string') return
    used.add(value)
    const tail = Number(value.split('-').pop())
    if (Number.isFinite(tail)) max = Math.max(max, tail)
  })
  let n = max + 1
  let no = buildVoucherNo(prefix, n, date)
  for (let guard = 0; guard < 10000 && used.has(no); guard += 1) {
    n += 1
    no = buildVoucherNo(prefix, n, date)
  }
  return no
}

/**
 * Totals for an expense voucher draft.
 *
 * @param {object} input
 *   items: [{ name, qty, rate }]  rate is paise per unit
 *   gstEnabled, gstRate, discount (paise), charges (paise), roundOff
 */
export function computeExpenseTotals(input = {}) {
  const items = Array.isArray(input.items) ? input.items : []
  const lines = items.map((item) => ({
    name: String(item.name || '').trim(),
    qty: Number(item.qty) || 0,
    rate: Math.max(0, Math.round(Number(item.rate) || 0)),
    amount: mulPaise(Number(item.rate) || 0, Number(item.qty) || 0),
  }))
  const activeLines = lines.filter((line) => line.name || line.amount > 0)

  const subTotal = activeLines.reduce((sum, line) => sum + line.amount, 0)
  const totalQty = activeLines.reduce((sum, line) => sum + line.qty, 0)
  const gstRate = input.gstEnabled ? Math.max(0, Number(input.gstRate) || 0) : 0
  const taxAmount = Math.round((subTotal * gstRate) / 100)
  const discount = Math.max(0, Math.min(subTotal + taxAmount, Math.round(Number(input.discount) || 0)))
  const charges = Math.max(0, Math.round(Number(input.charges) || 0))
  const beforeRound = subTotal + taxAmount - discount + charges
  const roundOff = input.roundOff ? Math.round(beforeRound / 100) * 100 - beforeRound : 0
  const total = beforeRound + roundOff

  return {
    lines,
    activeLines,
    subTotal,
    totalQty,
    gstEnabled: Boolean(input.gstEnabled),
    gstRate,
    taxAmount,
    discount,
    charges,
    roundOff,
    total,
  }
}

/** Sum stored payment rows (paise). */
export function paymentTotal(payments) {
  return (payments || []).reduce((sum, p) => sum + Math.max(0, Math.round(Number(p.amount) || 0)), 0)
}

/** Validate the voucher before it reaches the store. */
export function validateExpenseDraft(draft, totals) {
  const errors = {}
  if (!draft.categoryId) errors.categoryId = 'Choose an expense category'
  const usable = (totals?.activeLines || []).filter((line) => line.name && line.amount > 0)
  if (!usable.length) errors.items = 'Add at least one billed item with an amount'
  if (!(totals?.total > 0)) errors.total = 'The voucher total must be greater than zero'
  const payments = (draft.payments || []).filter((p) => p.typeId && Number(p.amount) > 0)
  if (!payments.length) {
    errors.payments = 'Add how this expense was paid'
  } else if (paymentTotal(payments) !== totals?.total) {
    errors.payments = 'Payments must add up to the voucher total'
  }
  return errors
}

/** Flatten every expense line for the Items view. */
export function flattenExpenseItems(expenses) {
  const rows = []
  ;(expenses || []).forEach((expense) => {
    ;(expense.items || []).forEach((item, index) => {
      rows.push({
        ...item,
        key: `${expense.id}-${index}`,
        expenseId: expense.id,
        voucher_no: expense.voucher_no,
        date: expense.date,
        category_id: expense.category_id,
        category_name: expense.category_name,
        payment_type: expense.payment_type,
        company_id: expense.company_id,
      })
    })
  })
  return rows
}

/** Category cards with totals + counts, including categories with no spend. */
export function expenseCategoryTotals(expenses, categories) {
  const map = new Map()
  ;(categories || []).forEach((cat) => {
    map.set(cat.id, { ...cat, total: 0, count: 0 })
  })
  ;(expenses || []).forEach((expense) => {
    const key = expense.category_id || `unknown-${expense.category_name || 'other'}`
    const row =
      map.get(key) ||
      map.set(key, {
        id: key,
        name: expense.category_name || 'Uncategorised',
        color: 'slate',
        total: 0,
        count: 0,
      }).get(key)
    row.total += Number(expense.total) || 0
    row.count += 1
  })
  return [...map.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
}

/** Keep only records that belong to the active company (legacy rows are shared). */
export function inCompany(record, companyId) {
  if (!companyId) return true
  if (!record?.company_id) return true
  return record.company_id === companyId
}
