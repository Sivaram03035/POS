/** Reporting: every figure shown in Dashboard / Reports is derived here. */
import { dateKey, lastNDays, lastNMonths, monthKey, monthLabel, todayKey } from '../utils/date.js'
import { cartTotals, saleProfit, saleCogs, paymentTotals } from './billingService.js'
import { stockValue, stockStatus } from './inventoryService.js'

export function inRange(value, fromKey, toKey) {
  const d = dateKey(value)
  if (fromKey && d < fromKey) return false
  if (toKey && d > toKey) return false
  return true
}

export function filterSales(sales, { from = '', to = '', payment = '', status = '', search = '', customerId = '', customerNameOf = null } = {}) {
  const q = String(search || '').trim().toLowerCase()
  return (sales || []).filter((s) => {
    if (!inRange(s.date, from, to)) return false
    if (payment && payment !== 'all') {
      const methods = new Set((s.payment?.splits || []).map((x) => x.method))
      if (!methods.has(payment)) return false
    }
    if (status && status !== 'all' && s.status !== status) return false
    if (customerId && s.customer_id !== customerId) return false
    if (q) {
      const customerName = s.customer_name || (typeof customerNameOf === 'function' ? customerNameOf(s.customer_id) : '')
      const hay = `${s.invoice_no} ${customerName}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
}

export function summarize(sales) {
  const bills = sales?.length || 0
  const revenue = (sales || []).reduce((s, x) => s + (x.total || 0), 0)
  const tax = (sales || []).reduce((s, x) => s + (x.tax || 0), 0)
  const discount = (sales || []).reduce((s, x) => s + (x.bill_discount || 0) + (x.item_discount || 0), 0)
  const taxable = (sales || []).reduce((s, x) => s + (x.taxable || 0), 0)
  const profit = (sales || []).reduce((s, x) => s + saleProfit(x), 0)
  return {
    bills,
    revenue,
    tax,
    taxable,
    discount,
    profit,
    avgBill: bills ? Math.round(revenue / bills) : 0,
    margin: taxable ? Math.round((profit / taxable) * 1000) / 10 : 0,
  }
}

export function salesForDay(sales, date = new Date()) {
  const key = todayKey(date)
  return (sales || []).filter((s) => dateKey(s.date) === key)
}

export function dailySeries(sales, days = 14, end = new Date()) {
  const keys = lastNDays(days, end)
  const map = new Map(keys.map((k) => [k, { key: k, revenue: 0, bills: 0 }]))
  ;(sales || []).forEach((s) => {
    const k = dateKey(s.date)
    const row = map.get(k)
    if (row) {
      row.revenue += s.total
      row.bills += 1
    }
  })
  return [...map.values()].map((r) => ({
    ...r,
    label: `${r.key.slice(8, 10)}/${r.key.slice(5, 7)}`,
    revenueRupees: Math.round(r.revenue) / 100,
  }))
}

export function monthlySeries(sales, months = 6, end = new Date()) {
  const keys = lastNMonths(months, end)
  const map = new Map(keys.map((k) => [k, { key: k, revenue: 0, bills: 0 }]))
  ;(sales || []).forEach((s) => {
    const k = monthKey(s.date)
    const row = map.get(k)
    if (row) {
      row.revenue += s.total
      row.bills += 1
    }
  })
  return [...map.values()].map((r) => ({ ...r, label: monthLabel(r.key), revenueRupees: Math.round(r.revenue) / 100 }))
}

export function topProducts(sales, limit = 5) {
  const map = new Map()
  ;(sales || []).forEach((s) =>
    s.items.forEach((it) => {
      const row = map.get(it.productId) || { productId: it.productId, name: it.name, name_ta: it.name_ta || '', qty: 0, revenue: 0, profit: 0 }
      row.qty += it.qty
      row.revenue += it.line_total
      row.profit += it.taxable - Math.round(it.cost_price * it.qty)
      row.name = it.name
      row.name_ta = it.name_ta || row.name_ta || ''
      map.set(it.productId, row)
    }),
  )
  return [...map.values()].sort((a, b) => b.revenue - a.revenue).slice(0, limit)
}

export function paymentBreakdown(sales) {
  const totals = paymentTotals(sales)
  const all = (sales || []).reduce((s, x) => s + x.total, 0)
  return [
    { key: 'cash', label: 'Cash', amount: totals.cash, count: (sales || []).filter((s) => s.payment?.method === 'cash').length },
    { key: 'upi', label: 'UPI', amount: totals.upi, count: (sales || []).filter((s) => s.payment?.method === 'upi').length },
    { key: 'card', label: 'Card', amount: totals.card, count: (sales || []).filter((s) => s.payment?.method === 'card').length },
  ].map((r) => ({ ...r, pct: all ? Math.round((r.amount / all) * 1000) / 10 : 0 }))
}

export function categorySales(sales, products) {
  const catById = new Map((products || []).map((p) => [p.id, p.category || 'Uncategorised']))
  const map = new Map()
  ;(sales || []).forEach((s) =>
    s.items.forEach((it) => {
      const cat = catById.get(it.productId) || 'Removed products'
      const row = map.get(cat) || { category: cat, qty: 0, revenue: 0, tax: 0 }
      row.qty += it.qty
      row.revenue += it.line_total
      row.tax += it.tax
      map.set(cat, row)
    }),
  )
  return [...map.values()].sort((a, b) => b.revenue - a.revenue)
}

export function productSalesRows(sales, products) {
  const productById = new Map((products || []).map((p) => [p.id, p]))
  const map = new Map()
  ;(sales || []).forEach((s) =>
    s.items.forEach((it) => {
      const row = map.get(it.productId) || {
        productId: it.productId,
        name: it.name,
        name_ta: it.name_ta || productById.get(it.productId)?.name_ta || '',
        sku: it.sku,
        category: productById.get(it.productId)?.category || '—',
        qty: 0,
        revenue: 0,
        taxable: 0,
        tax: 0,
        discount: 0,
        cogs: 0,
        bills: new Set(),
      }
      row.qty += it.qty
      row.revenue += it.line_total
      row.taxable += it.taxable
      row.tax += it.tax
      row.discount += Number(it.discount_amount) || 0
      row.cogs += Math.round(it.cost_price * it.qty)
      row.bills.add(s.id)
      map.set(it.productId, row)
    }),
  )
  return [...map.values()]
    .map((r) => ({
      ...r,
      bills: r.bills.size,
      profit: r.taxable - r.cogs,
      margin: r.taxable ? Math.round(((r.taxable - r.cogs) / r.taxable) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue)
}

export function dailyRows(sales, days = 30) {
  const rev = new Map()
  ;(sales || []).forEach((s) => {
    const k = dateKey(s.date)
    const row = rev.get(k) || { date: k, bills: 0, revenue: 0, tax: 0, discount: 0, units: 0 }
    row.bills += 1
    row.revenue += s.total
    row.tax += s.tax
    row.discount += (s.bill_discount || 0) + (s.item_discount || 0)
    row.units += s.items.reduce((u, i) => u + i.qty, 0)
    rev.set(k, row)
  })
  // `revenue` stays in paise for tables and exports; `revenueRupees` is what
  // the charts plot (Recharts needs plain numbers, not paise).
  return [...rev.values()]
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, days)
    .map((r) => ({
      ...r,
      label: `${r.date.slice(8, 10)}/${r.date.slice(5, 7)}`,
      revenueRupees: Math.round(r.revenue) / 100,
    }))
}

export function monthlyRows(sales) {
  const map = new Map()
  ;(sales || []).forEach((s) => {
    const k = monthKey(s.date)
    const row = map.get(k) || { month: k, label: monthLabel(k), bills: 0, revenue: 0, tax: 0, units: 0 }
    row.bills += 1
    row.revenue += s.total
    row.tax += s.tax
    row.units += s.items.reduce((u, i) => u + i.qty, 0)
    map.set(k, row)
  })
  return [...map.values()]
    .sort((a, b) => (a.month < b.month ? 1 : -1))
    .map((r) => ({ ...r, revenueRupees: Math.round(r.revenue) / 100 }))
}

export function profitRows(sales, products) {
  return productSalesRows(sales, products).map((r) => ({
    ...r,
    cost: r.cogs,
    profit: r.profit,
  }))
}

export function gstSummary(sales) {
  const map = new Map()
  ;(sales || []).forEach((s) =>
    s.items.forEach((it) => {
      const rate = Number(it.gst_rate) || 0
      const row = map.get(rate) || { rate, taxable: 0, tax: 0, gross: 0 }
      row.taxable += it.taxable
      row.tax += it.tax
      row.gross = row.taxable + row.tax
      map.set(rate, row)
    }),
  )
  return [...map.values()].sort((a, b) => a.rate - b.rate)
}

export function purchaseRows(purchases, suppliers) {
  const supById = new Map((suppliers || []).map((s) => [s.id, s.name]))
  return (purchases || [])
    .map((p) => ({
      ...p,
      supplier_name: p.supplier_name || supById.get(p.supplier_id) || '—',
      qty: p.items.reduce((s, i) => s + i.qty, 0),
    }))
    .sort((a, b) => new Date(b.date) - new Date(a.date))
}

export function inventoryRows(products, settings) {
  return (products || [])
    .map((p) => ({
      ...p,
      status: stockStatus(p, settings),
      cost_value: p.stock * p.purchase_price,
      retail_value: p.stock * p.selling_price,
    }))
    .sort((a, b) => b.cost_value - a.cost_value)
}

export function lowStockRows(products, settings) {
  return inventoryRows(products, settings).filter((p) => p.status !== 'ok').sort((a, b) => a.stock - b.stock)
}

export function dashboardData({ sales, products, customers, purchases, returns, settings }) {
  const today = todayKey()
  const todaySales = salesForDay(sales, new Date())
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  const yday = summarize(salesForDay(sales, yesterday))
  const todaySum = summarize(todaySales)
  const monthKeyNow = monthKey(new Date())
  const monthSales = (sales || []).filter((s) => monthKey(s.date) === monthKeyNow)
  const monthSum = summarize(monthSales)
  const all = summarize(sales)

  const pct = (curr, prev) => (prev ? Math.round(((curr - prev) / prev) * 1000) / 10 : curr ? 100 : 0)

  return {
    today: todaySum,
    todayBills: todaySales.length,
    comparedToYesterday: pct(todaySum.revenue, yday.revenue),
    month: monthSum,
    allTime: all,
    yesterdayRevenue: yday.revenue,
    bills: all.bills,
    todayKey: today,
    productCount: products.length,
    stockValue: stockValue(products),
    lowStock: products.filter((p) => stockStatus(p, settings) !== 'ok'),
    customers: customers.length,
    recent: sales
      .slice()
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 7),
    topProducts: topProducts(sales, 5),
    daily: dailySeries(sales, 14),
    monthly: monthlySeries(sales, 6),
    payments: paymentBreakdown(sales),
    purchases: purchases?.length || 0,
    returns: returns?.length || 0,
    returnValue: (returns || []).reduce((s, r) => s + r.refund, 0),
    avgBill: all.avgBill,
  }
}

export { saleCogs, saleProfit, cartTotals }
