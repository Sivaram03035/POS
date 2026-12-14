/**
 * Billing domain logic — cart maths, sale construction, payments and returns.
 * Pure functions: no React, no storage. This is the only place that decides
 * what a bill costs, which keeps GST/discount rules out of the components.
 */
import { computeBillTotals, calcLine } from '../utils/gst.js'
import { debtDueDate } from './debtService.js'

/** Build the line inputs the tax engine expects from cart rows. */
export function cartLineInputs(lines) {
  return (lines || []).map((l) => {
    const mode = l.discountMode === 'amt' ? 'amt' : 'pct'
    const value = Math.max(0, Number(l.discountValue ?? l.discountPct) || 0)
    return {
      price: l.product?.selling_price ?? l.price ?? 0,
      qty: Number(l.qty) || 0,
      discountPct: mode === 'pct' ? value : 0,
      discountAmount: mode === 'amt' ? Math.round(value) : 0,
      gstRate: l.product?.gst_percentage ?? l.gstRate ?? 0,
    }
  })
}

/** Totals for a cart. Cart rows carry a `product` object. */
export function cartTotals(lines, settings, billDiscount = {}, roundOffMode) {
  return computeBillTotals(cartLineInputs(lines), {
    inclusive: Boolean(settings?.priceIncludesTax),
    roundOffMode: roundOffMode ?? (settings?.enableRoundOff ? 'nearest' : 'none'),
    billDiscountPct: billDiscount?.mode === 'pct' ? Number(billDiscount.value) || 0 : 0,
    billDiscountAmount: billDiscount?.mode === 'amt' ? Math.round(Number(billDiscount.value) || 0) : 0,
  })
}

/**
 * Per-line stock problems. Returns a map productId → message.
 * Quantities in the same product added twice are summed before checking.
 */
export function validateStock(lines, products) {
  const byId = new Map((products || []).map((p) => [p.id, p]))
  const wanted = new Map()
  ;(lines || []).forEach((l) => {
    wanted.set(l.productId, (wanted.get(l.productId) || 0) + (Number(l.qty) || 0))
  })
  const errors = {}
  wanted.forEach((qty, id) => {
    const p = byId.get(id)
    if (!p) {
      errors[id] = 'Product no longer exists'
    } else if (qty <= 0) {
      errors[id] = 'Quantity must be greater than zero'
    } else if (qty > p.stock) {
      errors[id] = `Only ${p.stock} ${p.unit || 'units'} in stock`
    }
  })
  return errors
}

export function validatePayment(total, payment) {
  if (!payment) return { _: 'Payment method is required' }
  const method = payment.method
  if (!['cash', 'upi', 'card', 'split', 'debt'].includes(method)) return { _: 'Unknown payment method' }
  if (method === 'split') {
    const splits = (payment.splits || []).filter((s) => Number(s.amount) > 0)
    if (splits.length < 2) return { splits: 'A split payment needs at least two tenders' }
    const sum = splits.reduce((s, x) => s + Math.round(Number(x.amount) || 0), 0)
    if (sum !== total) return { splits: `Tenders add up to ${(sum / 100).toFixed(2)}, bill is ${(total / 100).toFixed(2)}` }
    if (splits.some((s) => !['cash', 'upi', 'card'].includes(s.method))) return { splits: 'Invalid tender method' }
    return {}
  }
  if (method === 'cash') {
    const received = Math.round(Number(payment.received) || 0)
    if (received < total) return { received: 'Cash received is less than the bill total' }
  }
  return {}
}

/**
 * Create a sale object. Stock is *not* mutated here — the store applies the
 * returned movements inside the same atomic action.
 */
