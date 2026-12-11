import { useLocation, useNavigate } from 'react-router-dom'
import { CalendarDays, Menu, Plus, ScanBarcode } from 'lucide-react'
import { pageTitle } from '../../config/nav.js'
import { useAppStore } from '../../store/useAppStore.js'
import { formatDate, nowClock } from '../../utils/date.js'
import { useClock } from '../../hooks/index.js'
import Button from '../common/Button.jsx'

export default function Topbar({ onMenu }) {
  const location = useLocation()
  const navigate = useNavigate()
  const now = useClock()
  const demo = useAppStore((s) => s.demo)
  const storeName = useAppStore((s) => s.settings.storeName)
  const today = useAppStore((s) => s.sales.filter((x) => new Date(x.date).toDateString() === new Date().toDateString()).length)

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
          <p className="hidden truncate text-[11px] text-slate-500 sm:block">
            {storeName} · {formatDate(now, { weekday: true })}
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
