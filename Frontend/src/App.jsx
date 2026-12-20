import { useEffect } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { Compass, Home, Loader2 } from 'lucide-react'
import { ToastProvider } from './context/ToastContext.jsx'
import { useAppStore } from './store/useAppStore.js'
import { useAuthStore } from './store/useAuthStore.js'
import { hydrateHubUrlFromDesktop } from './services/lanSyncService.js'
import Login from './pages/Login.jsx'
import UsersCounters from './pages/UsersCounters.jsx'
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
import HomeParties from './pages/HomeParties.jsx'
import Expenses from './pages/Expenses.jsx'
import ExpenseForm from './pages/ExpenseForm.jsx'
import Incomes from './pages/Incomes.jsx'
import CashBank from './pages/CashBank.jsx'
import Payments from './pages/Payments.jsx'
import Documents from './pages/Documents.jsx'
import MobilePos from './pages/MobilePos.jsx'
import MobileAddProduct from './pages/MobileAddProduct.jsx'
import Debts from './pages/Debts.jsx'
import ProfitLoss from './pages/ProfitLoss.jsx'
import Button from './components/common/Button.jsx'
import { t } from './utils/language.js'

function BootScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas">
      <div className="flex flex-col items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-800 text-gold-400">
          <Loader2 className="h-5 w-5 animate-spin" />
        </span>
        <div className="text-center">
          <p className="text-[14px] font-semibold text-pos-text-main">{t("Opening the store…")}</p>
          <p className="mt-0.5 text-[11.5px] text-pos-text-secondary">{t("Syncing store state from the backend.")}</p>
        </div>
      </div>
    </div>
  )
}

function NotFound() {
  const location = useLocation()
  return (
    <div className="card mx-auto max-w-lg px-6 py-10 text-center">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-pos-surface-elevated text-pos-text-muted">
        <Compass className="h-5 w-5" />
      </span>
      <h1 className="mt-3 text-[18px] font-semibold text-pos-text-main">{t("This page does not exist")}</h1>
      <p className="mt-1 text-[12.5px] text-pos-text-secondary">
        <span className="font-mono text-[11.5px] text-pos-text-secondary">{location.pathname}</span>{' '}{t("is not part of the store.")}</p>
      <div className="mt-4 flex justify-center gap-2">
        <Button variant="secondary" size="sm" icon={Home} onClick={() => window.location.assign('#/dashboard')}>{t("Go to dashboard")}</Button>
        <Button variant="primary" size="sm" onClick={() => window.location.assign('#/billing')}>{t("Start a bill")}</Button>
      </div>
    </div>
  )
}

/** /documents/:type renders the shared document register for that type. */
function DocumentRoute() {
  const { type } = useParams()
  return <Documents type={type || 'estimate'} />
}

export default function App() {
  const hydrated = useAppStore((s) => s.hydrated)
  const hydrate = useAppStore((s) => s.hydrate)
  const authUser = useAuthStore((s) => s.user)
  const authChecking = useAuthStore((s) => s.checking)
  const initAuth = useAuthStore((s) => s.init)

  useEffect(() => {
    let cancelled = false
    // Wait for the packaged desktop config before auth/sync start, otherwise
    // a remote terminal briefly uses localhost and can fail to connect.
    hydrateHubUrlFromDesktop().finally(() => {
      if (!cancelled) {
        initAuth()
        hydrate()
      }
    })
    return () => { cancelled = true }
  }, [initAuth, hydrate])

  const isMobileAddRoute = window.location.hash.startsWith('#/mobile-add-product')
  if (isMobileAddRoute) {
    return (
      <ToastProvider>
        <MobileAddProduct />
      </ToastProvider>
    )
  }

  if (!hydrated || authChecking) return <BootScreen />
  if (!authUser) {
    return (
      <ToastProvider>
        <Login />
      </ToastProvider>
    )
  }

  return (
    <ToastProvider>
      <HashRouter>
        <Routes>
          <Route element={<AppLayout />}>
            {/* The till is the default screen: opening the app lands on Billing. */}
            <Route index element={<Navigate to="/billing" replace />} />
            <Route path="billing" element={<Billing />} />

            {/* Parties & items */}
            <Route path="parties" element={<HomeParties />} />
            <Route path="parties/customers" element={<Customers />} />
            <Route path="parties/suppliers" element={<Suppliers />} />
            <Route path="items" element={<Products />} />
            <Route path="mobile-add-product" element={<MobileAddProduct />} />

            {/* Business */}
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="users" element={<UsersCounters />} />
            <Route path="reports" element={<Reports />} />
            <Route path="profit-loss" element={<ProfitLoss />} />

            {/* Sales */}
            <Route path="sale" element={<Navigate to="/sale/invoice" replace />} />
            <Route path="sale/invoice" element={<SalesHistory />} />
            <Route path="sale/payment-in" element={<Payments direction="in" />} />
            <Route path="sale/return" element={<SalesReturns />} />
            <Route path="sale/estimate" element={<Documents type="estimate" />} />
            <Route path="sale/proforma" element={<Documents type="proforma" />} />
            <Route path="sale/order" element={<Documents type="sale-order" />} />
            <Route path="sale/challan" element={<Documents type="challan" />} />
            <Route path="sale/mobile-pos" element={<MobilePos />} />
            <Route path="documents/:type" element={<DocumentRoute />} />

            {/* Purchases */}
            <Route path="purchase" element={<Navigate to="/purchase/bills" replace />} />
            <Route path="purchase/bills" element={<Purchases />} />
            <Route path="purchase/payment-out" element={<Payments direction="out" />} />
            <Route path="purchase/return" element={<Documents type="purchase-return" />} />
            <Route path="purchase/order" element={<Documents type="purchase-order" />} />

            {/* Money */}
            <Route path="expenses" element={<Expenses />} />
            <Route path="expenses/new" element={<ExpenseForm />} />
            <Route path="expenses/:id/edit" element={<ExpenseForm />} />
            <Route path="incomes" element={<Incomes />} />
            <Route path="incomes/new" element={<Incomes />} />
            <Route path="debts" element={<Debts />} />
            <Route path="cash-bank" element={<CashBank />} />

            {/* Setup */}
            <Route path="categories" element={<Categories />} />
            <Route path="inventory" element={<Inventory />} />
            <Route path="excel" element={<ExcelImportExport />} />
            <Route path="settings" element={<Settings />} />

            {/* Legacy destinations kept working for bookmarks and deep links. */}
            <Route path="products" element={<Products />} />
            <Route path="purchases" element={<Purchases />} />
            <Route path="suppliers" element={<Suppliers />} />
            <Route path="customers" element={<Customers />} />
            <Route path="sales" element={<SalesHistory />} />
            <Route path="returns" element={<SalesReturns />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </HashRouter>
    </ToastProvider>
  )
}
