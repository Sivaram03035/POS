/**
 * Seed data for the business layer: company profiles, expense categories,
 * payment types, expense vouchers, other income and non-posting trade documents.
 *
 * Kept separate from the catalogue/billing seed so the shop dataset stays easy
 * to read. Everything is deterministic and stored in paise.
 */
import { computeBillTotals } from '../utils/gst.js'
import { toPaise } from '../utils/currency.js'
import { addDays, nowISO, clampToPast } from '../utils/date.js'
import { computeExpenseTotals, buildVoucherNo } from '../services/expenseService.js'
import { DOC_TYPES } from '../config/docTypes.js'

export const PRIMARY_COMPANY_ID = 'co-001'

export const DEFAULT_PAYMENT_TYPES = [
  { id: 'pt-cash', name: 'Cash', account: 'cash', created_at: nowISO() },
  { id: 'pt-upi', name: 'UPI', account: 'bank', created_at: nowISO() },
  { id: 'pt-card', name: 'Card', account: 'bank', created_at: nowISO() },
  { id: 'pt-bank', name: 'Bank Transfer', account: 'bank', created_at: nowISO() },
  { id: 'pt-cheque', name: 'Cheque', account: 'bank', created_at: nowISO() },
]

export const DEFAULT_EXPENSE_CATEGORIES = [
  { id: 'ec-electric', name: 'Electric Current', color: 'gold', created_at: nowISO() },
  { id: 'ec-manufacturing', name: 'Manufacturing Expense', color: 'blue', created_at: nowISO() },
  { id: 'ec-petrol', name: 'Petrol', color: 'rose', created_at: nowISO() },
  { id: 'ec-rent', name: 'Rent', color: 'brand', created_at: nowISO() },
  { id: 'ec-salary', name: 'Salary', color: 'slate', created_at: nowISO() },
  { id: 'ec-tea', name: 'Tea', color: 'gold', created_at: nowISO() },
  { id: 'ec-transport', name: 'Transport', color: 'blue', created_at: nowISO() },
  { id: 'ec-office', name: 'Office Supplies', color: 'slate', custom: true, created_at: nowISO() },
  { id: 'ec-internet', name: 'Internet & Phone', color: 'brand', custom: true, created_at: nowISO() },
]

export const INCOME_CATEGORIES = [
  'Commission',
  'Interest',
  'Rent Received',
  'Scrap Sale',
  'Other Income',
]

export function defaultCompanies(settings = {}) {
  return [
    {
      id: PRIMARY_COMPANY_ID,
      name: settings.storeName || 'Aaliya Traders',
      tagline: settings.tagline || 'Department Store · Wholesale & Retail',
      email: 'accounts@aaliyatraders.in',
      phone: settings.phone || '044-2528 4410',
      gstin: settings.gstin || '33AAECA3456F1Z7',
      address: settings.address || '2, Elephant Gate Street, Sowcarpet, Chennai 600079',
      opening_cash: toPaise(25000),
      opening_bank: toPaise(150000),
      primary: true,
      created_at: settings.created_at || nowISO(),
    },
    {
      id: 'co-002',
      name: 'Aaliya Fresh Mart',
      tagline: 'Grocery & Daily Needs',
      email: 'hello@aaliyafresh.in',
      phone: '044-2841 9922',
      gstin: '33AAGCA1234B1Z5',
      address: '18, NSC Bose Road, Broadway, Chennai 600001',
      opening_cash: toPaise(12000),
      opening_bank: toPaise(80000),
      primary: false,
      created_at: addDays(new Date(), -180).toISOString(),
    },
  ]
}

