import { NavLink } from 'react-router-dom'
import { Lock, UserCheck, X } from 'lucide-react'
import { NAV_GROUPS } from '../../config/nav.js'
import { useAppStore } from '../../store/useAppStore.js'
import { t } from '../../utils/language.js'
import { cx } from '../../utils/cx.js'
import fenroraLogo from '../../assets/fenrora-logo.png'

export default function Sidebar({ open, onClose }) {
  const language = useAppStore((s) => s.settings.language || 'en')
  const shift = useAppStore((s) => s.shift)
  const lockShift = useAppStore((s) => s.lockShift)

  return (
    <aside
      className={cx(
        'fixed inset-y-0 left-0 z-50 flex w-[240px] flex-col bg-pos-surface text-pos-text-main border-r border-pos-border transition-transform duration-300 lg:translate-x-0',
        open ? 'translate-x-0 shadow-pos-lg' : '-translate-x-full',
      )}
      aria-label="Biller navigation"
    >
      <div className="flex items-center gap-2.5 px-5 pb-3 pt-5 shrink-0">
        <img
          src={fenroraLogo}
          alt="Fenrora Technologies"
          className="h-8 w-8 shrink-0 rounded-lg border border-pos-border bg-pos-surface object-contain"
          draggable={false}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-[13px] font-semibold leading-tight text-pos-text-main">
              {t('POS Biller')}
            </p>
            <span className="rounded bg-pos-primary-light px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-pos-primary">
              Counter
            </span>
          </div>
          <p className="truncate text-[10px] uppercase tracking-[0.13em] text-pos-text-muted">
            {shift?.counterName || 'Counter 1'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-1.5 text-pos-text-muted hover:bg-pos-surface-elevated hover:text-pos-text-main lg:hidden transition-colors"
          aria-label={t('Close navigation')}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-4 pt-2">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="mb-4">
            <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.15em] text-pos-text-muted">
              {t(group.label, language)}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={onClose}
                  className={({ isActive }) => cx('nav-link', isActive && 'nav-link-active')}
                >
                  <item.icon className="h-4 w-4 shrink-0 text-pos-text-muted" strokeWidth={1.9} />
                  <span className="flex-1 truncate">{t(item.label, language)}</span>
                  {item.badge ? (
                    <span className="rounded border border-pos-border px-1.5 py-px font-mono text-[9px] text-pos-text-muted">
                      {item.badge}
                    </span>
                  ) : null}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-pos-border p-3 shrink-0 space-y-2">
        <div className="flex items-center gap-2.5 rounded-lg border border-pos-border bg-pos-surface-elevated/70 px-3 py-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-pos-primary/15 text-pos-primary">
            <UserCheck className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12px] font-semibold text-pos-text-main">
              {shift?.billerName || 'Cashier 1'}
            </p>
            <p className="truncate text-[10px] text-pos-text-muted">
              {shift?.counterName || 'Counter 1'} · Active shift
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={lockShift}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-pos-border bg-pos-surface px-3 py-1.5 text-[11.5px] font-semibold text-pos-text-secondary transition-colors hover:bg-pos-surface-elevated hover:text-pos-text-main"
        >
          <Lock className="h-3.5 w-3.5" />
          Lock counter
        </button>
      </div>
    </aside>
  )
}
