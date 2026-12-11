/**
 * Central application store (Zustand). All mutations that touch stock, invoices
 * or history happen here so LocalStorage, dashboards and reports stay in sync.
 */
import { create } from 'zustand'
import { buildDemoDataset, DEFAULT_SETTINGS } from '../data/demoData.js'
import {
  buildBackup,
  readStoredState,
  validateBackup,
  writeStoredState,
  clearStoredState,
} from '../services/storageService.js'
import { applyStockMoves, makeMovement, adjustmentDelta } from '../services/inventoryService.js'
import { buildSale, buildReturn, validateStock } from '../services/billingService.js'
import { repairPurchases } from '../services/purchaseService.js'
import { buildInvoiceNo, returnNoFor } from '../utils/invoice.js'
import { computeBillTotals } from '../utils/gst.js'
import { nowISO, todayKey } from '../utils/date.js'

const uid = (prefix) => `${prefix}-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`

function maxSequence(items, field, prefix) {
  let max = 0
  ;(items || []).forEach((item) => {
    const value = item?.[field]
    if (typeof value !== 'string' || !value.includes(prefix)) return
    const n = Number(value.split('-').pop())
    if (Number.isFinite(n)) max = Math.max(max, n)
  })
  return max
}

/** Bumped whenever the shape or arithmetic of stored data changes. */
export const SCHEMA_VERSION = 2

/** Coerce a stored/backed-up blob into a complete, safe state shape. */
export function normalizeState(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  const settings = { ...DEFAULT_SETTINGS, ...(source.settings || {}) }
  const sales = Array.isArray(source.sales) ? source.sales : []
  const purchases = repairPurchases(Array.isArray(source.purchases) ? source.purchases : [], settings)
  const counters = {
    return: Number(source.counters?.return) || 0,
    purchase: Number(source.counters?.purchase) || maxSequence(purchases, 'purchase_no', 'PUR'),
  }
  return {
    schemaVersion: SCHEMA_VERSION,
    seeded: source.seeded !== false,
    demo: source.demo !== false,
    products: Array.isArray(source.products) ? source.products : [],
    categories: Array.isArray(source.categories) ? source.categories : [],
    customers: Array.isArray(source.customers) ? source.customers : [],
    suppliers: Array.isArray(source.suppliers) ? source.suppliers : [],
    purchases,
    sales,
    returns: Array.isArray(source.returns) ? source.returns : [],
    stockMovements: Array.isArray(source.stockMovements) ? source.stockMovements : [],
    settings,
    counters,
    meta: { ...(source.meta || {}), sampleLabel: source.demo === false ? '' : 'SAMPLE DATA' },
  }
}

function nextFreeInvoiceNumber(settings, sales) {
  const used = new Set((sales || []).map((s) => s.invoice_no))
  let n = Math.max(1, Number(settings.nextInvoiceNumber) || 1)
  for (let guard = 0; guard < 10000; guard += 1) {
    const candidate = buildInvoiceNo({ prefix: settings.invoicePrefix, number: n })
    if (!used.has(candidate)) return { number: n, invoiceNo: candidate }
    n += 1
  }
  throw new Error('Could not allocate a unique invoice number')
}

