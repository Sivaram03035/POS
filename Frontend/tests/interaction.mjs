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
import { fmtINR } from '../src/utils/currency.js'
import { cartTotals } from '../src/services/billingService.js'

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

// Keep LAN sync inert in Node. Without this, Node's built-in WebSocket is used
// instead of jsdom's and its connection attempt can crash the test process.
window.WebSocket = class {
  static CONNECTING = 0
  static OPEN = 1
  static CLOSING = 2
  static CLOSED = 3
  readyState = 3
  send() {}
  close() {}
}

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
  'WebSocket',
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
  loader: { '.js': 'jsx', '.jsx': 'jsx', '.png': 'dataurl' },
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

function pickExistingCustomer(customer = useAppStore.getState().customers[0]) {
  assert.ok(customer, 'the demo seed needs a customer')
  const nameInput = findInput('customer name')
  if (!nameInput) {
    act(() => useCartStore.getState().setCustomer(customer.id))
    flush()
    return
  }
  setInput(nameInput, customer.name)
  const match = byText('button', 'Select')
  assert.ok(match, 'an existing customer match should be listed')
  click(match, 'customer match')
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

await test('billing offers a direct mobile till shortcut', async () => {
  const mobilePos = all('button').find((button) => button.getAttribute('aria-label') === 'Open Mobile POS')
  assert.ok(mobilePos, 'billing should offer a mobile till shortcut')
  assert.ok(mobilePos.classList.contains('sm:hidden'), 'the shortcut should target compact screens')
  click(mobilePos, 'Mobile POS shortcut')
  await settle()
  assert.ok(text().includes('Mobile POS'), 'the shortcut should open the touch-friendly till')
  await go('#/billing')
})

await test('the sidebar lists every module', () => {
  const nav = window.document.querySelector('nav')
  const navText = nav?.textContent || ''
  ;[
    'Billing / POS',
    'Mobile POS',
    'Parties',
    'Items',
    'Business Dashboard',
    'Reports',
    'Profit & Loss',
    'Sale',
    'Purchase',
    'Expense',
    'Other Income',
    'Cash & Bank',
    'Categories',
    'Inventory',
    'Excel Import / Export',
    'Settings',
  ].forEach((label) => {
    assert.ok(navText.includes(label), `sidebar is missing "${label}"`)
  })
})

await test('the top bar switches the shell between English and Tamil', () => {
  // The accessible label itself is translated, so locate the control by its
  // Tamil option instead of the English aria-label.
  const languageSelect = () =>
    all('select').find((select) =>
      Array.from(select.options || []).some((option) => option.textContent === 'தமிழ்'),
    )
  const language = languageSelect()
  assert.ok(language, 'the top bar should offer a language selector')
  setSelect(language, 'ta')
  assert.ok(text().includes('பில்லிங் / விற்பனை'), 'Tamil should translate the current page title')
  assert.ok(text().includes('பொருள் பட்டியல்'), 'Tamil should translate page actions beyond the shell')
  assert.equal(useAppStore.getState().settings.language, 'ta', 'the language preference should be persisted in settings')
  setSelect(languageSelect(), 'en')
  assert.ok(text().includes('Billing / POS'), 'English should remain selectable')
})

section('Billing')

const firstProduct = useAppStore.getState().products[0]

await test('searching finds a product and clicking it adds it to the bill', async () => {
  await go('#/billing')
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

await test('billing can match an existing customer by name and create an unmatched customer', async () => {
  await go('#/billing')
  const existing = useAppStore.getState().customers[0]
  pickExistingCustomer(existing)
  assert.equal(useCartStore.getState().customerId, existing.id, 'the matching customer should be assigned')

  click(byText('button', 'Change'), 'change customer')
  const nameInput = findInput('customer name')
  setInput(nameInput, 'New Interaction Customer')
  setInput(findInput('98400'), '9876543210')
  setInput(findInput('neighbourhood'), 'Chennai')
  click(byText('button', 'Add as new customer'), 'Add as new customer')
  const created = useAppStore.getState().customers.find((customer) => customer.name === 'New Interaction Customer')
  assert.ok(created, 'a customer with no match should be added')
  assert.equal(created.area, 'Chennai')
  assert.equal(useCartStore.getState().customerId, created.id, 'the new customer should be selected for billing')
})

await test('billing cannot proceed without a customer', async () => {
  await go('#/billing')
  act(() => useCartStore.getState().clear())
  act(() => useCartStore.getState().add(firstProduct))
  const payButton = byText('button', 'Take payment')
  assert.ok(payButton.disabled, 'payment must remain disabled until a customer is selected')
  act(() => useCartStore.getState().clear())
})

await test('the sale store rejects direct bills without an assigned customer', () => {
  const state = useAppStore.getState()
  const product = state.products.find((item) => item.stock > 0)
  const before = state.sales.length
  const result = state.recordSale({
    lines: [{ productId: product.id, product, qty: 1 }],
    customerId: null,
    payment: { method: 'cash', received: product.selling_price },
    clientId: `missing-customer-${Date.now()}`,
  })
  assert.equal(result.ok, false, 'the store must reject an unlinked bill')
  assert.equal(useAppStore.getState().sales.length, before, 'the rejected bill must not be recorded')
})

await test('paying in cash records the sale, reduces stock and advances the invoice number', () => {
  act(() => useCartStore.getState().add(firstProduct))
  pickExistingCustomer()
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

await test('clearing a quantity input does not remove its cart item', async () => {
  await go('#/billing')
  act(() => useCartStore.getState().add(firstProduct, 2))
  const quantity = all('input').find((input) => input.getAttribute('aria-label') === 'Quantity')
  assert.ok(quantity, 'the cart line should have a quantity input')

  act(() => quantity.focus())
  setInput(quantity, '')
  assert.equal(useCartStore.getState().items[0].qty, 2, 'an empty draft must not remove or change the item')

  act(() => quantity.blur())
  assert.equal(quantity.value, '2', 'an empty draft should restore the saved quantity')

  setInput(quantity, '3')
  act(() => quantity.blur())
  assert.equal(useCartStore.getState().items[0].qty, 3, 'a committed quantity should update the cart')
  act(() => useCartStore.getState().clear())
})

await test('billing quantity and discount inputs select their value on focus and click', async () => {
  await go('#/billing')
  act(() => useCartStore.getState().clear())
  act(() => useCartStore.getState().add(firstProduct, 2))

  const quantity = all('input').find((input) => input.getAttribute('aria-label') === 'Quantity')
  const discount = all('input').find((input) => input.getAttribute('aria-label') === 'Line discount in percent')
  assert.ok(quantity, 'the cart line should have a quantity input')
  assert.ok(discount, 'the cart line should have a discount input')

  for (const input of [quantity, discount]) {
    act(() => input.focus())
    assert.equal(input.selectionStart, 0, 'focus should select from the start')
    assert.equal(input.selectionEnd, input.value.length, 'focus should select the full value')

    act(() => input.setSelectionRange(0, 0))
    click(input, 'billing numeric input')
    assert.equal(input.selectionStart, 0, 'click should select from the start')
    assert.equal(input.selectionEnd, input.value.length, 'click should select the full value')
  }

  act(() => useCartStore.getState().clear())
})

await test('payment lets the cashier round the total up or down', async () => {
  await go('#/billing')
  act(() => useCartStore.getState().clear())
  act(() => useCartStore.getState().add(firstProduct))
  pickExistingCustomer()
  const cart = useCartStore.getState()
  const productsById = new Map(useAppStore.getState().products.map((product) => [product.id, product]))
  const lines = cart.items.map((item) => ({ ...item, product: productsById.get(item.productId) }))
  const billDiscount = { mode: 'pct', value: 0 }
  const settings = useAppStore.getState().settings
  const roundedUp = cartTotals(lines, settings, billDiscount, 'up')
  const roundedDown = cartTotals(lines, settings, billDiscount, 'down')

  click(byText('button', 'Take payment'), 'Take payment')
  const roundOff = all('select').find((select) => select.getAttribute('aria-label') === 'Round off')
  assert.ok(roundOff, 'the payment dialog should offer a round-off choice')

  setSelect(roundOff, 'up')
  assert.ok(text().includes(fmtINR(roundedUp.total)), 'rounding up should update the amount payable')
  setSelect(roundOff, 'down')
  assert.ok(text().includes(fmtINR(roundedDown.total)), 'rounding down should update the amount payable')
  click(byText('button', 'Complete sale'), 'Complete sale')

  const sale = useAppStore.getState().sales.at(-1)
  assert.equal(sale.total, roundedDown.total, 'the selected rounded amount should be recorded')
  assert.equal(sale.round_off, roundedDown.roundOff, 'the selected adjustment should appear on the invoice')
})

await test('a parked bill can be named, opened from the empty cart, and restored', async () => {
  act(() => useCartStore.getState().add(firstProduct))
  click(byText('button', 'Park bill'), 'Park bill')
  assert.ok(text().includes('Parked bills'), 'the parked-bills dialog should open')
  assert.equal(document.activeElement, findInput('bill name'), 'the bill-name field should receive focus')
  setInput(findInput('table 5'), 'Test parked bill')
  click(byText('button', 'Park current bill'), 'Park current bill')

  assert.equal(useCartStore.getState().items.length, 0, 'parking should clear the active cart')
  assert.equal(useAppStore.getState().parkedBills.length, 1, 'parking should add the bill to the saved list')
  assert.equal(useAppStore.getState().parkedBills[0].name, 'Test parked bill', 'the custom name should be saved')

  click(all('button').find((button) => button.getAttribute('aria-label') === 'Open 1 parked bill'), 'parked bills list')
  click(byText('button', 'Restore'), 'Restore')
  assert.equal(useCartStore.getState().items[0].productId, firstProduct.id, 'restoring should load the parked item')
  assert.equal(useAppStore.getState().parkedBills.length, 0, 'restoring should remove it from the saved list')
})

await test('the printed invoice shows the store, invoice number and total', () => {
  const store = useAppStore.getState()
  const sale = store.sales[store.sales.length - 1]
  const printRoot = window.document.getElementById('print-root')
  assert.ok(printRoot, 'the print root should exist')
  // The invoice preview is rendered into the page (and the print sheet portal).
  assert.ok(text().includes(sale.invoice_no), 'the invoice number should be on screen')
  assert.ok(text().includes(store.settings.storeName), 'the store name should be on screen')

  // The shop's logo takes the place of the initials placeholder on the bill.
  const logo = printRoot.querySelector('img')
  assert.ok(logo, 'the printed bill should carry the shop logo')
  assert.equal(logo.getAttribute('alt'), `${store.settings.storeName} logo`)
  assert.ok((logo.getAttribute('src') || '').startsWith('data:image/'), 'the logo should be bundled with the app')
  assert.equal(printRoot.querySelector('.bg-ink-900'), null, 'the initials placeholder should not print beside the logo')
})

await test('a line discount can be typed as a percent and switched to a rupee amount', async () => {
  await go('#/billing')
  act(() => useCartStore.getState().clear())
  const search = findInput('barcode')
  setInput(search, firstProduct.barcode)
  pressEnter(search)
  const line = () => useCartStore.getState().items.find((i) => i.productId === firstProduct.id)
  assert.ok(line(), 'the product should be on the bill')

  const pct = all('input').find((el) => el.getAttribute('aria-label') === 'Line discount in percent')
  assert.ok(pct, 'a percent discount box should exist')
  setInput(pct, '10')
  assert.equal(line().discountMode, 'pct')
  assert.equal(line().discountValue, 10)

  click(
    all('button').find((b) => b.getAttribute('aria-label') === 'Switch discount between rupees and percent'),
    'discount mode toggle',
  )
  assert.equal(line().discountMode, 'amt', 'the toggle should switch to rupees')
  assert.equal(
    line().discountValue,
    Math.round((firstProduct.selling_price * line().qty * 10) / 100),
    '10% should convert to the same rupee amount',
  )

  const amt = all('input').find((el) => el.getAttribute('aria-label') === 'Line discount in rupees')
  assert.ok(amt, 'a rupee discount box should exist')
  setInput(amt, '5')
  assert.equal(line().discountValue, 500, '₹5 should be stored as 500 paise')
})

await test('an overall bill discount is recorded and printed as a percentage', async () => {
  await go('#/billing')
  act(() => useCartStore.getState().clear())
  const search = findInput('barcode')
  setInput(search, firstProduct.barcode)
  pressEnter(search)
  pickExistingCustomer()

  const billPct = all('input').find((el) => el.getAttribute('aria-label') === 'Bill discount in percent')
  assert.ok(billPct, 'an overall bill discount box should exist')
  setInput(billPct, '10')
  assert.ok(text().includes('Overall discount'), 'the totals panel should list the overall discount')

  click(byText('button', 'Take payment'), 'Take payment')
  click(byText('button', 'Complete sale'), 'Complete sale')

  const sale = useAppStore.getState().sales[useAppStore.getState().sales.length - 1]
  assert.equal(sale.bill_discount_mode, 'pct')
  assert.equal(sale.bill_discount_pct, 10)
  await settle(2)
  assert.ok(text().includes('Bill discount'), 'the invoice should show the bill discount label')
  assert.ok(text().includes('10%'), 'the invoice should show the discount percentage')
})

await test('the item sales tab lists products sold in the range', async () => {
  const latest = useAppStore.getState().sales[useAppStore.getState().sales.length - 1]
  const item = latest.items[0]
  await go('#/reports')
  click(byText('button', 'Item sales'), 'Item sales tab')
  assert.ok(text().includes('Item sales report'), 'the item sales report should render')
  assert.ok(text().includes(item.name), 'a sold item should be listed')

  const filter = findInput('item, sku or category')
  assert.ok(filter, 'the item report should have its own search box')
  setInput(filter, 'zzz-no-such-item')
  assert.ok(text().includes('No item matches this search'), 'an empty search should explain itself')
})

await test('a newly recorded bill appears on the Sale Invoice register', async () => {
  const sale = useAppStore.getState().sales[useAppStore.getState().sales.length - 1]
  await go('#/sale/invoice')
  assert.ok(text().includes('Sales history'), 'the sale invoice register should render')
  assert.ok(text().includes(sale.invoice_no), 'the newest invoice should be listed immediately')
  assert.ok(text().includes(fmtINR(sale.total)), 'the invoice total should be listed')
})

await test('profit and loss has a separate route and displays a period statement', async () => {
  await go('#/profit-loss')
  assert.ok(text().includes('Profit & Loss'), 'the independent profit and loss page should render')
  assert.ok(text().includes('Net profit / loss'), 'the statement should show bottom-line profit or loss')
})

await test('the newest bill sits at the top of the register, above the sample data', async () => {
  await go('#/sale/invoice')
  const sale = useAppStore.getState().sales[useAppStore.getState().sales.length - 1]
  const rows = all('tbody tr')
  assert.ok(rows.length > 0, 'the register should render rows')
  const firstRow = rows[0].textContent || ''
  assert.ok(
    firstRow.includes(sale.invoice_no),
    `the newest invoice should be the first row, got "${firstRow.slice(0, 80)}"`,
  )
  const sample = useAppStore.getState().sales.filter((s) => s.client_id?.startsWith('seed-'))
  sample.forEach((s) => {
    assert.ok(
      new Date(s.date).getTime() <= Date.now(),
      `sample bill ${s.invoice_no} is dated in the future`,
    )
  })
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
  assert.equal(purchase.total, purchase.subtotal, 'the purchase total must reconcile')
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
  pickExistingCustomer()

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
  act(() => qtyInput.focus())
  setInput(qtyInput, String(product.stock + 5))
  act(() => qtyInput.blur())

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

section('Debt & installments')

await test('a credit sale records an unpaid debt against the chosen customer', async () => {
  act(() => useCartStore.getState().clear())
  await go('#/billing')
  const { customers, products } = useAppStore.getState()
  const customer = customers[0]
  const product = products.find((p) => p.stock > 2)
  assert.ok(customer && product, 'the demo seed needs a customer and stocked product')

  pickExistingCustomer(customer)
  const search = findInput('barcode')
  setInput(search, product.barcode)
  pressEnter(search)

  const salesBefore = useAppStore.getState().sales.length
  click(byText('button', 'Take payment'), 'Take payment')
  click(byText('button', 'Debt', { exact: true }), 'Debt')
  assert.ok(text().includes('Buy now, pay later'), 'the debt panel should explain the credit sale')
  click(byText('button', 'Record credit sale'), 'Record credit sale')

  const after = useAppStore.getState()
  assert.equal(after.sales.length, salesBefore + 1, 'the credit sale should be recorded')
  const sale = after.sales[after.sales.length - 1]
  assert.equal(sale.payment.method, 'debt')
  assert.equal(sale.customer_id, customer.id)
  assert.equal(sale.amount_paid, 0)
  assert.equal(sale.balance_due, sale.total)
  assert.ok(sale.due_date, 'the bill should carry a due date')
})

await test('the debt register lists the bill and settles it when the balance is collected', async () => {
  const sale = useAppStore.getState().sales[useAppStore.getState().sales.length - 1]
  await go('#/debts')
  assert.ok(text().includes('Debts & Installments'), 'the debt section should render')
  assert.ok(text().includes(sale.invoice_no), 'the credit bill should be listed')

  const debtRow = all('tr').find((tr) => (tr.textContent || '').includes(sale.invoice_no))
  const collect = Array.from(debtRow?.querySelectorAll('button') || []).find((button) =>
    (button.textContent || '').includes('Collect'),
  )
  click(collect, 'Collect')
  assert.ok(text().includes('Collect debt payment'), 'the collection modal should open')
  click(byText('button', 'Record collection'), 'Record collection')

  const settled = useAppStore.getState().sales.find((s) => s.id === sale.id)
  assert.equal(settled.balance_due, 0, 'collecting the full balance should clear the debt')
  assert.equal(settled.payment_status, 'paid')

  setSelect(all('select').find((el) => el.getAttribute('aria-label') === 'Filter debt status'), 'paid')
  assert.ok(text().includes('Settled'), 'the register should show the bill as settled')
})

await test('a credit bill unpaid for more than a week raises the overdue alert', async () => {
  const { products, customers, settings } = useAppStore.getState()
  const product = products.find((p) => p.stock > 0)
  const due = new Date()
  due.setDate(due.getDate() - 2)
  const res = useAppStore.getState().recordSale({
    lines: [{ productId: product.id, product, qty: 1 }],
    settings,
    customerId: customers[0].id,
    payment: { method: 'debt', dueDate: due.toISOString() },
    clientId: `test-overdue-${Date.now()}`,
  })
  assert.ok(res.ok, res.error)

  await go('#/debts')
  assert.ok(
    text().includes('unpaid for more than a week'),
    'the register should warn about bills unpaid past the one-week term',
  )
  const overdueButton = all('button').find((button) =>
    /^\d+ overdue bills?$/.test(button.getAttribute('aria-label') || ''),
  )
  assert.ok(overdueButton, 'the top bar should carry an accessible overdue alert')
  assert.ok(!overdueButton.classList.contains('hidden'), 'the overdue alert should remain visible on small screens')
  assert.ok(text().includes('overdue'), 'the top bar should show the overdue alert label on larger screens')
})

section('Shell')

await test('the shell is branded POS System and offers no business-profile switcher', async () => {
  await go('#/parties')
  assert.ok(text().includes('POS System'), 'the sidebar should show the POS System brand')
  assert.equal(
    all('button').some((b) => b.getAttribute('aria-label') === 'Switch business profile'),
    false,
    'business-profile switching should be gone',
  )
})

section('Parties')

await test('adding a party from the overview puts it in the address book', async () => {
  await go('#/parties')
  const before = useAppStore.getState().customers.length
  click(byText('button', 'New Party'), 'New Party')
  const name = findInput('party or business name')
  assert.ok(name, 'the party modal needs a name field')
  setInput(name, 'Test Provision Store')
  setInput(findInput('10-digit mobile'), '9876501234')
  setInput(findInput('neighbourhood'), 'Chennai')
  click(byText('button', 'Add party'), 'Add party')
  const after = useAppStore.getState()
  assert.equal(after.customers.length, before + 1, 'the customer should be added')
  assert.ok(after.customers.some((party) => party.name === 'Test Provision Store'))
  assert.ok(text().includes('Test Provision Store'), 'the new party should be listed')
})

section('Expenses')

await test('a new expense voucher is saved with computed totals and a number', async () => {
  await go('#/expenses/new')
  const before = useAppStore.getState().expenses.length
  const category = all('select').find((el) => el.getAttribute('aria-label') === 'Expense category')
  assert.ok(category, 'the expense form needs a category selector')
  const firstCategory = category.options[1]
  assert.ok(firstCategory, 'the demo seed should provide expense categories')
  setSelect(category, firstCategory.value)
  setInput(findInput('Amount (₹)'), '250')
  click(byText('button', 'Save', { exact: true }), 'Save')
  await settle(3)
  const after = useAppStore.getState()
  assert.equal(after.expenses.length, before + 1, 'the voucher should be in the expense book')
  const voucher = after.expenses[0]
  assert.ok(voucher, 'the saved voucher should exist')
  assert.match(voucher.voucher_no, /^EXP-\d{4}-\d{4}$/)
  assert.equal(voucher.total, 25_000, '₹250 should total ₹250 in paise')
})

await test('editing an expense voucher recalculates the total', async () => {
  const voucher = useAppStore.getState().expenses[useAppStore.getState().expenses.length - 1]
  await go(`#/expenses/${voucher.id}/edit`)
  await settle(2)
  setInput(findInput('Amount (₹)'), '300')
  click(byText('button', 'Save', { exact: true }), 'Save')
  await settle(3)
  const updated = useAppStore.getState().expenses.find((expense) => expense.id === voucher.id)
  assert.equal(updated.total, 30_000, 'the edited amount should flow into the total')
})

await test('deleting an expense voucher removes it from the book', async () => {
  // First create an expense to delete
  await go('#/expenses/new')
  const category = all('select').find((el) => el.getAttribute('aria-label') === 'Expense category')
  setSelect(category, category.options[1].value)
  setInput(findInput('Amount (₹)'), '100')
  click(byText('button', 'Save', { exact: true }), 'Save')
  await settle(3)

  const before = useAppStore.getState().expenses.length
  const voucher = useAppStore.getState().expenses[0]
  await go(`#/expenses/${voucher.id}/edit`)
  await settle(2)
  click(byText('button', 'Delete', { exact: true }), 'Delete')
  const dialog = all('[role="dialog"]').pop()
  assert.ok(dialog, 'a confirmation dialog should appear')
  click(Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent.trim() === 'Delete expense'), 'confirm delete')
  await settle(3)
  assert.equal(useAppStore.getState().expenses.length, before - 1, 'the voucher should be deleted')
})

section('Other income and payments')

await test('recording other income adds a numbered receipt', async () => {
  await go('#/incomes/new')
  const before = useAppStore.getState().incomes.length
  const amount = all('input').find((el) => el.getAttribute('inputmode') === 'decimal')
  assert.ok(amount, 'the income modal needs an amount field')
  setInput(amount, '1500')
  click(byText('button', 'Save income'), 'Save income')
  await settle(2)
  const after = useAppStore.getState()
  assert.equal(after.incomes.length, before + 1)
  const income = after.incomes[0]
  assert.match(income.voucher_no, /^INC-\d{4}-\d{4}$/)
  assert.equal(income.amount, 150_000, '₹1,500 is stored as 150000 paise')
})

await test('Payment-In records money received against a customer', async () => {
  await go('#/sale/payment-in')
  const before = useAppStore.getState().payments.length
  click(byText('button', 'New Payment-In'), 'New Payment-In')
  const amount = all('input').find((el) => el.getAttribute('inputmode') === 'decimal')
  assert.ok(amount, 'the payment modal needs an amount field')
  setInput(amount, '800')
  click(byText('button', 'Receive payment'), 'Receive payment')
  await settle(2)
  const after = useAppStore.getState()
  assert.equal(after.payments.length, before + 1)
  const payment = after.payments[0]
  assert.equal(payment.direction, 'in')
  assert.equal(payment.amount, 80_000)
})

await test('the cash book shows the expense, income and payment rows', async () => {
  await go('#/cash-bank')
  assert.ok(text().includes('Cash book'), 'the cash book should render')
  assert.ok(text().includes('Other income'), 'income entries should reach the ledger')
  assert.ok(text().includes('Payment in'), 'manual receipts should reach the ledger')
})

section('Trade documents')

await test('an estimate is saved without touching stock', async () => {
  await go('#/sale/estimate')
  const before = useAppStore.getState().documents.length
  const stockBefore = useAppStore.getState().products.reduce((sum, p) => sum + p.stock, 0)
  click(byText('button', 'New Estimate'), 'New Estimate')
  const picker = all('select').find((el) => {
    const label = el.previousElementSibling?.textContent || ''
    return label.includes('Add item') || el.getAttribute('aria-label') === 'Add item'
  })
  const addItem = picker || all('select').find((el) => Array.from(el.options).some((o) => o.textContent === 'Pick a product…'))
  assert.ok(addItem, 'the document form needs a product picker')
  const product = useAppStore.getState().products[0]
  setSelect(addItem, product.id)
  click(byText('button', 'Save Estimate'), 'Save Estimate')
  await settle(2)
  const after = useAppStore.getState()
  assert.equal(after.documents.length, before + 1, 'the estimate should be registered')
  assert.equal(after.documents[0].type, 'estimate')
  assert.equal(
    after.products.reduce((sum, p) => sum + p.stock, 0),
    stockBefore,
    'a non-posting document must not move stock',
  )
})

await test('a delivery order keeps multi-line addresses and raises one invoice', async () => {
  await go('#/sale/challan')
  const before = useAppStore.getState()
  const product = before.products.find((p) => p.stock > 2)
  assert.ok(product, 'the demo catalogue needs a stocked product')

  click(byText('button', 'New Delivery order'), 'New Delivery order')
  const addItem = all('select').find((el) => Array.from(el.options).some((o) => o.textContent === 'Pick a product…'))
  assert.ok(addItem, 'the delivery order form needs a product picker')
  setSelect(addItem, product.id)

  const fromText = 'Shop, 2 Elephant Gate Street,\nSowcarpet,\nChennai 600079'
  const toText = 'Ramesh Kumar,\n12 Market Road,\nChennai 600001'
  const fromField = all('textarea').find((el) => (el.getAttribute('placeholder') || '').includes('godown'))
  const toField = all('textarea').find((el) => (el.getAttribute('placeholder') || '').includes('Delivery address'))
  assert.ok(fromField && toField, 'the delivery order form needs From and To fields')
  setInput(fromField, fromText)
  setInput(toField, toText)
  click(byText('button', 'Save Delivery order'), 'Save Delivery order')
  await settle(2)

  const afterSave = useAppStore.getState()
  const doc = afterSave.documents[0]
  assert.equal(doc.type, 'challan')
  assert.equal(doc.from, fromText, 'a new line in the From address must be kept')
  assert.equal(doc.to, toText, 'a new line in the To address must be kept')
  assert.equal(
    afterSave.products.find((p) => p.id === product.id).stock,
    product.stock,
    'a delivery order must not move stock',
  )

  const salesBefore = afterSave.sales.length
  const openRow = all('button').find((b) => (b.getAttribute('aria-label') || '').includes(`Open ${doc.doc_no}`))
  click(openRow, 'open delivery order row')
  click(byText('button', 'Convert to Invoice'), 'Convert to Invoice')
  await settle(3)

  const afterConvert = useAppStore.getState()
  const stored = afterConvert.documents.find((d) => d.id === doc.id)
  const sale = afterConvert.sales.find((s) => s.client_id === `doc-convert-${doc.id}`)
  assert.ok(sale, 'converting must raise one invoice')
  assert.equal(afterConvert.sales.length, salesBefore + 1, 'only one invoice should be added')
  assert.equal(stored.converted_invoice_no, sale.invoice_no, 'the order must remember its invoice')
  assert.equal(stored.status, 'closed')
  assert.equal(sale.total, doc.total, 'the invoice total must match the order total')
  assert.equal(sale.payment.method, 'debt', 'a converted order starts as a credit invoice')
  assert.ok(sale.balance_due > 0, 'the credit invoice should carry a balance')
  assert.equal(
    afterConvert.products.find((p) => p.id === product.id).stock,
    product.stock - sale.items.reduce((n, i) => n + i.qty, 0),
    'raising the invoice must move stock',
  )

  // Converting the same order again must not double-bill or double-move stock.
  const again = useAppStore.getState().convertDocumentToSale(doc.id)
  assert.equal(again.ok, true)
  assert.equal(again.duplicate, true)
  assert.equal(useAppStore.getState().sales.length, salesBefore + 1)
})

await test('a delivery order without addresses asks for them before invoicing', async () => {
  const store = useAppStore.getState()
  const created = store.createDocument({
    type: 'challan',
    partyId: store.customers[0].id,
    from: '',
    to: '',
    items: [{
      productId: store.products[0].id,
      name: store.products[0].name,
      qty: 1,
      price: store.products[0].selling_price,
    }],
  })
  assert.ok(created.ok, 'the delivery order should save without addresses')

  await go('#/sale/challan')
  const openRow = all('button').find((b) => (b.getAttribute('aria-label') || '').includes(`Open ${created.document.doc_no}`))
  click(openRow, 'open delivery order row')
  click(byText('button', 'Convert to Invoice'), 'Convert to Invoice')

  const fromField = all('textarea').find((el) => el.id && (el.previousElementSibling?.textContent || '').includes('From Address'))
  const toField = all('textarea').find((el) => el.id && (el.previousElementSibling?.textContent || '').includes('To Address'))
  assert.ok(fromField && toField, 'converting should open the address popup')
  assert.ok(fromField.value.length > 0, 'the From address should be prefilled from settings')

  // An empty To address must block the conversion.
  click(byText('button', 'Save & Convert'), 'Save & Convert')
  await settle(2)
  assert.equal(useAppStore.getState().documents.find((d) => d.id === created.document.id).converted_sale_id, undefined)
  assert.ok(text().includes('Add both the From and To addresses'), 'the popup should explain the missing address')

  setInput(toField, 'Ramesh Kumar,\n12 Market Road,\nChennai 600001')
  click(byText('button', 'Save & Convert'), 'Save & Convert')
  await settle(3)
  const stored = useAppStore.getState().documents.find((d) => d.id === created.document.id)
  assert.ok(stored.converted_sale_id, 'filling the address should raise the invoice')
  assert.equal(stored.to, 'Ramesh Kumar,\n12 Market Road,\nChennai 600001')
})

section('Mobile POS')

await test('mobile product names follow the till language', async () => {
  await go('#/sale/mobile-pos')
  const languageSelect = () =>
    all('select').find((select) =>
      Array.from(select.options || []).some((option) => option.textContent === 'தமிழ்'),
    )
  const product = useAppStore.getState().products.find((p) => p.name_ta && p.stock > 0)
  assert.ok(product, 'the demo catalogue needs a Tamil product name')
  const picker = () =>
    all('select').find((select) => Array.from(select.options || []).some((option) => option.value === product.id))
  assert.ok(picker(), 'the till needs a product dropdown')
  const search = findInput('Scan barcode')
  assert.ok(search, 'the till needs a search field')

  setSelect(languageSelect(), 'ta')
  await settle()
  const optionWith = (name) => Array.from(picker().options).find((option) => option.value === product.id && option.textContent.includes(name))
  assert.ok(optionWith(product.name_ta), 'the product picker should show the Tamil name')
  assert.ok(!optionWith(product.name), 'the English name should be replaced, not duplicated')

  setInput(search, product.name_ta)
  await settle()
  assert.ok(optionWith(product.name_ta), 'searching the Tamil name should still find the product')

  setSelect(picker(), product.id)
  await settle()
  assert.ok(
    all('p').some((p) => (p.textContent || '').trim() === product.name_ta),
    'the cart line should show the Tamil name',
  )

  act(() => useCartStore.getState().clear())
  setSelect(languageSelect(), 'en')
  await settle()
  await go('#/billing')
})

await test('charging a mobile bill records a sale and reduces stock', async () => {
  await go('#/sale/mobile-pos')
  const before = useAppStore.getState().sales.length
  const product = useAppStore.getState().products.find((p) => p.stock > 0)
  const picker = all('select').find((select) => select.getAttribute('aria-label') === 'Select product')
  assert.ok(picker, 'the till needs a product dropdown')
  assert.ok(Array.from(picker.options).some((option) => option.value === product.id), 'the product should be in the dropdown')
  setSelect(picker, product.id)
  pickExistingCustomer()
  const charge = byText('button', 'Charge')
  assert.ok(charge, 'the till needs a charge button')
  click(charge, 'Charge')
  await settle(3)
  const after = useAppStore.getState()
  assert.equal(after.sales.length, before + 1, 'the mobile sale should be recorded')
  assert.equal(
    after.products.find((p) => p.id === product.id).stock,
    product.stock - 1,
    'one unit should leave stock',
  )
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
  assert.ok(document.querySelector('header')?.textContent.includes('Test Mart'), 'the top bar should use the saved store name')
})

await test('resetting to sample data replaces the catalogue', async () => {
  const reset = byText('button', 'Reset sample data', { exact: true })
  assert.ok(reset, 'settings needs a reset sample data button')
  click(reset, 'Reset sample data')

  // Confirm inside the open dialog — the sidebar has a same-named button.
  const dialog = all('[role="dialog"]').pop()
  assert.ok(dialog, 'a confirmation dialog should ask before resetting')
  const confirm = Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent.trim() === 'Reset sample data')
  assert.ok(confirm, 'the dialog needs a reset confirmation')
  click(confirm, 'Reset sample data')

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
