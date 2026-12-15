/**
 * Billing cart — deliberately NOT persisted. A refresh starts a fresh bill so a
 * half-finished cart can never be double-charged after a reload.
 */
import { create } from 'zustand'

function newClientId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `cart-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export const useCartStore = create((set, get) => ({
  items: [],
  customerId: null,
  clientId: newClientId(),
  note: '',
  billDiscount: { mode: 'pct', value: 0 },

  setItems(items) {
    set({ items: items || [] })
  },

  setBillDiscount(billDiscount) {
    const next = billDiscount || { mode: 'pct', value: 0 }
    set((state) => {
      const curr = state.billDiscount || { mode: 'pct', value: 0 }
      if (curr.mode === next.mode && curr.value === next.value) return state
      return { billDiscount: next }
    })
  },

  add(product, qty = 1) {
    if (!product) return { ok: false, message: 'Product not found' }
    const stock = Number(product.stock) || 0
    if (stock <= 0) return { ok: false, message: `${product.name} is out of stock` }
    const items = get().items
    const existing = items.find((i) => i.productId === product.id)
    const requested = (existing?.qty || 0) + Number(qty)
    if (requested > stock) {
      if (!existing) return { ok: false, message: `Only ${stock} ${product.unit || 'units'} of ${product.name} in stock` }
      return {
        ok: false,
        message: `Only ${stock} ${product.unit || 'units'} of ${product.name} available`,
      }
    }
    const defaultMode = product.discount_type === 'amount' ? 'amt' : 'pct'
    const defaultValue = Math.max(0, Number(product.discount_value) || 0)
    const next = existing
      ? items.map((i) => (i.productId === product.id ? { ...i, qty: requested } : i))
      : [
          ...items,
          {
            productId: product.id,
            qty: Number(qty),
            discountMode: defaultMode,
            discountValue: defaultValue,
          },
        ]
    set({ items: next })
    return { ok: true }
  },

  setQty(productId, qty, maxStock) {
    const value = Math.max(0, Number(qty) || 0)
    const capped = maxStock !== undefined ? Math.min(value, Number(maxStock) || 0) : value
    if (capped <= 0) {
      set({ items: get().items.filter((i) => i.productId !== productId) })
      return capped < value ? { ok: false, message: 'Quantity clipped to available stock' } : { ok: true }
    }
    set({
      items: get().items.map((i) => (i.productId === productId ? { ...i, qty: capped } : i)),
    })
    return capped < value ? { ok: false, message: 'Quantity clipped to available stock' } : { ok: true }
  },

  setDiscount(productId, mode, value) {
    const nextMode = mode === 'amt' ? 'amt' : 'pct'
    const raw = Math.max(0, Number(value) || 0)
    const nextValue = nextMode === 'pct' ? Math.min(100, raw) : Math.round(raw)
    set({
      items: get().items.map((i) =>
        i.productId === productId
          ? { ...i, discountMode: nextMode, discountValue: nextValue }
          : i,
      ),
    })
  },

  remove(productId) {
    set({ items: get().items.filter((i) => i.productId !== productId) })
  },

  setCustomer(customerId) {
    set({ customerId: customerId || null })
  },

  setNote(note) {
    set({ note: String(note || '') })
  },

  clear() {
    set({ items: [], customerId: null, note: '', clientId: newClientId(), billDiscount: { mode: 'pct', value: 0 } })
  },

  /** Drop lines whose product was deleted or whose stock no longer covers it. */
  reconcile(products) {
    const byId = new Map((products || []).map((p) => [p.id, p]))
    const items = get().items.flatMap((i) => {
      const p = byId.get(i.productId)
      if (!p || p.stock <= 0) return []
      return [{ ...i, qty: Math.min(i.qty, p.stock) }]
    })
    set({ items })
  },
}))
