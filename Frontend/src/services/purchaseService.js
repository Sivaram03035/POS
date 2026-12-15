/**
 * Purchase-side helpers shared by the store, the Purchases screen and the
 * migration that repairs older records.
 *
 * Purchase lines are costed from the supplier's unit price (`purchase_price`)
 * rather than the shelf price, so every helper here works in paise.
 */
import { computeBillTotals } from '../utils/billing.js'

/** Line inputs for the billing engine from a stored purchase line. */
export function purchaseLineInputs(items) {
  return (items || []).map((it) => ({
    price: Number(it.purchase_price ?? it.price) || 0,
    qty: Number(it.qty) || 0,
    discountPct: 0,
  }))
}

/** Recompute a purchase's subtotal and per-line totals from its items. */
export function recomputePurchaseTotals(purchase) {
  const items = Array.isArray(purchase.items) ? purchase.items : []
  const inputs = purchaseLineInputs(items)
  if (!inputs.some((l) => l.price > 0)) return purchase
  const totals = computeBillTotals(inputs)
  return {
    ...purchase,
    items: items.map((it, i) => ({
      ...it,
      line_total: totals.lines[i].lineTotal,
    })),
    subtotal: totals.subtotal,
    total: totals.total,
  }
}

/**
 * Repairs purchase records whose totals were written as zero (an early build
 * priced purchase lines with the wrong key). Only broken rows are touched, so
 * correctly-stored purchases and hand-edited values stay exactly as they are.
 */
export function repairPurchases(purchases) {
  return (purchases || []).map((p) => {
    const items = Array.isArray(p.items) ? p.items : []
    const broken = !p.subtotal || !p.total || items.some((it) => !it.line_total)
    if (!broken) return p
    return recomputePurchaseTotals(p)
  })
}