export function buildSale({
  lines,
  settings,
  billDiscount = {},
  roundOffMode,
  customerId = null,
  payment,
  invoiceNo,
  cashier,
  clientId,
  documentLanguage = 'en',
  date = new Date(),
}) {
  if (!lines?.length) throw new Error('Cannot record an empty bill')
  const totals = cartTotals(lines, settings, billDiscount, roundOffMode)
  const payErrors = validatePayment(totals.total, payment)
  if (Object.keys(payErrors).length) {
    const err = new Error(Object.values(payErrors)[0])
    err.fieldErrors = payErrors
    throw err
  }

  const items = lines.map((l, i) => {
    const p = l.product
    const t = totals.lines[i]
    const discountMode = l.discountMode === 'amt' ? 'amt' : 'pct'
    const discountValue = Math.max(0, Number(l.discountValue ?? l.discountPct) || 0)
    return {
      productId: p.id,
      sku: p.product_id,
      barcode: p.barcode,
      name: p.name,
      name_ta: p.name_ta || '',
      unit: p.unit,
      qty: Number(l.qty),
      price: p.selling_price,
      mrp: p.mrp,
      cost_price: p.purchase_price,
      discount_mode: discountMode,
      discount_value: discountValue,
      discount_pct: discountMode === 'pct' ? discountValue : t.gross ? Math.round((t.discount / t.gross) * 10000) / 100 : 0,
      discount_amount: t.discount,
      gst_rate: p.gst_percentage,
      taxable: t.finalTaxable,
      tax: t.finalTax,
      line_total: t.lineTotal,
    }
  })

  const method = payment.method
  const isDebt = method === 'debt'
  // A credit bill may still collect an advance (installment) at billing time.
  // Only that advance reaches the cash book; the rest becomes a receivable.
  const advance = isDebt
    ? Math.max(0, Math.min(totals.total, Math.round(Number(payment.advance) || 0)))
    : 0
  const advanceMethod = ['cash', 'upi', 'card'].includes(payment.advanceMethod)
    ? payment.advanceMethod
    : 'cash'
  const received = isDebt
    ? advance
    : method === 'cash'
      ? Math.round(Number(payment.received) || totals.total)
      : totals.total
  const splits = isDebt
    ? advance > 0
      ? [{ method: advanceMethod, amount: advance }]
      : []
    : method === 'split'
      ? (payment.splits || [])
          .filter((s) => Number(s.amount) > 0)
          .map((s) => ({ method: s.method, amount: Math.round(Number(s.amount)) }))
      : [{ method, amount: totals.total }]

  return {
    sale: {
      id: `sale-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e4).toString(36)}`,
      client_id: clientId,
      invoice_no: invoiceNo,
      date: new Date(date).toISOString(),
      document_language: documentLanguage === 'ta' ? 'ta' : 'en',
      customer_id: customerId || null,
      cashier: cashier || settings?.cashier || 'Counter 1',
      items,
      subtotal: totals.subtotal,
      gross_total: totals.gross,
      item_discount: totals.itemDiscount,
      bill_discount: totals.billDiscount,
      bill_discount_mode: billDiscount?.mode === 'amt' ? 'amt' : 'pct',
      bill_discount_value: Math.max(0, Number(billDiscount?.value) || 0),
      bill_discount_pct: totals.billDiscountPct,
      taxable: totals.taxable,
      tax: totals.tax,
      round_off: totals.roundOff,
      total: totals.total,
      payment: {
        method,
        splits,
        received,
        change: isDebt ? 0 : Math.max(0, received - totals.total),
        advance_method: isDebt ? advanceMethod : undefined,
        collections: [],
      },
      payment_status: isDebt
        ? advance >= totals.total
          ? 'paid'
          : advance > 0
            ? 'partial'
            : 'unpaid'
        : 'paid',
      amount_paid: isDebt ? advance : totals.total,
      balance_due: isDebt ? Math.max(0, totals.total - advance) : 0,
      due_date: isDebt ? payment.dueDate || debtDueDate(date) : '',
      status: 'completed',
      created_at: new Date().toISOString(),
    },
    totals,
    stockMoves: items.map((it) => ({ productId: it.productId, qty: -it.qty, name: it.name })),
  }
}

/** Gross margin on a completed sale (taxable value minus cost of goods). */
export function saleProfit(sale) {
  return (sale.items || []).reduce(
    (sum, it) => sum + (Number(it.taxable) || 0) - Math.round((Number(it.cost_price) || 0) * it.qty),
    0,
  )
}

export function saleCogs(sale) {
  return (sale.items || []).reduce(
    (sum, it) => sum + Math.round((Number(it.cost_price) || 0) * it.qty),
    0,
  )
}

/** Map of productId → qty already returned across all return documents. */
export function returnedQuantities(returns, saleId) {
  const map = new Map()
  ;(returns || [])
    .filter((r) => r.sale_id === saleId)
    .forEach((r) => r.items.forEach((it) => map.set(it.productId, (map.get(it.productId) || 0) + it.qty)))
  return map
}

