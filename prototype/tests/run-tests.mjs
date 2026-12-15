/**
 * Dependency-free smoke tests for the POS domain layer.
 *
 *   npm test
 *
 * These exercise the same pure modules the UI uses (money, GST, billing,
 * returns, imports, inventory, reports, demo data) in plain Node — no browser,
 * no React, no test framework required.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as XLSX from 'xlsx'
import { toPaise, toRupees, parseMoneyToPaise, fmtINR } from '../src/utils/currency.js'
import { calcLine, computeBillTotals, gstBreakdown } from '../src/utils/gst.js'
import { buildInvoiceNo, returnNoFor } from '../src/utils/invoice.js'
import { addDays, dateKey, clampToPast, clampFutureRows } from '../src/utils/date.js'
import {
  validateImportRows,
  normalizeDate,
  validateSettings,
  validateProductForm,
  validateCustomerForm,
  cleanBarcode,
  IMPORT_COLUMNS,
} from '../src/utils/validation.js'
import { whatsappShareUrl, shareOnWhatsApp } from '../src/utils/whatsapp.js'
import {
  buildSale,
  buildReturn,
  validateStock,
  validatePayment,
  cartTotals,
  returnableItems,
  saleProfit,
} from '../src/services/billingService.js'
import {
  debtRows,
  debtSummary,
  customerDebt,
  overdueDays,
  debtDueDate,
  saleBalance,
} from '../src/services/debtService.js'
import {
  applyStockMoves,
  adjustmentDelta,
  stockStatus,
  inventorySummary,
} from '../src/services/inventoryService.js'
import { buildBackup, snapshotState, validateBackup } from '../src/services/storageService.js'
import { repairPurchases, recomputePurchaseTotals } from '../src/services/purchaseService.js'
import { productRows, buildTemplateWorkbook } from '../src/services/excelService.js'
import { filterSales, summarize, gstSummary, paymentBreakdown, dailyRows, monthlyRows, productSalesRows } from '../src/services/reportService.js'
import {
  computeExpenseTotals,
  paymentTotal,
  buildVoucherNo,
  nextVoucherNumber,
  expenseCategoryTotals,
  inCompany,
} from '../src/services/expenseService.js'
import { partyLabel, partyRows, partyKpis } from '../src/services/partyService.js'
import {
  buildFinanceLedger,
  financeSummary,
  filterLedger,
  monthTotal,
} from '../src/services/financeService.js'
import { DOC_TYPES, DOC_TYPE_OPTIONS } from '../src/config/docTypes.js'
import { INCOME_CATEGORIES, PRIMARY_COMPANY_ID } from '../src/data/businessData.js'
import { buildDemoDataset, DEFAULT_SETTINGS } from '../src/data/demoData.js'
import { normalizeState } from '../src/store/useAppStore.js'
import { computeStickerLayout } from '../src/utils/stickerLayout.js'
import { encodeCode128 } from '../src/utils/code128.js'

let passed = 0
let failed = 0
const failures = []

function test(name, fn) {
  try {
    fn()
    passed += 1
    process.stdout.write(`  \u2713 ${name}\n`)
  } catch (err) {
    failed += 1
    failures.push({ name, err })
    process.stdout.write(`  \u2717 ${name}\n    ${err.message}\n`)
  }
}

function section(title) {
  process.stdout.write(`\n${title}\n`)
}

/* --------------------------------------------------------------- helpers */
const settings = { ...DEFAULT_SETTINGS, priceIncludesTax: false, nextInvoiceNumber: 1 }

const productA = {
  id: 'p-a',
  product_id: 'SKU-A',
  barcode: '8900000000011',
  name: 'Tea Cup (Roll of 80)',
  unit: 'Roll',
  selling_price: 10000,
  purchase_price: 7000,
  gst_percentage: 18,
  stock: 10,
}

const productB = {
  id: 'p-b',
  product_id: 'SKU-B',
  barcode: '8900000000028',
  name: 'Toor Dal 1kg',
  unit: 'Packet',
  selling_price: 5000,
  purchase_price: 4000,
  gst_percentage: 5,
  stock: 4,
}

/* ---------------------------------------------------------------- money */
section('Money (integer paise)')

test('toPaise parses rupee strings with symbols and commas', () => {
  assert.equal(toPaise('₹1,234.56'), 123456)
  assert.equal(toPaise(' 27 '), 2700)
  assert.equal(parseMoneyToPaise('12.345'), 1235)
  assert.equal(toPaise('not money'), 0)
})

test('toRupees and fmtINR convert paise back for display', () => {
  assert.equal(toRupees(123456), 1234.56)
  assert.equal(fmtINR(123456), '₹1,234.56')
})

section('New feature validation')

test('manual products accept an empty barcode while still requiring an editable SKU', () => {
  const form = {
    name: 'Tea Cup',
    product_id: 'TEA-CUP',
    barcode: '',
    purchase_price: '10',
    selling_price: '15',
    mrp: '15',
    gst_percentage: '18',
    stock: '5',
    min_stock: '1',
  }
  assert.deepEqual(validateProductForm(form), {})
  assert.equal(validateProductForm({ ...form, product_id: '' }).product_id, 'Product ID / SKU is required')
})

test('new customers require a phone number and area', () => {
  assert.equal(validateCustomerForm({ name: 'Test Customer', phone: '9876543210' }).area, 'Customer area is required')
  assert.deepEqual(validateCustomerForm({ name: 'Test Customer', phone: '9876543210', area: 'Chennai' }), {})
})

test('WhatsApp sharing encodes a document message as a wa.me text link', () => {
  const url = whatsappShareUrl('Invoice INV-1 & total ₹10')
  assert.ok(url.startsWith('https://wa.me/?text='))
  assert.equal(decodeURIComponent(url.split('text=')[1]), 'Invoice INV-1 & total ₹10')
})

test('WhatsApp sharing never redirects the current tab when a popup is blocked', () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const calls = []
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      open: (...args) => {
        calls.push(args)
        return null
      },
      location: { assign: () => calls.push(['same-tab-navigation']) },
    },
  })

  try {
    shareOnWhatsApp('Invoice INV-2')
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow)
    else delete globalThis.window
  }

  assert.equal(calls.length, 1)
  assert.equal(calls[0][1], '_blank')
  assert.equal(calls[0][2], 'noopener,noreferrer')
})

/* ------------------------------------------------------------------ GST */
section('GST engine')

test('exclusive pricing adds tax on top of the taxable value', () => {
  const line = calcLine({ price: 10000, qty: 2, gstRate: 18 })
  assert.equal(line.taxable, 20000)
  assert.equal(line.tax, 3600)
  assert.equal(line.total, 23600)
})

