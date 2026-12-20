import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Clock3,
  LogOut,
  Menu,
  Moon,
  ScanBarcode,
  Store,
  Sun,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { pageTitle } from '../../config/nav.js'
import { useAppStore } from '../../store/useAppStore.js'
import { useAuthStore } from '../../store/useAuthStore.js'
import { inCompany } from '../../services/expenseService.js'
import { debtRows } from '../../services/debtService.js'
import { formatDate, nowClock } from '../../utils/date.js'
import { useClock } from '../../hooks/index.js'
import Button from '../common/Button.jsx'
import LanSyncModal from '../common/LanSyncModal.jsx'
import { t } from '../../utils/language.js'
import { useTheme } from '../../context/ThemeContext.jsx'

export default function Topbar({ onMenu, theme, toggleTheme }) {
  const location = useLocation()
  const navigate = useNavigate()
  const now = useClock()
  const settings = useAppStore((s) => s.settings)
  const shift = useAppStore((s) => s.shift)
  const activeCompany = useAppStore((s) => s.companies.find((c) => c.id === s.activeCompanyId))
  const updateSettings = useAppStore((s) => s.updateSettings)
  const lanStatus = useAppStore((s) => s.lanStatus)
  const reconnectLan = useAppStore((s) => s.reconnectLan)
  const [lanOpen, setLanOpen] = useState(false)

  const language = settings.language || 'en'
  const storeName = settings.storeName || activeCompany?.name || 'My Department Store'
  const today = useAppStore(
    (s) =>
      s.sales.filter(
        (x) =>
          inCompany(x, s.activeCompanyId) &&
          new Date(x.date).toDateString() === new Date().toDateString(),
      ).length,
  )
  const overdueDebts = useAppStore(
    (s) =>
      debtRows(s.sales.filter((x) => inCompany(x, s.activeCompanyId))).filter(
        (row) => row.status === 'overdue',
      ).length,
  )

  const isDark = theme === 'dark'

  return (
    <header className="sticky top-0 z-40 border-b border-pos-border bg-pos-surface/90 backdrop-blur-md supports-[backdrop-filter]:bg-pos-surface/60">
      <div className="flex h-14 items-center gap-3 px-4 lg:px-6">
        <button
          type="button"
          onClick={onMenu}
          className="btn-icon lg:hidden"
          aria-label={t('Open navigation')}
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="flex shrink-0 items-center pr-1">
          {settings.storeLogo ? (
            <img
              src={settings.storeLogo}
              alt={`${storeName} logo`}
              className="h-9 w-9 rounded-xl border border-pos-border bg-pos-surface object-contain shadow-pos-sm"
            />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-pos-border bg-pos-primary-light text-pos-primary">
              <Store className="h-4 w-4" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate text-[18px] font-bold leading-tight text-pos-text-main sm:text-[20px]">
            {storeName}
          </p>
          <div className="mt-0.5 flex items-center gap-1.5 truncate text-[10px] leading-tight text-pos-text-secondary">
            <h2 className="truncate font-medium">{t(pageTitle(location.pathname), language)}</h2>
            <span className="text-pos-text-muted">•</span>
            <span className="hidden sm:inline">{formatDate(now, { weekday: true })}</span>
          </div>
        </div>

        <div className="hidden items-center gap-4 text-right md:flex">
          <button
            type="button"
            onClick={() => navigate('/shift')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-pos-border bg-pos-surface-elevated px-2.5 py-1 text-left transition-colors hover:border-pos-primary/40"
            title="Switch biller or view shift cash summary"
          >
            <Clock3 className="h-3.5 w-3.5 text-pos-primary" />
            <div>
              <p className="text-[11px] font-semibold leading-tight text-pos-text-main">
                {shift?.billerName || 'Cashier 1'}
              </p>
              <p className="text-[9.5px] leading-tight text-pos-text-muted">
                {shift?.counterName || 'Counter 1'}
              </p>
            </div>
          </button>

          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-pos-text-muted">
              {t('Clock', language)}
            </p>
            <p className="num text-[12.5px] font-semibold text-pos-text-main">{nowClock()}</p>
          </div>
          <div className="h-7 w-px bg-pos-border" />
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-pos-text-muted">
              {t('Bills today', language)}
            </p>
            <p className="num text-[12.5px] font-semibold text-pos-text-main">{today}</p>
          </div>
        </div>

        <div className="mx-1 hidden h-7 w-px bg-pos-border sm:block" />

        {overdueDebts > 0 ? (
          <button
            type="button"
            onClick={() => navigate('/collections')}
            aria-label={`${overdueDebts} ${t(overdueDebts === 1 ? 'overdue bill' : 'overdue bills')}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-pos-danger bg-pos-danger-bg px-2 py-1.5 text-[11.5px] font-semibold text-pos-danger transition-colors hover:bg-pos-danger/10 sm:px-2.5"
            title={t('Credit bills unpaid for more than a week')}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>{overdueDebts}</span>
            <span className="hidden sm:inline">{t('overdue')}</span>
          </button>
        ) : null}

        <div className="flex items-center gap-2.5 ml-auto">
          <button
            type="button"
            onClick={() => setLanOpen(true)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
              lanStatus?.connected
                ? 'border-pos-success/30 bg-pos-success-bg text-pos-success hover:bg-pos-success/15'
                : 'border-pos-warning/30 bg-pos-warning-bg text-pos-warning hover:bg-pos-warning/15'
            }`}
            title="LAN / WiFi sync with Admin terminal"
          >
            {lanStatus?.connected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            <span className="hidden md:inline">{lanStatus?.connected ? 'LAN Live' : 'LAN Offline'}</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="btn-icon"
            aria-label={isDark ? t('Switch to light mode') : t('Switch to dark mode')}
            title={isDark ? t('Switch to light mode') : t('Switch to dark mode')}
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <label className="inline-flex items-center gap-1.5 rounded-lg border border-pos-border bg-pos-surface px-2 py-1.5 text-[10px] font-semibold text-pos-text-secondary">
            <span className="hidden sm:inline">{t('Language', language)}</span>
            <select
              aria-label={t('Language')}
              className="bg-transparent text-[11px] font-semibold text-pos-text-main outline-none"
              value={language}
              onChange={(event) => updateSettings({ language: event.target.value })}
            >
              <option value="en">{t('English')}</option>
              <option value="ta">{t('தமிழ்')}</option>
            </select>
          </label>

          <Button variant="primary" size="sm" icon={ScanBarcode} onClick={() => navigate('/billing')}>
            {t('New bill', language)}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={LogOut}
            onClick={() => {
              const authUser = useAuthStore.getState().user
              const shift = useAppStore.getState().shift
              if (authUser?.role === 'biller' && shift?.startedAt && !shift?.closedAt) {
                navigate('/shift?close=1')
                return
              }
              useAuthStore.getState().logout()
            }}
          >
            {t('Logout', language)}
          </Button>
        </div>
      </div>

      <LanSyncModal
        open={lanOpen}
        onClose={() => setLanOpen(false)}
        lanStatus={lanStatus}
        onReconnect={(url) => reconnectLan(url)}
        role="biller"
      />
    </header>
  )
}
