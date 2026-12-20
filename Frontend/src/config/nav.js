import {
  BarChart3,
  Coins,
  FileSpreadsheet,
  HandCoins,
  Landmark,
  LayoutDashboard,
  Package,
  ReceiptText,
  ScanBarcode,
  Settings,
  ShoppingCart,
  Smartphone,
  Tags,
  Truck,
  Users,
  Warehouse,
} from 'lucide-react'
import { DOC_TYPES } from './docTypes.js'

/**
 * Shell navigation. A group item may carry `children` (rendered as an
 * expandable submenu) and a `quickAdd` route used by the small + button.
 */
export const NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      { to: '/billing', label: 'Billing / POS', icon: ScanBarcode, badge: 'F2' },
      { to: '/sale/mobile-pos', label: 'Mobile POS', icon: Smartphone },
      {
        to: '/parties',
        label: 'Parties',
        icon: Users,
        children: [
          { to: '/parties', label: 'Home & balances', end: true },
          { to: '/parties/customers', label: 'Customers' },
          { to: '/parties/suppliers', label: 'Suppliers' },
        ],
      },
      { to: '/items', label: 'Items', icon: Package },
      { to: '/dashboard', label: 'Business Dashboard', icon: LayoutDashboard },
      { to: '/reports', label: 'Reports', icon: BarChart3 },
      { to: '/profit-loss', label: 'Profit & Loss', icon: BarChart3 },
    ],
  },
  {
    label: 'Sales',
    items: [
      {
        to: '/sale',
        label: 'Sale',
        icon: ShoppingCart,
        quickAdd: '/billing',
        children: [
          { to: '/sale/invoice', label: 'Sale Invoice', quickAdd: '/billing' },
          { to: '/sale/payment-in', label: 'Payment-In', quickAdd: '/sale/payment-in' },
          { to: '/sale/return', label: 'Sale Return / Credit Note', quickAdd: '/sale/return' },
          { to: '/sale/estimate', label: 'Estimate / Quotation', quickAdd: '/sale/estimate' },
          { to: '/sale/proforma', label: 'Proforma Invoice', quickAdd: '/sale/proforma' },
          { to: '/sale/order', label: 'Sale Order', quickAdd: '/sale/order' },
          { to: '/sale/challan', label: 'Delivery Order', quickAdd: '/sale/challan' },
        ],
      },
    ],
  },
  {
    label: 'Purchases',
    items: [
      {
        to: '/purchase',
        label: 'Purchase',
        icon: Truck,
        quickAdd: '/purchase/bills',
        children: [
          { to: '/purchase/bills', label: 'Purchase Bills', quickAdd: '/purchase/bills' },
          { to: '/purchase/payment-out', label: 'Payment-Out', quickAdd: '/purchase/payment-out' },
          { to: '/purchase/return', label: 'Purchase Return / Debit Note', quickAdd: '/purchase/return' },
          { to: '/purchase/order', label: 'Purchase Order', quickAdd: '/purchase/order' },
        ],
      },
    ],
  },
  {
    label: 'Money',
    items: [
      { to: '/expenses', label: 'Expense', icon: ReceiptText, quickAdd: '/expenses/new' },
      { to: '/incomes', label: 'Other Income', icon: Coins, quickAdd: '/incomes/new' },
      { to: '/debts', label: 'Debts & Installments', icon: HandCoins },
      { to: '/cash-bank', label: 'Cash & Bank', icon: Landmark },
    ],
  },
  {
    label: 'Setup',
    items: [
      { to: '/categories', label: 'Categories', icon: Tags },
      { to: '/inventory', label: 'Inventory', icon: Warehouse },
      { to: '/excel', label: 'Excel Import / Export', icon: FileSpreadsheet },
      { to: '/users', label: 'Users & Counters', icon: Users },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
]

function flatten(items) {
  return items.flatMap((item) => [
    { to: item.to, label: item.label },
    ...(item.children ? flatten(item.children) : []),
  ])
}

export const PAGE_TITLES = NAV_GROUPS.flatMap((group) => flatten(group.items)).reduce((acc, item) => {
  if (item.to && !acc[item.to]) acc[item.to] = item.label
  return acc
}, {})

/** Legacy URLs kept alive in App.jsx still need the right top-bar title. */
const LEGACY_TITLES = {
  '/products': 'Items',
  '/purchases': 'Purchase Bills',
  '/suppliers': 'Suppliers',
  '/customers': 'Customers',
  '/sales': 'Sales history',
  '/returns': 'Sales returns',
}

export function pageTitle(pathname) {
  // The invoice register is titled "Sales history" on screen.
  if (pathname === '/sale/invoice') return 'Sales history'
  if (PAGE_TITLES[pathname]) return PAGE_TITLES[pathname]
  if (LEGACY_TITLES[pathname]) return LEGACY_TITLES[pathname]
  if (pathname === '/expenses/new') return 'New Expense'
  if (/^\/expenses\/[^/]+\/edit$/.test(pathname)) return 'Edit Expense'
  if (pathname === '/incomes/new') return 'New Other Income'
  if (pathname.startsWith('/documents/')) {
    return DOC_TYPES[pathname.split('/')[2]]?.label || 'Documents'
  }
  if (pathname.startsWith('/products/')) return 'Product detail'
  if (pathname === '/' || pathname.startsWith('/billing')) return 'Billing / POS'
  return 'Page not found'
}

/** Every concrete destination, handy for command palettes and tests. */
export const NAV_LINKS = NAV_GROUPS.flatMap((group) => flatten(group.items))
