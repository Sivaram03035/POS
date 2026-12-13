/**
 * SheetJS (xlsx) import/export. Runs entirely in the browser — no server.
 */
import * as XLSX from 'xlsx'
import { canonicalHeader, COLUMN_LABELS, IMPORT_COLUMNS } from '../utils/validation.js'
import { formatDateTime, formatDate } from '../utils/date.js'
import { toRupees } from '../utils/currency.js'
import { paymentLabel } from '../utils/invoice.js'

export const MAX_IMPORT_BYTES = 12 * 1024 * 1024
export const ACCEPTED_EXT = ['.xlsx', '.xls', '.csv']

function stamp() {
  const d = new Date()
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`
}

function sheetFromAoA(rows, widths) {
  const ws = XLSX.utils.aoa_to_sheet(rows)
  if (widths) ws['!cols'] = widths.map((w) => ({ wch: w }))
  return ws
}

/** Read any supported workbook and return canonicalised rows + detected headers. */
export function readWorkbookFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('Choose a file to import'))
      return
    }
    const ext = `.${String(file.name).split('.').pop().toLowerCase()}`
    if (!ACCEPTED_EXT.includes(ext)) {
      reject(new Error(`Unsupported file type ${ext}. Use .xlsx, .xls or .csv`))
      return
    }
    if (file.size > MAX_IMPORT_BYTES) {
      reject(new Error('File is larger than 12 MB. Split it into smaller workbooks.'))
      return
    }
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read the file'))
    reader.onload = () => {
      try {
        const wb = XLSX.read(new Uint8Array(reader.result), { type: 'array', cellDates: true })
        const sheetName = wb.SheetNames[0]
        if (!sheetName) throw new Error('The workbook has no sheets')
        const sheet = wb.Sheets[sheetName]
        const raw = XLSX.utils.sheet_to_json(sheet, { defval: '', raw: true })
        if (!raw.length) throw new Error('The first sheet is empty')
        const originalHeaders = Object.keys(raw[0])
        const map = {}
        const canonicalRows = raw.map((row) => {
          const out = {}
          Object.entries(row).forEach(([key, value]) => {
            const canon = canonicalHeader(key)
            map[key] = canon
            out[canon] = value
          })
          return out
        })
        const missing = ['product_name', 'barcode', 'selling_price'].filter(
          (k) => !Object.values(map).includes(k),
        )
        resolve({
          rows: canonicalRows,
          sheetNames: wb.SheetNames,
          sheetName,
          headers: originalHeaders,
          mapping: map,
          missing,
        })
      } catch (err) {
        reject(new Error(err?.message || 'Could not parse the workbook'))
      }
    }
    reader.readAsArrayBuffer(file)
  })
}

function download(wb, filename) {
  XLSX.writeFile(wb, filename, { compression: true })
}

/* ------------------------------------------------------------- exports */
export function productRows(products) {
  return (products || []).map((p) => ({
    product_id: p.product_id,
    barcode: p.barcode,
    product_name: p.name,
    category: p.category,
    brand: p.brand,
    unit: p.unit,
    purchase_price: toRupees(p.purchase_price),
    selling_price: toRupees(p.selling_price),
    mrp: toRupees(p.mrp),
    gst_percentage: p.gst_percentage,
    stock_quantity: p.stock,
    minimum_stock: p.min_stock,
    expiry_date: p.expiry_date || '',
  }))
}

export function exportProducts(products, { filename } = {}) {
  const rows = productRows(products)
  const header = IMPORT_COLUMNS.map((k) => k)
  const aoa = [header, ...rows.map((r) => header.map((h) => r[h]))]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, sheetFromAoA(aoa, [12, 16, 30, 18, 14, 10, 14, 14, 12, 10, 12, 12, 13]), 'Products')
  download(wb, filename || `products-${stamp()}.xlsx`)
}

export function exportInventory(products, settings, { filename } = {}) {
  const rows = (products || []).map((p) => ({
    product_id: p.product_id,
    product_name: p.name,
    category: p.category,
    barcode: p.barcode,
    unit: p.unit,
    stock: p.stock,
    minimum_stock: p.min_stock,
    status: p.stock <= 0 ? 'Out of stock' : p.stock <= (p.min_stock ?? settings?.lowStockThreshold ?? 5) ? 'Low stock' : 'In stock',
    purchase_price: toRupees(p.purchase_price),
    stock_value: toRupees((p.stock || 0) * (p.purchase_price || 0)),
    selling_price: toRupees(p.selling_price),
    retail_value: toRupees((p.stock || 0) * (p.selling_price || 0)),
    expiry_date: p.expiry_date || '',
  }))
  const header = Object.keys(rows[0] || { product_id: '' })
  const aoa = [header, ...rows.map((r) => header.map((h) => r[h]))]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, sheetFromAoA(aoa, [12, 30, 18, 16, 10, 8, 10, 12, 14, 14, 14, 14, 13]), 'Inventory')
  download(wb, filename || `inventory-${stamp()}.xlsx`)
}

export function exportSales(sales, customers, { filename } = {}) {
  const custById = new Map((customers || []).map((c) => [c.id, c.name]))
  const rows = (sales || []).map((s) => ({
    invoice_no: s.invoice_no,
    date: formatDateTime(s.date),
    customer: s.customer_id ? custById.get(s.customer_id) || 'Removed customer' : 'Customer not recorded',
    items: s.items.reduce((n, i) => n + i.qty, 0),
    subtotal: toRupees(s.subtotal),
    discount: toRupees((s.item_discount || 0) + (s.bill_discount || 0)),
    tax: toRupees(s.tax),
    total: toRupees(s.total),
    payment: paymentLabel(s.payment?.method),
    status: s.status,
    cashier: s.cashier,
  }))
  const header = ['invoice_no', 'date', 'customer', 'items', 'subtotal', 'discount', 'tax', 'total', 'payment', 'status', 'cashier']
  const aoa = [header, ...rows.map((r) => header.map((h) => r[h]))]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, sheetFromAoA(aoa, [18, 20, 26, 8, 12, 12, 10, 12, 12, 16, 12]), 'Sales')
  download(wb, filename || `sales-history-${stamp()}.xlsx`)
}

export function exportPurchases(purchases, suppliers, { filename } = {}) {
  const supById = new Map((suppliers || []).map((s) => [s.id, s.name]))
  const rows = (purchases || []).map((p) => ({
    purchase_no: p.purchase_no,
    date: formatDate(p.date),
    supplier: p.supplier_name || supById.get(p.supplier_id) || '—',
    items: p.items.reduce((n, i) => n + i.qty, 0),
    subtotal: toRupees(p.subtotal),
    tax: toRupees(p.tax),
    total: toRupees(p.total),
    status: p.payment_status || 'paid',
  }))
  const header = ['purchase_no', 'date', 'supplier', 'items', 'subtotal', 'tax', 'total', 'status']
  const aoa = [header, ...rows.map((r) => header.map((h) => r[h]))]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, sheetFromAoA(aoa, [18, 14, 28, 8, 12, 10, 12, 10]), 'Purchases')
  download(wb, filename || `purchases-${stamp()}.xlsx`)
}

export function exportCustomers(customers, sales, { filename } = {}) {
  const totals = new Map()
  ;(sales || []).forEach((s) => {
    if (!s.customer_id) return
    const row = totals.get(s.customer_id) || { spend: 0, bills: 0 }
    row.spend += s.total
    row.bills += 1
    totals.set(s.customer_id, row)
  })
  const rows = (customers || []).map((c) => ({
    code: c.code,
    name: c.name,
    phone: c.phone,
    gstin: c.gstin || '',
    email: c.email || '',
    address: c.address || '',
    bills: totals.get(c.id)?.bills || 0,
    total_purchases: toRupees(totals.get(c.id)?.spend || 0),
  }))
  const header = ['code', 'name', 'phone', 'gstin', 'email', 'address', 'bills', 'total_purchases']
  const aoa = [header, ...rows.map((r) => header.map((h) => r[h]))]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, sheetFromAoA(aoa, [12, 26, 16, 20, 26, 40, 8, 16]), 'Customers')
  download(wb, filename || `customers-${stamp()}.xlsx`)
}

export function exportLowStock(products, settings, { filename } = {}) {
  const rows = (products || [])
    .filter((p) => p.stock <= (p.min_stock ?? settings?.lowStockThreshold ?? 5))
    .sort((a, b) => a.stock - b.stock)
    .map((p) => ({
      product_id: p.product_id,
      product_name: p.name,
      category: p.category,
      barcode: p.barcode,
      stock: p.stock,
      minimum_stock: p.min_stock,
      reorder_qty: Math.max(0, (p.min_stock || settings?.lowStockThreshold || 5) * 2 - p.stock),
      purchase_price: toRupees(p.purchase_price),
      supplier_hint: p.brand,
    }))
  const header = ['product_id', 'product_name', 'category', 'barcode', 'stock', 'minimum_stock', 'reorder_qty', 'purchase_price', 'supplier_hint']
  const aoa = [header, ...rows.map((r) => header.map((h) => r[h]))]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, sheetFromAoA(aoa, [12, 32, 18, 16, 8, 12, 12, 14, 16]), 'Low stock')
  download(wb, filename || `low-stock-${stamp()}.xlsx`)
}

export function exportDailySales(sales, { filename } = {}) {
  const map = new Map()
  ;(sales || []).forEach((s) => {
    const key = formatDate(s.date)
    const row = map.get(key) || { date: key, bills: 0, units: 0, subtotal: 0, discount: 0, tax: 0, total: 0 }
    row.bills += 1
    row.units += s.items.reduce((n, i) => n + i.qty, 0)
    row.subtotal += s.subtotal
    row.discount += (s.bill_discount || 0) + (s.item_discount || 0)
    row.tax += s.tax
    row.total += s.total
    map.set(key, row)
  })
  const rows = [...map.values()]
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .map((r) => ({
      date: r.date,
      bills: r.bills,
      units: r.units,
      subtotal: toRupees(r.subtotal),
      discount: toRupees(r.discount),
      tax: toRupees(r.tax),
      total: toRupees(r.total),
    }))
  const header = ['date', 'bills', 'units', 'subtotal', 'discount', 'tax', 'total']
  const aoa = [header, ...rows.map((r) => header.map((h) => r[h]))]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, sheetFromAoA(aoa, [18, 8, 8, 14, 12, 12, 14]), 'Daily sales')
  download(wb, filename || `daily-sales-${stamp()}.xlsx`)
}

/** Generic multi-sheet export used by the Reports page. */
export function exportReportSheets(sheets, filename) {
  const wb = XLSX.utils.book_new()
  sheets.forEach(({ name, header, rows }) => {
    const aoa = [header, ...rows.map((r) => header.map((h) => r[h]))]
    XLSX.utils.book_append_sheet(wb, sheetFromAoA(aoa), name.slice(0, 31))
  })
  download(wb, filename || `report-${stamp()}.xlsx`)
}

/** Blank import template with instructions — also bundled in /sample-data. */
export function buildTemplateWorkbook() {
  const header = IMPORT_COLUMNS.slice()
  const sample = [
    {
      product_id: 'CUP-101',
      barcode: '8901234500017',
      product_name: 'Tea Cup (Roll of 80)',
      category: 'Cup Items',
      brand: 'Aaliya',
      unit: 'Roll',
      purchase_price: 23,
      selling_price: 27,
      mrp: 30,
      gst_percentage: 18,
      stock_quantity: 100,
      minimum_stock: 10,
      expiry_date: '',
    },
    {
      product_id: 'GRO-201',
      barcode: '8901234500024',
      product_name: 'Toor Dal 1kg',
      category: 'Grocery',
      brand: 'Aaliya',
      unit: 'Packet',
      purchase_price: 135,
      selling_price: 160,
      mrp: 170,
      gst_percentage: 0,
      stock_quantity: 40,
      minimum_stock: 8,
      expiry_date: '2027-03-31',
    },
    {
      product_id: 'BEV-301',
      barcode: '8901234500031',
      product_name: 'Amul Taaza Milk 1L',
      category: 'Beverages',
      brand: 'Amul',
      unit: 'Packet',
      purchase_price: 62,
      selling_price: 68,
      mrp: 70,
      gst_percentage: 0,
      stock_quantity: 60,
      minimum_stock: 12,
      expiry_date: '2026-12-25',
    },
  ]
  const readme = [
    ['Aaliya Traders — product import template'],
    [''],
    ['How to use'],
    ['1. Keep the column names in the "Products" sheet exactly as they are.'],
    ['2. Delete the sample rows and paste your own catalogue (up to 10,000 rows).'],
    ['3. Save as .xlsx, then open Excel Import / Export → Upload file.'],
    ['4. Review the preview. Rows matching an existing product ID or barcode are'],
    ['   treated as updates and are skipped unless you explicitly allow updates.'],
    [''],
    ['Required columns'],
    ['product_id, barcode, product_name, selling_price, stock_quantity'],
    [''],
    ['Special rules'],
    ['• Prices are in rupees (not paise).'],
    ['• gst_percentage accepts 0, 5, 12, 18 or 28.'],
    ['• expiry_date accepts YYYY-MM-DD, DD-MM-YYYY or an Excel date cell.'],
    ['• unit is free text: Piece, Packet, Roll, Bundle, Box, Bottle, Kilo, Litre…'],
  ]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, sheetFromAoA([header, ...sample.map((r) => header.map((h) => r[h]))], [12, 16, 30, 18, 14, 10, 14, 14, 12, 10, 14, 13, 13]), 'Products')
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(readme), 'Read me')
  return wb
}

export function exportTemplate() {
  download(buildTemplateWorkbook(), 'products-template.xlsx')
}

export { COLUMN_LABELS }
