import { useEffect } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Compass, Loader2 } from 'lucide-react'
import { ToastProvider } from './context/ToastContext.jsx'
import { useAppStore } from './store/useAppStore.js'
import { useAuthStore } from './store/useAuthStore.js'
import { hydrateHubUrlFromDesktop } from './services/lanSyncService.js'
import Login from './pages/Login.jsx'
import AppLayout from './components/layout/AppLayout.jsx'
import Billing from './pages/Billing.jsx'
import MobilePos from './pages/MobilePos.jsx'
import CounterBills from './pages/CounterBills.jsx'
import CounterReturns from './pages/CounterReturns.jsx'
import CounterCollections from './pages/CounterCollections.jsx'
import CounterCustomers from './pages/CounterCustomers.jsx'
import CounterShift from './pages/CounterShift.jsx'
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
          <p className="text-[14px] font-semibold text-pos-text-main">{t('Opening counter till…')}</p>
          <p className="mt-0.5 text-[11.5px] text-pos-text-secondary">
            {t('Syncing catalogue and customer list for billing.')}
          </p>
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
      <h1 className="mt-3 text-[18px] font-semibold text-pos-text-main">{t('Counter screen not available')}</h1>
      <p className="mt-1 text-[12.5px] text-pos-text-secondary">
        <span className="font-mono text-[11.5px] text-pos-text-secondary">{location.pathname}</span>{' '}
        {t('is not part of the Biller terminal.')}
      </p>
      <div className="mt-4 flex justify-center gap-2">
        <Button variant="primary" size="sm" onClick={() => window.location.assign('#/billing')}>
          {t('Back to Billing / POS')}
        </Button>
      </div>
    </div>
  )
}

export default function App() {
  const hydrated = useAppStore((s) => s.hydrated)
  const hydrate = useAppStore((s) => s.hydrate)
  const authUser = useAuthStore((s) => s.user)
  const authChecking = useAuthStore((s) => s.checking)
  const initAuth = useAuthStore((s) => s.init)
  const shift = useAppStore((s) => s.shift)
  const mustStartShift = authUser?.role === 'biller' && (!shift?.startedAt || Boolean(shift?.closedAt))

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
            <Route index element={<Navigate to={mustStartShift ? '/shift' : '/billing'} replace />} />
            <Route path="billing" element={mustStartShift ? <Navigate to="/shift" replace /> : <Billing />} />
            <Route path="mobile-pos" element={mustStartShift ? <Navigate to="/shift" replace /> : <MobilePos />} />
            <Route path="bills" element={mustStartShift ? <Navigate to="/shift" replace /> : <CounterBills />} />
            <Route path="returns" element={mustStartShift ? <Navigate to="/shift" replace /> : <CounterReturns />} />
            <Route path="collections" element={mustStartShift ? <Navigate to="/shift" replace /> : <CounterCollections />} />
            <Route path="customers" element={mustStartShift ? <Navigate to="/shift" replace /> : <CounterCustomers />} />
            <Route path="shift" element={<CounterShift />} />
            <Route path="*" element={mustStartShift ? <Navigate to="/shift" replace /> : <NotFound />} />
          </Route>
        </Routes>
      </HashRouter>
    </ToastProvider>
  )
}
