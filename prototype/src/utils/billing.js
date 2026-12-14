/**
 * Simple billing engine — no tax/GST.
 * All inputs and outputs are integer paise.
 *
 * Prices are always treated as tax-exclusive (the only mode now).
 * Line discounts reduce the taxable value before any tax (which is always 0).
 */

const round = Math.round

/**
 * Calculate a single line.
 * @param {object} line { price, qty, discountPct, discountAmount }
 * @returns {{gross:number, discount:number, net:number, taxable:number, tax:number, total:number}}
 */
export function calcLine(line) {
  const rawPrice = line.price ?? line.purchase_price ?? line.selling_price ?? 0
  const price = Math.max(0, round(rawPrice || 0))
  const qty = Math.max(0, Number(line.qty) || 0)
  const gross = round(price * qty)

  const flat = Number(line.discountAmount)
  const discount = Number.isFinite(flat) && flat > 0
    ? Math.min(gross, round(flat))
    : Math.min(gross, round((gross * (Number(line.discountPct) || 0)) / 100))

  const net = gross - discount
  // No tax ever
  return { gross, discount, net, taxable: net, tax: 0, total: net }
}

/**
 * Complete bill calculation. Line discounts are applied inside `calcLine`.
 * An optional overall (bill-level) discount is allocated proportionally across
 * lines so the allocations always add up to the bill discount exactly.
 *
 * @param {Array} items  [{ price, qty, discountPct, discountAmount }]
 * @param {object} opts  { roundOff, billDiscountPct, billDiscountAmount }
 */
export function computeBillTotals(items, opts = {}) {
  const lines = (items || []).map((item) => {
    const base = calcLine(item)
    return {
      ...base,
      discountPct: Number(item.discountPct) || 0,
      discountAlloc: 0,
      finalTaxable: base.taxable,
      finalTax: 0,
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
    line.finalTaxable = net
    line.finalTax = 0
    line.lineTotal = net
  })

  const taxable = lines.reduce((s, l) => s + l.finalTaxable, 0)
  const tax = 0
  const charged = taxable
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

/** Group amount by rate (always empty now, kept for API compatibility). */
export function gstBreakdown(_lines) {
  return []
}

/** Total tax charged on a list of stored sale/return items (always 0). */
export function sumTax(_items) {
  return 0
}

export function effectiveGstRate(_items) {
  return 0
}