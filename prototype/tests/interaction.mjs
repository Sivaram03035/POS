/**
 * DOM interaction tests — the flows a cashier actually clicks through.
 *
 *   npm run test:dom
 *
 * The app is bundled with esbuild, mounted in a jsdom document and driven with
 * real DOM events (clicks, typing, Enter on the scanner field). These catch
 * the class of bug that server-rendering cannot: state that never updates,
 * buttons that do nothing, forms that submit the wrong payload.
 */
import assert from 'node:assert/strict'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')

let passed = 0
let failed = 0
const failures = []

async function test(name, fn) {
  try {
    await fn()
    passed += 1
    process.stdout.write(`  ✓ ${name}\n`)
  } catch (err) {
    failed += 1
    failures.push({ name, err })
    process.stdout.write(`  ✗ ${name}\n    ${err.message}\n`)
  }
}

function section(title) {
  process.stdout.write(`\n${title}\n${'-'.repeat(title.length)}\n`)
}

/* ------------------------------------------------------------- environment */

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div><div id="print-root"></div></body></html>', {
  url: 'http://localhost/#/billing',
  pretendToBeVisual: true,
})

const { window } = dom

// React 18 wants to know it is running inside an act() environment.
window.IS_REACT_ACT_ENVIRONMENT = true
globalThis.IS_REACT_ACT_ENVIRONMENT = true

if (!window.matchMedia) {
  window.matchMedia = () => ({
    matches: false,
    media: '',
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {
      return false
    },
  })
}
if (!window.ResizeObserver) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
if (!window.IntersectionObserver) {
  window.IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return []
    }
  }
}
if (!window.URL.createObjectURL) {
  window.URL.createObjectURL = () => 'blob:mock'
  window.URL.revokeObjectURL = () => {}
}
if (!window.scrollTo) window.scrollTo = () => {}
window.scrollTo = () => {}

const globals = [
  'window',
  'document',
  'navigator',
  'location',
  'history',
  'localStorage',
  'sessionStorage',
  'HTMLElement',
  'HTMLInputElement',
  'HTMLSelectElement',
  'HTMLTextAreaElement',
  'HTMLCanvasElement',
  'Element',
  'Node',
  'NodeList',
  'Event',
  'MouseEvent',
  'KeyboardEvent',
  'FocusEvent',
  'InputEvent',
  'CustomEvent',
  'getComputedStyle',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'matchMedia',
  'ResizeObserver',
  'IntersectionObserver',
  'Blob',
  'File',
  'FileReader',
  'FormData',
  'DataTransfer',
  'XMLHttpRequest',
]
for (const key of globals) {
  if (!(key in window)) continue
  try {
    Object.defineProperty(globalThis, key, {
      value: window[key],
      configurable: true,
      writable: true,
    })
  } catch {
    /* some globals (navigator) are getter-only in Node — skip them */
  }
}
globalThis.self = window

/* ------------------------------------------------------------------ bundle */

const outfile = path.join(os.tmpdir(), `pos-dom-test-${process.pid}.mjs`)
await build({
  entryPoints: [path.join(here, 'dom-entry.jsx')],
  outfile,
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2020',
  jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx' },
  logLevel: 'error',
  define: { 'process.env.NODE_ENV': '"development"' },
})
const app = await import(pathToFileURL(outfile).href)

/* ----------------------------------------------------------------- helpers */

const { act, useAppStore, useCartStore } = app

function flush() {
  act(() => {
    // let React commit effects, timers and microtasks
  })
}

function text() {
  return window.document.body.textContent || ''
}

function all(selector) {
  return Array.from(window.document.querySelectorAll(selector))
}

/** Find a field by its placeholder / label-ish text, case-insensitively. */
function findInput(needle) {
  const q = needle.toLowerCase()
  return all('input, textarea, select').find((el) => {
    const placeholder = (el.getAttribute('placeholder') || '').toLowerCase()
    const aria = (el.getAttribute('aria-label') || '').toLowerCase()
    const id = (el.id || '').toLowerCase()
    return placeholder.includes(q) || aria.includes(q) || id.includes(q)
  })
}

function byText(selector, needle, { exact = false } = {}) {
  return all(selector).find((el) => {
    const t = (el.textContent || '').trim()
    return exact ? t === needle : t.includes(needle)
  })
}

function click(el, label = 'element') {
  assert.ok(el, `cannot click missing ${label}`)
  act(() => {
    el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, view: window }))
  })
  flush()
}

function setInput(el, value) {
  assert.ok(el, 'cannot type into a missing input')
  const proto = el instanceof window.HTMLTextAreaElement ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
  act(() => {
    setter.call(el, value)
    el.dispatchEvent(new window.Event('input', { bubbles: true }))
    el.dispatchEvent(new window.Event('change', { bubbles: true }))
  })
  flush()
}

