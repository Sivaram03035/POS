/**
 * Biller terminal store (Zustand).
 *
 * Role-scoped for counter billing: manages catalogue (selling prices & stock only,
 * no cost prices), customers, sales, returns, credit collections, parked bills,
 * active counter shift, and real-time LAN/WiFi sync with the Admin terminal.
 */
import { create } from 'zustand'
import { useCartStore } from './useCartStore.js'
import { LEGACY_BUNDLED_LOGO } from '../data/logo.js'
import { createLanSyncClient, getHubUrl } from '../services/lanSyncService.js'
import { applyStockMoves } from '../services/inventoryService.js'
import { buildSale, buildReturn, validateStock } from '../services/billingService.js'
import { debtDueDate, saleBalance } from '../services/debtService.js'
import { buildInvoiceNo, returnNoFor } from '../utils/invoice.js'
import { nowISO, clampFutureRows } from '../utils/date.js'

const uid = (prefix) =>
  `${prefix}-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`

const SHIFT_STORAGE_KEY = 'aaliya.biller-shift.v1'

function defaultShift() {
  return {
    shiftId: uid('shift'),
    counterName: 'Counter 1',
    billerName: 'Cashier 1',
    openingFloat: 0,
    startedAt: nowISO(),
    locked: false,
    history: [],
  }
}

function readStoredShift() {
  try {
    if (typeof localStorage === 'undefined') return defaultShift()
    const raw = localStorage.getItem(SHIFT_STORAGE_KEY)
    if (!raw) return defaultShift()
    const parsed = JSON.parse(raw)
    return { ...defaultShift(), ...parsed }
  } catch {
    return defaultShift()
  }
}

function writeStoredShift(shift) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SHIFT_STORAGE_KEY, JSON.stringify(shift))
    }
  } catch {
    /* ignore */
  }
}

export const SCHEMA_VERSION = 4

const LEGACY_PLACEHOLDER_LOGO =
  'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIiB2aWV3Qm94PSIwIDAgMjAwIDIwMCI+PHJlY3Qgd2lkdGg9IjIwMCI'

