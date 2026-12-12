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
 * @param {object} line { price, qty, discountPct, discountAmount, gstRate, inclusive }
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
  // A line discount can be entered either as a percentage or as a flat rupee
  // amount (already converted to paise at the edge). A flat amount wins when
  // supplied, so switching mode never mixes the two.
  const flat = Number(line.discountAmount)
  const discount = Number.isFinite(flat) && flat > 0
    ? Math.min(gross, round(flat))
    : Math.min(gross, round((gross * (Number(line.discountPct) || 0)) / 100))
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
 * Complete bill calculation. Line discounts are applied inside `calcLine`.
 * An optional overall (bill-level) discount is allocated proportionally across
 * lines, so the GST of every line stays proportional to what was actually
 * charged, and the allocations always add up to the bill discount exactly.
 *
 * @param {Array} items  [{ price, qty, discountPct, discountAmount, gstRate }]
 * @param {object} opts  { inclusive, roundOff, billDiscountPct, billDiscountAmount }
 */
export function computeBillTotals(items, opts = {}) {
  const inclusive = Boolean(opts.inclusive)
  const lines = (items || []).map((item) => {
    const base = calcLine({ ...item, inclusive })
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

  const gross = lines.reduce((s, l) => s + l.gross, 0)
  const subtotal = lines.reduce((s, l) => s + l.net, 0)
  const itemDiscount = lines.reduce((s, l) => s + l.discount, 0)

  let billDiscount = 0
  if (Number(opts.billDiscountPct) > 0) {
    billDiscount = round((subtotal * Number(opts.billDiscountPct)) / 100)
  } else if (Number(opts.billDiscountAmount) > 0) {
    billDiscount = round(Number(opts.billDiscountAmount))
  }
  billDiscount = Math.max(0, Math.min(subtotal, billDiscount))
  // The effective percentage is what the printed bill shows, whichever way
  // the cashier entered the reduction.
  const billDiscountPct = subtotal
    ? Math.round((billDiscount / subtotal) * 10000) / 100
    : 0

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
  // Round-off stays separate so the books still balance regardless of direction.
  const charged = taxable + tax
  const roundOffMode = opts.roundOffMode || (opts.roundOff ? 'nearest' : 'none')
  const roundOff =
    roundOffMode === 'up'
      ? Math.ceil(charged / 100) * 100 - charged
      : roundOffMode === 'down'
        ? Math.floor(charged / 100) * 100 - charged
        : roundOffMode === 'nearest'
          ? Math.round(charged / 100) * 100 - charged
          : 0

  return {
    lines,
    gross,
    subtotal,
    itemDiscount,
    billDiscount,
    billDiscountPct,
    taxable,
    tax,
    roundOff,
    total: charged + roundOff,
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