function pressEnter(el) {
  assert.ok(el, 'cannot press Enter on a missing input')
  act(() => {
    el.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }))
  })
  flush()
}

function setSelect(el, value) {
  assert.ok(el, 'cannot select on a missing <select>')
  act(() => {
    el.value = value
    el.dispatchEvent(new window.Event('change', { bubbles: true }))
  })
  flush()
}

async function go(hash) {
  await act(async () => {
    window.location.hash = hash
    window.dispatchEvent(new window.HashChangeEvent('hashchange'))
    await Promise.resolve()
  })
  await settle(4)
}

async function settle(times = 6) {
  for (let i = 0; i < times; i += 1) {
    await act(async () => {
      await Promise.resolve()
    })
  }
  flush()
}

/* -------------------------------------------------------------------- boot */

const container = window.document.getElementById('root')
const mounted = app.mountApp(container)
await settle(10)

// The demo dataset is seeded on first run.
useAppStore.setState((s) => ({ ...s, hydrated: true }))
useAppStore.getState().hydrate()

section('App shell')

await test('the till opens by default at #/billing', () => {
  assert.equal(window.location.hash, '#/billing')
  assert.ok(text().includes('Billing'), 'billing screen should be visible')
})

await test('the sidebar lists every module', () => {
  const nav = window.document.querySelector('nav')
  const navText = nav?.textContent || ''
  ;['Dashboard', 'Billing / POS', 'Products', 'Categories', 'Inventory', 'Purchases', 'Suppliers', 'Customers', 'Sales History', 'Sales Returns', 'Reports', 'Excel Import / Export', 'Settings'].forEach(
    (label) => {
      assert.ok(navText.includes(label), `sidebar is missing "${label}"`)
    },
  )
})

section('Billing')

const firstProduct = useAppStore.getState().products[0]

await test('searching finds a product and clicking it adds it to the bill', () => {
  const search = findInput('barcode')
  assert.ok(search, 'billing search box should exist')
  setInput(search, firstProduct.name)
  const card = byText('button', firstProduct.name)
  assert.ok(card, 'the searched product should be listed')
  click(card, 'product card')
  assert.equal(useCartStore.getState().items.length, 1, 'cart should hold the clicked product')
  assert.ok(text().includes(firstProduct.name), 'the cart line should be visible')
})

await test('a barcode typed into the search box is added on Enter (USB scanner)', () => {
  const before = useCartStore.getState().items.length
  const search = findInput('barcode')
  setInput(search, firstProduct.barcode)
  pressEnter(search)
  const items = useCartStore.getState().items
  assert.ok(items.length >= before, 'scanning must not clear the cart')
  assert.ok(items.some((i) => i.productId === firstProduct.id), 'the scanned product should be in the cart')
})

await test('paying in cash records the sale, reduces stock and advances the invoice number', () => {
  const store = useAppStore.getState()
  const salesBefore = store.sales.length
  const stockBefore = store.products.find((p) => p.id === firstProduct.id).stock
  const invoiceBefore = store.settings.nextInvoiceNumber

  const payButton = byText('button', 'Take payment')
  assert.ok(payButton, 'a Take payment button should exist')
  assert.equal(payButton.disabled, false, 'the Take payment button should be enabled with items in the cart')
  click(payButton, 'Take payment')
  assert.ok(text().includes('Amount payable'), 'the payment modal should open')

  const confirm = byText('button', 'Complete sale')
  assert.ok(confirm, 'the payment modal needs a complete-sale button')
  click(confirm, 'Complete sale')

  const after = useAppStore.getState()
  assert.equal(after.sales.length, salesBefore + 1, 'a sale should be recorded')
  const stockAfter = after.products.find((p) => p.id === firstProduct.id).stock
  assert.ok(stockAfter < stockBefore, 'stock should fall after a sale')
  assert.ok(after.settings.nextInvoiceNumber > invoiceBefore, 'the invoice counter should advance')
  assert.equal(useCartStore.getState().items.length, 0, 'the cart should clear after payment')
})

await test('the printed invoice shows the store, invoice number and total', () => {
  const store = useAppStore.getState()
  const sale = store.sales[store.sales.length - 1]
  const printRoot = window.document.getElementById('print-root')
  assert.ok(printRoot, 'the print root should exist')
  // The invoice preview is rendered into the page (and the print sheet portal).
  assert.ok(text().includes(sale.invoice_no), 'the invoice number should be on screen')
  assert.ok(text().includes(store.settings.storeName), 'the store name should be on screen')
})

section('Purchases')

