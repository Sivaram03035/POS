/**
 * Validation + normalisation for manual product forms and Excel imports.
 * Kept free of React so it can be unit-tested in Node.
 */
import { toPaise } from './currency.js'
import { dateKey } from './date.js'

export const GST_VALUES = [0, 5, 12, 18, 28]
export const UNITS = ['Piece', 'Packet', 'Box', 'Bundle', 'Roll', 'Bottle', 'Kg', 'Litre', 'Dozen', 'Set']

export const IMPORT_COLUMNS = [
  'product_id',
  'barcode',
  'product_name',
  'category',
  'brand',
  'unit',
  'purchase_price',
  'selling_price',
  'mrp',
  'gst_percentage',
  'stock_quantity',
  'minimum_stock',
  'expiry_date',
]

export const COLUMN_LABELS = {
  product_id: 'Product ID',
  barcode: 'Barcode',
  product_name: 'Product name',
  category: 'Category',
  brand: 'Brand',
  unit: 'Unit',
  purchase_price: 'Purchase price',
  selling_price: 'Selling price',
  mrp: 'MRP',
  gst_percentage: 'GST %',
  stock_quantity: 'Stock qty',
  minimum_stock: 'Min stock',
  expiry_date: 'Expiry date',
}

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/
const PHONE_RE = /^[+]?[\d][\d\s-]{7,15}$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isGSTIN(v) {
  return !v || GSTIN_RE.test(String(v).trim().toUpperCase())
}

export function isPhone(v) {
  return !v || PHONE_RE.test(String(v).trim())
}

export function isEmail(v) {
  return !v || EMAIL_RE.test(String(v).trim())
}

export function normalizeHeader(h) {
  return String(h ?? '')
    .trim()
    .toLowerCase()
    .replace(/[%]/g, 'percentage')
    .replace(/[\s\-/.]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
}

/** Tolerant header aliases so real-world files don't have to match exactly. */
const HEADER_ALIASES = {
  productid: 'product_id',
  id: 'product_id',
  sku: 'product_id',
  item_code: 'product_id',
  product_code: 'product_id',
  productname: 'product_name',
  name: 'product_name',
  item_name: 'product_name',
  item: 'product_name',
  barcode_no: 'barcode',
  barcode_number: 'barcode',
  ean: 'barcode',
  category_name: 'category',
  brand_name: 'brand',
  uom: 'unit',
  purchaseprice: 'purchase_price',
  cost: 'purchase_price',
  cost_price: 'purchase_price',
  buying_price: 'purchase_price',
  sellingprice: 'selling_price',
  price: 'selling_price',
  sale_price: 'selling_price',
  retail_price: 'selling_price',
  maximum_retail_price: 'mrp',
  gst: 'gst_percentage',
  gst_rate: 'gst_percentage',
  tax: 'gst_percentage',
  tax_percentage: 'gst_percentage',
  stock: 'stock_quantity',
  quantity: 'stock_quantity',
  qty: 'stock_quantity',
  opening_stock: 'stock_quantity',
  available_qty: 'stock_quantity',
  available_quantity: 'stock_quantity',
  min_stock: 'minimum_stock',
  minimum_stock_level: 'minimum_stock',
  low_stock: 'minimum_stock',
  reorder_level: 'minimum_stock',
  expiry: 'expiry_date',
  expiry_dt: 'expiry_date',
  exp_date: 'expiry_date',
}

export function canonicalHeader(h) {
  const n = normalizeHeader(h)
  if (IMPORT_COLUMNS.includes(n)) return n
  const compact = n.replace(/_/g, '')
  if (HEADER_ALIASES[n]) return HEADER_ALIASES[n]
  if (HEADER_ALIASES[compact]) return HEADER_ALIASES[compact]
  return n
}

/** Convert an Excel serial date / Date / string to yyyy-mm-dd, or ''. */
export function normalizeDate(value) {
  if (value === null || value === undefined || value === '') return ''
  if (value instanceof Date && !Number.isNaN(value.getTime())) return dateKey(value)
  if (typeof value === 'number' && value > 0) {
    // Excel epoch is 1899-12-30 (accounting for the 1900 leap-year bug)
    const ms = Math.round((value - 25569) * 86400 * 1000)
    const d = new Date(ms)
    return Number.isNaN(d.getTime()) ? '' : dateKey(d)
  }
  const s = String(value).trim()
  if (!s) return ''
  const dmy = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/)
  if (dmy) {
    const day = Number(dmy[1])
    const month = Number(dmy[2])
    const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3]
    const d = new Date(Number(year), month - 1, day)
    // Reject impossible dates instead of letting Date roll 31/02 into March.
    if (month >= 1 && month <= 12 && d.getFullYear() === Number(year) && d.getMonth() === month - 1 && d.getDate() === day) {
      return dateKey(d)
    }
    return ''
  }
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? '' : dateKey(d)
}

