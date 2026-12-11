/**
 * Inventory rules: stock status, valuation, adjustments and movement history.
 * All functions are pure; the store applies the returned arrays.
 */
import { daysUntil } from '../utils/date.js'

export const MOVEMENT_TYPES = {
  opening: { label: 'Opening stock', tone: 'neutral' },
  purchase: { label: 'Purchase', tone: 'green' },
  sale: { label: 'Sale', tone: 'blue' },
  return: { label: 'Sales return', tone: 'gold' },
  adjustment: { label: 'Adjustment', tone: 'neutral' },
  import: { label: 'Excel import', tone: 'neutral' },
}

export function movementMeta(type) {
  return MOVEMENT_TYPES[type] || MOVEMENT_TYPES.adjustment
}

/** Threshold in force for a product (per-product minimum wins). */
export function thresholdFor(product, settings) {
  const own = Number(product?.min_stock)
  if (Number.isFinite(own) && own >= 0) return own
  return Number(settings?.lowStockThreshold) || 5
}

export function stockStatus(product, settings) {
  const stock = Number(product?.stock) || 0
  const threshold = thresholdFor(product, settings)
  if (stock <= 0) return 'out'
  if (stock <= threshold) return 'low'
  return 'ok'
}

export const STOCK_META = {
  ok: { label: 'In stock', className: 'badge-green' },
  low: { label: 'Low stock', className: 'badge-gold' },
  out: { label: 'Out of stock', className: 'badge-red' },
}

export function expiryStatus(product) {
  if (!product?.expiry_date) return { status: 'none', days: null, label: '—', className: '' }
  const days = daysUntil(product.expiry_date)
  if (days === null) return { status: 'none', days: null, label: '—', className: '' }
  if (days < 0) return { status: 'expired', days, label: `Expired`, className: 'badge-red' }
  if (days <= 30) return { status: 'soon', days, label: `${days}d left`, className: 'badge-gold' }
  return { status: 'ok', days, label: `${days}d left`, className: 'badge-neutral' }
}

export function stockValue(products) {
  return (products || []).reduce((s, p) => s + (Number(p.stock) || 0) * (Number(p.purchase_price) || 0), 0)
}

export function retailValue(products) {
  return (products || []).reduce((s, p) => s + (Number(p.stock) || 0) * (Number(p.selling_price) || 0), 0)
}

export function lowStockProducts(products, settings) {
  return (products || []).filter((p) => ['low', 'out'].includes(stockStatus(p, settings)))
}

export function expiringProducts(products, withinDays = 30) {
  return (products || []).filter((p) => {
    const st = expiryStatus(p)
    return st.status === 'expired' || (st.status === 'soon' && st.days <= withinDays)
  })
}

export function inventorySummary(products, settings) {
  let inStock = 0
  let low = 0
  let out = 0
  let units = 0
  ;(products || []).forEach((p) => {
    const st = stockStatus(p, settings)
    if (st === 'ok') inStock += 1
    else if (st === 'low') low += 1
    else out += 1
    units += Number(p.stock) || 0
  })
  return {
    skus: (products || []).length,
    inStock,
    low,
    out,
    units: Math.round(units * 100) / 100,
    costValue: stockValue(products),
    retailValue: retailValue(products),
  }
}

/**
 * Apply signed stock movements to products. Throws if a product would go
 * negative, so a bug can never corrupt the demo ledger.
 */
export function applyStockMoves(products, moves, { allowNegative = false } = {}) {
  const deltas = new Map()
  ;(moves || []).forEach((m) => deltas.set(m.productId, (deltas.get(m.productId) || 0) + m.qty))
  const next = (products || []).map((p) => {
    const delta = deltas.get(p.id)
    if (!delta) return p
    const stock = Number(p.stock) + delta
    if (!allowNegative && stock < 0) {
      throw new Error(`Stock for "${p.name}" cannot go below zero (${p.stock} available, ${Math.abs(delta)} needed)`)
    }
    return { ...p, stock: Math.round(stock * 1000) / 1000, updated_at: new Date().toISOString() }
  })
  return next
}

/** Signed quantity for an inventory adjustment form. */
export function adjustmentDelta({ mode, qty, current }) {
  const n = Number(qty)
  if (!Number.isFinite(n) || n < 0) throw new Error('Enter a valid quantity')
  if (mode === 'in') return n
  if (mode === 'out') {
    if (n > Number(current)) throw new Error(`Cannot remove ${n}; only ${current} in stock`)
    return -n
  }
  return n - Number(current) // "set to"
}

export function makeMovement({ productId, type, qty, balance, ref = '', note = '', date = new Date() }) {
  return {
    id: `mv-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e4).toString(36)}`,
    productId,
    date: new Date(date).toISOString(),
    type,
    qty,
    balance,
    ref,
    note,
  }
}

/** Movements for a product, newest first, with running balance already stored. */
export function productMovements(movements, productId) {
  return (movements || [])
    .filter((m) => m.productId === productId)
    .slice()
    .sort((a, b) => new Date(b.date) - new Date(a.date))
}
