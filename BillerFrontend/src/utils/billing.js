/**
 * Billing engine — shelf prices are final.
 * All inputs and outputs are integer paise.
 *
 * Shelf prices are final: the price shown is what the customer pays.
 * Line and bill discounts reduce that amount before optional round-off.
 */

const round = Math.round

/**
 * Calculate a single line.
 * @param {object} line { price, qty, discountPct, discountAmount }
 * @returns {{gross:number, discount:number, net:number, total:number}}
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
  return { gross, discount, net, total: net }
}

/**
 * Complete bill calculation. Line discounts are applied inside `calcLine`.
 * An optional overall (bill-level) discount is allocated proportionally across
 * lines so the allocations always add up to the bill discount exactly.
 *
 * @param {Array} items  [{ price, qty, discountPct, discountAmount }]
 * @param {object} opts  { roundOff, roundOffMode, billDiscountPct, billDiscountAmount }
 */
export function computeBillTotals(items, opts = {}) {
  const lines = (items || []).map((item) => ({
    ...calcLine(item),
    discountPct: Number(item.discountPct) || 0,
    discountAlloc: 0,
    lineTotal: 0,
  }))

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
    line.lineTotal = line.net - share
  })

  const netTotal = subtotal - billDiscount
  const roundOffMode = opts.roundOffMode || (opts.roundOff ? 'nearest' : 'none')
  const roundOff =
    roundOffMode === 'up'
      ? Math.ceil(netTotal / 100) * 100 - netTotal
      : roundOffMode === 'down'
        ? Math.floor(netTotal / 100) * 100 - netTotal
        : roundOffMode === 'nearest'
          ? Math.round(netTotal / 100) * 100 - netTotal
          : 0

  return {
    lines,
    gross,
    subtotal,
    itemDiscount,
    billDiscount,
    billDiscountPct,
    netTotal,
    roundOff,
    total: netTotal + roundOff,
  }
}