/** Sale items annotated with remaining returnable quantity. */
export function returnableItems(sale, returns) {
  if (!sale) return []
  const done = returnedQuantities(returns, sale.id)
  return sale.items.map((it) => ({
    ...it,
    returned: done.get(it.productId) || 0,
    remaining: Math.max(0, it.qty - (done.get(it.productId) || 0)),
  }))
}

/**
 * Build a return document + stock movements for the selected quantities.
 * Refunds are apportioned from each line's stored total (which already includes
 * its item discount and GST), so a partial return never refunds more than was
 * charged for the returned units.
 */
export function buildReturn({ sale, selections, returns, settings, returnNo, refundMethod = 'cash', reason = '' }) {
  if (!sale) throw new Error('Invoice not found')
  const items = returnableItems(sale, returns)
  const chosen = []
  const errors = {}

  items.forEach((it) => {
    const want = Number(selections?.[it.productId]) || 0
    if (want <= 0) return
    if (want > it.remaining) {
      errors[it.productId] = `Only ${it.remaining} can be returned`
      return
    }
    if (!Number.isInteger(want) && !['Kilo', 'Kg', 'Litre'].includes(it.unit)) {
      errors[it.productId] = 'Enter a whole number'
      return
    }
    const ratio = want / it.qty
    const taxable = Math.round(it.taxable * ratio)
    const tax = Math.round(it.tax * ratio)
    const refund = Math.round((it.line_total * want) / it.qty)
    chosen.push({
      productId: it.productId,
      name: it.name,
      barcode: it.barcode,
      unit: it.unit,
      qty: want,
      price: it.price,
      gst_rate: it.gst_rate,
      taxable,
      tax,
      refund,
    })
  })

  if (!chosen.length && !Object.keys(errors).length) throw new Error('Select at least one item to return')
  if (Object.keys(errors).length) {
    const err = new Error('Some return quantities are invalid')
    err.fieldErrors = errors
    throw err
  }

  const allReturned = items.every((it) => {
    const want = Number(selections?.[it.productId]) || 0
    return it.remaining - want <= 0
  })

  return {
    ret: {
      id: `ret-${Date.now().toString(36)}`,
      return_no: returnNo,
      sale_id: sale.id,
      invoice_no: sale.invoice_no,
      customer_id: sale.customer_id,
      date: new Date().toISOString(),
      items: chosen,
      taxable: chosen.reduce((s, i) => s + i.taxable, 0),
      tax: chosen.reduce((s, i) => s + i.tax, 0),
      refund: chosen.reduce((s, i) => s + i.refund, 0),
      refund_method: refundMethod,
      reason: String(reason || '').trim(),
      status: allReturned ? 'full' : 'partial',
      created_at: new Date().toISOString(),
    },
    stockMoves: chosen.map((i) => ({ productId: i.productId, qty: i.qty, name: i.name })),
    fullyReturned: allReturned,
  }
}

/**
 * Payment summary for a set of sales, grouped by tender. Split payments are
 * broken into their tenders so cash/UPI/card totals stay truthful.
 */
export function paymentTotals(sales) {
  const out = { cash: 0, upi: 0, card: 0, debt: 0 }
  ;(sales || []).forEach((s) => {
    ;(s.payment?.splits || []).forEach((sp) => {
      if (out[sp.method] !== undefined) out[sp.method] += Number(sp.amount) || 0
    })
  })
  return out
}

/** Basket size metrics used by the dashboard. */
export function basketStats(sales) {
  const bills = sales?.length || 0
  const revenue = (sales || []).reduce((s, x) => s + x.total, 0)
  const units = (sales || []).reduce(
    (s, x) => s + x.items.reduce((u, it) => u + it.qty, 0),
    0,
  )
  return {
    bills,
    revenue,
    units,
    avgBill: bills ? Math.round(revenue / bills) : 0,
    avgUnits: bills ? Math.round((units / bills) * 100) / 100 : 0,
  }
}

/** Recalculate a single line for "what-if" previews (used in tests/UI). */
export function previewLine(product, qty, discountPct, settings) {
  return calcLine({
    price: product.selling_price,
    qty,
    discountPct,
    gstRate: product.gst_percentage,
    inclusive: Boolean(settings?.priceIncludesTax),
  })
}
