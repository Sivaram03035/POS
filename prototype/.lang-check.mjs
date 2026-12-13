import { pathToFileURL } from 'node:url'
import path from 'node:path'
import os from 'node:os'
import fs from 'node:fs'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'

const here = 'D:/Startup projects/POS/prototype/tests'
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div><div id="print-root"></div></body></html>', {
  url: 'http://localhost/#/billing',
  pretendToBeVisual: true,
})
const { window } = dom
window.IS_REACT_ACT_ENVIRONMENT = true
globalThis.IS_REACT_ACT_ENVIRONMENT = true
window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false } })
window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
window.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} takeRecords() { return [] } }
window.URL.createObjectURL = () => 'blob:mock'
window.URL.revokeObjectURL = () => {}
window.scrollTo = () => {}

const globals = ['window','document','navigator','location','history','localStorage','sessionStorage','HTMLElement','HTMLInputElement','HTMLSelectElement','HTMLTextAreaElement','HTMLCanvasElement','Element','Node','NodeList','Event','MouseEvent','KeyboardEvent','FocusEvent','InputEvent','CustomEvent','getComputedStyle','requestAnimationFrame','cancelAnimationFrame','matchMedia','ResizeObserver','IntersectionObserver','Blob','File','FileReader','FormData','DataTransfer','XMLHttpRequest']
for (const key of globals) {
  if (!(key in window)) continue
  try { Object.defineProperty(globalThis, key, { value: window[key], configurable: true, writable: true }) } catch {}
}
globalThis.self = window

const outfile = path.join(os.tmpdir(), `pos-lang-${process.pid}.mjs`)
await build({
  entryPoints: [path.join(here, 'dom-entry.jsx')],
  outfile, bundle: true, format: 'esm', platform: 'browser', target: 'es2020', jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx' }, logLevel: 'error',
  define: { 'process.env.NODE_ENV': '"development"' },
})
const app = await import(pathToFileURL(outfile).href)
const { act, useAppStore } = app
const flush = () => act(() => {})
const settle = async (n = 6) => { for (let i = 0; i < n; i += 1) await act(async () => { await Promise.resolve() }); flush() }

const container = window.document.getElementById('root')
const mounted = app.mountApp(container)
await settle(10)
useAppStore.setState((s) => ({ ...s, hydrated: true }))
useAppStore.getState().hydrate()
await settle(4)

const ALLOW = /^(GST|CGST|SGST|UPI|PDF|POS|INR|SKU|CSV|JSON|Excel|WhatsApp|WhatsApp.*|A4|mm|KB|MB|GB|Tamil|English|v?\d[\d.]*|[A-Z]{2,}-\d{4}-\d+|[A-Z0-9]{6,}|[\d.,%/₹()+·—–-]+)$/
const seen = new Map()
async function scan(page) {
  await act(async () => {
    window.location.hash = page
    window.dispatchEvent(new window.HashChangeEvent('hashchange'))
    await Promise.resolve()
  })
  await settle(6)
  const walker = window.document.createTreeWalker(window.document.body, 4 /* SHOW_TEXT */)
  let node
  while ((node = walker.nextNode())) {
    const raw = (node.nodeValue || '').replace(/\s+/g, ' ').trim()
    if (!raw || !/[A-Za-z]/.test(raw)) continue
    if (ALLOW.test(raw)) continue
    const words = raw.split(' ').filter((w) => /[A-Za-z]{3,}/.test(w) && !ALLOW.test(w))
    if (!words.length) continue
    const key = words.join(' ')
    if (!seen.has(key)) seen.set(key, `${page}  ${raw.slice(0, 90)}`)
  }
  for (const el of Array.from(window.document.body.querySelectorAll('[placeholder],[title],[aria-label],[alt]'))) {
    for (const attr of ['placeholder', 'title', 'aria-label', 'alt']) {
      const raw = (el.getAttribute(attr) || '').replace(/\s+/g, ' ').trim()
      if (!raw || !/[A-Za-z]{3,}/.test(raw) || ALLOW.test(raw)) continue
      if (!seen.has(raw)) seen.set(raw, `${page}  [${attr}] ${raw.slice(0, 80)}`)
    }
  }
}

useAppStore.getState().updateSettings({ language: 'ta' })
await settle(4)
for (const page of ['#/billing', '#/dashboard', '#/products', '#/sales', '#/purchases', '#/customers', '#/suppliers', '#/inventory', '#/categories', '#/reports', '#/profit-loss', '#/expenses', '#/incomes', '#/cash-bank', '#/debts', '#/returns', '#/parties', '#/documents', '#/excel', '#/settings']) {
  await scan(page)
}

console.log(`untranslated fragments: ${seen.size}`)
fs.writeFileSync('C:/Users/Admin/AppData/Local/Temp/opencode/langreport.json', JSON.stringify([...seen].map(([k, where]) => ({ k, where })), null, 1), 'utf8')
for (const [k, where] of [...seen].sort()) console.log(`  ${where}\n    ${k}`)
mounted.unmount()
fs.rmSync(outfile, { force: true })
process.exit(0)
