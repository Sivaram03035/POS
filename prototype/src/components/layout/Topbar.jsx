import { useLocation, useNavigate } from 'react-router-dom'
import { AlertTriangle, CalendarDays, Menu, ScanBarcode, Store } from 'lucide-react'
import { pageTitle } from '../../config/nav.js'
import { useAppStore } from '../../store/useAppStore.js'
import { inCompany } from '../../services/expenseService.js'
import { debtRows } from '../../services/debtService.js'
import { formatDate, nowClock } from '../../utils/date.js'
import { useClock } from '../../hooks/index.js'
import Button from '../common/Button.jsx'

export default function Topbar({ onMenu }) {
  const location = useLocation()
  const navigate = useNavigate()
  const now = useClock()
  const demo = useAppStore((s) => s.demo)
  const companies = useAppStore((s) => s.companies)
  const activeCompanyId = useAppStore((s) => s.activeCompanyId)
  const activeCompany = companies.find((c) => c.id === activeCompanyId) || companies[0]
  const storeName = activeCompany?.name || 'Aaliya Traders'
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
          aria-label="Open navigation"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-[14.5px] font-semibold text-slate-900">{pageTitle(location.pathname)}</h2>
            {demo ? (
              <span className="badge-gold hidden sm:inline-flex">Sample data</span>
            ) : null}
          </div>
          <p className="hidden items-center gap-1.5 truncate text-[11px] text-slate-500 sm:flex">
            <span className="inline-flex items-center gap-1 rounded-md bg-brand-50 px-1.5 py-0.5 font-semibold text-brand-800 ring-1 ring-inset ring-brand-600/15">
              <Store className="h-3 w-3" />
              {storeName}
            </span>
            <span className="text-slate-400">·</span>
            <span>{formatDate(now, { weekday: true })}</span>
          </p>
        </div>

        <div className="hidden items-center gap-4 text-right md:flex">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">Clock</p>
            <p className="num text-[12.5px] font-semibold text-slate-700">{nowClock()}</p>
          </div>
          <div className="h-7 w-px bg-line" />
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">Bills today</p>
            <p className="num text-[12.5px] font-semibold text-slate-700">{today}</p>
          </div>
        </div>

        <div className="mx-1 hidden h-7 w-px bg-line sm:block" />

        {overdueDebts > 0 ? (
          <button
            type="button"
            onClick={() => navigate('/debts')}
            aria-label={`${overdueDebts} overdue bill${overdueDebts === 1 ? '' : 's'}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1.5 text-[11.5px] font-semibold text-rose-700 transition-colors hover:bg-rose-100 sm:px-2.5"
            title="Credit bills unpaid for more than a week"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>{overdueDebts}</span>
            <span className="hidden sm:inline">overdue</span>
          </button>
        ) : null}

        <Button variant="secondary" size="sm" icon={CalendarDays} className="hidden xl:inline-flex" onClick={() => navigate('/reports')}>
          Reports
        </Button>
        <Button variant="primary" size="sm" icon={ScanBarcode} onClick={() => navigate('/billing')}>
          New bill
        </Button>
      </div>
    </header>
  )
}