test('inclusive pricing back-calculates taxable and tax', () => {
  const line = calcLine({ price: 11800, qty: 1, gstRate: 18, inclusive: true })
  assert.equal(line.taxable, 10000)
  assert.equal(line.tax, 1800)
  assert.equal(line.total, 11800)
})

test('mixed-rate lines keep their own GST and no bill discount is implied', () => {
  const totals = computeBillTotals([
    { price: 10000, qty: 2, gstRate: 18 },
    { price: 5000, qty: 1, gstRate: 5 },
  ])
  assert.equal(totals.subtotal, 25000)
  assert.equal(totals.billDiscount, 0)
  assert.equal(totals.taxable, 25000)
  assert.equal(totals.lines[0].finalTax, 3600)
  assert.equal(totals.lines[1].finalTax, 250)
  assert.equal(totals.tax, 3850)
  assert.equal(totals.total, totals.taxable + totals.tax)
})

test('rupee round-off is optional and keeps the invoice balanced', () => {
  const exact = computeBillTotals([{ price: 9999, qty: 1, gstRate: 18 }])
  assert.equal(exact.roundOff, 0)
  assert.equal(exact.total, 11799)
  const rounded = computeBillTotals([{ price: 9999, qty: 1, gstRate: 18 }], { roundOff: true })
  assert.equal(rounded.total, 11800)
  assert.equal(rounded.roundOff, 1)
  assert.equal(rounded.total, rounded.taxable + rounded.tax + rounded.roundOff)
  const up = computeBillTotals([{ price: 9999, qty: 1, gstRate: 18 }], { roundOffMode: 'up' })
  const down = computeBillTotals([{ price: 9999, qty: 1, gstRate: 18 }], { roundOffMode: 'down' })
  assert.equal(up.total, 11800)
  assert.equal(up.roundOff, 1)
  assert.equal(down.total, 11700)
  assert.equal(down.roundOff, -99)
})

test('gstBreakdown groups final amounts by rate', () => {
  const rows = gstBreakdown([
    { gstRate: 18, finalTaxable: 10000, finalTax: 1800 },
    { gstRate: 5, finalTaxable: 5000, finalTax: 250 },
    { gstRate: 18, finalTaxable: 2000, finalTax: 360 },
  ])
  assert.equal(rows.length, 2)
  assert.equal(rows.reduce((s, r) => s + r.tax, 0), 2410)
  assert.equal(rows.find((r) => r.rate === 18).taxable, 12000)
})

/* -------------------------------------------------------------- billing */
section('Billing')

test('validateStock flags over-selling and sums duplicate lines', () => {
  const errs = validateStock(
    [
      { productId: 'p-a', qty: 6 },
      { productId: 'p-a', qty: 6 },
      { productId: 'p-b', qty: 1 },
    ],
    [productA, productB],
  )
  assert.match(errs['p-a'], /Only 10/)
  assert.equal(errs['p-b'], undefined)
})

test('cash payment below the total is rejected', () => {
  const errs = validatePayment(23600, { method: 'cash', received: 20000 })
  assert.match(errs.received, /less than/)
})

test('split payment must add up to the bill exactly', () => {
  assert.deepEqual(validatePayment(23600, { method: 'split', splits: [{ method: 'cash', amount: 10000 }, { method: 'upi', amount: 13600 }] }), {})
  assert.match(validatePayment(23600, { method: 'split', splits: [{ method: 'cash', amount: 10000 }, { method: 'upi', amount: 13000 }] }).splits, /Tenders add up/)
})

test('buildSale produces totals, change and stock moves', () => {
  const { sale, stockMoves, totals } = buildSale({
    lines: [{ product: productA, qty: 2, discountPct: 0 }],
    settings,
    payment: { method: 'cash', received: 25000 },
    invoiceNo: 'INV-2026-0001',
    cashier: 'Counter 1',
  })
  assert.equal(sale.total, 23600)
  assert.equal(totals.total, 23600)
  assert.equal(sale.tax, 3600)
  assert.equal(sale.payment.change, 1400)
  assert.deepEqual(stockMoves, [{ productId: 'p-a', qty: -2, name: productA.name }])
  assert.equal(saleProfit(sale), 20000 - 7000 * 2)
})

test('buildSale refuses an empty bill and a bad payment', () => {
  assert.throws(() => buildSale({ lines: [], settings, payment: { method: 'cash' }, invoiceNo: 'X' }), /empty bill/)
  assert.throws(
    () => buildSale({ lines: [{ product: productA, qty: 1 }], settings, payment: { method: 'cash', received: 1 }, invoiceNo: 'X' }),
    /less than the bill total/,
  )
})

test('a flat rupee line discount is applied before GST', () => {
  const line = calcLine({ price: 10000, qty: 2, gstRate: 18, discountAmount: 5000 })
  assert.equal(line.gross, 20000)
  assert.equal(line.discount, 5000)
  assert.equal(line.net, 15000)
  assert.equal(line.taxable, 15000)
  assert.equal(line.tax, 2700)
  assert.equal(line.total, 17700)
})

test('cart totals read the per-line discount mode and value', () => {
  const lines = [
    { product: { selling_price: 10000, gst_percentage: 18 }, qty: 2, discountMode: 'amt', discountValue: 1000 },
    { product: { selling_price: 5000, gst_percentage: 5 }, qty: 1, discountMode: 'pct', discountValue: 10 },
  ]
  const totals = cartTotals(lines, {})
  assert.equal(totals.subtotal, 23500)
  assert.equal(totals.itemDiscount, 1500)
  assert.equal(totals.taxable, 23500)
  assert.equal(totals.lines[0].discount, 1000)
  assert.equal(totals.lines[1].discount, 500)
})

test('an overall bill discount is allocated across lines and reported as a percentage', () => {
  const totals = computeBillTotals(
    [
      { price: 10000, qty: 2, gstRate: 18 },
      { price: 5000, qty: 1, gstRate: 5 },
    ],
    { billDiscountPct: 10 },
  )
  assert.equal(totals.gross, 25000)
  assert.equal(totals.billDiscount, 2500)
  assert.equal(totals.billDiscountPct, 10)
  assert.equal(totals.taxable, 22500)
  assert.equal(totals.lines.reduce((s, l) => s + l.discountAlloc, 0), 2500)
  assert.equal(totals.lines[0].finalTax, 3240)
  assert.equal(totals.lines[1].finalTax, 225)
  assert.equal(totals.total, totals.taxable + totals.tax)
})

test('a flat rupee overall discount is clamped to the bill value', () => {
  const totals = computeBillTotals([{ price: 10000, qty: 1, gstRate: 18 }], {
    billDiscountAmount: 99000,
  })
  assert.equal(totals.billDiscount, 10000)
  assert.equal(totals.billDiscountPct, 100)
  assert.equal(totals.total, 0)
})