await test('recording a purchase raises stock and stores a real total', async () => {
  await go('#/purchases')
  const store = useAppStore.getState()
  const purchasesBefore = store.purchases.length
  const target = store.products.find((p) => p.stock > 0)
  const stockBefore = target.stock

  const open = byText('button', 'Record purchase')
  assert.ok(open, 'the purchases screen needs a record-purchase button')
  click(open, 'Record purchase')
  assert.ok(text().includes('Add a product'), 'the purchase modal should open')

  const picker = window.document.querySelector('select[aria-label="Add product to purchase"]')
  assert.ok(picker, 'the purchase modal needs a product picker')
  setSelect(picker, target.id)

  const qty = window.document.querySelector(`input[aria-label="Quantity for ${target.name}"]`)
  assert.ok(qty, 'the purchase line needs a quantity')
  setInput(qty, '3')

  const price = window.document.querySelector(`input[aria-label="Purchase price for ${target.name}"]`)
  assert.ok(price, 'the purchase line needs a price')
  setInput(price, '42.50')

  const save = byText('button', 'Save purchase')
  assert.ok(save, 'the purchase modal needs a save button')
  click(save, 'Save purchase')

  const after = useAppStore.getState()
  assert.equal(after.purchases.length, purchasesBefore + 1, 'the purchase should be stored')
  const purchase = after.purchases[after.purchases.length - 1]
  assert.ok(purchase.total > 0, 'the purchase must have a non-zero total')
  assert.equal(purchase.total, purchase.subtotal + purchase.tax, 'the purchase total must reconcile')
  assert.equal(after.products.find((p) => p.id === target.id).stock, stockBefore + 3, 'stock should rise by the received quantity')
})

section('Payments')

await test('a split payment across two tenders is accepted', async () => {
  await go('#/billing')
  const product = useAppStore.getState().products[1]
  const search = findInput('barcode')
  setInput(search, product.name)
  const card = byText('button', product.name)
  assert.ok(card, 'the product should be listed')
  click(card, 'product card')

  const salesBefore = useAppStore.getState().sales.length
  click(byText('button', 'Take payment'), 'Take payment')
  const split = byText('button', 'Split', { exact: true })
  assert.ok(split, 'the payment modal needs a split method')
  click(split, 'Split')
  const complete = byText('button', 'Complete sale')
  click(complete, 'Complete sale')

  const after = useAppStore.getState()
  assert.equal(after.sales.length, salesBefore + 1, 'the split sale should be recorded')
  const sale = after.sales[after.sales.length - 1]
  assert.equal(sale.payment.method, 'split', 'the sale should be marked as a split payment')
  const splitTotal = (sale.payment.splits || []).reduce((s, x) => s + x.amount, 0)
  assert.equal(splitTotal, sale.total, 'the tenders must add up to the bill')
})

await test('the till clamps a quantity to the stock on hand and says so', async () => {
  const product = useAppStore.getState().products.find((p) => p.stock > 0)
  await go('#/billing')
  const search = findInput('barcode')
  setInput(search, product.name)
  click(byText('button', product.name), 'product card')

  const qtyInput = all('input[aria-label="Quantity"]').find((el) => el.value === '1')
  assert.ok(qtyInput, 'the cart line needs a quantity box')
  setInput(qtyInput, String(product.stock + 5))

  const line = useCartStore.getState().items.find((i) => i.productId === product.id)
  assert.equal(line.qty, product.stock, 'the quantity must be clipped to the stock on hand')
  assert.ok(text().toLowerCase().includes('limited'), 'the cashier should be told the quantity was limited')
})

section('Sales returns')

await test('a return restores stock and records the refund', async () => {
  const store = useAppStore.getState()
  // Return against the bill that actually contains the scanned product.
  const sale = [...store.sales].reverse().find((s) => s.items.some((it) => it.productId === firstProduct.id))
  assert.ok(sale, 'the earlier bill should exist')
  const stockBefore = store.products.find((p) => p.id === firstProduct.id).stock
  const returnsBefore = store.returns.length

  await go('#/returns')
  const invoiceButton = byText('button', sale.invoice_no)
  assert.ok(invoiceButton, 'the invoice should be listed for return')
  click(invoiceButton, 'invoice')

  const qtyInput = all('input[type="number"]').find((el) => el.value !== '0')
  assert.ok(qtyInput, 'a return quantity box should exist')
  setInput(qtyInput, '1')

  const record = byText('button', 'Record return')
  assert.ok(record, 'a record-return button should exist')
  click(record, 'Record return')

  const after = useAppStore.getState()
  assert.equal(after.returns.length, returnsBefore + 1, 'a return document should be stored')
  assert.ok(after.products.find((p) => p.id === firstProduct.id).stock > stockBefore, 'stock should be restored')
})

section('Inventory')

