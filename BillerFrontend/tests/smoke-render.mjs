import { createServer } from 'vite'
import { fileURLToPath } from 'node:url'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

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
  matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }),
  location: { assign: noop, href: 'http://localhost/', hostname: 'localhost' },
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
  documentElement: { dataset: {}, classList: { toggle: noop } },
  body: { appendChild: noop, removeChild: noop },
}
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0)
globalThis.cancelAnimationFrame = noop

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

let passed = 0
const failures = []

try {
  const { ToastProvider } = await server.ssrLoadModule('/src/context/ToastContext.jsx')
  const { ThemeProvider } = await server.ssrLoadModule('/src/context/ThemeContext.jsx')
  const AppLayout = (await server.ssrLoadModule('/src/components/layout/AppLayout.jsx')).default

  const pages = [
    ['billing', '/src/pages/Billing.jsx'],
    ['mobile-pos', '/src/pages/MobilePos.jsx'],
    ['bills', '/src/pages/CounterBills.jsx'],
    ['returns', '/src/pages/CounterReturns.jsx'],
    ['collections', '/src/pages/CounterCollections.jsx'],
    ['customers', '/src/pages/CounterCustomers.jsx'],
    ['shift', '/src/pages/CounterShift.jsx'],
  ]

  for (const [name, path] of pages) {
    try {
      const mod = await server.ssrLoadModule(path)
      const Page = mod.default
      const tree = React.createElement(
        ThemeProvider,
        null,
        React.createElement(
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
                React.createElement(Route, { path: '*', element: React.createElement(Page) }),
              ),
            ),
          ),
        ),
      )
      const html = renderToString(tree)
      if (!html || html.length < 50) throw new Error('Rendered HTML unexpectedly empty')
      passed += 1
      process.stdout.write(`  ✓ ${name}\n`)
    } catch (err) {
      failures.push({ name, err })
      process.stdout.write(`  ✗ ${name}\n    ${err.stack || err.message}\n`)
    }
  }
} finally {
  await server.close()
}

process.stdout.write(`\n--------------------------------------------------------\n`)
process.stdout.write(`${passed} biller screens rendered, ${failures.length} failed\n`)
if (failures.length) process.exit(1)
