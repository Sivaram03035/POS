import { useEffect } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Compass, Home, Loader2 } from 'lucide-react'
import { ToastProvider } from './context/ToastContext.jsx'
import { useAppStore } from './store/useAppStore.js'
import AppLayout from './components/layout/AppLayout.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Billing from './pages/Billing.jsx'
import Products from './pages/Products.jsx'
import Categories from './pages/Categories.jsx'
import Inventory from './pages/Inventory.jsx'
import Purchases from './pages/Purchases.jsx'
import Suppliers from './pages/Suppliers.jsx'
import Customers from './pages/Customers.jsx'
import SalesHistory from './pages/SalesHistory.jsx'
import SalesReturns from './pages/SalesReturns.jsx'
import Reports from './pages/Reports.jsx'
import ExcelImportExport from './pages/ExcelImportExport.jsx'
import Settings from './pages/Settings.jsx'
import Button from './components/common/Button.jsx'

function BootScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas">
      <div className="flex flex-col items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-800 text-gold-400">
          <Loader2 className="h-5 w-5 animate-spin" />
        </span>
        <div className="text-center">
          <p className="text-[14px] font-semibold text-slate-800">Opening the store…</p>
          <p className="mt-0.5 text-[11.5px] text-slate-500">Loading products, bills and settings from this browser.</p>
        </div>
      </div>
    </div>
  )
}

function NotFound() {
  const location = useLocation()
  return (
    <div className="card mx-auto max-w-lg px-6 py-10 text-center">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
        <Compass className="h-5 w-5" />
      </span>
      <h1 className="mt-3 text-[18px] font-semibold text-slate-900">This page does not exist</h1>
      <p className="mt-1 text-[12.5px] text-slate-500">
        <span className="font-mono text-[11.5px] text-slate-600">{location.pathname}</span> is not part of the store.
      </p>
      <div className="mt-4 flex justify-center gap-2">
        <Button variant="secondary" size="sm" icon={Home} onClick={() => window.location.assign('#/dashboard')}>
          Go to dashboard
        </Button>
        <Button variant="primary" size="sm" onClick={() => window.location.assign('#/billing')}>
          Start a bill
        </Button>
      </div>
    </div>
  )
}

export default function App() {
  const hydrated = useAppStore((s) => s.hydrated)
  const hydrate = useAppStore((s) => s.hydrate)

  useEffect(() => {
    hydrate()
  }, [hydrate])

  if (!hydrated) return <BootScreen />

  return (
    <ToastProvider>
      <HashRouter>
        <Routes>
          <Route element={<AppLayout />}>
            {/* The till is the default screen: opening the app lands on Billing. */}
            <Route index element={<Navigate to="/billing" replace />} />
            <Route path="billing" element={<Billing />} />
            <Route path="products" element={<Products />} />
            <Route path="categories" element={<Categories />} />
            <Route path="inventory" element={<Inventory />} />
            <Route path="purchases" element={<Purchases />} />
            <Route path="suppliers" element={<Suppliers />} />
            <Route path="customers" element={<Customers />} />
            <Route path="sales" element={<SalesHistory />} />
            <Route path="returns" element={<SalesReturns />} />
            <Route path="reports" element={<Reports />} />
            <Route path="excel" element={<ExcelImportExport />} />
            <Route path="settings" element={<Settings />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </HashRouter>
    </ToastProvider>
  )
}
