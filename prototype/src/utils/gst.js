/**
 * GST / tax engine. All inputs and outputs are integer paise.
 *
 * Prices are treated as tax-EXCLUSIVE by default (Indian retail norm for
 * back-office figures). If a store configures tax-inclusive pricing, the
 * taxable value is back-calculated from the gross amount.
 */

export const GST_RATES = [0, 5, 12, 18, 28]

const round = Math.round

/**
 * Tax a single line.
 * @param {object} line { price, qty, discountPct, gstRate, inclusive }
 * @returns {{gross:number, discount:number, net:number, taxable:number, tax:number, total:number}}
 */
export function calcLine(line) {
  // Purchases carry their unit cost as `purchase_price`; sales use `price`.
  // Accept either so a missing key can never silently price a line at zero.
  const rawPrice = line.price ?? line.purchase_price ?? line.selling_price ?? 0
  const price = Math.max(0, round(rawPrice || 0))
  const qty = Math.max(0, Number(line.qty) || 0)
  const rate = Math.max(0, Number(line.gstRate) || 0)
  const gross = round(price * qty)
  const discount = Math.min(gross, round((gross * (Number(line.discountPct) || 0)) / 100))
  const net = gross - discount

  let taxable
  let tax
  if (line.inclusive) {
    taxable = round((net * 100) / (100 + rate))
    tax = net - taxable
  } else {
    taxable = net
    tax = round((net * rate) / 100)
  }
  return { gross, discount, net, taxable, tax, total: taxable + tax }
}

/**
 * Complete bill calculation, including a bill-level discount that is allocated
 * across lines so the GST of every line stays proportional.
 *
 * @param {Array} items  [{ price, qty, discountPct, gstRate }]
 * @param {object} opts  { billDiscountPct, billDiscountAmount, inclusive }
 */
export function computeBillTotals(items, opts = {}) {
  const inclusive = Boolean(opts.inclusive)
  const lines = (items || []).map((item) => {
    const base = calcLine({ ...item, inclusive })
    // calcLine returns amounts only — keep the rate on the line so the
    // bill-discount pass below can re-tax it. Losing this was silently
    // producing 0% GST on every bill.
    return {
      ...base,
      gstRate: Number(item.gstRate) || 0,
      discountPct: Number(item.discountPct) || 0,
      discountAlloc: 0,
      finalTaxable: base.taxable,
      finalTax: base.tax,
      lineTotal: base.total,
    }
  })

  const subtotal = lines.reduce((s, l) => s + l.net, 0)
  const itemDiscount = lines.reduce((s, l) => s + l.discount, 0)

  let billDiscount = 0
  if (Number(opts.billDiscountPct) > 0) {
    billDiscount = round((subtotal * Number(opts.billDiscountPct)) / 100)
  } else if (Number(opts.billDiscountAmount) > 0) {
    billDiscount = Number(opts.billDiscountAmount)
  }
  billDiscount = Math.max(0, Math.min(subtotal, billDiscount))

  // proportional allocation; the rounding remainder goes to the last line so
  // the allocations always add up to the bill discount exactly
  let allocated = 0
  lines.forEach((line, i) => {
    if (!subtotal) return
    const isLast = i === lines.length - 1
    const share = isLast
      ? billDiscount - allocated
      : round((billDiscount * line.net) / subtotal)
    line.discountAlloc = share
    allocated += share
  })

  lines.forEach((line) => {
    const net = line.net - line.discountAlloc
    if (inclusive) {
      line.finalTaxable = round((net * 100) / (100 + (Number(line.gstRate) || 0)))
      line.finalTax = net - line.finalTaxable
    } else {
      line.finalTaxable = net
      line.finalTax = round((net * (Number(line.gstRate) || 0)) / 100)
    }
    line.lineTotal = net + line.finalTax
  })

  const taxable = lines.reduce((s, l) => s + l.finalTaxable, 0)
  const tax = lines.reduce((s, l) => s + l.finalTax, 0)
  // Optional rupee round-off: the invoice total is nudged to the nearest ₹1
  // and the difference is carried as its own line so the books still balance.
  const gross = taxable + tax
  const roundOff = opts.roundOff ? Math.round(gross / 100) * 100 - gross : 0

  return {
    lines,
    subtotal,
    itemDiscount,
    billDiscount,
    taxable,
    tax,
    roundOff,
    total: gross + roundOff,
  }
}

/** Group amount + tax by GST rate for invoice display. */
export function gstBreakdown(lines) {
  const map = new Map()
  ;(lines || []).forEach((l) => {
    const rate = Number(l.gstRate) || 0
    const row = map.get(rate) || { rate, taxable: 0, tax: 0, total: 0 }
    row.taxable += l.finalTaxable ?? l.taxable ?? 0
    row.tax += l.finalTax ?? l.tax ?? 0
    row.total = row.taxable + row.tax
    map.set(rate, row)
  })
  return [...map.values()].sort((a, b) => a.rate - b.rate)
}

/** Total GST charged on a list of stored sale/return items. */
export function sumTax(items) {
  return (items || []).reduce((s, i) => s + (Number(i.tax) || 0), 0)
}

export function effectiveGstRate(items) {
  const taxable = (items || []).reduce((s, i) => s + (Number(i.taxable) || 0), 0)
  const tax = sumTax(items)
  if (!taxable) return 0
  return Math.round((tax / taxable) * 10000) / 100
}