test('buildSale stores the bill discount and its effective percentage', () => {
  const { sale, totals } = buildSale({
    lines: [{ product: productA, qty: 2 }],
    settings,
    billDiscount: { mode: 'pct', value: 10 },
    payment: { method: 'cash', received: 100000 },
    invoiceNo: 'INV-2026-0002',
  })
  assert.equal(totals.billDiscount, 2000)
  assert.equal(sale.bill_discount, 2000)
  assert.equal(sale.bill_discount_pct, 10)
  assert.equal(sale.bill_discount_mode, 'pct')
  assert.equal(sale.bill_discount_value, 10)
  assert.equal(sale.gross_total, 20000)
  assert.equal(sale.total, 21240)
})

test('buildSale snapshots Tamil item names and the selected document language', () => {
  const product = { ...productA, name_ta: 'தேநீர்' }
  const { sale } = buildSale({
    lines: [{ product, qty: 1 }],
    settings,
    documentLanguage: 'ta',
    payment: { method: 'cash', received: 100000 },
    invoiceNo: 'INV-TA-0001',
  })

  assert.equal(sale.document_language, 'ta')
  assert.equal(sale.items[0].name, product.name)
  assert.equal(sale.items[0].name_ta, 'தேநீர்')
})

test('buildSale records the selected round-off direction', () => {
  const product = { ...productA, selling_price: 9999 }
  const { sale } = buildSale({
    lines: [{ product, qty: 1 }],
    settings,
    roundOffMode: 'down',
    payment: { method: 'cash', received: 11700 },
    invoiceNo: 'INV-2026-0004',
  })
  assert.equal(sale.round_off, -99)
  assert.equal(sale.total, 11700)
  assert.equal(sale.payment.change, 0)
})

test('an amount-mode bill discount keeps an equivalent percentage', () => {
  const { sale } = buildSale({
    lines: [{ product: productA, qty: 2 }],
    settings,
    billDiscount: { mode: 'amt', value: 2000 },
    payment: { method: 'cash', received: 100000 },
    invoiceNo: 'INV-2026-0003',
  })
  assert.equal(sale.bill_discount, 2000)
  assert.equal(sale.bill_discount_pct, 10)
  assert.equal(sale.bill_discount_mode, 'amt')
  assert.equal(sale.bill_discount_value, 2000)
})

test('a debt bill carries the full balance and a due date', () => {
  const { sale } = buildSale({
    lines: [{ product: productA, qty: 1 }],
    settings,
    payment: { method: 'debt' },
    invoiceNo: 'INV-D001',
  })
  assert.equal(sale.payment.method, 'debt')
  assert.equal(sale.payment_status, 'unpaid')
  assert.equal(sale.amount_paid, 0)
  assert.equal(sale.balance_due, sale.total)
  assert.equal(saleBalance(sale), sale.total)
  assert.deepEqual(sale.payment.splits, [])
  assert.ok(sale.due_date, 'a credit bill must store a due date')
})

test('an advance on a credit bill is collected and the rest stays due', () => {
  const { sale } = buildSale({
    lines: [{ product: productA, qty: 1 }],
    settings,
    payment: { method: 'debt', advance: 5000, advanceMethod: 'upi', dueDate: '2026-12-31T23:59:59.000Z' },
    invoiceNo: 'INV-D002',
  })
  assert.ok(sale.total > 5000)
  assert.equal(sale.amount_paid, 5000)
  assert.equal(sale.balance_due, sale.total - 5000)
  assert.equal(sale.payment_status, 'partial')
  assert.deepEqual(sale.payment.splits, [{ method: 'upi', amount: 5000 }])
  assert.equal(sale.due_date, '2026-12-31T23:59:59.000Z')
})

test('a bill unpaid past its one-week due date is overdue', () => {
  const now = new Date('2026-12-12T10:00:00.000Z')
  const dated = new Date(now)
  dated.setDate(dated.getDate() - 10)
  const sale = {
    id: 'sale-overdue',
    invoice_no: 'INV-D003',
    date: dated.toISOString(),
    customer_id: 'c-1',
    total: 10000,
    amount_paid: 0,
    balance_due: 10000,
    payment: { method: 'debt', collections: [] },
  }
  assert.equal(overdueDays(sale, now), 3)
  const rows = debtRows([sale], { now })
  assert.equal(rows.length, 1)
  assert.equal(rows[0].status, 'overdue')
  assert.equal(rows[0].is_week_overdue, true)
  assert.equal(rows[0].overdue_days, 3)
  assert.equal(debtSummary(rows).overdueAmount, 10000)
})

test('customer debt aggregates open bills only', () => {
  const sale = (id, balance, date) => ({
    id,
    invoice_no: id,
    date,
    customer_id: 'c-1',
    total: balance,
    amount_paid: 0,
    balance_due: balance,
    payment: { method: 'debt', collections: [] },
  })
  const rows = debtRows([
    sale('a', 5000, new Date().toISOString()),
    sale('b', 3000, new Date().toISOString()),
  ])
  const debt = customerDebt(rows, 'c-1')
  assert.equal(debt.balance, 8000)
  assert.equal(debt.bills, 2)
  assert.equal(debt.overdue, 0)
  const start = new Date(2026, 0, 1)
  assert.equal(Math.round((new Date(debtDueDate(start)) - start) / 86_400_000), 7)
})

test('the cash book only counts the advance and later collections of a credit bill', () => {
  const created = new Date('2026-12-01T10:00:00.000Z')
  const sale = {
    id: 'sale-credit',
    invoice_no: 'INV-D004',
    date: created.toISOString(),
    customer_id: 'c-1',
    total: 10000,
    payment: {
      method: 'debt',
      splits: [{ method: 'cash', amount: 2000 }],
      collections: [
        { id: 'col-1', date: '2026-12-05T10:00:00.000Z', amount: 3000, method: 'upi' },
      ],
    },
  }
  const entries = buildFinanceLedger({
    sales: [sale],
    customers: [{ id: 'c-1', name: 'Credit Customer' }],
  })
  assert.equal(entries.filter((row) => row.flow === 'in').reduce((s, row) => s + row.amount, 0), 5000)
  assert.equal(entries.filter((row) => row.kind === 'Debt collection').length, 1)
})

/* -------------------------------------------------------------- returns */
section('Sales returns')

const baseSale = buildSale({
  lines: [
    { product: productA, qty: 2, discountPct: 0 },
    { product: productB, qty: 1, discountPct: 0 },
  ],
  settings,
  payment: { method: 'upi' },
  invoiceNo: 'INV-2026-0002',
}).sale