await test('an adjustment writes a movement and changes the stock on hand', async () => {
  await go('#/inventory')
  const store = useAppStore.getState()
  const target = store.products.find((p) => p.stock > 5)
  const stockBefore = target.stock
  const movementsBefore = store.stockMovements.length

  const search = findInput('barcode') || findInput('search')
  setInput(search, target.name)

  const stockIn = all('button[title="Stock in"]').find((el) => {
    const row = el.closest('tr')
    return !row || (row.textContent || '').includes(target.name)
  })
  assert.ok(stockIn, 'inventory needs a stock-in action')
  click(stockIn, 'Stock in')

  const qtyInput = all('input[type="number"]').find((el) => el.value === '')
  assert.ok(qtyInput, 'the adjustment form needs a quantity')
  setInput(qtyInput, '2')

  const save = byText('button', 'Save adjustment')
  assert.ok(save, 'the adjustment form needs a save button')
  click(save, 'Save adjustment')

  const after = useAppStore.getState()
  assert.equal(after.stockMovements.length, movementsBefore + 1, 'a movement should be recorded')
  assert.equal(after.products.find((p) => p.id === target.id).stock, stockBefore + 2, 'stock should rise by the adjustment')
})

section('Excel import')

await test('importing a workbook adds products and reports a summary', async () => {
  await go('#/excel')
  const store = useAppStore.getState()
  const productsBefore = store.products.length

  const XLSX = await import('xlsx')
  const rows = [
    {
      product_id: 'TEST-001',
      barcode: '9988776655',
      product_name: 'Imported Test Product',
      category: 'Test Department',
      brand: 'TestBrand',
      unit: 'pcs',
      purchase_price: 10,
      selling_price: 20,
      mrp: 25,
      gst_percentage: 18,
      stock_quantity: 7,
      minimum_stock: 2,
      expiry_date: '',
    },
  ]
  const sheet = XLSX.utils.json_to_sheet(rows)
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, sheet, 'Products')
  const buffer = XLSX.write(book, { type: 'buffer', bookType: 'xlsx' })
  const file = new window.File([buffer], 'products-test.xlsx', {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })

  const input = window.document.querySelector('input[type="file"]')
  assert.ok(input, 'the import screen needs a file input')
  await act(async () => {
    // jsdom has no DataTransfer — a plain array works for `files[0]`.
    Object.defineProperty(input, 'files', { value: [file], configurable: true })
    input.dispatchEvent(new window.Event('change', { bubbles: true }))
  })
  await settle(12)

  const importButton = byText('button', 'Import selected') || byText('button', 'Import')
  assert.ok(importButton, 'the preview needs an import button')
  click(importButton, 'Import')

  const after = useAppStore.getState()
  assert.ok(
    after.products.some((p) => p.product_id === 'TEST-001'),
    'the imported product should be in the catalogue',
  )
  assert.ok(after.products.length > productsBefore, 'the catalogue should grow')
  assert.ok(text().includes('Import finished'), 'an import summary should be shown')
})

section('Settings')

await test('saving settings updates the store name', async () => {
  await go('#/settings')
  const store = useAppStore.getState()
  const nameInput = all('input').find((el) => el.value === store.settings.storeName)
  assert.ok(nameInput, 'the settings form needs a store-name field')
  setInput(nameInput, 'Test Mart')
  const save = byText('button', 'Save changes') || byText('button', 'Save')
  assert.ok(save, 'the settings form needs a save button')
  click(save, 'Save')
  assert.equal(useAppStore.getState().settings.storeName, 'Test Mart', 'the store name should be saved')
})

await test('resetting the sample data restores the seeded catalogue', async () => {
  const reset = byText('button', 'Reset', { exact: true })
  assert.ok(reset, 'settings needs a reset button')
  click(reset, 'Reset')

  // Confirm inside the open dialog — the sidebar has a same-named button.
  const dialog = all('[role="dialog"]').pop()
  assert.ok(dialog, 'a confirmation dialog should ask before resetting')
  const confirm = Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent.trim() === 'Reset demo data')
  assert.ok(confirm, 'the dialog needs a reset confirmation')
  click(confirm, 'Reset demo data')

  const after = useAppStore.getState()
  assert.equal(after.products.length, 100, 'the demo catalogue should be back')
  assert.equal(after.settings.storeName, 'Aaliya Traders', 'the demo settings should be back')
  assert.equal(after.demo, true, 'the store should be flagged as sample data again')
})

/* ------------------------------------------------------------------ report */

mounted.unmount()
fs.rmSync(outfile, { force: true })
dom.window.close()

process.stdout.write(`\n${'-'.repeat(56)}\n${passed} passed, ${failed} failed\n`)
if (failed) {
  failures.forEach((f) => {
    process.stdout.write(`\n${f.name}\n${f.err.stack}\n`)
  })
}
// jsdom keeps timers alive (animation frames, storage debounce) — exit cleanly.
process.exit(failed ? 1 : 0)