const EXPENSE_SPECS = [
  { daysAgo: 118, hour: 11, minute: 20, category: 'ec-rent', items: [['Shop rent — ground floor', 1, 18000]], note: 'Monthly rent paid to landlord' },
  { daysAgo: 110, hour: 16, minute: 5, category: 'ec-electric', items: [['TNEB current charges', 1, 4250]] },
  { daysAgo: 105, hour: 10, minute: 40, category: 'ec-salary', items: [['Counter staff salary', 2, 12000]], note: 'Two counter assistants' },
  { daysAgo: 96, hour: 9, minute: 15, category: 'ec-transport', items: [['Goods transport from godown', 1, 1250]] },
  { daysAgo: 88, hour: 18, minute: 30, category: 'ec-petrol', items: [['Petrol — delivery bike', 5, 170]], payment: 'pt-upi' },
  { daysAgo: 80, hour: 17, minute: 0, category: 'ec-tea', items: [['Tea & snacks', 12, 30]] },
  { daysAgo: 72, hour: 12, minute: 10, category: 'ec-manufacturing', items: [['Packing tape', 10, 65], ['Carton boxes', 25, 104]], payment: 'pt-bank' },
  { daysAgo: 64, hour: 14, minute: 55, category: 'ec-internet', items: [['Broadband monthly plan', 1, 1200]], payment: 'pt-upi' },
  { daysAgo: 55, hour: 11, minute: 5, category: 'ec-rent', items: [['Shop rent — ground floor', 1, 18000]] },
  { daysAgo: 47, hour: 15, minute: 25, category: 'ec-electric', items: [['TNEB current charges', 1, 3880]] },
  { daysAgo: 40, hour: 10, minute: 20, category: 'ec-salary', items: [['Counter staff salary', 2, 12000]] },
  { daysAgo: 33, hour: 13, minute: 45, category: 'ec-office', items: [['Bill books', 5, 90], ['Printer paper', 2, 500]], payment: 'pt-card' },
  { daysAgo: 25, hour: 18, minute: 15, category: 'ec-petrol', items: [['Petrol — delivery bike', 6, 170]], payment: 'pt-upi' },
  { daysAgo: 18, hour: 9, minute: 35, category: 'ec-transport', items: [['Tempo hire for stock', 1, 2100]] },
  { daysAgo: 12, hour: 17, minute: 40, category: 'ec-tea', items: [['Tea & snacks', 10, 28]] },
  { daysAgo: 8, hour: 12, minute: 0, category: 'ec-manufacturing', items: [['Packing tape', 20, 65], ['Carton boxes', 20, 100]], payment: 'pt-bank' },
  { daysAgo: 4, hour: 15, minute: 10, category: 'ec-electric', items: [['TNEB current charges', 1, 4120]], companyId: 'co-002', payment: 'pt-upi' },
  { daysAgo: 2, hour: 10, minute: 30, category: 'ec-salary', items: [['Store assistant salary', 1, 16000]], companyId: 'co-002', payment: 'pt-bank' },
  { daysAgo: 1, hour: 18, minute: 5, category: 'ec-petrol', items: [['Petrol — scooter', 4, 160]], companyId: 'co-002' },
]

function seedExpense(spec, seq) {
  const category = DEFAULT_EXPENSE_CATEGORIES.find((c) => c.id === spec.category)
  const when = addDays(new Date(), -spec.daysAgo)
  when.setHours(spec.hour ?? 12, spec.minute ?? 0, 0, 0)
  const date = clampToPast(when, seq + 1)
  const items = spec.items.map(([name, qty, rupees]) => ({
    name,
    qty,
    rate: toPaise(rupees),
  }))
  const totals = computeExpenseTotals({
    items,
    gstEnabled: spec.gstEnabled || false,
    gstRate: spec.gstRate || 0,
    discount: 0,
    charges: 0,
    roundOff: spec.roundOff ?? seq % 4 === 0,
  })
  const paymentType =
    DEFAULT_PAYMENT_TYPES.find((p) => p.id === (spec.payment || 'pt-cash')) || DEFAULT_PAYMENT_TYPES[0]
  const companyId = spec.companyId || PRIMARY_COMPANY_ID
  return {
    id: `exp-${String(seq).padStart(4, '0')}`,
    company_id: companyId,
    voucher_no: buildVoucherNo('EXP', seq, date),
    date: date.toISOString(),
    category_id: category.id,
    category_name: category.name,
    items: totals.lines.map((line) => ({ ...line })),
    sub_total: totals.subTotal,
    tax_amount: totals.taxAmount,
    discount: totals.discount,
    charges: totals.charges,
    round_off: totals.roundOff,
    total: totals.total,
    gst_enabled: totals.gstEnabled,
    gst_rate: totals.gstRate,
    payment_type: paymentType.name,
    payments: [
      {
        type_id: paymentType.id,
        type_name: paymentType.name,
        account: paymentType.account,
        amount: totals.total,
      },
    ],
    notes: spec.note || '',
    created_at: date.toISOString(),
    updated_at: date.toISOString(),
  }
}