test('return quantities are capped at what is still returnable', () => {
  assert.throws(
    () => buildReturn({ sale: baseSale, selections: { 'p-a': 3 }, returns: [], settings, returnNo: 'INV-R001' }),
    (err) => Boolean(err.fieldErrors?.['p-a']),
  )
})

test('partial return refunds the pro-rated line total and restores stock', () => {
  const { ret, stockMoves } = buildReturn({
    sale: baseSale,
    selections: { 'p-a': 1 },
    returns: [],
    settings,
    returnNo: 'INV-R001',
    refundMethod: 'cash',
    reason: 'Damaged',
  })
  assert.equal(ret.refund, 11800)
  assert.equal(ret.tax, 1800)
  assert.equal(ret.status, 'partial')
  assert.deepEqual(stockMoves, [{ productId: 'p-a', qty: 1, name: productA.name }])
})

test('a second return cannot exceed the remaining quantity', () => {
  const first = buildReturn({
    sale: baseSale,
    selections: { 'p-a': 1 },
    returns: [],
    settings,
    returnNo: 'INV-R001',
  }).ret
  const remaining = returnableItems(baseSale, [first]).find((i) => i.productId === 'p-a')
  assert.equal(remaining.remaining, 1)
  const second = buildReturn({
    sale: baseSale,
    selections: { 'p-a': 1 },
    returns: [first],
    settings,
    returnNo: 'INV-R002',
  })
  assert.equal(second.fullyReturned, false)
  const allReturns = [first, second.ret]
  assert.throws(
    () => buildReturn({ sale: baseSale, selections: { 'p-a': 1 }, returns: allReturns, settings, returnNo: 'INV-R003' }),
    (err) => Boolean(err.fieldErrors?.['p-a']),
  )
})

/* -------------------------------------------------------------- imports */
section('Excel import validation')

const rawRow = (over = {}) => ({
  product_id: 'NEW-1',
  barcode: '8900000000099',
  product_name: 'New Product',
  category: 'Grocery',
  brand: 'Test',
  unit: 'Piece',
  purchase_price: 10,
  selling_price: 15,
  mrp: 18,
  gst_percentage: 18,
  stock_quantity: 5,
  minimum_stock: 2,
  expiry_date: '',
  ...over,
})

test('a valid row is marked new and selected', () => {
  const { rows, summary } = validateImportRows([rawRow()], [])
  assert.equal(rows[0].action, 'new')
  assert.equal(rows[0].selected, true)
  assert.equal(rows[0].data.selling_price, 1500)
  assert.equal(summary.newRows, 1)
})

test('missing required fields make the row invalid and unselected', () => {
  const { rows } = validateImportRows([rawRow({ product_name: '', selling_price: '' })], [])
  assert.equal(rows[0].action, 'invalid')
  assert.equal(rows[0].selected, false)
  assert.ok(rows[0].errors.product_name)
  assert.ok(rows[0].errors.selling_price)
})

test('duplicate barcodes inside one file are rejected', () => {
  const { rows } = validateImportRows([rawRow(), rawRow({ product_id: 'NEW-2', barcode: '8900000000099' })], [])
  assert.equal(rows[0].action, 'new')
  assert.equal(rows[1].action, 'invalid')
  assert.match(rows[1].errors.barcode, /Duplicate barcode/)
})

test('an existing product becomes an opt-in update, never a silent overwrite', () => {
  const { rows } = validateImportRows([rawRow({ product_id: 'SKU-A', barcode: '8900000000011' })], [productA])
  assert.equal(rows[0].action, 'update')
  assert.equal(rows[0].selected, false)
  assert.equal(rows[0].matchedProduct.id, 'p-a')
})

test('barcode cells keep leading zeros and full digits', () => {
  assert.equal(cleanBarcode(8900000000011), '8900000000011')
  assert.equal(cleanBarcode(' 890 000 '), '890000')
})

test('dates accept ISO, DD-MM-YYYY and Excel serials', () => {
  assert.equal(normalizeDate('2027-03-31'), '2027-03-31')
  assert.equal(normalizeDate('31-03-2027'), '2027-03-31')
  assert.match(normalizeDate(46151), /^2026-05-0[89]$/)
})

/* -------------------------------------------------------------- excel */
section('Excel template and export')

test('the import template carries every documented column', () => {
  const wb = buildTemplateWorkbook()
  assert.ok(wb.SheetNames.includes('Products'), 'template is missing the Products sheet')
  const sheets = wb.SheetNames.map((name) => ({
    name,
    rows: XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1 }),
  }))
  const header = sheets[0].rows[0]
  assert.deepEqual(header, IMPORT_COLUMNS, 'template header drifted from IMPORT_COLUMNS')
  assert.equal(IMPORT_COLUMNS.length, 13)
})

test('the bundled sample template on disk matches the builder', () => {
  const file = fileURLToPath(new URL('../sample-data/products-template.xlsx', import.meta.url))
  assert.ok(existsSync(file), 'sample-data/products-template.xlsx is missing — run npm run make:template')
  const wb = XLSX.read(readFileSync(file), { type: 'buffer' })
  const header = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 })[0]
  assert.deepEqual(header, IMPORT_COLUMNS)
})

test('exported product rows keep paise → rupee conversion and barcodes as text', () => {
  const rows = productRows([productA])
  assert.equal(rows[0].selling_price, 100)
  assert.equal(rows[0].purchase_price, 70)
  assert.equal(String(rows[0].barcode), '8900000000011')
})

test('a real export round-trips through the importer unchanged', () => {
  const wb = XLSX.utils.book_new()
  const header = IMPORT_COLUMNS
  const rows = [header, ...productRows([productA]).map((r) => header.map((h) => r[h]))]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Products')
  const buffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' })
  const back = XLSX.read(buffer, { type: 'array' })
  const json = XLSX.utils.sheet_to_json(back.Sheets.Products, { defval: '', raw: true })
  const { rows: checked, summary } = validateImportRows(json, [])
  assert.equal(summary.invalidRows, 0)
  assert.equal(checked[0].action, 'new')
  assert.equal(checked[0].data.selling_price, 10000)
  assert.equal(checked[0].data.purchase_price, 7000)
  assert.equal(checked[0].data.barcode, '8900000000011')
  assert.equal(checked[0].data.stock, 10)
})

/* ------------------------------------------------------------ inventory */
section('Inventory')

test('stock cannot be driven negative', () => {
  assert.throws(() => applyStockMoves([{ ...productA, stock: 5 }], [{ productId: 'p-a', qty: -6 }]), /cannot go below zero/)
  const next = applyStockMoves([{ ...productA, stock: 5 }], [{ productId: 'p-a', qty: -5 }])
  assert.equal(next[0].stock, 0)
})

