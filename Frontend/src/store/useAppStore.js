/**
 * Central application store (Zustand). All mutations that touch stock, invoices
 * or history happen here so LocalStorage, dashboards and reports stay in sync.
 */
import { create } from 'zustand'
import { useCartStore } from './useCartStore.js'
import { LEGACY_BUNDLED_LOGO } from '../data/logo.js'
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_PAYMENT_TYPES,
} from '../data/businessData.js'
import { createLanSyncClient, getHubUrl } from '../services/lanSyncService.js'
import { applyStockMoves, makeMovement, adjustmentDelta } from '../services/inventoryService.js'
import { buildSale, buildReturn, validateStock } from '../services/billingService.js'
import { debtDueDate, saleBalance } from '../services/debtService.js'
import { repairPurchases } from '../services/purchaseService.js'
import {
  buildVoucherNo,
  nextVoucherNumber,
  computeExpenseTotals,
  paymentTotal,
} from '../services/expenseService.js'
import { DOC_TYPES } from '../config/docTypes.js'
import { buildInvoiceNo, returnNoFor } from '../utils/invoice.js'
import { computeBillTotals } from '../utils/billing.js'
import { nowISO, todayKey, clampFutureRows } from '../utils/date.js'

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
export const SCHEMA_VERSION = 4

/** The generated demo logo replaced by the bundled Aaliya Traders logo. */
const LEGACY_PLACEHOLDER_LOGO =
  'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIiB2aWV3Qm94PSIwIDAgMjAwIDIwMCI+PHJlY3Qgd2lkdGg9IjIwMCI'

