/**
 * Purchase-side helpers shared by the store, the Purchases screen and the
 * migration that repairs older records.
 *
 * Purchase lines are costed from the supplier's unit price (`purchase_price`)
 * rather than the shelf price, so every helper here works in paise.
 */
import { computeBillTotals } from '../utils/gst.js'

/** Line inputs for the tax engine from a stored purchase line. */
export function purchaseLineInputs(items) {
  return (items || []).map((it) => ({
    price: Number(it.purchase_price ?? it.price) || 0,
    qty: Number(it.qty) || 0,
    gstRate: Number(it.gst_rate ?? it.gstRate) || 0,
    discountPct: 0,
  }))
}

/** Recompute a purchase's subtotal, GST and per-line totals from its items. */
export function recomputePurchaseTotals(purchase, settings) {
  const items = Array.isArray(purchase.items) ? purchase.items : []
  const inputs = purchaseLineInputs(items)
  if (!inputs.some((l) => l.price > 0)) return purchase
  const totals = computeBillTotals(inputs, { inclusive: Boolean(settings?.priceIncludesTax) })
  return {
    ...purchase,
    items: items.map((it, i) => ({
      ...it,
      taxable: totals.lines[i].finalTaxable,
      tax: totals.lines[i].finalTax,
      line_total: totals.lines[i].lineTotal,
    })),
    subtotal: totals.subtotal,
    tax: totals.tax,
    total: totals.total,
  }
}

/**
 * Repairs purchase records whose totals were written as zero (an early build
 * priced purchase lines with the wrong key). Only broken rows are touched, so
 * correctly-stored purchases and hand-edited values stay exactly as they are.
 */
export function repairPurchases(purchases, settings) {
  return (purchases || []).map((p) => {
    const items = Array.isArray(p.items) ? p.items : []
    const broken = !p.subtotal || !p.total || items.some((it) => !it.line_total)
    if (!broken) return p
    return recomputePurchaseTotals(p, settings)
  })
}