test('adjustment modes compute the right signed delta', () => {
  assert.equal(adjustmentDelta({ mode: 'in', qty: 4, current: 3 }), 4)
  assert.equal(adjustmentDelta({ mode: 'out', qty: 2, current: 3 }), -2)
  assert.equal(adjustmentDelta({ mode: 'set', qty: 10, current: 3 }), 7)
  assert.throws(() => adjustmentDelta({ mode: 'out', qty: 9, current: 3 }), /only 3 in stock/)
})

test('stock status and valuation respect per-product minimums', () => {
  assert.equal(stockStatus({ ...productA, stock: 0 }, settings), 'out')
  assert.equal(stockStatus({ ...productA, stock: 2, min_stock: 3 }, settings), 'low')
  assert.equal(stockStatus({ ...productA, stock: 8, min_stock: 3 }, settings), 'ok')
  const summary = inventorySummary([productA, productB], settings)
  assert.equal(summary.skus, 2)
  assert.equal(summary.costValue, 10 * 7000 + 4 * 4000)
})

test('sticker layout fits a 58 mm grid to any sheet without placeholder cells', () => {
  const a4 = computeStickerLayout({ sheetWidthMm: 210, sheetHeightMm: 297, stickerHeightMm: 30, count: 60 })
  assert.equal(a4.columns, 3)
  assert.equal(a4.rows, 9)
  assert.equal(a4.perSheet, 27)
  assert.equal(a4.sheets, 3)
  assert.deepEqual(a4.pageCounts, [27, 27, 6])
  assert.equal(a4.lastSheetCount, 6)
  assert.equal(a4.pageCounts.reduce((sum, n) => sum + n, 0), 60)

  const custom = computeStickerLayout({ sheetWidthMm: 100, sheetHeightMm: 150, stickerHeightMm: 40, count: 5 })
  assert.equal(custom.perSheet, 3)
  assert.deepEqual(custom.pageCounts, [3, 2])
  assert.equal(custom.unusedWidthMm, 42)
  assert.equal(custom.unusedHeightMm, 30)
})

test('80 mm bill-roll stickers pack as full-width labels', () => {
  const roll = computeStickerLayout({
    sheetWidthMm: 80,
    sheetHeightMm: 100,
    stickerWidthMm: 80,
    stickerHeightMm: 30,
    count: 7,
  })
  assert.equal(roll.columns, 1)
  assert.equal(roll.rows, 3)
  assert.equal(roll.perSheet, 3)
  assert.equal(roll.sheets, 3)
  assert.deepEqual(roll.pageCounts, [3, 3, 1])
  assert.equal(roll.unusedWidthMm, 0)

  const a4 = computeStickerLayout({
    sheetWidthMm: 210,
    sheetHeightMm: 297,
    stickerWidthMm: 80,
    stickerHeightMm: 30,
    count: 18,
  })
  assert.equal(a4.columns, 2)
  assert.equal(a4.rows, 9)
  assert.equal(a4.perSheet, 18)
  assert.equal(a4.unusedWidthMm, 50)
})

test('sticker barcode is a valid Code 128 symbol with quiet zones', () => {
  const barcode = encodeCode128('1234')
  assert.equal(barcode.value, '1234')
  assert.equal(barcode.start, 105)
  assert.equal(barcode.checksum, 82)
  assert.equal(barcode.quietZoneModules, 10)
  assert.equal(barcode.bars[0].x, 10)
  const last = barcode.bars[barcode.bars.length - 1]
  assert.equal(last.x + last.width, barcode.modules - 10)
  assert.ok(barcode.bars.every((bar) => bar.width >= 1 && bar.width <= 4))
})

test('sticker layout rejects sheets too small for one label', () => {
  const narrow = computeStickerLayout({ sheetWidthMm: 57, sheetHeightMm: 100, stickerHeightMm: 30, count: 10 })
  assert.equal(narrow.fits, false)
  assert.equal(narrow.sheets, 0)
  assert.deepEqual(narrow.pageCounts, [])

  const exact = computeStickerLayout({ sheetWidthMm: 174, sheetHeightMm: 90, stickerHeightMm: 30, count: 6 })
  assert.equal(exact.fits, true)
  assert.equal(exact.unusedWidthMm, 0)
  assert.equal(exact.unusedHeightMm, 0)
  assert.deepEqual(exact.pageCounts, [6])
})

/* -------------------------------------------------------------- reports */
section('Reports')

const today = dateKey(new Date())
const saleToday = buildSale({
  lines: [{ product: productA, qty: 1 }],
  settings,
  payment: { method: 'cash', received: 20000 },
  invoiceNo: 'INV-2026-9001',
  date: new Date(),
}).sale
const saleOld = buildSale({
  lines: [{ product: productB, qty: 1 }],
  settings,
  payment: { method: 'card' },
  invoiceNo: 'INV-2026-9002',
  date: addDays(new Date(), -10),
}).sale

test('filterSales narrows by date range and payment', () => {
  const recent = filterSales([saleToday, saleOld], { from: today, to: today })
  assert.equal(recent.length, 1)
  assert.equal(recent[0].invoice_no, 'INV-2026-9001')
  assert.equal(filterSales([saleToday, saleOld], { payment: 'card' }).length, 1)
})

test('summarize totals revenue, tax and profit', () => {
  const sum = summarize([saleToday, saleOld])
  assert.equal(sum.bills, 2)
  assert.equal(sum.revenue, saleToday.total + saleOld.total)
  assert.equal(sum.tax, saleToday.tax + saleOld.tax)
  assert.equal(sum.avgBill, Math.round(sum.revenue / 2))
})

test('gstSummary and paymentBreakdown reconcile with the bills', () => {
  const gst = gstSummary([saleToday, saleOld])
  assert.equal(gst.reduce((s, r) => s + r.tax, 0), saleToday.tax + saleOld.tax)
  const pay = paymentBreakdown([saleToday, saleOld])
  assert.equal(pay.find((p) => p.key === 'cash').amount, saleToday.total)
  assert.equal(pay.find((p) => p.key === 'card').amount, saleOld.total)
})

test('product sales rows feed the item report with units, bills and margin', () => {
  const discounted = buildSale({
    lines: [
      { product: productA, qty: 2, discountMode: 'pct', discountValue: 10 },
      { product: productB, qty: 1 },
    ],
    settings,
    payment: { method: 'cash', received: 100000 },
    invoiceNo: 'INV-2026-9003',
    date: new Date(),
  }).sale
  const rows = productSalesRows([saleToday, discounted], [productA, productB])
  const rowA = rows.find((r) => r.productId === productA.id)
  const rowB = rows.find((r) => r.productId === productB.id)
  assert.equal(rows[0].productId, productA.id, 'rows are ranked by revenue')
  assert.equal(rowA.qty, 3, 'units are summed across bills')
  assert.equal(rowA.bills, 2, 'the same item sold twice counts two bills')
  assert.ok(rowA.discount > 0, 'line discounts are carried to the item report')
  assert.equal(rowA.revenue, rowA.taxable + rowA.tax)
  assert.equal(rowA.profit, rowA.taxable - rowA.cogs)
  assert.equal(rowB.qty, 1)
  assert.equal(rowB.bills, 1)
})

