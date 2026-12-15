import {
  Clock3,
  HandCoins,
  ReceiptText,
  RotateCcw,
  ScanBarcode,
  Smartphone,
  Users,
} from 'lucide-react'

/**
 * Biller-only navigation. Excludes all admin/owner financials, purchases,
 * suppliers, expenses, profit & loss, Excel import/export, and store settings.
 */
export const NAV_GROUPS = [
  {
    label: 'Counter',
    items: [
      { to: '/billing', label: 'Billing / POS', icon: ScanBarcode, badge: 'F2' },
      { to: '/mobile-pos', label: 'Touch POS', icon: Smartphone },
    ],
  },
  {
    label: 'Transactions',
    items: [
      { to: '/bills', label: "Today's Bills", icon: ReceiptText },
      { to: '/returns', label: 'Sales Returns', icon: RotateCcw },
      { to: '/collections', label: 'Credit Collections', icon: HandCoins },
    ],
  },
  {
    label: 'Customers & Shift',
    items: [
      { to: '/customers', label: 'Customers', icon: Users },
      { to: '/shift', label: 'Counter Shift', icon: Clock3 },
    ],
  },
]

const TITLES = {
  '/billing': 'Billing / POS',
  '/mobile-pos': 'Touch POS',
  '/bills': "Today's Bills",
  '/returns': 'Sales Returns',
  '/collections': 'Credit Collections',
  '/customers': 'Customers',
  '/shift': 'Counter Shift',
}

export function pageTitle(pathname) {
  if (TITLES[pathname]) return TITLES[pathname]
  if (pathname === '/' || pathname.startsWith('/billing')) return 'Billing / POS'
  return 'Page not found'
}