export function parseNumber(value) {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  const cleaned = String(value).replace(/[₹,\s]/g, '').replace(/[^\d.\-]/g, '')
  if (!cleaned || cleaned === '-' || cleaned === '.') return null
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : null
}

export function cleanBarcode(value) {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number') {
    // avoid scientific notation for long numeric barcodes read from Excel
    return Number.isInteger(value) ? value.toFixed(0) : String(value)
  }
  return String(value).trim().replace(/\s+/g, '')
}

/**
 * Validate + normalise a single uploaded row.
 * @param {object} raw row as read by SheetJS, keyed by canonical header
 * @param {number} rowNumber 1-based row in the sheet (incl. header)
 * @returns {{data:object, errors:object, warnings:string[], action:string}}
 */
export function normalizeImportRow(raw, rowNumber) {
  const errors = {}
  const warnings = []
  const d = {}

  d.product_id = String(raw.product_id ?? '').trim()
  d.barcode = cleanBarcode(raw.barcode)
  d.name = String(raw.product_name ?? '').trim()
  d.category = String(raw.category ?? '').trim() || 'Uncategorised'
  d.brand = String(raw.brand ?? '').trim() || 'Unbranded'
  d.unit = String(raw.unit ?? '').trim() || 'Piece'

  const purchase = parseNumber(raw.purchase_price)
  const selling = parseNumber(raw.selling_price)
  const mrp = parseNumber(raw.mrp)
  const gst = parseNumber(raw.gst_percentage)
  const stock = parseNumber(raw.stock_quantity)
  const minStock = parseNumber(raw.minimum_stock)

  if (!d.product_id) errors.product_id = 'Product ID is required'
  if (!d.name) errors.product_name = 'Product name is required'
  if (!d.barcode) errors.barcode = 'Barcode is required'

  if (selling === null) errors.selling_price = 'Selling price is required'
  else if (selling < 0) errors.selling_price = 'Selling price cannot be negative'
  if (purchase !== null && purchase < 0) errors.purchase_price = 'Purchase price cannot be negative'
  if (mrp !== null && mrp < 0) errors.mrp = 'MRP cannot be negative'
  if (stock === null) errors.stock_quantity = 'Stock quantity is required'
  else if (stock < 0) errors.stock_quantity = 'Stock quantity cannot be negative'
  if (minStock !== null && minStock < 0) errors.minimum_stock = 'Minimum stock cannot be negative'
  if (gst !== null && (gst < 0 || gst > 100)) errors.gst_percentage = 'GST must be between 0 and 100'
  if (gst !== null && !GST_VALUES.includes(Math.round(gst))) {
    warnings.push(`Unusual GST rate ${gst}% — allowed, but not a standard slab`)
  }
  if (purchase !== null && selling !== null && purchase > selling) {
    warnings.push('Purchase price is higher than selling price')
  }
  if (mrp !== null && selling !== null && mrp > 0 && mrp < selling) {
    warnings.push('MRP is lower than selling price')
  }

  d.selling_price = selling === null ? 0 : toPaise(selling)
  d.purchase_price = purchase === null ? 0 : toPaise(purchase)
  d.mrp = mrp === null ? d.selling_price : toPaise(mrp)
  d.gst_percentage = gst === null ? 0 : Math.min(100, Math.max(0, gst))
  d.stock = stock === null ? 0 : stock
  d.min_stock = minStock === null ? 5 : minStock
  d.expiry_date = normalizeDate(raw.expiry_date)

  return {
    key: `row-${rowNumber}-${d.product_id || d.barcode || rowNumber}`,
    rowNumber,
    raw,
    data: d,
    errors,
    warnings,
    action: Object.keys(errors).length ? 'invalid' : 'new',
    matchedProduct: null,
    selected: Object.keys(errors).length === 0,
  }
}

/**
 * Validate a full workbook against the current catalogue.
 * Detects in-file duplicate IDs / barcodes and matches existing products.
 */