test('chart series expose rupee values the charts can plot', () => {
  const daily = dailyRows([saleToday, saleOld], 30)
  const monthly = monthlyRows([saleToday, saleOld])
  assert.ok(daily.length > 0)
  daily.forEach((r) => {
    assert.equal(typeof r.revenueRupees, 'number', 'daily rows need revenueRupees for the area chart')
    assert.equal(r.revenueRupees, r.revenue / 100)
    assert.ok(r.label, 'daily rows need an axis label')
  })
  monthly.forEach((r) => {
    assert.equal(typeof r.revenueRupees, 'number', 'monthly rows need revenueRupees for the bar chart')
    assert.equal(r.revenueRupees, r.revenue / 100)
  })
})

/* ---------------------------------------------------------- invoice nos */
section('Invoice numbering')

test('invoice numbers keep prefix, year and padded counter', () => {
  assert.equal(buildInvoiceNo({ prefix: 'inv', number: 42, date: new Date(2026, 0, 1) }), 'INV-2026-0042')
  assert.equal(returnNoFor({ invoicePrefix: 'inv' }, 7), 'INV-R007')
})

/* -------------------------------------------------------------- backup */
section('Backup')

test('buildBackup wraps the state and validateBackup accepts it', () => {
  const backup = buildBackup({
    settings: { storeName: 'Aaliya Traders' },
    products: [productA],
    sales: [saleToday],
    customers: [],
    purchases: [],
  })
  assert.equal(backup.app, 'aaliya-department-store-pos')
  assert.equal(backup.counts.products, 1)
  assert.equal(validateBackup(backup).ok, true)
  assert.equal(validateBackup({ products: 'nope' }).ok, false)
})

test('saved state includes parked bills', () => {
  const parkedBills = [{ id: 'parked-1', items: [{ productId: productA.id, qty: 1 }] }]
  assert.deepEqual(snapshotState({ parkedBills }).parkedBills, parkedBills)
})

test('settings validation rejects nonsense invoice numbers and GSTINs', () => {
  const ok = validateSettings({ ...DEFAULT_SETTINGS, nextInvoiceNumber: '1001', receiptWidth: '80' })
  assert.deepEqual(ok, {})
  const bad = validateSettings({ ...DEFAULT_SETTINGS, nextInvoiceNumber: '0', gstin: 'BAD' })
  assert.ok(bad.nextInvoiceNumber)
  assert.ok(bad.gstin)
})

/* ----------------------------------------------------------- expenses */
section('Expenses')

test('expense totals apply GST, discount, charges and round off in paise', () => {
  const totals = computeExpenseTotals({
    items: [{ name: 'Tea', qty: 3, rate: 1_050 }],
    gstEnabled: true,
    gstRate: 18,
    discount: 0,
    charges: 0,
    roundOff: true,
  })
  assert.equal(totals.subTotal, 3_150)
  assert.equal(totals.totalQty, 3)
  assert.equal(totals.taxAmount, 567)
  assert.equal(totals.roundOff, -17, 'round off should land on the nearest rupee')
  assert.equal(totals.total, 3_700)
  assert.equal(totals.lines[0].amount, 3_150)
})

test('blank expense rows never contribute to the voucher', () => {
  const totals = computeExpenseTotals({
    items: [
      { name: 'Rent', qty: 1, rate: 180_000 },
      { name: '', qty: 0, rate: 0 },
    ],
    gstEnabled: false,
    discount: 20_000,
    charges: 5_000,
  })
  assert.equal(totals.activeLines.length, 1)
  assert.equal(totals.subTotal, 180_000)
  assert.equal(totals.total, 165_000)
})

test('payment rows add up to the voucher total', () => {
  assert.equal(paymentTotal([{ amount: 1_000 }, { amount: 2_500 }]), 3_500)
  assert.equal(paymentTotal([]), 0)
})

test('voucher numbers keep the prefix, year and padded counter', () => {
  assert.equal(buildVoucherNo('exp', 12, new Date(2026, 2, 4)), 'EXP-2026-0012')
  const next = nextVoucherNumber(
    [{ voucher_no: 'EXP-2026-0002' }, { voucher_no: 'EXP-2026-0005' }],
    { prefix: 'EXP', date: new Date(2026, 2, 4) },
  )
  assert.equal(next, 'EXP-2026-0006')
})

test('expense category totals include empty categories and sort by spend', () => {
  const totals = expenseCategoryTotals(
    [
      { category_id: 'a', category_name: 'Rent', total: 10_000 },
      { category_id: 'a', category_name: 'Rent', total: 5_000 },
      { category_id: 'b', category_name: 'Tea', total: 2_000 },
    ],
    [
      { id: 'a', name: 'Rent' },
      { id: 'b', name: 'Tea' },
      { id: 'c', name: 'Petrol' },
    ],
  )
  assert.deepEqual(
    totals.map((row) => [row.id, row.total, row.count]),
    [
      ['a', 15_000, 2],
      ['b', 2_000, 1],
      ['c', 0, 0],
    ],
  )
})

test('company scoping keeps legacy rows but hides other businesses', () => {
  assert.equal(inCompany({ company_id: 'co-001' }, 'co-001'), true)
  assert.equal(inCompany({ company_id: 'co-002' }, 'co-001'), false)
  assert.equal(inCompany({}, 'co-001'), true, 'legacy rows stay visible')
  assert.equal(inCompany({ company_id: 'co-002' }, ''), true)
})

/* ------------------------------------------------------------ parties */
section('Parties')

test('party labels follow the balance direction', () => {
  assert.equal(partyLabel('customer', 100), "You'll Get")
  assert.equal(partyLabel('supplier', 100), "You'll Give")
  assert.equal(partyLabel('customer', 0), 'Settled')
  assert.equal(partyLabel('supplier', -100), "You'll Get")
})

