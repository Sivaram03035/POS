/**
 * Render smoke test — every route is server-rendered once in Node so a crash
 * in any page (bad hook order, undefined field, missing export) fails the
 * build instead of waiting for a human to click through all 13 screens.
 *
 *   npm run test:render
 *
 * This is not a browser: effects do not run. It catches render-time errors,
 * which is where most page-level bugs live. Browser behaviours (LocalStorage,
 * printing, file picking) are covered by hand in the README checklist.
 */
import { createServer } from 'vite'
import { fileURLToPath } from 'node:url'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

/* Minimal globals so modules that touch browser APIs at import time survive. */
const noop = () => {}
globalThis.localStorage = {
  _data: new Map(),
  getItem(k) {
    return this._data.has(k) ? this._data.get(k) : null
  },
  setItem(k, v) {
    this._data.set(k, String(v))
  },
  removeItem(k) {
    this._data.delete(k)
  },
}
globalThis.window = {
  addEventListener: noop,
  removeEventListener: noop,
  matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop, addListener: noop, removeListener: noop }),
  location: { assign: noop, href: 'http://localhost/' },
  print: noop,
  open: noop,
  innerWidth: 1440,
  innerHeight: 900,
  devicePixelRatio: 1,
}
globalThis.document = {
  addEventListener: noop,
  removeEventListener: noop,
  createElement: () => ({ style: {}, appendChild: noop, setAttribute: noop, click: noop }),
  documentElement: { dataset: {} },
  body: { appendChild: noop, removeChild: noop },
}
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0)
globalThis.cancelAnimationFrame = noop

/* react-router warns about useLayoutEffect under SSR — expected, and noisy. */
const realError = console.error
console.error = (...args) => {
  if (typeof args[0] === 'string' && args[0].startsWith('Warning: useLayoutEffect')) return
  realError(...args)
}

const server = await createServer({
  configFile: fileURLToPath(new URL('../vite.config.js', import.meta.url)),
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
})

let ToastProvider
let AppLayout

let passed = 0
const failures = []

try {
  ;({ ToastProvider } = await server.ssrLoadModule('/src/context/ToastContext.jsx'))
  AppLayout = (await server.ssrLoadModule('/src/components/layout/AppLayout.jsx')).default

  const pages = [
    ['dashboard', '/src/pages/Dashboard.jsx'],
    ['billing', '/src/pages/Billing.jsx'],
    ['products', '/src/pages/Products.jsx'],
    ['categories', '/src/pages/Categories.jsx'],
    ['inventory', '/src/pages/Inventory.jsx'],
    ['purchases', '/src/pages/Purchases.jsx'],
    ['suppliers', '/src/pages/Suppliers.jsx'],
    ['customers', '/src/pages/Customers.jsx'],
    ['sales', '/src/pages/SalesHistory.jsx'],
    ['returns', '/src/pages/SalesReturns.jsx'],
    ['reports', '/src/pages/Reports.jsx'],
    ['profit-loss', '/src/pages/ProfitLoss.jsx'],
    ['excel', '/src/pages/ExcelImportExport.jsx'],
    ['settings', '/src/pages/Settings.jsx'],
    ['parties', '/src/pages/HomeParties.jsx'],
    ['expenses', '/src/pages/Expenses.jsx'],
    ['expenses-new', '/src/pages/ExpenseForm.jsx'],
    ['incomes', '/src/pages/Incomes.jsx'],
    ['debts', '/src/pages/Debts.jsx'],
    ['cash-bank', '/src/pages/CashBank.jsx'],
    ['payments', '/src/pages/Payments.jsx'],
    ['documents', '/src/pages/Documents.jsx'],
    ['mobile-pos', '/src/pages/MobilePos.jsx'],
  ]

  for (const [name, path] of pages) {
    try {
      const mod = await server.ssrLoadModule(path)
      const Page = mod.default
      if (typeof Page !== 'function') throw new Error(`${path} has no default component export`)
      const tree = React.createElement(
        ToastProvider,
        null,
        React.createElement(
          MemoryRouter,
          { initialEntries: [`/${name}`] },
          React.createElement(
            Routes,
            null,
            React.createElement(
              Route,
              { element: React.createElement(AppLayout) },
              React.createElement(Route, { path: `/${name}`, element: React.createElement(Page) }),
            ),
          ),
        ),
      )
      const html = renderToString(tree)
      if (!html || html.length < 50) throw new Error('rendered almost nothing')
      passed += 1
      process.stdout.write(`  \u2713 ${name}\n`)
    } catch (err) {
      failures.push({ name, err })
      process.stdout.write(`  \u2717 ${name}\n    ${err.message.split('\n')[0]}\n`)
    }
  }

  /* Overlays and documents only render once opened. Portals need a real DOM,
     so modals are import-checked here and exercised in the browser checklist. */
  const variants = []
  try {
    const InvoiceDocument = (await server.ssrLoadModule('/src/components/common/InvoiceDocument.jsx')).default
    const StickerSheet = (await server.ssrLoadModule('/src/components/common/StickerSheet.jsx')).default
    const { useAppStore } = await server.ssrLoadModule('/src/store/useAppStore.js')
    const state = useAppStore.getState()
    const sampleSale = state.sales[0]
    const sampleProduct = state.products[0]

    variants.push(['invoice-a4', React.createElement(InvoiceDocument, { sale: sampleSale, settings: state.settings, mode: 'a4' })])
    variants.push(['invoice-receipt', React.createElement(InvoiceDocument, { sale: sampleSale, settings: state.settings, mode: 'receipt' })])
    variants.push(['sticker-sheet', React.createElement(StickerSheet, {
      product: sampleProduct,
      settings: state.settings,
      sheet: { widthMm: 210, heightMm: 297 },
      stickerWidthMm: 58,
      stickerHeightMm: 30,
      count: 3,
    })])
    variants.push(['sticker-sheet-80mm', React.createElement(StickerSheet, {
      product: sampleProduct,
      settings: state.settings,
      sheet: { widthMm: 80, heightMm: 100 },
      stickerWidthMm: 80,
      stickerHeightMm: 30,
      count: 3,
    })])

    for (const path of [
      '/src/components/modals/PaymentModal.jsx',
      '/src/components/modals/ProductFormModal.jsx',
      '/src/components/common/ConfirmDialog.jsx',
      '/src/components/common/PrintSheet.jsx',
      '/src/components/common/StickerSheet.jsx',
    ]) {
      const mod = await server.ssrLoadModule(path)
      if (typeof mod.default !== 'function') throw new Error(`${path} has no default export`)
    }
  } catch (err) {
    failures.push({ name: 'overlay imports', err })
    process.stdout.write(`  \u2717 overlay imports\n    ${err.message.split('\n')[0]}\n`)
  }

  for (const [name, element] of variants) {
    try {
      const html = renderToString(React.createElement(ToastProvider, null, element))
      if (!html || html.length < 20) throw new Error('rendered almost nothing')
      passed += 1
      process.stdout.write(`  \u2713 ${name}\n`)
    } catch (err) {
      failures.push({ name, err })
      process.stdout.write(`  \u2717 ${name}\n    ${err.message.split('\n')[0]}\n`)
    }
  }
} finally {
  await server.close()
}

process.stdout.write(`\n${'-'.repeat(56)}\n${passed} screens rendered, ${failures.length} failed\n`)

if (failures.length) {
  process.stdout.write('\nFailures:\n')
  for (const { name, err } of failures) {
    process.stdout.write(`\n• ${name}\n${err.stack || err.message}\n`)
  }
  process.exitCode = 1
}