function sanitizeBillerData(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  const settings = {
    storeName: String(source.settings?.storeName || '').trim() || 'My Store',
    tagline: String(source.settings?.tagline || '').trim(),
    address: String(source.settings?.address || '').trim(),
    phone: String(source.settings?.phone || '').trim(),
    invoicePrefix: String(source.settings?.invoicePrefix || 'INV').trim().toUpperCase(),
    nextInvoiceNumber: Math.max(1, Number(source.settings?.nextInvoiceNumber) || 1),
    receiptWidth: String(source.settings?.receiptWidth || '80'),
    currency: String(source.settings?.currency || 'INR'),
    language: String(source.settings?.language || 'en'),
    lowStockThreshold: Math.max(0, Math.floor(Number(source.settings?.lowStockThreshold) || 5)),
    cashier: String(source.settings?.cashier || 'Counter 1').trim(),
    thankYouMessage: String(source.settings?.thankYouMessage || 'Thank you for shopping with us.').trim(),
    terms: String(source.settings?.terms || '').trim(),
    enableRoundOff: Boolean(source.settings?.enableRoundOff),
    storeLogo: String(source.settings?.storeLogo || ''),
    partiesBannerDismissed: Boolean(source.settings?.partiesBannerDismissed),
    created_at: String(source.settings?.created_at || nowISO()),
    updated_at: nowISO(),
  }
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
    primary: company.primary ?? index === 0,
  }))
  const primaryCompanyId = companies.length
    ? companies.find((c) => c.primary)?.id || companies[0].id
    : 'co-001'
  const activeCompanyId = companies.some((c) => c.id === source.activeCompanyId)
    ? source.activeCompanyId
    : primaryCompanyId

  const stamp = (list) =>
    (Array.isArray(list) ? list : []).map((item) =>
      item && item.company_id ? item : { ...item, company_id: primaryCompanyId },
    )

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
    return {
      ...sale,
      document_language: sale.document_language === 'ta' ? 'ta' : 'en',
      items: (sale.items || []).map(({ cost_price, ...it }) => ({
        ...it,
        discount_pct: Number.isFinite(Number(it.discount_pct))
          ? Number(it.discount_pct)
          : Number(it.discount_amount) > 0 && Number(it.price) > 0 && Number(it.qty) > 0
            ? Math.round((Number(it.discount_amount) / (Number(it.price) * Number(it.qty))) * 10000) / 100
            : 0,
      })),
      amount_paid: Math.max(0, Math.min(total, Math.round(paid))),
      balance_due: Math.max(0, Math.min(total, Math.round(balance))),
      payment_status: sale.payment_status || (Math.round(balance) > 0 ? 'unpaid' : 'paid'),
      due_date: sale.due_date || (credit ? debtDueDate(sale.date) : ''),
      payment: {
        ...(sale.payment || {}),
        splits: credit
          ? (sale.payment?.splits || []).filter(
              (split) => ['cash', 'upi', 'card'].includes(split.method) && Number(split.amount) > 0,
            )
          : sale.payment?.splits,
        collections: Array.isArray(sale.payment?.collections) ? sale.payment.collections : [],
      },
    }
  })

  // Strip purchase_price so Biller terminals never expose supplier cost / margins
  const products = stamp((Array.isArray(source.products) ? source.products : [])).map(
    ({ purchase_price, ...rest }) => ({
      ...rest,
      discount_type: rest.discount_type === 'amount' ? 'amount' : 'percent',
      discount_value: Math.max(0, Math.round(Number(rest.discount_value) || 0)),
    }),
  )

  return {
    schemaVersion: SCHEMA_VERSION,
    seeded: false,
    demo: false,
    products,
    categories: Array.isArray(source.categories) ? source.categories : [],
    customers: stamp(source.customers).map((c) => ({
      ...c,
      preferred_language: c.preferred_language === 'ta' ? 'ta' : 'en',
      opening_balance: Math.max(0, Math.round(Number(c.opening_balance) || 0)),
    })),
    sales,
    returns: stamp(source.returns),
    parkedBills: Array.isArray(source.parkedBills) ? source.parkedBills : [],
    companies,
    activeCompanyId,
    settings,
    counters: { return: Number(source.counters?.return) || 0 },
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

let lanClient = null

function getLanClient() {
  if (lanClient) return lanClient
  lanClient = createLanSyncClient({
    role: 'biller',
    getTerminalName: () => {
      const sh = useAppStore.getState().shift
      return `${sh?.billerName || 'Cashier'} (${sh?.counterName || 'Counter 1'})`
    },
    onRemoteState: (remote) => {
      useAppStore.getState().applyRemoteState(remote)
    },
    onSeedRequested: () => {
      // Biller waits for Admin to seed, or uses local sample cache until Admin connects
    },
    onStatusChange: (lanStatus) => {
      useAppStore.setState({ lanStatus })
    },
  })
  return lanClient
}

export const useAppStore = create((set, get) => ({
  hydrated: false,
  shift: readStoredShift(),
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
  ...sanitizeBillerData({}),

  hydrate() {
    if (get().hydrated) return
    set({ ...sanitizeBillerData({}), hydrated: true, shift: readStoredShift() })
    if (typeof window !== 'undefined') {
      const token = typeof localStorage !== 'undefined' ? localStorage.getItem('pos_biller_token') : null
      if (token && typeof fetch !== 'undefined') {
        const base = getHubUrl()
        fetch(`${base}/api/sync/biller-state`, { headers: { Authorization: `Bearer ${token}` } })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.has_state && d?.state) get().applyRemoteState(d.state)
          })
          .catch(() => {})
      }
      if (typeof WebSocket !== 'undefined') {
        getLanClient().start()
      }
    }
  },

  applyRemoteState(remote) {
    if (!remote || typeof remote !== 'object') return
    const normalized = sanitizeBillerData(remote)
    const local = get()
    // Backend state doesn't carry shift metadata; preserve it so the active
    // shift/cash-drawer stats don't lose the current bill after WS sync.
    const localShiftBySaleId = new Map(
      (local.sales || [])
        .filter((s) => s?.id && (s.shift_id || s.counter_name))
        .map((s) => [s.id, { shift_id: s.shift_id || '', counter_name: s.counter_name || '' }]),
    )
    const mergedSales = (normalized.sales || []).map((s) => {
      const localShift = localShiftBySaleId.get(s.id)
      if (!localShift) return s
      return {
        ...s,
        shift_id: s.shift_id || localShift.shift_id,
        counter_name: s.counter_name || localShift.counter_name,
      }
    })
    set({ ...normalized, sales: mergedSales, hydrated: true })
  },

  reconnectLan(url) {
    getLanClient().reconnect(url)
  },

  /* --------------------------------------------------------- counter shift */
  startShift({ counterName, billerName, openingFloat = 0 }) {
    const next = {
      ...get().shift,
      shiftId: uid('shift'),
      counterName: String(counterName || 'Counter 1').trim() || 'Counter 1',
      billerName: String(billerName || 'Cashier').trim() || 'Cashier',
      openingFloat: Math.max(0, Math.round(Number(openingFloat) || 0)),
      startedAt: nowISO(),
      locked: false,
    }
    writeStoredShift(next)
    set({ shift: next })
    if (lanClient?.getStatus().connected) {
      lanClient.reconnect()
    }
    return next
  },

  updateShiftIdentity({ counterName, billerName }) {
    const next = {
      ...get().shift,
      counterName: String(counterName || get().shift.counterName).trim() || 'Counter 1',
      billerName: String(billerName || get().shift.billerName).trim() || 'Cashier',
      locked: false,
    }
    writeStoredShift(next)
    set({ shift: next })
    if (lanClient?.getStatus().connected) {
      lanClient.reconnect()
    }
    return next
  },

  lockShift() {
    const next = { ...get().shift, locked: true }
    writeStoredShift(next)
    set({ shift: next })
  },

  unlockShift() {
    const next = { ...get().shift, locked: false }
    writeStoredShift(next)
    set({ shift: next })
  },

  closeAndStartNewShift({ closingSummary, nextCounter, nextBiller, nextFloat = 0 }) {
    const prev = get().shift
    const history = [
      { ...closingSummary, closedAt: nowISO(), shiftId: prev.shiftId },
      ...(prev.history || []),
    ].slice(0, 20)
    const next = {
      shiftId: uid('shift'),
      counterName: String(nextCounter || prev.counterName || 'Counter 1').trim(),
      billerName: String(nextBiller || prev.billerName || 'Cashier').trim(),
      openingFloat: Math.max(0, Math.round(Number(nextFloat) || 0)),
      startedAt: nowISO(),
      locked: false,
      history,
    }
    writeStoredShift(next)
    set({ shift: next })
    if (lanClient?.getStatus().connected) {
      lanClient.reconnect()
    }
    return next
  },

  /* ------------------------------------------------------------- customers */
  addCustomer(payload) {
    const state = get()
    const nextNum = state.customers.length + 1
    const customer = {
      id: uid('c'),
      company_id: state.activeCompanyId,
      code: `CUST-${String(nextNum).padStart(3, '0')}`,
      name: String(payload.name || '').trim(),
      name_ta: String(payload.name_ta || '').trim(),
      phone: String(payload.phone || '').trim(),
      area: String(payload.area || '').trim(),
      preferred_language: payload.preferred_language === 'ta' ? 'ta' : 'en',
      email: String(payload.email || '').trim(),
      address: String(payload.address || '').trim(),
      opening_balance: 0,
      created_at: nowISO(),
    }
    set({ customers: [customer, ...state.customers] })
    if (lanClient?.getStatus().connected) {
      lanClient.postJson('/api/sync/customers', { customer, isUpdate: false })
    }
    return customer
  },

  updateCustomer(id, patch) {
    const state = get()
    let updated = null
    const customers = state.customers.map((c) => {
      if (c.id !== id) return c
      updated = {
        ...c,
        ...patch,
        preferred_language:
          (patch.preferred_language ?? c.preferred_language) === 'ta' ? 'ta' : 'en',
      }
      return updated
    })
    set({ customers })
    if (updated && lanClient?.getStatus().connected) {
      lanClient.postJson('/api/sync/customers', { customer: updated, isUpdate: true })
    }
  },

  /* --------------------------------------------------------------- billing */
  async recordSale(payload) {
    const state = get()
    if (payload.clientId) {
      const existing = state.sales.find((s) => s.client_id === payload.clientId)
      if (existing) return { ok: true, sale: existing, duplicate: true }
    }
    if (
      !payload.walkIn &&
      (!payload.customerId || !state.customers.some((c) => c.id === payload.customerId))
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
      const shift = state.shift
      const cashierLabel =
        payload.cashier ||
        (shift?.billerName ? `${shift.billerName} (${shift.counterName || 'Counter 1'})` : state.settings.cashier)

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
        cashier: cashierLabel,
        clientId: payload.clientId,
      })
      sale.company_id = state.activeCompanyId
      sale.counter_name = shift?.counterName || 'Counter 1'
      sale.shift_id = shift?.shiftId || ''

      // If LAN sync hub is connected, record atomically on the hub first so
      // invoice numbering & multi-counter stock stay strictly consistent.
      if (lanClient?.getStatus().connected) {
        const res = await lanClient.postJson('/api/sync/sales', { sale, stockMoves })
        if (!res.ok && !res.offline) {
          return { ok: false, error: res.error || 'Could not sync sale to server' }
        }
        if (res.ok && res.sale) {
          // Server is authoritative for totals/numbering, but it doesn't store
          // shift metadata yet; preserve local shift fields for drawer stats.
          const syncedSale = {
            ...sale,
            ...res.sale,
            shift_id: res.sale.shift_id || sale.shift_id || '',
            counter_name: res.sale.counter_name || sale.counter_name || '',
          }
          const freshState = get()
          const already = freshState.sales.some((s) => s.id === syncedSale.id)
          if (!already) {
            const products = applyStockMoves(freshState.products, stockMoves)
            set({
              sales: [...freshState.sales, syncedSale],
              products,
              settings: {
                ...freshState.settings,
                nextInvoiceNumber: Math.max(freshState.settings.nextInvoiceNumber || 1, number + 1),
                updated_at: nowISO(),
              },
            })
          } else {
            // WS/state sync may have arrived first; ensure the local shift stats
            // still see this sale.
            set({
              sales: freshState.sales.map((s) => (s.id === syncedSale.id ? { ...s, ...syncedSale } : s)),
            })
          }
          return { ok: true, sale: syncedSale }
        }
      }

      const products = applyStockMoves(state.products, stockMoves)
      set({
        sales: [...state.sales, sale],
        products,
        settings: { ...state.settings, nextInvoiceNumber: number + 1, updated_at: nowISO() },
      })
      return { ok: true, sale }
    } catch (err) {
      return { ok: false, error: err.message, fieldErrors: err.fieldErrors }
    }
  },

  async collectDebt(saleId, amount, { date = new Date(), method = 'cash' } = {}) {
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
      cashier: state.shift?.billerName
        ? `${state.shift.billerName} (${state.shift.counterName})`
        : state.settings.cashier,
      shift_id: state.shift?.shiftId || '',
    }
    const paid = Math.max(0, Number(sale.amount_paid) || 0) + value
    const remaining = Math.max(0, balance - value)
    const nextPaid = Math.min(Number(sale.total) || 0, paid)
    const nextStatus = remaining <= 0 ? 'paid' : 'partial'
    const updated = {
      ...sale,
      amount_paid: nextPaid,
      balance_due: remaining,
      payment_status: nextStatus,
      payment: {
        ...(sale.payment || {}),
        collections: [...(sale.payment?.collections || []), collection],
      },
    }

    if (lanClient?.getStatus().connected) {
      const res = await lanClient.postJson('/api/sync/debt-collect', {
        saleId,
        collection,
        amountPaid: nextPaid,
        balanceDue: remaining,
        paymentStatus: nextStatus,
      })
      if (!res.ok && !res.offline) {
        return { ok: false, error: res.error || 'Could not sync collection' }
      }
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
      counterName: state.shift?.counterName || 'Counter 1',
      billerName: state.shift?.billerName || 'Cashier',
      createdAt: nowISO(),
      updatedAt: nowISO(),
    }
    const parkedBills = [...state.parkedBills, parked]
    set({ parkedBills })
    useCartStore.getState().clear()
    if (lanClient?.getStatus().connected) {
      lanClient.postJson('/api/sync/parked', { parkedBills })
    }
    return { ok: true, parked }
  },

  restoreParkedBill(parkedId) {
    const state = get()
    const parked = state.parkedBills.find((p) => p.id === parkedId)
    if (!parked) return { ok: false, error: 'Parked bill not found' }
    const cart = useCartStore.getState()
    cart.setItems(parked.items)
    cart.setCustomer(parked.customerId)
    cart.setNote(parked.note)
    cart.setBillDiscount(parked.billDiscount || { mode: 'pct', value: 0 })
    const parkedBills = state.parkedBills.filter((p) => p.id !== parkedId)
    set({ parkedBills })
    if (lanClient?.getStatus().connected) {
      lanClient.postJson('/api/sync/parked', { parkedBills })
    }
    return { ok: true }
  },

  deleteParkedBill(parkedId) {
    const state = get()
    const parkedBills = state.parkedBills.filter((p) => p.id !== parkedId)
    set({ parkedBills })
    if (lanClient?.getStatus().connected) {
      lanClient.postJson('/api/sync/parked', { parkedBills })
    }
    return { ok: true }
  },

  /* ------------------------------------------------------------- returns */
  async createReturn(payload) {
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
      ret.cashier = state.shift?.billerName
        ? `${state.shift.billerName} (${state.shift.counterName})`
        : state.settings.cashier
      ret.shift_id = state.shift?.shiftId || ''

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

      if (lanClient?.getStatus().connected) {
        const res = await lanClient.postJson('/api/sync/returns', {
          ret,
          stockMoves,
          saleStatus: status,
        })
        if (!res.ok && !res.offline) {
          return { ok: false, error: res.error || 'Could not sync return' }
        }
        if (res.ok && res.ret) {
          const syncedRet = res.ret
          const fresh = get()
          if (!fresh.returns.some((r) => r.id === syncedRet.id)) {
            const products = applyStockMoves(fresh.products, stockMoves)
            set({
              returns: [...fresh.returns, syncedRet],
              products,
              sales: fresh.sales.map((s) => (s.id === sale.id ? { ...s, status } : s)),
              counters: { ...fresh.counters, return: Math.max(fresh.counters.return || 0, n) },
            })
          }
          return { ok: true, ret: syncedRet }
        }
      }

      const products = applyStockMoves(state.products, stockMoves)
      set({
        returns: allReturns,
        products,
        sales: state.sales.map((s) => (s.id === sale.id ? { ...s, status } : s)),
        counters: { ...state.counters, return: n },
      })
      return { ok: true, ret }
    } catch (err) {
      return { ok: false, error: err.message, fieldErrors: err.fieldErrors }
    }
  },

  updateSettings(patch) {
    // Biller can only change display language locally without altering store-wide admin config
    const state = get()
    const allowed = {}
    if (patch.language) allowed.language = patch.language
    const settings = { ...state.settings, ...allowed }
    set({ settings })
  },
}))