test('parties combine opening balances, returns and pending purchases', () => {
  const rows = partyRows({
    customers: [
      { id: 'c1', name: 'Ramesh', opening_balance: 250_000, company_id: 'co-001' },
      { id: 'c2', name: 'Fathima', opening_balance: 0, company_id: 'co-001' },
      { id: 'c3', name: 'Other shop', opening_balance: 999_999, company_id: 'co-002' },
    ],
    suppliers: [{ id: 's1', name: 'Balaji', opening_balance: 1_500_000, company_id: 'co-001' }],
    sales: [{ id: 'sa1', customer_id: 'c1', date: '2026-12-01T10:00:00.000Z' }],
    purchases: [
      { id: 'p1', supplier_id: 's1', total: 100_000, payment_status: 'pending', date: '2026-12-02T10:00:00.000Z' },
      { id: 'p2', supplier_id: 's1', total: 50_000, payment_status: 'paid', date: '2026-12-03T10:00:00.000Z' },
    ],
    returns: [{ id: 'r1', customer_id: 'c1', refund: 5_000, date: '2026-12-04T10:00:00.000Z' }],
    companyId: 'co-001',
  })
  assert.equal(rows.length, 3, 'the other company customer must be hidden')
  const ramesh = rows.find((row) => row.id === 'c1')
  assert.equal(ramesh.balance, 245_000)
  assert.equal(ramesh.balance_label, "You'll Get")
  assert.equal(ramesh.last_activity, '2026-12-04T10:00:00.000Z', 'the return is the latest activity')
  const balaji = rows.find((row) => row.id === 's1')
  assert.equal(balaji.balance, 1_600_000, 'only the unpaid purchase adds to payables')
  const kpis = partyKpis(rows)
  assert.equal(kpis.receivables, 245_000)
  assert.equal(kpis.payables, 1_600_000)
  assert.equal(kpis.customers, 2)
  assert.equal(kpis.suppliers, 1)
})

/* ------------------------------------------------------ cash and bank */
section('Cash and bank')

const financeNow = new Date()
const financeLedger = buildFinanceLedger({
  sales: [
    {
      id: 's1',
      invoice_no: 'INV-2026-0001',
      date: financeNow.toISOString(),
      total: 10_000,
      payment: { method: 'split', splits: [{ method: 'cash', amount: 6_000 }, { method: 'upi', amount: 4_000 }] },
    },
  ],
  purchases: [{ id: 'p1', purchase_no: 'PUR-2026-0001', supplier_name: 'Balaji', total: 5_000, payment_status: 'paid', date: financeNow.toISOString() }],
  returns: [],
  expenses: [
    {
      id: 'e1',
      voucher_no: 'EXP-2026-0001',
      category_name: 'Rent',
      total: 5_000,
      date: financeNow.toISOString(),
      payments: [
        { type_name: 'Cash', account: 'cash', amount: 2_000 },
        { type_name: 'UPI', account: 'bank', amount: 3_000 },
      ],
    },
  ],
  incomes: [{ id: 'i1', voucher_no: 'INC-2026-0001', category: 'Commission', amount: 1_000, payment_type: 'Cash', account: 'cash', date: financeNow.toISOString() }],
  payments: [{ id: 'm1', direction: 'in', voucher_no: 'RCPT-2026-0001', party_name: 'Ramesh', amount: 7_000, method: 'Bank Transfer', account: 'bank', date: financeNow.toISOString() }],
  companyId: 'co-001',
})

test('the cash book derives cash and bank balances from every document', () => {
  const summary = financeSummary(financeLedger, { openingCash: 10_000, openingBank: 20_000 })
  assert.equal(summary.cash, 15_000)
  assert.equal(summary.bank, 23_000)
  assert.equal(summary.inflow, 18_000)
  assert.equal(summary.outflow, 10_000)
  assert.equal(summary.total, 38_000)
})

test('cash book filters narrow by account, direction and search', () => {
  assert.equal(filterLedger(financeLedger, { account: 'cash' }).length, 3)
  assert.equal(filterLedger(financeLedger, { direction: 'out' }).length, 3)
  assert.equal(filterLedger(financeLedger, { search: 'Ramesh' }).length, 1)
  assert.equal(filterLedger(financeLedger, { account: 'bank', direction: 'in' }).length, 2)
})

test('month totals only count the current month', () => {
  assert.equal(monthTotal([{ date: financeNow.toISOString(), total: 4_000 }], 'date', financeNow, 'total'), 4_000)
  assert.equal(monthTotal([{ date: '2000-01-01T00:00:00.000Z', total: 9_999 }], 'date', financeNow, 'total'), 0)
})

/* ---------------------------------------------------------- documents */
section('Trade documents')

test('every non-posting document type has a unique prefix and party side', () => {
  assert.equal(DOC_TYPE_OPTIONS.length, 6)
  const prefixes = new Set(DOC_TYPE_OPTIONS.map((config) => config.prefix))
  assert.equal(prefixes.size, 6)
  assert.equal(DOC_TYPES.estimate.party, 'customer')
  assert.equal(DOC_TYPES['purchase-return'].party, 'supplier')
  DOC_TYPE_OPTIONS.forEach((config) => {
    assert.ok(config.label && config.short && config.description)
  })
  assert.ok(INCOME_CATEGORIES.length >= 4)
})

/* ----------------------------------------------------------- demo data */
section('Demo dataset')

const demo = buildDemoDataset()

test('ships 100 products, 10 customers and 5 suppliers', () => {
  assert.equal(demo.products.length, 100)
  assert.equal(demo.customers.length, 10)
  assert.equal(demo.suppliers.length, 5)
  assert.ok(demo.sales.length >= 150, `expected a long sales history, got ${demo.sales.length}`)
  assert.ok(demo.purchases.length >= 5)
})

test('product IDs and barcodes are unique and stock is never negative', () => {
  const ids = new Set()
  const barcodes = new Set()
  demo.products.forEach((p) => {
    assert.ok(!ids.has(p.product_id), `duplicate product_id ${p.product_id}`)
    assert.ok(!barcodes.has(p.barcode), `duplicate barcode ${p.barcode}`)
    ids.add(p.product_id)
    barcodes.add(p.barcode)
    assert.ok(p.stock >= 0, `${p.name} has negative stock`)
  })
})

test('every sale line points at a real product and totals are consistent', () => {
  const byId = new Set(demo.products.map((p) => p.id))
  demo.sales.forEach((s) => {
    assert.equal(s.total, s.taxable + s.tax)
    assert.ok(s.items.every((it) => byId.has(it.productId)))
  })
  const lastNumber = Math.max(...demo.sales.map((s) => Number(s.invoice_no.split('-').pop())))
  assert.ok(demo.settings.nextInvoiceNumber > lastNumber, 'next invoice number must be past every seed bill')
})

test('stock movements replay to the product stock on hand', () => {
  const expected = new Map(demo.products.map((p) => [p.id, p.stock]))
  const balance = new Map()
  demo.stockMovements
    .slice()
    .sort((a, b) => new Date(a.date) - new Date(b.date))
    .forEach((m) => balance.set(m.productId, (balance.get(m.productId) || 0) + m.qty))
  expected.forEach((stock, id) => {
    assert.equal(balance.get(id) || 0, stock, `movement history for ${id} does not add up to ${stock}`)
  })
})