/** Coerce a stored/backed-up blob into a complete, safe state shape. */
export function normalizeState(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  const settings = {
    storeName: String(source.settings?.storeName || '').trim() || 'My Store',
    tagline: String(source.settings?.tagline || '').trim(),
    address: String(source.settings?.address || source.settings?.storeAddress || '').trim(),
    phone: String(source.settings?.phone || source.settings?.storePhone || '').trim(),
    invoicePrefix: String(source.settings?.invoicePrefix || 'INV').trim().toUpperCase(),
    nextInvoiceNumber: Math.max(1, Number(source.settings?.nextInvoiceNumber) || 1),
    receiptWidth: String(source.settings?.receiptWidth || '80'),
    currency: String(source.settings?.currency || 'INR'),
    language: String(source.settings?.language || 'en'),
    lowStockThreshold: Math.max(0, Math.floor(Number(source.settings?.lowStockThreshold) || 5)),
    cashier: String(source.settings?.cashier || 'Counter 1').trim(),
    thankYouMessage: String(source.settings?.thankYouMessage || 'Thank you for shopping with us.').trim(),
    terms: String(source.settings?.terms || '').trim(),
    enableRoundOff: Boolean(
      source.settings?.enableRoundOff ?? source.settings?.roundOff ?? false,
    ),
    storeLogo: String(source.settings?.storeLogo || ''),
    partiesBannerDismissed: Boolean(source.settings?.partiesBannerDismissed),
    created_at: String(source.settings?.created_at || nowISO()),
    updated_at: nowISO(),
  }
  // Refresh bundled sample logos as their assets improve, but never overwrite
  // a logo the store uploaded or a logo the store deliberately removed.
  if (typeof settings.storeLogo === 'string') {
    if (
      settings.storeLogo.startsWith(LEGACY_PLACEHOLDER_LOGO) ||
      settings.storeLogo === LEGACY_BUNDLED_LOGO
    ) {
      settings.storeLogo = ''
    }
  }
  const companies = (
    Array.isArray(source.companies) && source.companies.length
      ? source.companies
      : []
  ).map((company, index) => ({
    id: company.id || `co-${String(index + 1).padStart(3, '0')}`,
    name: String(company.name || settings.storeName || 'My Business').trim(),
    tagline: String(company.tagline || ''),
    email: String(company.email || ''),
    phone: String(company.phone || ''),
    address: String(company.address || ''),
    opening_cash: Math.max(0, Math.round(Number(company.opening_cash) || 0)),
    opening_bank: Math.max(0, Math.round(Number(company.opening_bank) || 0)),
    primary: company.primary ?? index === 0,
    created_at: company.created_at || nowISO(),
  }))
  if (!companies.length) {
    companies.push({
      id: 'co-001',
      name: settings.storeName || 'My Business',
      tagline: settings.tagline || '',
      email: '',
      phone: '',
      address: '',
      opening_cash: 0,
      opening_bank: 0,
      primary: true,
      created_at: nowISO(),
    })
  }
  const primaryCompanyId = companies.length
    ? companies.find((c) => c.primary)?.id || companies[0].id
    : 'co-001'
  const activeCompanyId = companies.some((c) => c.id === source.activeCompanyId)
    ? source.activeCompanyId
    : primaryCompanyId

  // Older saves predate companies. Stamp their records onto the primary
  // company once so a company switch never hides historical bills.
  const stamp = (list) =>
    (Array.isArray(list) ? list : []).map((item) =>
      item && item.company_id ? item : { ...item, company_id: primaryCompanyId },
    )

  // Older demo saves were seeded with bills later today (e.g. 18:40 on a save
  // made at 10:00). Those future rows pushed a real bill recorded earlier in
  // the day down the register, so every forward-dated sale is slid back under
  // the newest historical row on load.
  const sales = clampFutureRows(stamp(source.sales)).map((sale) => {
    const total = Math.max(0, Number(sale.total) || 0)
    const credit = sale.payment?.method === 'debt'
    const paid = Number.isFinite(Number(sale.amount_paid))
      ? Number(sale.amount_paid)
      : credit
        ? 0
        : total
    const balance = Number.isFinite(Number(sale.balance_due))
      ? Number(sale.balance_due)
      : credit
        ? Math.max(0, total - paid)
        : 0
    const billDiscount = Math.max(0, Number(sale.bill_discount) || 0)
    const netSubtotal = Math.max(0, Number(sale.subtotal) || 0)
    const billPct = Number.isFinite(Number(sale.bill_discount_pct))
      ? Number(sale.bill_discount_pct)
      : netSubtotal
        ? Math.round((billDiscount / netSubtotal) * 10000) / 100
        : 0
    const grossTotal = Number.isFinite(Number(sale.gross_total))
      ? Number(sale.gross_total)
      : (sale.items || []).reduce((s, it) => s + Math.round((Number(it.price) || 0) * (Number(it.qty) || 0)), 0)
    return {
      ...sale,
      document_language: sale.document_language === 'ta' ? 'ta' : 'en',
      gross_total: grossTotal,
      bill_discount: billDiscount,
      bill_discount_pct: billPct,
      items: (sale.items || []).map((it) => ({
        ...it,
        discount_pct: Number.isFinite(Number(it.discount_pct))
          ? Number(it.discount_pct)
          : Number(it.discount_amount) > 0 && Number(it.price) > 0 && Number(it.qty) > 0
            ? Math.round((Number(it.discount_amount) / (Number(it.price) * Number(it.qty))) * 10000) / 100
            : 0,
      })),
      amount_paid: Math.max(0, Math.min(total, Math.round(paid))),
      balance_due: Math.max(0, Math.min(total, Math.round(balance))),
      payment_status:
        sale.payment_status || (Math.round(balance) > 0 ? 'unpaid' : 'paid'),
      due_date: sale.due_date || (credit ? debtDueDate(sale.date) : ''),
      payment: {
        ...(sale.payment || {}),
        // A credit bill must never count the unpaid total as a tender. Older
        // saves stored a synthetic `debt` split; keep only real collections.
        splits: credit
          ? (sale.payment?.splits || []).filter(
              (split) =>
                ['cash', 'upi', 'card'].includes(split.method) && Number(split.amount) > 0,
            )
          : sale.payment?.splits,
        collections: Array.isArray(sale.payment?.collections) ? sale.payment.collections : [],
      },
    }
  })
  const purchases = repairPurchases(stamp(source.purchases), settings)
  const expenseCategories = (
    Array.isArray(source.expenseCategories) && source.expenseCategories.length
      ? source.expenseCategories
      : DEFAULT_EXPENSE_CATEGORIES
  ).map((category, index) => ({
    id: category.id || `ec-${String(index + 1).padStart(3, '0')}`,
    name: String(category.name || 'Expense').trim(),
    color: category.color || 'slate',
    custom: Boolean(category.custom),
    created_at: category.created_at || nowISO(),
  }))
  const paymentTypes = (
    Array.isArray(source.paymentTypes) && source.paymentTypes.length
      ? source.paymentTypes
      : DEFAULT_PAYMENT_TYPES
  ).map((type, index) => ({
    id: type.id || `pt-${String(index + 1).padStart(3, '0')}`,
    name: String(type.name || 'Cash').trim(),
    account: type.account === 'bank' ? 'bank' : 'cash',
    created_at: type.created_at || nowISO(),
  }))
  const expenses = stamp(source.expenses)
  const incomes = stamp(source.incomes)
  const documents = stamp(source.documents)
  const payments = stamp(source.payments)

  const counters = {
    return: Number(source.counters?.return) || 0,
    purchase: Number(source.counters?.purchase) || maxSequence(purchases, 'purchase_no', 'PUR'),
    expense: Number(source.counters?.expense) || maxSequence(expenses, 'voucher_no', 'EXP'),
    income: Number(source.counters?.income) || maxSequence(incomes, 'voucher_no', 'INC'),
    paymentIn: Number(source.counters?.paymentIn) || maxSequence(payments, 'voucher_no', 'RCPT'),
    paymentOut: Number(source.counters?.paymentOut) || maxSequence(payments, 'voucher_no', 'PAY'),
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    seeded: false,
    demo: false,
    products: stamp((Array.isArray(source.products) ? source.products : [])).map((product) => ({
      ...product,
      discount_type: product.discount_type === 'amount' ? 'amount' : 'percent',
      discount_value: Math.max(0, Math.round(Number(product.discount_value) || 0)),
    })),
    categories: Array.isArray(source.categories) ? source.categories : [],
    customers: stamp(source.customers).map((c) => ({
      ...c,
      preferred_language: c.preferred_language === 'ta' ? 'ta' : 'en',
      opening_balance: Math.max(0, Math.round(Number(c.opening_balance) || 0)),
    })),
    suppliers: stamp(source.suppliers).map((s) => ({
      ...s,
      opening_balance: Math.max(0, Math.round(Number(s.opening_balance) || 0)),
    })),
    purchases,
    sales,
    returns: stamp(source.returns),
    stockMovements: clampFutureRows(
      Array.isArray(source.stockMovements) ? source.stockMovements : [],
    ),
    parkedBills: Array.isArray(source.parkedBills) ? source.parkedBills : [],
    companies,
    activeCompanyId,
    expenseCategories,
    paymentTypes,
    expenses,
    incomes,
    documents,
    payments,
    settings,
    counters,
    meta: { ...(source.meta || {}) },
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

let applyingRemoteState = false
let lanClient = null

function getLanClient() {
  if (lanClient) return lanClient
  lanClient = createLanSyncClient({
    role: 'admin',
    getTerminalName: () => `Admin (${useAppStore.getState().settings?.storeName || 'Store'})`,
    onRemoteState: (remote) => {
      useAppStore.getState().applyRemoteState(remote)
    },
    onSeedRequested: () => {
      // Backend is the source of truth: no local demo/sample state to push.
      // Real store state is created through the UI and synced to the hub.
    },
    onStatusChange: (lanStatus) => {
      useAppStore.setState({ lanStatus })
    },
  })
  return lanClient
}

export const useAppStore = create((set, get) => ({
  hydrated: false,
  syncReady: false,
  lanStatus: {
    connected: false,
    connecting: false,
    hubUrl: '',
    version: 0,
    lanIps: [],
    terminals: [],
    lastSyncAt: null,
    error: null,
  },
  ...normalizeState({}),

  hydrate() {
    if (get().hydrated) return
    // Keep syncReady false until the saved backend state has been fetched (or
    // confirmed absent). Otherwise the initial empty snapshot is pushed back
    // to the hub and wipes the database after an upgrade.
    set({ ...normalizeState({}), hydrated: true, syncReady: false })
    if (typeof window !== 'undefined') {
      const token = typeof localStorage !== 'undefined' ? localStorage.getItem('pos_admin_token') : null
      if (token && typeof fetch !== 'undefined') {
        const base = getHubUrl()
        fetch(`${base}/api/sync/state`, { headers: { Authorization: `Bearer ${token}` } })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.has_state && d?.state) {
              get().applyRemoteState(d.state)
            } else if (d) {
              // Backend is reachable but genuinely empty: allow first push.
              set({ syncReady: true })
            }
          })
          .catch(() => {})
      } else {
        set({ syncReady: true })
      }
      if (typeof WebSocket !== 'undefined') {
        getLanClient().start()
      }
    }
  },

  applyRemoteState(remote) {
    if (!remote || typeof remote !== 'object') return
    applyingRemoteState = true
    try {
      const normalized = normalizeState(remote)
      set({ ...normalized, hydrated: true, syncReady: true })
    } finally {
      applyingRemoteState = false
    }
  },

  reconnectLan(url) {
    getLanClient().reconnect(url)
  },

  /* ------------------------------------------------------------ products */
  addProduct(payload) {
    const state = get()
    const product = {
      id: uid('p'),
      product_id: payload.product_id,
      barcode: payload.barcode,
      name: payload.name,
      name_ta: String(payload.name_ta || '').trim(),
      category: payload.category || 'Uncategorised',
      brand: payload.brand || 'Unbranded',
      unit: payload.unit || 'Piece',
      purchase_price: payload.purchase_price,
      selling_price: payload.selling_price,
      mrp: payload.mrp,
      stock: Number(payload.stock) || 0,
      min_stock: Number(payload.min_stock) || 0,
      expiry_date: payload.expiry_date || '',
      discount_type: payload.discount_type === 'amount' ? 'amount' : 'percent',
      discount_value: Math.max(0, Math.round(Number(payload.discount_value) || 0)),
      company_id: payload.company_id || state.activeCompanyId,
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
        stock: Number(d.stock),
        min_stock: d.min_stock,
        expiry_date: d.expiry_date,
        discount_type: 'percent',
        discount_value: 0,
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
      name_ta: String(payload.name_ta || '').trim(),
      phone: String(payload.phone || '').trim(),
      area: String(payload.area || '').trim(),
      preferred_language: payload.preferred_language === 'ta' ? 'ta' : 'en',
      email: String(payload.email || '').trim(),
      address: String(payload.address || '').trim(),
      company_id: payload.company_id || state.activeCompanyId,
      opening_balance: Math.max(0, Math.round(Number(payload.opening_balance) || 0)),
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
          ? { ...c, ...patch, updated_at: nowISO() }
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
      email: String(payload.email || '').trim(),
      address: String(payload.address || '').trim(),
      company_id: payload.company_id || state.activeCompanyId,
      opening_balance: Math.max(0, Math.round(Number(payload.opening_balance) || 0)),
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
          ? { ...s, ...patch, updated_at: nowISO() }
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

  /* ------------------------------------------------------------ companies */
  switchCompany(id) {
    const state = get()
    const company = state.companies.find((c) => c.id === id)
    if (!company) {
      return { ok: false, error: 'Business profile not found' }
    }
    // The topbar and the Settings form read `settings.storeName`, so switching
    // company must keep that in step with the company profile.
    set({ activeCompanyId: id, settings: { ...state.settings, storeName: company.name } })
    return { ok: true }
  },

  addCompany(payload) {
    const state = get()
    const name = String(payload.name || '').trim()
    if (!name) return { ok: false, error: 'Business name is required' }
    const company = {
      id: uid('co'),
      name,
      tagline: String(payload.tagline || '').trim(),
      email: String(payload.email || '').trim(),
      phone: String(payload.phone || '').trim(),
      address: String(payload.address || '').trim(),
      opening_cash: Math.max(0, Math.round(Number(payload.opening_cash) || 0)),
      opening_bank: Math.max(0, Math.round(Number(payload.opening_bank) || 0)),
      primary: false,
      created_at: nowISO(),
    }
    set({ companies: [...state.companies, company], activeCompanyId: company.id })
    return { ok: true, company }
  },

  updateCompany(id, patch) {
    const state = get()
    if (!state.companies.some((company) => company.id === id)) {
      return { ok: false, error: 'Business profile not found' }
    }
    const companies = state.companies.map((company) =>
      company.id === id
        ? {
            ...company,
            ...patch,
            name: String(patch.name ?? company.name).trim() || company.name,
            opening_cash:
              patch.opening_cash !== undefined
                ? Math.max(0, Math.round(Number(patch.opening_cash) || 0))
                : company.opening_cash,
            opening_bank:
              patch.opening_bank !== undefined
                ? Math.max(0, Math.round(Number(patch.opening_bank) || 0))
                : company.opening_bank,
          }
        : company,
    )
    set({ companies })
    return { ok: true }
  },

  deleteCompany(id) {
    const state = get()
    if (state.companies.length <= 1) return { ok: false, error: 'Keep at least one business profile' }
    const company = state.companies.find((c) => c.id === id)
    if (!company) return { ok: false, error: 'Business profile not found' }
    if (company.primary) return { ok: false, error: 'The primary profile cannot be removed' }
    const companies = state.companies.filter((c) => c.id !== id)
    set({
      companies,
      activeCompanyId: state.activeCompanyId === id ? companies[0].id : state.activeCompanyId,
    })
    return { ok: true }
  },

  /* --------------------------------------------------------------- parties */
  addParty(payload) {
    const kind = payload.kind === 'supplier' ? 'supplier' : 'customer'
    return kind === 'supplier' ? get().addSupplier(payload) : get().addCustomer(payload)
  },

  updateParty(kind, id, patch) {
    if (kind === 'supplier') get().updateSupplier(id, patch)
    else get().updateCustomer(id, patch)
  },

  deleteParty(kind, id) {
    return kind === 'supplier' ? get().deleteSupplier(id) : get().deleteCustomer(id)
  },

  importParties(rows) {
    const state = get()
    const contacts = Array.isArray(rows) ? rows : []
    const customers = [...state.customers]
    const suppliers = [...state.suppliers]
    const phones = new Set(
      [...customers, ...suppliers].map((p) => String(p.phone || '').replace(/\D/g, '')).filter(Boolean),
    )
    const names = new Set([...customers, ...suppliers].map((p) => p.name.toLowerCase()))
    let created = 0
    let skipped = 0
    contacts.forEach((contact) => {
      const name = String(contact.name || '').trim()
      const phone = String(contact.phone || '').trim()
      if (!name || names.has(name.toLowerCase()) || (phone && phones.has(phone.replace(/\D/g, '')))) {
        skipped += 1
        return
      }
      const kind = contact.kind === 'supplier' ? 'supplier' : 'customer'
      const base = {
        id: uid(kind === 'supplier' ? 's' : 'c'),
        name,
        phone,
        area: String(contact.area || '').trim(),
        email: String(contact.email || '').trim(),
        address: String(contact.address || '').trim(),
        company_id: state.activeCompanyId,
        opening_balance: 0,
        created_at: nowISO(),
      }
      if (kind === 'supplier') {
        suppliers.unshift({
          ...base,
          code: `SUP-${String(suppliers.length + 1).padStart(3, '0')}`,
          contact_person: '',
        })
      } else {
        customers.unshift({ ...base, code: `CUST-${String(customers.length + 1).padStart(3, '0')}` })
      }
      names.add(name.toLowerCase())
      if (phone) phones.add(phone.replace(/\D/g, ''))
      created += 1
    })
    set({ customers, suppliers })
    return { created, skipped }
  },

  dismissPartiesBanner() {
    const state = get()
    set({ settings: { ...state.settings, partiesBannerDismissed: true, updated_at: nowISO() } })
  },

  /* ----------------------------------------------------- expense categories */
  addExpenseCategory(payload) {
    const state = get()
    const name = String(typeof payload === 'string' ? payload : payload?.name || '').trim()
    if (!name) throw new Error('Category name is required')
    if (state.expenseCategories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      throw new Error('An expense category with this name already exists')
    }
    const category = {
      id: uid('ec'),
      name,
      color: payload?.color || 'slate',
      custom: true,
      created_at: nowISO(),
    }
    set({ expenseCategories: [...state.expenseCategories, category] })
    return category
  },

  updateExpenseCategory(id, patch) {
    const state = get()
    const before = state.expenseCategories.find((c) => c.id === id)
    if (!before) throw new Error('Category not found')
    const name = String(patch.name ?? before.name).trim()
    if (!name) throw new Error('Category name is required')
    if (state.expenseCategories.some((c) => c.id !== id && c.name.toLowerCase() === name.toLowerCase())) {
      throw new Error('Another category already uses this name')
    }
    set({
      expenseCategories: state.expenseCategories.map((c) =>
        c.id === id ? { ...c, ...patch, name } : c,
      ),
      expenses:
        name !== before.name
          ? state.expenses.map((e) =>
              e.category_id === id ? { ...e, category_name: name } : e,
            )
          : state.expenses,
    })
  },

  deleteExpenseCategory(id) {
    const state = get()
    const inUse = state.expenses.filter((e) => e.category_id === id).length
    if (inUse) return { ok: false, error: `${inUse} voucher(s) use this category. Reassign them first.` }
    set({ expenseCategories: state.expenseCategories.filter((c) => c.id !== id) })
    return { ok: true }
  },

  /* ------------------------------------------------------------ expenses */
  createExpense(payload) {
    const state = get()
    try {
      const date = payload.date ? new Date(payload.date) : new Date()
      const used = new Set(state.expenses.map((e) => e.voucher_no))
      let n = Math.max(0, maxSequence(state.expenses, 'voucher_no', 'EXP')) + 1
      let voucherNo = buildVoucherNo('EXP', n, date)
      while (used.has(voucherNo)) {
        n += 1
        voucherNo = buildVoucherNo('EXP', n, date)
      }
      const expense = {
        ...composeExpense(state, payload),
        id: uid('exp'),
        voucher_no: voucherNo,
        created_at: nowISO(),
      }
      set({
        expenses: [expense, ...state.expenses],
        counters: { ...state.counters, expense: n },
      })
      return { ok: true, expense }
    } catch (err) {
      return { ok: false, error: err.message }
    }
  },

  updateExpense(id, payload) {
    const state = get()
    const existing = state.expenses.find((e) => e.id === id)
    if (!existing) return { ok: false, error: 'Voucher not found' }
    try {
      const expense = {
        ...composeExpense(state, payload, existing),
        id: existing.id,
        voucher_no: existing.voucher_no,
        created_at: existing.created_at,
        updated_at: nowISO(),
      }
      set({ expenses: state.expenses.map((e) => (e.id === id ? expense : e)) })
      return { ok: true, expense }
    } catch (err) {
      return { ok: false, error: err.message }
    }
  },

  duplicateExpense(id) {
    const state = get()
    const source = state.expenses.find((e) => e.id === id)
    if (!source) return { ok: false, error: 'Voucher not found' }
    return get().createExpense({
      categoryId: source.category_id,
      date: nowISO(),
      items: source.items,
      discount: source.discount,
      charges: source.charges,
      roundOff: Number(source.round_off) !== 0,
      payments: source.payments,
      notes: `Copy of ${source.voucher_no}${source.notes ? ` — ${source.notes}` : ''}`,
    })
  },

  deleteExpense(id) {
    const state = get()
    set({ expenses: state.expenses.filter((e) => e.id !== id) })
  },

  /* ------------------------------------------------------------- incomes */
  createIncome(payload) {
    const state = get()
    const amount = Math.max(0, Math.round(Number(payload.amount) || 0))
    const category = String(payload.category || '').trim()
    if (!category) return { ok: false, error: 'Choose an income category' }
    if (!(amount > 0)) return { ok: false, error: 'Enter an amount greater than zero' }
    const date = payload.date ? new Date(payload.date) : new Date()
    const used = new Set(state.incomes.map((i) => i.voucher_no))
    let n = Math.max(0, maxSequence(state.incomes, 'voucher_no', 'INC')) + 1
    let voucherNo = buildVoucherNo('INC', n, date)
    while (used.has(voucherNo)) {
      n += 1
      voucherNo = buildVoucherNo('INC', n, date)
    }
    const type = state.paymentTypes.find((t) => t.id === payload.paymentTypeId) || state.paymentTypes[0]
    const income = {
      id: uid('inc'),
      company_id: state.activeCompanyId,
      voucher_no: voucherNo,
      date: date.toISOString(),
      category,
      amount,
      payment_type: type?.name || 'Cash',
      payment_type_id: type?.id || '',
      account: type?.account || 'cash',
      notes: String(payload.notes || '').trim(),
      created_at: nowISO(),
    }
    set({
      incomes: [income, ...state.incomes],
      counters: { ...state.counters, income: n },
    })
    return { ok: true, income }
  },

  updateIncome(id, patch) {
    const state = get()
    const existing = state.incomes.find((i) => i.id === id)
    if (!existing) return { ok: false, error: 'Income not found' }
    const amount = patch.amount !== undefined ? Math.max(0, Math.round(Number(patch.amount) || 0)) : existing.amount
    if (!(amount > 0)) return { ok: false, error: 'Enter an amount greater than zero' }
    const type =
      state.paymentTypes.find((t) => t.id === (patch.paymentTypeId ?? existing.payment_type_id)) ||
      state.paymentTypes[0]
    const income = {
      ...existing,
      ...patch,
      amount,
      category: String(patch.category ?? existing.category).trim(),
      date: patch.date ? new Date(patch.date).toISOString() : existing.date,
      payment_type: type?.name || existing.payment_type,
      payment_type_id: type?.id || existing.payment_type_id,
      account: type?.account || existing.account,
      updated_at: nowISO(),
    }
    set({ incomes: state.incomes.map((i) => (i.id === id ? income : i)) })
    return { ok: true, income }
  },

  deleteIncome(id) {
    const state = get()
    set({ incomes: state.incomes.filter((i) => i.id !== id) })
  },

  /* ------------------------------------------------------------ payments */
  recordPayment(payload) {
    const state = get()
    const direction = payload.direction === 'out' ? 'out' : 'in'
    const amount = Math.max(0, Math.round(Number(payload.amount) || 0))
    if (!(amount > 0)) return { ok: false, error: 'Enter an amount greater than zero' }
    const partyName = String(payload.partyName || '').trim()
    if (!partyName) return { ok: false, error: 'Choose the party this payment belongs to' }
    const type = state.paymentTypes.find((t) => t.id === payload.paymentTypeId) || state.paymentTypes[0]
    const date = payload.date ? new Date(payload.date) : new Date()
    const prefix = direction === 'out' ? 'PAY' : 'RCPT'
    const scoped = state.payments.filter((p) => p.direction === direction)
    const voucherNo = nextVoucherNumber(scoped, { field: 'voucher_no', prefix, date })
    const payment = {
      id: uid('pmt'),
      company_id: state.activeCompanyId,
      direction,
      voucher_no: voucherNo,
      date: date.toISOString(),
      party_id: payload.partyId || '',
      party_name: partyName,
      amount,
      method: type?.name || (direction === 'out' ? 'Cash' : 'Cash'),
      payment_type_id: type?.id || '',
      account: type?.account || 'cash',
      reference: String(payload.reference || '').trim(),
      notes: String(payload.notes || '').trim(),
      created_at: nowISO(),
    }
    const counterKey = direction === 'out' ? 'paymentOut' : 'paymentIn'
    set({
      payments: [payment, ...state.payments],
      counters: {
        ...state.counters,
        [counterKey]: Math.max(Number(state.counters[counterKey]) || 0, Number(voucherNo.split('-').pop()) || 0),
      },
    })
    return { ok: true, payment }
  },

  deletePayment(id) {
    const state = get()
    set({ payments: state.payments.filter((p) => p.id !== id) })
  },

  /* ----------------------------------------------------------- documents */
  createDocument(payload) {
    const state = get()
    const config = DOC_TYPES[payload.type]
    if (!config) return { ok: false, error: 'Unknown document type' }
    const partyPool = config.party === 'supplier' ? state.suppliers : state.customers
    const party = partyPool.find((p) => p.id === payload.partyId)
    if (!party) return { ok: false, error: `Choose a ${config.party}` }
    const items = (payload.items || []).filter((line) => Number(line.qty) > 0)
    if (!items.length) return { ok: false, error: 'Add at least one line item' }
    const lineInputs = items.map((line) => ({
      price: Math.max(0, Math.round(Number(line.price) || 0)),
      qty: Number(line.qty) || 0,
      discountPct: 0,
    }))
    const totals = computeBillTotals(lineInputs)
    const date = payload.date ? new Date(payload.date) : new Date()
    const scoped = state.documents.filter((d) => d.type === payload.type)
    const docNo = nextVoucherNumber(scoped, { field: 'doc_no', prefix: config.prefix, date })
    const document = {
      id: uid('doc'),
      type: payload.type,
      company_id: state.activeCompanyId,
      doc_no: docNo,
      date: date.toISOString(),
      party_id: party.id,
      party_name: party.name,
      party_kind: config.party,
      items: items.map((line, index) => ({
        productId: line.productId || '',
        name: String(line.name || '').trim(),
        qty: Number(line.qty) || 0,
        price: lineInputs[index].price,
        line_total: totals.lines[index].lineTotal,
      })),
      subtotal: totals.subtotal,
      total: totals.total,
      notes: String(payload.notes || '').trim(),
      from: String(payload.from || '').trim(),
      to: String(payload.to || '').trim(),
      status: 'open',
      created_at: nowISO(),
    }
    set({ documents: [document, ...state.documents] })
    return { ok: true, document }
  },

  updateDocumentStatus(id, status) {
    const state = get()
    set({
      documents: state.documents.map((d) =>
        d.id === id ? { ...d, status, updated_at: nowISO() } : d,
      ),
    })
  },

  deleteDocument(id) {
    const state = get()
    set({ documents: state.documents.filter((d) => d.id !== id) })
  },

  /* ----------------------------------------------------- convert to sale */
  /**
   * Raise an invoice from a sale order or a delivery order.
   *
   * The trade document never moved stock; the invoice does. The bill is created
   * as a credit invoice (payment pending) so the shop can collect against it
   * from Debts, and the document is stamped with the invoice it produced so the
   * same order can never be invoiced twice.
   */
  convertDocumentToSale(docId) {
    const state = get()
    const doc = state.documents.find((d) => d.id === docId)
    if (!doc) return { ok: false, error: 'Document not found' }
    if (doc.converted_sale_id) {
      const existing = state.sales.find((s) => s.id === doc.converted_sale_id)
      if (existing) return { ok: true, sale: existing, duplicate: true }
    }
    if (doc.type !== 'sale-order' && doc.type !== 'challan') {
      return { ok: false, error: 'Only sale orders and delivery orders can be invoiced' }
    }
    if (doc.type === 'challan' && (!String(doc.from || '').trim() || !String(doc.to || '').trim())) {
      return { ok: false, error: 'Add the From and To addresses before invoicing this delivery order' }
    }
    const customer = state.customers.find((c) => c.id === doc.party_id)
    if (!customer) return { ok: false, error: 'Choose a customer for this order first' }
    if (!doc.items?.length) return { ok: false, error: 'This order has no line items' }
    const missing = doc.items.find((it) => !state.products.some((p) => p.id === it.productId))
    if (missing) {
      return { ok: false, error: `${missing.name || 'A line item'} is no longer in the catalogue` }
    }
    const lines = doc.items.map((it) => {
      const product = state.products.find((p) => p.id === it.productId)
      return {
        productId: it.productId,
        // buildSale reads prices off the product row, so pin the values
        // agreed on the order instead of whatever the catalogue says today.
        product: { ...product, selling_price: it.price },
        qty: it.qty,
        price: it.price,
        discountPct: 0,
      }
    })
    const res = get().recordSale({
      lines,
      customerId: customer.id,
      payment: { method: 'debt', dueDate: debtDueDate(new Date()) },
      clientId: `doc-convert-${doc.id}`,
    })
    if (!res.ok) return res
    // recordSale only touches sales/stock, so re-read the document register.
    set({
      documents: get().documents.map((d) =>
        d.id === doc.id
          ? {
              ...d,
              status: 'closed',
              converted_sale_id: res.sale.id,
              converted_invoice_no: res.sale.invoice_no,
              converted_at: nowISO(),
            }
          : d,
      ),
    })
    return res
  },

  updateDocumentAddress(docId, from, to) {
    const state = get()
    set({
      documents: state.documents.map((d) =>
        d.id === docId ? { ...d, from, to } : d
      ),
    })
    return { ok: true }
  },

  /* --------------------------------------------------------- payment types */
  addPaymentType(payload) {
    const state = get()
    const name = String(typeof payload === 'string' ? payload : payload?.name || '').trim()
    if (!name) throw new Error('Payment type name is required')
    if (state.paymentTypes.some((t) => t.name.toLowerCase() === name.toLowerCase())) {
      throw new Error('A payment type with this name already exists')
    }
    const type = {
      id: uid('pt'),
      name,
      account: payload?.account === 'bank' ? 'bank' : 'cash',
      created_at: nowISO(),
    }
    set({ paymentTypes: [...state.paymentTypes, type] })
    return type
  },

  deletePaymentType(id) {
    const state = get()
    const used =
      state.expenses.some((e) => (e.payments || []).some((p) => p.type_id === id)) ||
      state.incomes.some((i) => i.payment_type_id === id) ||
      state.payments.some((p) => p.payment_type_id === id)
    if (used) return { ok: false, error: 'This payment type is used by saved documents' }
    set({ paymentTypes: state.paymentTypes.filter((t) => t.id !== id) })
    return { ok: true }
  },

  /* --------------------------------------------------------------- sales */
  recordSale(payload) {
    const state = get()
    if (payload.clientId) {
      const existing = state.sales.find((s) => s.client_id === payload.clientId)
      if (existing) return { ok: true, sale: existing, duplicate: true }
    }
    if (
      !payload.walkIn &&
      (!payload.customerId || !state.customers.some((customer) => customer.id === payload.customerId))
    ) {
      return { ok: false, error: 'Select a valid customer before completing the bill' }
    }
    if (payload.walkIn && payload.payment?.method === 'debt') {
      return { ok: false, error: 'Walk-in bills must be paid at the counter' }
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
        billDiscount: payload.billDiscount,
        roundOffMode: payload.roundOffMode,
        customerId: payload.walkIn ? null : payload.customerId,
        customerName: payload.walkIn ? payload.customerName || 'Walk-in customer' : '',
        payment: payload.payment,
        documentLanguage: payload.documentLanguage,
        invoiceNo,
        cashier: payload.cashier || state.settings.cashier,
        clientId: payload.clientId,
      })
      sale.company_id = state.activeCompanyId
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

  /**
   * Record a collection against a credit bill. Partial collections are allowed,
   * so an installment can be paid without closing the whole debt.
   */
  collectDebt(saleId, amount, { date = new Date(), method = 'cash' } = {}) {
    const state = get()
    const sale = state.sales.find((s) => s.id === saleId)
    if (!sale) return { ok: false, error: 'Bill not found' }
    const balance = saleBalance(sale)
    const value = Math.max(0, Math.min(balance, Math.round(Number(amount) || 0)))
    if (!(value > 0)) return { ok: false, error: 'Enter an amount greater than zero' }
    const tender = ['cash', 'upi', 'card'].includes(method) ? method : 'cash'
    const collection = {
      id: uid('col'),
      date: new Date(date).toISOString(),
      amount: value,
      method: tender,
    }
    const paid = Math.max(0, Number(sale.amount_paid) || 0) + value
    const remaining = Math.max(0, balance - value)
    const updated = {
      ...sale,
      amount_paid: Math.min(Number(sale.total) || 0, paid),
      balance_due: remaining,
      payment_status: remaining <= 0 ? 'paid' : 'partial',
      payment: {
        ...(sale.payment || {}),
        collections: [...(sale.payment?.collections || []), collection],
      },
    }
    set({ sales: state.sales.map((s) => (s.id === saleId ? updated : s)) })
    return { ok: true, sale: updated, collection }
  },

  /* ----------------------------------------------------------- parked bills */
  parkBill(payload) {
    const state = get()
    const cart = useCartStore.getState()
    if (!cart.items.length) return { ok: false, error: 'Cart is empty' }
    const billDiscount = payload?.billDiscount || cart.billDiscount || { mode: 'pct', value: 0 }
    const parked = {
      id: uid('parked'),
      name: payload.name || `Bill ${state.parkedBills.length + 1}`,
      items: cart.items,
      customerId: cart.customerId,
      note: cart.note,
      billDiscount,
      createdAt: nowISO(),
      updatedAt: nowISO(),
    }
    set({ parkedBills: [...state.parkedBills, parked] })
    // Clear cart after parking
    useCartStore.getState().clear()
    return { ok: true, parked }
  },

  restoreParkedBill(parkedId) {
    const state = get()
    const parked = state.parkedBills.find((p) => p.id === parkedId)
    if (!parked) return { ok: false, error: 'Parked bill not found' }
    // Load into cart
    const cart = useCartStore.getState()
    cart.setItems(parked.items)
    cart.setCustomer(parked.customerId)
    cart.setNote(parked.note)
    cart.setBillDiscount(parked.billDiscount || { mode: 'pct', value: 0 })
    // Remove from parked bills
    set({ parkedBills: state.parkedBills.filter((p) => p.id !== parkedId) })
    return { ok: true }
  },

  deleteParkedBill(parkedId) {
    const state = get()
    set({ parkedBills: state.parkedBills.filter((p) => p.id !== parkedId) })
    return { ok: true }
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
      }))
      if (lines.some((l) => !(l.qty > 0) || !(l.purchase_price >= 0))) {
        throw new Error('Every line needs a quantity above zero and a valid price')
      }
      const totals = computeBillTotals(lines)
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
        line_total: totals.lines[i].lineTotal,
      }))
      const purchase = {
        id: uid('pur'),
        purchase_no: purchaseNo,
        company_id: state.activeCompanyId,
        supplier_id: supplier.id,
        supplier_name: supplier.name,
        date: date.toISOString(),
        items,
        subtotal: totals.subtotal,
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
      ret.company_id = state.activeCompanyId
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
    const settings = { ...state.settings, ...patch, updated_at: nowISO() }
    const companies = patch.storeName
      ? state.companies.map((company) =>
          company.id === state.activeCompanyId
            ? {
                ...company,
                name: String(patch.storeName).trim(),
                tagline: patch.tagline !== undefined ? String(patch.tagline || '') : company.tagline,
                phone: patch.phone !== undefined ? String(patch.phone || '') : company.phone,
                address: patch.address !== undefined ? String(patch.address || '') : company.address,
              }
            : company,
        )
      : state.companies
    set({ settings, companies })
  },
}))