export function validateImportRows(rawRows, existingProducts = []) {
  const byId = new Map()
  const byBarcode = new Map()
  existingProducts.forEach((p) => {
    if (p.product_id) byId.set(String(p.product_id).trim().toLowerCase(), p)
    if (p.barcode) byBarcode.set(String(p.barcode).trim().toLowerCase(), p)
  })

  const seenIds = new Map()
  const seenBarcodes = new Map()
  const rows = []

  rawRows.forEach((raw, idx) => {
    const row = normalizeImportRow(raw, idx + 2)
    if (row.data.product_id) {
      const k = row.data.product_id.toLowerCase()
      if (seenIds.has(k)) {
        row.errors.product_id = `Duplicate product ID in file (row ${seenIds.get(k)})`
        row.action = 'invalid'
        row.selected = false
      } else seenIds.set(k, row.rowNumber)
    }
    if (row.data.barcode) {
      const k = row.data.barcode.toLowerCase()
      if (seenBarcodes.has(k)) {
        row.errors.barcode = `Duplicate barcode in file (row ${seenBarcodes.get(k)})`
        row.action = 'invalid'
        row.selected = false
      } else seenBarcodes.set(k, row.rowNumber)
    }

    if (row.action !== 'invalid') {
      const match = byId.get(row.data.product_id.toLowerCase()) || byBarcode.get(row.data.barcode.toLowerCase())
      if (match) {
        row.action = 'update'
        row.matchedProduct = {
          id: match.id,
          product_id: match.product_id,
          name: match.name,
          barcode: match.barcode,
          stock: match.stock,
        }
        row.selected = false // never overwrite silently
      }
    }
    rows.push(row)
  })

  const summary = {
    total: rows.length,
    newRows: rows.filter((r) => r.action === 'new').length,
    updateRows: rows.filter((r) => r.action === 'update').length,
    invalidRows: rows.filter((r) => r.action === 'invalid').length,
    ready: rows.filter((r) => r.action !== 'invalid').length,
  }
  return { rows, summary }
}

/** Manual product form validation. Values are the form's rupee strings. */
export function validateProductForm(form, products = [], editingId = null) {
  const errors = {}
  const name = String(form.name || '').trim()
  const productId = String(form.product_id || '').trim()
  const barcode = cleanBarcode(form.barcode)
  const selling = parseNumber(form.selling_price)
  const purchase = parseNumber(form.purchase_price)
  const mrp = parseNumber(form.mrp)
  const gst = parseNumber(form.gst_percentage)
  const stock = parseNumber(form.stock)
  const minStock = parseNumber(form.min_stock)

  if (!name) errors.name = 'Product name is required'
  if (!productId) errors.product_id = 'Product ID / SKU is required'
  if (selling === null || selling < 0) errors.selling_price = 'Enter a valid selling price'
  if (purchase === null || purchase < 0) errors.purchase_price = 'Enter a valid purchase price'
  // MRP is optional in the form; ProductFormModal falls back to the selling price.
  if (mrp !== null && mrp < 0) errors.mrp = 'MRP cannot be negative'
  if (gst === null || gst < 0 || gst > 100) errors.gst_percentage = 'GST must be 0–100'
  if (stock === null || stock < 0) errors.stock = 'Stock cannot be negative'
  if (minStock === null || minStock < 0) errors.min_stock = 'Minimum stock cannot be negative'
  if (form.expiry_date && !normalizeDate(form.expiry_date)) errors.expiry_date = 'Invalid date'

  const other = products.filter((p) => p.id !== editingId)
  if (productId && other.some((p) => String(p.product_id).toLowerCase() === productId.toLowerCase())) {
    errors.product_id = 'This product ID already exists'
  }
  if (barcode && other.some((p) => String(p.barcode).toLowerCase() === barcode.toLowerCase())) {
    errors.barcode = 'This barcode is already assigned to another product'
  }
  return errors
}

export function validateCustomerForm(form) {
  const errors = {}
  if (!String(form.name || '').trim()) errors.name = 'Customer name is required'
  if (!String(form.phone || '').trim()) errors.phone = 'Phone number is required'
  else if (!isPhone(form.phone)) errors.phone = 'Enter a valid phone number'
  if (!String(form.area || '').trim()) errors.area = 'Customer area is required'
  if (!isGSTIN(form.gstin)) errors.gstin = 'GSTIN format looks invalid (e.g. 33ABCDE1234F1Z5)'
  if (!isEmail(form.email)) errors.email = 'Enter a valid email'
  return errors
}

export function validateSupplierForm(form) {
  const errors = {}
  if (!String(form.name || '').trim()) errors.name = 'Supplier name is required'
  if (!String(form.phone || '').trim()) errors.phone = 'Phone number is required'
  else if (!isPhone(form.phone)) errors.phone = 'Enter a valid phone number'
  if (!isGSTIN(form.gstin)) errors.gstin = 'GSTIN format looks invalid'
  if (!isEmail(form.email)) errors.email = 'Enter a valid email'
  return errors
}

export function validateSettings(form) {
  const errors = {}
  if (!String(form.storeName || '').trim()) errors.storeName = 'Store name is required'
  if (!isGSTIN(form.gstin)) errors.gstin = 'GSTIN format looks invalid'
  if (!isPhone(form.phone)) errors.phone = 'Enter a valid phone number'
  const n = parseNumber(form.nextInvoiceNumber)
  if (n === null || n < 1) errors.nextInvoiceNumber = 'Starting invoice number must be 1 or more'
  if (!['80', '58'].includes(String(form.receiptWidth))) errors.receiptWidth = 'Choose a receipt width'
  return errors
}
