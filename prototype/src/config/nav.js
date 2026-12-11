import {
  BarChart3,
  FileSpreadsheet,
  LayoutDashboard,
  Package,
  ReceiptText,
  ScanBarcode,
  Settings,
  ShoppingBag,
  Tags,
  Truck,
  Undo2,
  Users,
  Warehouse,
} from 'lucide-react'

export const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { to: '/billing', label: 'Billing / POS', icon: ScanBarcode, badge: 'F2' },
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    ],
  },
  {
    label: 'Catalogue',
    items: [
      { to: '/products', label: 'Products', icon: Package },
      { to: '/categories', label: 'Categories', icon: Tags },
      { to: '/inventory', label: 'Inventory', icon: Warehouse },
    ],
  },
  {
    label: 'Supply',
    items: [
      { to: '/purchases', label: 'Purchases', icon: ShoppingBag },
      { to: '/suppliers', label: 'Suppliers', icon: Truck },
    ],
  },
  {
    label: 'Customers & sales',
    items: [
      { to: '/customers', label: 'Customers', icon: Users },
      { to: '/sales', label: 'Sales History', icon: ReceiptText },
      { to: '/returns', label: 'Sales Returns', icon: Undo2 },
    ],
  },
  {
    label: 'Insights',
    items: [{ to: '/reports', label: 'Reports', icon: BarChart3 }],
  },
  {
    label: 'Data & setup',
    items: [
      { to: '/excel', label: 'Excel Import / Export', icon: FileSpreadsheet },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
]

export const PAGE_TITLES = NAV_GROUPS.flatMap((g) => g.items).reduce((acc, item) => {
  acc[item.to] = item.label
  return acc
}, {})

export function pageTitle(pathname) {
  if (PAGE_TITLES[pathname]) return PAGE_TITLES[pathname]
  if (pathname.startsWith('/products/')) return 'Product detail'
  if (pathname === '/' || pathname.startsWith('/billing')) return 'Billing / POS'
  return 'Dashboard'
}
