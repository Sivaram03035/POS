/**
 * Parties are the unified address book over the existing customer and supplier
 * records. Keeping one source of truth means a party added from the overview is
 * immediately billable and a customer edited in the old screen stays in sync.
 */
import { inCompany } from './expenseService.js'
import { saleBalance } from './debtService.js'

export function partyLabel(kind, balance) {
  if (balance > 0) return kind === 'supplier' ? "You'll Give" : "You'll Get"
  if (balance < 0) return kind === 'supplier' ? "You'll Get" : "You'll Give"
  return 'Settled'
}

function latest(dates) {
  return dates.filter(Boolean).sort((a, b) => new Date(b) - new Date(a))[0] || null
}

/** Build the unified party list with balances and last activity. */
export function partyRows({
  customers = [],
  suppliers = [],
  sales = [],
  purchases = [],
  returns = [],
  companyId = '',
} = {}) {
  const customerActivity = new Map()
  sales.forEach((sale) => {
    if (!sale.customer_id) return
    const list = customerActivity.get(sale.customer_id) || []
    list.push(sale.date)
    customerActivity.set(sale.customer_id, list)
  })
  returns.forEach((ret) => {
    if (!ret.customer_id) return
    const list = customerActivity.get(ret.customer_id) || []
    list.push(ret.date)
    customerActivity.set(ret.customer_id, list)
  })

  const supplierActivity = new Map()
  purchases.forEach((purchase) => {
    const list = supplierActivity.get(purchase.supplier_id) || []
    list.push(purchase.date)
    supplierActivity.set(purchase.supplier_id, list)
  })

  const pendingBySupplier = new Map()
  purchases.forEach((purchase) => {
    if (purchase.payment_status === 'paid') return
    pendingBySupplier.set(
      purchase.supplier_id,
      (pendingBySupplier.get(purchase.supplier_id) || 0) + (Number(purchase.total) || 0),
    )
  })

  const returnedByCustomer = new Map()
  returns.forEach((ret) => {
    if (!ret.customer_id) return
    returnedByCustomer.set(
      ret.customer_id,
      (returnedByCustomer.get(ret.customer_id) || 0) + (Number(ret.refund) || 0),
    )
  })

  // Unpaid credit bills are the customer's real receivable; the old balance
  // only counted the opening balance and refunds, so debtors showed as settled.
  const dueByCustomer = new Map()
  sales.forEach((sale) => {
    if (!sale.customer_id) return
    const due = saleBalance(sale)
    if (due > 0) dueByCustomer.set(sale.customer_id, (dueByCustomer.get(sale.customer_id) || 0) + due)
  })

  const customerRows = customers
    .filter((party) => inCompany(party, companyId))
    .map((party) => {
      const balance =
        (Number(party.opening_balance) || 0) +
        (dueByCustomer.get(party.id) || 0) -
        (returnedByCustomer.get(party.id) || 0)
      return {
        ...party,
        kind: 'customer',
        balance,
        balance_label: partyLabel('customer', balance),
        last_activity: latest(customerActivity.get(party.id) || []),
      }
    })

  const supplierRows = suppliers
    .filter((party) => inCompany(party, companyId))
    .map((party) => {
      const balance = (Number(party.opening_balance) || 0) + (pendingBySupplier.get(party.id) || 0)
      return {
        ...party,
        kind: 'supplier',
        balance,
        balance_label: partyLabel('supplier', balance),
        last_activity: latest(supplierActivity.get(party.id) || []),
      }
    })

  return [...customerRows, ...supplierRows].sort((a, b) => {
    if (b.balance !== a.balance) return b.balance - a.balance
    return a.name.localeCompare(b.name)
  })
}

export function partyKpis(rows) {
  const receivables = rows
    .filter((row) => row.balance > 0 && (row.kind === 'customer' || row.balance_label === "You'll Get"))
    .reduce((sum, row) => sum + row.balance, 0)
  const payables = rows
    .filter((row) => row.balance > 0 && (row.kind === 'supplier' || row.balance_label === "You'll Give"))
    .reduce((sum, row) => sum + row.balance, 0)
  return {
    receivables,
    payables,
    customers: rows.filter((row) => row.kind === 'customer').length,
    suppliers: rows.filter((row) => row.kind === 'supplier').length,
  }
}

/** A single chronological feed for the Parties → Transactions tab. */
export function partyTransactionRows({
  sales = [],
  purchases = [],
  returns = [],
  expenses = [],
  incomes = [],
  customers = [],
  suppliers = [],
  companyId = '',
} = {}) {
  const customerById = new Map(customers.map((c) => [c.id, c.name]))
  const supplierById = new Map(suppliers.map((s) => [s.id, s.name]))
  const rows = []

  sales.forEach((sale) => {
    rows.push({
      id: `sale-${sale.id}`,
      date: sale.date,
      type: 'Sale invoice',
      ref: sale.invoice_no,
      party: customerById.get(sale.customer_id) || 'Customer not recorded',
      flow: 'in',
      amount: sale.total,
      tone: 'green',
    })
  })
  purchases.forEach((purchase) => {
    rows.push({
      id: `purchase-${purchase.id}`,
      date: purchase.date,
      type: 'Purchase bill',
      ref: purchase.purchase_no,
      party: purchase.supplier_name || supplierById.get(purchase.supplier_id) || 'Supplier',
      flow: 'out',
      amount: purchase.total,
      tone: 'gold',
    })
  })
  returns.forEach((ret) => {
    rows.push({
      id: `return-${ret.id}`,
      date: ret.date,
      type: 'Credit note',
      ref: ret.return_no,
      party: customerById.get(ret.customer_id) || 'Customer not recorded',
      flow: 'out',
      amount: ret.refund,
      tone: 'red',
    })
  })
  ;(expenses || []).filter((expense) => inCompany(expense, companyId)).forEach((expense) => {
    rows.push({
      id: `expense-${expense.id}`,
      date: expense.date,
      type: 'Expense',
      ref: expense.voucher_no,
      party: expense.category_name || 'Expense',
      flow: 'out',
      amount: expense.total,
      tone: 'rose',
    })
  })
  ;(incomes || []).filter((income) => inCompany(income, companyId)).forEach((income) => {
    rows.push({
      id: `income-${income.id}`,
      date: income.date,
      type: 'Other income',
      ref: income.voucher_no,
      party: income.category || 'Other income',
      flow: 'in',
      amount: income.amount,
      tone: 'blue',
    })
  })

  return rows.sort((a, b) => new Date(b.date) - new Date(a.date))
}