/** Compose + validate an expense voucher. Throws on invalid drafts. */
function composeExpense(state, payload, existing = null) {
  const category = state.expenseCategories.find((c) => c.id === payload.categoryId)
  if (!category) throw new Error('Choose an expense category')
  const totals = computeExpenseTotals({
    items: payload.items,
    discount: payload.discount,
    charges: payload.charges,
    roundOff: payload.roundOff,
  })
  const usable = totals.activeLines.filter((line) => line.name && line.amount > 0)
  if (!usable.length) throw new Error('Add at least one billed item with an amount')
  if (!(totals.total > 0)) throw new Error('The voucher total must be greater than zero')
  const payments = (payload.payments || [])
    .map((payment) => {
      const type = state.paymentTypes.find((t) => t.id === payment.typeId)
      return {
        type_id: payment.typeId || '',
        type_name: type?.name || payment.typeName || 'Cash',
        account: type?.account || (payment.account === 'bank' ? 'bank' : 'cash'),
        amount: Math.max(0, Math.round(Number(payment.amount) || 0)),
      }
    })
    .filter((payment) => payment.type_id && payment.amount > 0)
  if (!payments.length) throw new Error('Add how this expense was paid')
  if (paymentTotal(payments) !== totals.total) {
    throw new Error('Payments must add up to the voucher total')
  }
  const date = payload.date ? new Date(payload.date) : new Date()
  return {
    ...(existing || {}),
    company_id: existing?.company_id || state.activeCompanyId,
    category_id: category.id,
    category_name: category.name,
    date: date.toISOString(),
    items: usable.map((line) => ({ ...line })),
    sub_total: totals.subTotal,
    discount: totals.discount,
    charges: totals.charges,
    round_off: totals.roundOff,
    total: totals.total,
    payment_type: payments[0]?.type_name || 'Cash',
    payments,
    notes: String(payload.notes || '').trim(),
    updated_at: nowISO(),
  }
}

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

export const selectSettings = (s) => s.settings
export const selectProducts = (s) => s.products
export const selectSales = (s) => s.sales
export const selectorToday = () => todayKey()

const PERSIST_KEYS = [
  'products',
  'categories',
  'customers',
  'suppliers',
  'purchases',
  'sales',
  'returns',
  'stockMovements',
  'parkedBills',
  'companies',
  'activeCompanyId',
  'expenseCategories',
  'paymentTypes',
  'expenses',
  'incomes',
  'documents',
  'payments',
  'settings',
  'counters',
  'meta',
]

function extractPersistableState(state) {
  const out = {}
  for (const k of PERSIST_KEYS) out[k] = state[k]
  return out
}

if (typeof window !== 'undefined') {
  useAppStore.subscribe((state, prevState) => {
    if (applyingRemoteState || !state.hydrated || !state.syncReady) return
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('pos_admin_token') : null
    if (!token) return
    const changed = PERSIST_KEYS.some((k) => state[k] !== prevState[k])
    if (changed) {
      getLanClient().pushAdminStateDebounced(() => extractPersistableState(useAppStore.getState()))
    }
  })
}
