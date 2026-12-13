import { useLocation, useNavigate } from 'react-router-dom'
import { AlertTriangle, CalendarDays, Menu, ScanBarcode, Store } from 'lucide-react'
import { pageTitle } from '../../config/nav.js'
import { useAppStore } from '../../store/useAppStore.js'
import { inCompany } from '../../services/expenseService.js'
import { debtRows } from '../../services/debtService.js'
import { formatDate, nowClock } from '../../utils/date.js'
import { useClock } from '../../hooks/index.js'
import Button from '../common/Button.jsx'
import { t } from '../../utils/language.js'

export default function Topbar({ onMenu }) {
  const location = useLocation()
  const navigate = useNavigate()
  const now = useClock()
  const settings = useAppStore((s) => s.settings)
  const activeCompany = useAppStore((s) => s.companies.find((c) => c.id === s.activeCompanyId))
  const updateSettings = useAppStore((s) => s.updateSettings)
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

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/85 backdrop-blur-md">
      <div className="flex h-14 items-center gap-3 px-4 lg:px-6">
        <button
          type="button"
          onClick={onMenu}
          className="btn-icon lg:hidden"
          aria-label={t("Open navigation")}
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <Store className="h-4 w-4 shrink-0 text-brand-700" />
            <p className="truncate text-[18px] font-bold leading-tight text-slate-900 sm:text-[20px]">{storeName}</p>
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 truncate text-[10px] leading-tight text-slate-500">
            <h2 className="truncate font-medium">{t(pageTitle(location.pathname), language)}</h2>
            <span className="text-slate-300">·</span>
            <span className="hidden sm:inline">{formatDate(now, { weekday: true })}</span>
          </div>
        </div>

        <div className="hidden items-center gap-4 text-right md:flex">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">{t('Clock', language)}</p>
            <p className="num text-[12.5px] font-semibold text-slate-700">{nowClock()}</p>
          </div>
          <div className="h-7 w-px bg-line" />
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">{t('Bills today', language)}</p>
            <p className="num text-[12.5px] font-semibold text-slate-700">{today}</p>
          </div>
        </div>

        <div className="mx-1 hidden h-7 w-px bg-line sm:block" />

        {overdueDebts > 0 ? (
          <button
            type="button"
            onClick={() => navigate('/debts')}
            aria-label={`${overdueDebts} ${t(overdueDebts === 1 ? 'overdue bill' : 'overdue bills')}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1.5 text-[11.5px] font-semibold text-rose-700 transition-colors hover:bg-rose-100 sm:px-2.5"
            title={t("Credit bills unpaid for more than a week")}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>{overdueDebts}</span>
            <span className="hidden sm:inline">{t("overdue")}</span>
          </button>
        ) : null}

        <label className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-2 py-1.5 text-[10px] font-semibold text-slate-500">
          <span className="hidden sm:inline">{t('Language', language)}</span>
          <select
            aria-label={t("Language")}
            className="bg-transparent text-[11px] font-semibold text-slate-700 outline-none"
            value={language}
            onChange={(event) => updateSettings({ language: event.target.value })}
          >
            <option value="en">{t("English")}</option>
            <option value="ta">{t("தமிழ்")}</option>
          </select>
        </label>
        <Button variant="secondary" size="sm" icon={CalendarDays} className="hidden xl:inline-flex" onClick={() => navigate('/reports')}>
          {t('Reports', language)}
        </Button>
        <Button variant="primary" size="sm" icon={ScanBarcode} onClick={() => navigate('/billing')}>
          {t('New bill', language)}
        </Button>
      </div>
    </header>
  )
}
