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
import { addDays, dateKey } from '../src/utils/date.js'
import {
  validateImportRows,
  normalizeDate,
  validateSettings,
  cleanBarcode,
  IMPORT_COLUMNS,
} from '../src/utils/validation.js'
import {
  buildSale,
  buildReturn,
  validateStock,
  validatePayment,
  returnableItems,
  saleProfit,
} from '../src/services/billingService.js'
import {
  applyStockMoves,
  adjustmentDelta,
  stockStatus,
  inventorySummary,
} from '../src/services/inventoryService.js'
import { buildBackup, validateBackup } from '../src/services/storageService.js'
import { repairPurchases, recomputePurchaseTotals } from '../src/services/purchaseService.js'
import { productRows, buildTemplateWorkbook } from '../src/services/excelService.js'
import { filterSales, summarize, gstSummary, paymentBreakdown, dailyRows, monthlyRows } from '../src/services/reportService.js'
import { buildDemoDataset, DEFAULT_SETTINGS } from '../src/data/demoData.js'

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

test('bill discount is allocated across lines without losing a paisa', () => {
  const totals = computeBillTotals(
    [
      { price: 10000, qty: 2, gstRate: 18 },
      { price: 5000, qty: 1, gstRate: 5 },
    ],
    { billDiscountPct: 10 },
  )
  assert.equal(totals.subtotal, 25000)
  assert.equal(totals.billDiscount, 2500)
  assert.equal(totals.taxable, 22500)
  const allocated = totals.lines.reduce((s, l) => s + l.discountAlloc, 0)
  assert.equal(allocated, 2500)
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

test('settings validation rejects nonsense invoice numbers and GSTINs', () => {
  const ok = validateSettings({ ...DEFAULT_SETTINGS, nextInvoiceNumber: '1001', receiptWidth: '80' })
  assert.deepEqual(ok, {})
  const bad = validateSettings({ ...DEFAULT_SETTINGS, nextInvoiceNumber: '0', gstin: 'BAD' })
  assert.ok(bad.nextInvoiceNumber)
  assert.ok(bad.gstin)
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