test('demo purchases carry real cost, GST and line totals', () => {
  assert.ok(demo.purchases.length > 0, 'expected seeded purchases')
  demo.purchases.forEach((p) => {
    assert.ok(p.subtotal > 0, `${p.purchase_no} has a zero subtotal`)
    assert.ok(p.total > 0, `${p.purchase_no} has a zero total`)
    assert.equal(p.total, p.subtotal + p.tax, `${p.purchase_no} total does not reconcile`)
    p.items.forEach((it) => {
      assert.ok(it.purchase_price > 0, `${p.purchase_no} line ${it.name} has no cost price`)
      assert.ok(it.line_total > 0, `${p.purchase_no} line ${it.name} has a zero line total`)
    })
  })
})

test('no sample transaction is dated in the future', () => {
  const now = Date.now()
  const rows = [
    ...demo.sales.map((s) => ({ label: s.invoice_no, date: s.date })),
    ...demo.purchases.map((p) => ({ label: p.purchase_no, date: p.date })),
    ...(demo.expenses || []).map((e) => ({ label: e.voucher_no, date: e.date })),
    ...(demo.incomes || []).map((i) => ({ label: i.voucher_no, date: i.date })),
    ...(demo.documents || []).map((d) => ({ label: d.doc_no, date: d.date })),
  ]
  rows.forEach((row) => {
    assert.ok(
      new Date(row.date).getTime() <= now,
      `${row.label} is dated ${row.date}, which is in the future`,
    )
  })
  const newestSample = demo.sales.reduce(
    (max, s) => Math.max(max, new Date(s.date).getTime()),
    0,
  )
  assert.ok(newestSample < now, 'the newest sample bill must predate the current session')
})

test('a stored future-dated sample bill is moved below the newest real bill', () => {
  const realSale = { id: 'sale-real', invoice_no: 'INV-2026-9001', date: new Date(Date.now() - 60 * 60_000).toISOString() }
  const futureSample = { id: 'sale-seed', invoice_no: 'INV-2026-8001', date: new Date(Date.now() + 6 * 60 * 60_000).toISOString(), created_at: new Date(Date.now() + 6 * 60 * 60_000).toISOString() }
  const fixed = clampFutureRows([realSale, futureSample])
  assert.equal(fixed[0], realSale, 'a real bill must not be touched')
  assert.ok(
    new Date(fixed[1].date).getTime() < new Date(realSale.date).getTime(),
    'the future sample bill must sort below the real bill',
  )
  assert.ok(new Date(fixed[1].date).getTime() <= Date.now(), 'the sample bill must stay in the past')
})

test('clampToPast pulls a timestamp back into the past', () => {
  const future = new Date(Date.now() + 3 * 60 * 60_000)
  const clamped = clampToPast(future, 5)
  assert.ok(clamped.getTime() <= Date.now(), 'the clamped timestamp must not be in the future')
  const past = new Date(Date.now() - 3 * 60 * 60_000)
  assert.equal(clampToPast(past, 5).getTime(), past.getTime(), 'past timestamps stay untouched')
})

test('the saved-state migration pulls a future sample bill into the past', () => {
  const future = new Date(Date.now() + 5 * 60 * 60_000).toISOString()
  const state = normalizeState({
    demo: true,
    sales: [
      {
        id: 'sale-real',
        invoice_no: 'INV-2026-9001',
        date: new Date(Date.now() - 60 * 60_000).toISOString(),
        items: [],
        total: 100,
      },
      {
        id: 'sale-seed',
        invoice_no: 'INV-2026-8001',
        date: future,
        created_at: future,
        items: [],
        total: 100,
      },
    ],
  })
  const seed = state.sales.find((s) => s.id === 'sale-seed')
  const real = state.sales.find((s) => s.id === 'sale-real')
  assert.ok(new Date(seed.date).getTime() <= Date.now(), 'the future sample bill must move into the past')
  assert.ok(
    new Date(seed.date).getTime() < new Date(real.date).getTime(),
    'the future sample bill must sort below the real bill',
  )
})

test('legacy customers and invoices default to English bill language', () => {
  const state = normalizeState({
    customers: [{ id: 'legacy-customer', name: 'Legacy Customer' }],
    sales: [{ id: 'legacy-sale', invoice_no: 'INV-OLD', items: [], total: 0 }],
  })

  assert.equal(state.customers[0].preferred_language, 'en')
  assert.equal(state.sales[0].document_language, 'en')
})

test('calcLine prices a purchase line that only carries purchase_price', () => {
  const line = calcLine({ purchase_price: 10_000, qty: 2, gstRate: 18 })
  assert.equal(line.gross, 20_000)
  assert.equal(line.taxable, 20_000)
  assert.equal(line.tax, 3_600)
  assert.equal(line.total, 23_600)
})

test('the migration repairs zeroed purchases and leaves healthy ones alone', () => {
  const broken = {
    purchase_no: 'PUR-2026-0001',
    subtotal: 0,
    tax: 0,
    total: 0,
    items: [{ productId: 'p1', name: 'Item', qty: 3, purchase_price: 5_000, gst_rate: 12 }],
  }
  const healthy = {
    purchase_no: 'PUR-2026-0002',
    subtotal: 15_000,
    tax: 1_800,
    total: 16_800,
    items: [{ productId: 'p2', name: 'Other', qty: 3, purchase_price: 5_000, gst_rate: 12, line_total: 16_800 }],
  }
  const [fixed, untouched] = repairPurchases([broken, healthy], DEFAULT_SETTINGS)
  assert.equal(fixed.subtotal, 15_000)
  assert.equal(fixed.tax, 1_800)
  assert.equal(fixed.total, 16_800)
  assert.equal(fixed.items[0].line_total, 16_800)
  assert.equal(untouched, healthy, 'a healthy purchase must not be rewritten')
})

test('recomputePurchaseTotals is idempotent', () => {
  const purchase = {
    subtotal: 0,
    tax: 0,
    total: 0,
    items: [{ qty: 2, purchase_price: 9_950, gst_rate: 18 }],
  }
  const once = recomputePurchaseTotals(purchase, DEFAULT_SETTINGS)
  const twice = recomputePurchaseTotals(once, DEFAULT_SETTINGS)
  assert.deepEqual(twice, once)
})

/* --------------------------------------------------------------- summary */
process.stdout.write(`\n${'-'.repeat(56)}\n`)
process.stdout.write(`${passed} passed, ${failed} failed\n`)

if (failed) {
  process.stdout.write('\nFailures:\n')
  failures.forEach(({ name, err }) => {
    process.stdout.write(`\n• ${name}\n${err.stack || err.message}\n`)
  })
  process.exitCode = 1
} else {
  process.stdout.write('\nAll domain tests passed.\n')
}