const INCOME_SPECS = [
  { daysAgo: 100, category: 'Commission', amount: 5000, payment: 'pt-bank', note: 'Agency commission received' },
  { daysAgo: 70, category: 'Scrap Sale', amount: 3200, payment: 'pt-cash', note: 'Cardboard and carton scrap' },
  { daysAgo: 45, category: 'Interest', amount: 1850, payment: 'pt-bank', note: 'Bank interest credited' },
  { daysAgo: 20, category: 'Rent Received', amount: 8000, payment: 'pt-upi', note: 'Rent from adjoining shutter' },
  { daysAgo: 6, category: 'Commission', amount: 4500, payment: 'pt-bank', companyId: 'co-002' },
  { daysAgo: 3, category: 'Scrap Sale', amount: 1800, payment: 'pt-cash', companyId: 'co-002' },
]

function seedIncome(spec, seq) {
  const paymentType =
    DEFAULT_PAYMENT_TYPES.find((p) => p.id === spec.payment) || DEFAULT_PAYMENT_TYPES[0]
  const when = addDays(new Date(), -spec.daysAgo)
  when.setHours(12, 30, 0, 0)
  const date = clampToPast(when, seq + 1)
  return {
    id: `inc-${String(seq).padStart(4, '0')}`,
    company_id: spec.companyId || PRIMARY_COMPANY_ID,
    voucher_no: buildVoucherNo('INC', seq, date),
    date: date.toISOString(),
    category: spec.category,
    amount: toPaise(spec.amount),
    payment_type: paymentType.name,
    payment_type_id: paymentType.id,
    account: paymentType.account,
    notes: spec.note || '',
    created_at: date.toISOString(),
  }
}

function seedDocument(typeKey, seq, party, products, daysAgo) {
  const config = DOC_TYPES[typeKey]
  const when = addDays(new Date(), -daysAgo)
  when.setHours(11, 15, 0, 0)
  const date = clampToPast(when, seq + 1)
  const saleSide = config.party === 'customer'
  const chosen = products.slice(seq, seq + 2)
  const lineInputs = chosen.map((product) => ({
    price: saleSide ? product.selling_price : product.purchase_price,
    qty: 2,
    gstRate: product.gst_percentage,
  }))
  const totals = computeBillTotals(lineInputs)
  return {
    id: `doc-${typeKey}-${seq}`,
    type: typeKey,
    company_id: PRIMARY_COMPANY_ID,
    doc_no: buildVoucherNo(config.prefix, seq, date),
    date: date.toISOString(),
    party_id: party.id,
    party_name: party.name,
    party_kind: config.party,
    items: chosen.map((product, index) => ({
      productId: product.id,
      name: product.name,
      qty: 2,
      price: saleSide ? product.selling_price : product.purchase_price,
      gst_rate: product.gst_percentage,
      taxable: totals.lines[index].finalTaxable,
      tax: totals.lines[index].finalTax,
      line_total: totals.lines[index].lineTotal,
    })),
    subtotal: totals.subtotal,
    tax: totals.tax,
    total: totals.total,
    notes: '',
    status: 'open',
    created_at: date.toISOString(),
  }
}

/** Build every new business slice for the demo dataset. */
export function buildBusinessSeed({ settings, customers, suppliers, products, sales, purchases }) {
  const companies = defaultCompanies(settings)
  const expenses = EXPENSE_SPECS.map((spec, index) => seedExpense(spec, index + 1)).sort(
    (a, b) => new Date(b.date) - new Date(a.date),
  )
  const incomes = INCOME_SPECS.map((spec, index) => seedIncome(spec, index + 1)).sort(
    (a, b) => new Date(b.date) - new Date(a.date),
  )

  const documents = []
  if (customers[0] && products.length > 4) {
    documents.push(seedDocument('estimate', 1, customers[0], products, 14))
    documents.push(seedDocument('sale-order', 1, customers[1] || customers[0], products, 9))
  }
  if (suppliers[0] && products.length > 8) {
    documents.push(seedDocument('purchase-order', 1, suppliers[0], products.slice(6), 6))
  }

  return {
    companies,
    activeCompanyId: companies[0].id,
    expenseCategories: DEFAULT_EXPENSE_CATEGORIES.map((category) => ({ ...category })),
    paymentTypes: DEFAULT_PAYMENT_TYPES.map((type) => ({ ...type })),
    expenses,
    incomes,
    documents,
    counters: { expense: EXPENSE_SPECS.length, income: INCOME_SPECS.length },
  }
}