export const useAppStore = create((set, get) => ({
  hydrated: false,
  storageError: null,
  ...normalizeState(buildDemoDataset()),

  hydrate() {
    if (get().hydrated) return
    const stored = readStoredState()
    const data = stored ? normalizeState(stored) : normalizeState(buildDemoDataset())
    set({ ...data, hydrated: true })
    if (!stored) {
      const result = writeStoredState(get(), { immediate: true })
      if (!result.ok) set({ storageError: result.error })
    }
  },

  saveNow() {
    return writeStoredState(get(), { immediate: true })
  },

  resetDemo() {
    const data = normalizeState(buildDemoDataset())
    set({ ...data, hydrated: true, storageError: null })
    const result = writeStoredState(get(), { immediate: true })
    return result.ok ? { ok: true } : { ok: false, error: result.error }
  },

  /* ------------------------------------------------------------ products */
  addProduct(payload) {
    const state = get()
    const product = {
      id: uid('p'),
      product_id: payload.product_id,
      barcode: payload.barcode,
      name: payload.name,
      category: payload.category || 'Uncategorised',
      brand: payload.brand || 'Unbranded',
      unit: payload.unit || 'Piece',
      purchase_price: payload.purchase_price,
      selling_price: payload.selling_price,
      mrp: payload.mrp,
      gst_percentage: Number(payload.gst_percentage) || 0,
      stock: Number(payload.stock) || 0,
      min_stock: Number(payload.min_stock) || 0,
      expiry_date: payload.expiry_date || '',
      created_at: nowISO(),
      updated_at: nowISO(),
    }
    const movements = product.stock
      ? [
          makeMovement({
            productId: product.id,
            type: 'opening',
            qty: product.stock,
            balance: product.stock,
            ref: 'NEW',
            note: 'Product created with opening stock',
          }),
        ]
      : []
    set({
      products: [product, ...state.products],
      stockMovements: [...movements, ...state.stockMovements],
    })
    return product
  },

  updateProduct(id, patch) {
    const state = get()
    const before = state.products.find((p) => p.id === id)
    if (!before) throw new Error('Product not found')
    const stockDelta = patch.stock !== undefined ? Number(patch.stock) - Number(before.stock) : 0
    const products = state.products.map((p) =>
      p.id === id ? { ...p, ...patch, updated_at: nowISO() } : p,
    )
    let movements = state.stockMovements
    if (stockDelta !== 0) {
      movements = [
        makeMovement({
          productId: id,
          type: 'adjustment',
          qty: stockDelta,
          balance: Number(before.stock) + stockDelta,
          ref: 'EDIT',
          note: 'Stock changed while editing product',
        }),
        ...movements,
      ]
    }
    set({ products, stockMovements: movements })
    return products.find((p) => p.id === id)
  },

  deleteProduct(id) {
    const state = get()
    set({ products: state.products.filter((p) => p.id !== id) })
  },

  /* ------------------------------------------------------------- imports */
  importProducts(rows, { allowUpdates = false } = {}) {
    const state = get()
    const summary = { total: rows.length, imported: 0, updated: 0, skipped: 0, invalid: 0, stockMovements: 0 }
    let products = [...state.products]
    const movements = []
    const categories = [...state.categories]
    const catNames = new Set(categories.map((c) => c.name.toLowerCase()))
    const usedProductIds = new Set(products.map((p) => String(p.product_id).toLowerCase()))
    const usedBarcodes = new Set(products.map((p) => String(p.barcode).toLowerCase()))

    rows.forEach((row) => {
      if (row.action === 'invalid') {
        summary.invalid += 1
        return
      }
      if (row.action === 'update' && !allowUpdates) {
        summary.skipped += 1
        return
      }
      const d = row.data
      if (d.category && !catNames.has(d.category.toLowerCase())) {
        catNames.add(d.category.toLowerCase())
        categories.push({
          id: uid('cat'),
          name: d.category,
          description: `${d.category} department`,
          created_at: nowISO(),
        })
      }

      if (row.action === 'update' && row.matchedProduct) {
        const idx = products.findIndex((p) => p.id === row.matchedProduct.id)
        if (idx === -1) {
          summary.skipped += 1
          return
        }
        const before = products[idx]
        // Guard against an update that would collide with a different product
        // (e.g. the file renames a barcode onto another product's ID).
        const collides = products.some(
          (p) =>
            p.id !== before.id &&
            (String(p.product_id).toLowerCase() === String(d.product_id).toLowerCase() ||
              String(p.barcode).toLowerCase() === String(d.barcode).toLowerCase()),
        )
        if (collides) {
          summary.skipped += 1
          return
        }
        const delta = Number(d.stock) - Number(before.stock)
        products[idx] = {
          ...before,
          product_id: d.product_id,
          barcode: d.barcode,
          name: d.name,
          category: d.category,
          brand: d.brand,
          unit: d.unit,
          purchase_price: d.purchase_price,
          selling_price: d.selling_price,
          mrp: d.mrp,
          gst_percentage: d.gst_percentage,
          stock: Number(d.stock),
          min_stock: d.min_stock,
          expiry_date: d.expiry_date,
          updated_at: nowISO(),
        }
        if (delta !== 0) {
          movementFor(movements, before.id, delta, d.stock, 'Excel import — stock updated')
          summary.stockMovements += 1
        }
        summary.updated += 1
        return
      }

      // new product
      if (usedProductIds.has(String(d.product_id).toLowerCase()) || usedBarcodes.has(String(d.barcode).toLowerCase())) {
        summary.skipped += 1
        return
      }
      const product = {
        id: uid('p'),
        product_id: d.product_id,
        barcode: d.barcode,
        name: d.name,
        category: d.category,
        brand: d.brand,
        unit: d.unit,
        purchase_price: d.purchase_price,
        selling_price: d.selling_price,
        mrp: d.mrp,
        gst_percentage: d.gst_percentage,
        stock: Number(d.stock),
        min_stock: d.min_stock,
        expiry_date: d.expiry_date,
        created_at: nowISO(),
        updated_at: nowISO(),
      }
      products.unshift(product)
      usedProductIds.add(String(d.product_id).toLowerCase())
      usedBarcodes.add(String(d.barcode).toLowerCase())
      movementFor(movements, product.id, product.stock, product.stock, 'Excel import')
      summary.imported += 1
      summary.stockMovements += 1
    })

    set({ products, categories, stockMovements: [...movements, ...state.stockMovements] })
    return summary
  },

  /* ----------------------------------------------------------- categories */
  addCategory(payload) {
    const state = get()
    const name = String(payload.name || '').trim()
    if (!name) throw new Error('Category name is required')
    if (state.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      throw new Error('A category with this name already exists')
    }
    const category = {
      id: uid('cat'),
      name,
      description: String(payload.description || '').trim(),
      created_at: nowISO(),
    }
    set({ categories: [...state.categories, category] })
    return category
  },

  updateCategory(id, patch) {
    const state = get()
    const before = state.categories.find((c) => c.id === id)
    if (!before) throw new Error('Category not found')
    const name = String(patch.name ?? before.name).trim()
    if (state.categories.some((c) => c.id !== id && c.name.toLowerCase() === name.toLowerCase())) {
      throw new Error('Another category already uses this name')
    }
    const categories = state.categories.map((c) => (c.id === id ? { ...c, ...patch, name } : c))
    const products =
      name !== before.name
        ? state.products.map((p) => (p.category === before.name ? { ...p, category: name } : p))
        : state.products
    set({ categories, products })
  },

  deleteCategory(id) {
    const state = get()
    const category = state.categories.find((c) => c.id === id)
    if (!category) return { ok: false, error: 'Category not found' }
    const inUse = state.products.filter((p) => p.category === category.name).length
    if (inUse) return { ok: false, error: `${inUse} product(s) use this category. Reassign them first.` }
    set({ categories: state.categories.filter((c) => c.id !== id) })
    return { ok: true }
  },

  /* ------------------------------------------------------------ customers */
  addCustomer(payload) {
    const state = get()
    const customer = {
      id: uid('c'),
      code: `CUST-${String(state.customers.length + 1).padStart(3, '0')}`,
      name: String(payload.name || '').trim(),
      phone: String(payload.phone || '').trim(),
      gstin: String(payload.gstin || '').trim().toUpperCase(),
      email: String(payload.email || '').trim(),
      address: String(payload.address || '').trim(),
      created_at: nowISO(),
    }
    set({ customers: [customer, ...state.customers] })
    return customer
  },

  updateCustomer(id, patch) {
    const state = get()
    set({
      customers: state.customers.map((c) =>
        c.id === id
          ? { ...c, ...patch, gstin: String(patch.gstin ?? c.gstin).toUpperCase(), updated_at: nowISO() }
          : c,
      ),
    })
  },

  deleteCustomer(id) {
    const state = get()
    if (state.sales.some((s) => s.customer_id === id)) {
      return { ok: false, error: 'This customer has sales history and cannot be deleted.' }
    }
    set({ customers: state.customers.filter((c) => c.id !== id) })
    return { ok: true }
  },

  /* ------------------------------------------------------------ suppliers */
  addSupplier(payload) {
    const state = get()
    const supplier = {
      id: uid('s'),
      code: `SUP-${String(state.suppliers.length + 1).padStart(3, '0')}`,
      name: String(payload.name || '').trim(),
      contact_person: String(payload.contact_person || '').trim(),
      phone: String(payload.phone || '').trim(),
      gstin: String(payload.gstin || '').trim().toUpperCase(),
      email: String(payload.email || '').trim(),
      address: String(payload.address || '').trim(),
      created_at: nowISO(),
    }
    set({ suppliers: [supplier, ...state.suppliers] })
    return supplier
  },

  updateSupplier(id, patch) {
    const state = get()
    set({
      suppliers: state.suppliers.map((s) =>
        s.id === id
          ? { ...s, ...patch, gstin: String(patch.gstin ?? s.gstin).toUpperCase(), updated_at: nowISO() }
          : s,
      ),
    })
  },

  deleteSupplier(id) {
    const state = get()
    if (state.purchases.some((p) => p.supplier_id === id)) {
      return { ok: false, error: 'This supplier has purchase history and cannot be deleted.' }
    }
    set({ suppliers: state.suppliers.filter((s) => s.id !== id) })
    return { ok: true }
  },

  /* --------------------------------------------------------------- sales */
  recordSale(payload) {
    const state = get()
    if (payload.clientId) {
      const existing = state.sales.find((s) => s.client_id === payload.clientId)
      if (existing) return { ok: true, sale: existing, duplicate: true }
    }
    if (!payload.lines?.length) return { ok: false, error: 'Add at least one product to the bill' }
    const stockErrors = validateStock(payload.lines, state.products)
    if (Object.keys(stockErrors).length) {
      return {
        ok: false,
        error: 'Stock changed. Please review the highlighted lines.',
        fieldErrors: stockErrors,
      }
    }
    try {
      const { number, invoiceNo } = nextFreeInvoiceNumber(state.settings, state.sales)
      const { sale, stockMoves } = buildSale({
        lines: payload.lines,
        settings: state.settings,
        billDiscountPct: payload.billDiscountPct,
        customerId: payload.customerId,
        payment: payload.payment,
        invoiceNo,
        cashier: payload.cashier || state.settings.cashier,
        clientId: payload.clientId,
      })
      const products = applyStockMoves(state.products, stockMoves)
      const movements = stockMoves.map((m) => {
        const p = products.find((x) => x.id === m.productId)
        return makeMovement({
          productId: m.productId,
          type: 'sale',
          qty: m.qty,
          balance: p?.stock ?? 0,
          ref: invoiceNo,
          note: `Sold on ${invoiceNo}`,
        })
      })
      set({
        sales: [...state.sales, sale],
        products,
        stockMovements: [...movements, ...state.stockMovements],
        settings: { ...state.settings, nextInvoiceNumber: number + 1, updated_at: nowISO() },
      })
      return { ok: true, sale }
    } catch (err) {
      return { ok: false, error: err.message, fieldErrors: err.fieldErrors }
    }
  },

  /* ----------------------------------------------------------- purchases */
  createPurchase(payload) {
    const state = get()
    if (!payload.items?.length) return { ok: false, error: 'Add at least one product to the purchase' }
    const supplier = state.suppliers.find((s) => s.id === payload.supplierId)
    if (!supplier) return { ok: false, error: 'Choose a supplier' }
    try {
      const lines = payload.items.map((it) => ({
        productId: it.productId,
        name: it.name,
        barcode: it.barcode,
        unit: it.unit,
        qty: Number(it.qty),
        price: it.price,
        purchase_price: it.price,
        gstRate: it.gstRate,
      }))
      if (lines.some((l) => !(l.qty > 0) || !(l.purchase_price >= 0))) {
        throw new Error('Every line needs a quantity above zero and a valid price')
      }
      const totals = computeBillTotals(lines, { inclusive: state.settings.priceIncludesTax })
      const date = payload.date ? new Date(payload.date) : new Date()
      const seq = (state.counters.purchase || 0) + 1
      let purchaseNo = `PUR-${date.getFullYear()}-${String(seq).padStart(4, '0')}`
      const used = new Set(state.purchases.map((p) => p.purchase_no))
      let n = seq
      while (used.has(purchaseNo)) {
        n += 1
        purchaseNo = `PUR-${date.getFullYear()}-${String(n).padStart(4, '0')}`
      }
      const items = lines.map((l, i) => ({
        productId: l.productId,
        name: l.name,
        barcode: l.barcode,
        unit: l.unit,
        qty: l.qty,
        purchase_price: l.purchase_price,
        gst_rate: l.gstRate,
        taxable: totals.lines[i].finalTaxable,
        tax: totals.lines[i].finalTax,
        line_total: totals.lines[i].lineTotal,
      }))
      const purchase = {
        id: uid('pur'),
        purchase_no: purchaseNo,
        supplier_id: supplier.id,
        supplier_name: supplier.name,
        date: date.toISOString(),
        items,
        subtotal: totals.subtotal,
        tax: totals.tax,
        total: totals.total,
        notes: String(payload.notes || '').trim(),
        payment_status: payload.paymentStatus || 'paid',
        created_at: nowISO(),
      }
      const stockMoves = items.map((it) => ({ productId: it.productId, qty: it.qty }))
      const products = applyStockMoves(state.products, stockMoves).map((p) => {
        const line = items.find((it) => it.productId === p.id)
        return line ? { ...p, purchase_price: line.purchase_price, updated_at: nowISO() } : p
      })
      const movements = stockMoves.map((m) => {
        const p = products.find((x) => x.id === m.productId)
        return makeMovement({
          productId: m.productId,
          type: 'purchase',
          qty: m.qty,
          balance: p?.stock ?? 0,
          ref: purchaseNo,
          note: `Received from ${supplier.name}`,
        })
      })
      set({
        purchases: [purchase, ...state.purchases],
        products,
        stockMovements: [...movements, ...state.stockMovements],
        counters: { ...state.counters, purchase: n },
      })
      return { ok: true, purchase }
    } catch (err) {
      return { ok: false, error: err.message, fieldErrors: err.fieldErrors }
    }
  },

  /* ------------------------------------------------------------- returns */
  createReturn(payload) {
    const state = get()
    const sale = state.sales.find((s) => s.id === payload.saleId)
    if (!sale) return { ok: false, error: 'Invoice not found' }
    try {
      const seq = (state.counters.return || 0) + 1
      const used = new Set(state.returns.map((r) => r.return_no))
      let n = seq
      let returnNo = returnNoFor(state.settings, n)
      while (used.has(returnNo)) {
        n += 1
        returnNo = returnNoFor(state.settings, n)
      }
      const { ret, stockMoves } = buildReturn({
        sale,
        selections: payload.selections,
        returns: state.returns,
        settings: state.settings,
        returnNo,
        refundMethod: payload.refundMethod,
        reason: payload.reason,
      })
      const products = applyStockMoves(state.products, stockMoves)
      const movements = stockMoves.map((m) => {
        const p = products.find((x) => x.id === m.productId)
        return makeMovement({
          productId: m.productId,
          type: 'return',
          qty: m.qty,
          balance: p?.stock ?? 0,
          ref: returnNo,
          note: `Returned against ${sale.invoice_no}`,
        })
      })
      const allReturns = [...state.returns, ret]
      const anyReturned = allReturns.some((r) => r.sale_id === sale.id)
      const fully = sale.items.every((it) => {
        const returned = allReturns
          .filter((r) => r.sale_id === sale.id)
          .flatMap((r) => r.items)
          .filter((x) => x.productId === it.productId)
          .reduce((s, x) => s + x.qty, 0)
        return returned >= it.qty
      })
      const status = fully ? 'returned' : anyReturned ? 'partially_returned' : sale.status
      set({
        returns: allReturns,
        products,
        sales: state.sales.map((s) => (s.id === sale.id ? { ...s, status } : s)),
        stockMovements: [...movements, ...state.stockMovements],
        counters: { ...state.counters, return: n },
      })
      return { ok: true, ret }
    } catch (err) {
      return { ok: false, error: err.message, fieldErrors: err.fieldErrors }
    }
  },

  /* --------------------------------------------------------- adjustments */
  adjustStock({ productId, mode, qty, note }) {
    const state = get()
    const product = state.products.find((p) => p.id === productId)
    if (!product) return { ok: false, error: 'Product not found' }
    try {
      const delta = adjustmentDelta({ mode, qty, current: product.stock })
      if (delta === 0) return { ok: false, error: 'Nothing to change' }
      const products = applyStockMoves(state.products, [{ productId, qty: delta }])
      const updated = products.find((p) => p.id === productId)
      const movement = makeMovement({
        productId,
        type: 'adjustment',
        qty: delta,
        balance: updated.stock,
        ref: mode === 'set' ? 'STOCK-TAKE' : 'MANUAL',
        note: note || (delta > 0 ? 'Stock added manually' : 'Stock removed manually'),
      })
      set({ products, stockMovements: [movement, ...state.stockMovements] })
      return { ok: true, product: updated }
    } catch (err) {
      return { ok: false, error: err.message }
    }
  },

  /* ------------------------------------------------------------ settings */
  updateSettings(patch) {
    const state = get()
    set({ settings: { ...state.settings, ...patch, updated_at: nowISO() } })
  },

  /* -------------------------------------------------------------- backup */
  createBackup() {
    return buildBackup(get())
  },

  restoreBackup(obj) {
    const check = validateBackup(obj)
    if (!check.ok) return check
    const data = normalizeState(check.data)
    set({ ...data, hydrated: true, storageError: null })
    const write = writeStoredState(get(), { immediate: true })
    return write.ok ? { ok: true, data } : { ok: false, error: write.error }
  },

  clearAllData() {
    clearStoredState()
    const data = normalizeState({
      products: [],
      categories: [],
      customers: [],
      suppliers: [],
      purchases: [],
      sales: [],
      returns: [],
      stockMovements: [],
      settings: { ...DEFAULT_SETTINGS, storeName: 'My Department Store', nextInvoiceNumber: 1 },
      seeded: false,
      demo: false,
      meta: { sampleLabel: '' },
    })
    set({ ...data, hydrated: true })
    const result = writeStoredState(get(), { immediate: true })
    return result.ok ? { ok: true } : { ok: false, error: result.error }
  },
}))

/** Helper that pushes a movement onto a local array (used by bulk import). */
function movementFor(list, productId, qty, balance, note) {
  list.push(
    makeMovement({
      productId,
      type: 'import',
      qty,
      balance,
      ref: 'EXCEL',
      note,
    }),
  )
}

/* persist every change (debounced) */
useAppStore.subscribe((state) => {
  if (!state.hydrated) return
  writeStoredState(state, {
    // The actual write happens 250 ms later, so a quota failure has to be
    // reported from inside the commit rather than from a return value.
    onError: (error) => {
      if (useAppStore.getState().storageError !== error) {
        useAppStore.setState({ storageError: error })
      }
    },
    onSuccess: () => {
      if (useAppStore.getState().storageError) {
        useAppStore.setState({ storageError: null })
      }
    },
  })
})

export const selectSettings = (s) => s.settings
export const selectProducts = (s) => s.products
export const selectSales = (s) => s.sales
export const selectorToday = () => todayKey()
