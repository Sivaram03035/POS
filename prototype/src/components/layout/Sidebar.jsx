import { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { Database, RotateCcw, Store, X } from 'lucide-react'
import { NAV_GROUPS } from '../../config/nav.js'
import { useAppStore } from '../../store/useAppStore.js'
import { storageInfo } from '../../services/storageService.js'
import { cx } from '../../utils/cx.js'
import Button from '../common/Button.jsx'

export default function Sidebar({ open, onClose, onResetDemo }) {
  const settings = useAppStore((s) => s.settings)
  const demo = useAppStore((s) => s.demo)
  const salesCount = useAppStore((s) => s.sales.length)
  const productsCount = useAppStore((s) => s.products.length)
  const [info, setInfo] = useState(() => storageInfo())

  useEffect(() => {
    setInfo(storageInfo())
  }, [salesCount, productsCount])

  return (
    <aside
      className={cx(
        'fixed inset-y-0 left-0 z-50 flex w-[248px] flex-col bg-ink-900 text-white transition-transform duration-200 lg:translate-x-0',
        open ? 'translate-x-0 shadow-float' : '-translate-x-full',
      )}
    >
      <div className="flex items-center gap-2.5 px-4 pb-4 pt-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-700 ring-1 ring-white/10">
          <Store className="h-4 w-4 text-gold-400" strokeWidth={1.8} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13.5px] font-semibold leading-tight text-white">{settings.storeName}</p>
          <p className="truncate text-[10.5px] uppercase tracking-[0.13em] text-brand-200/60">
            Billing &amp; Inventory
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-brand-100/60 hover:bg-white/10 lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 pb-3">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="mb-3">
            <p className="mb-1 px-2.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-brand-100/35">
              {group.label}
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
                  <item.icon className="h-4 w-4 shrink-0 opacity-80" strokeWidth={1.9} />
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.badge ? (
                    <span className="rounded border border-white/15 px-1 py-px font-mono text-[9px] text-brand-100/50">
                      {item.badge}
                    </span>
                  ) : null}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 px-3 py-3">
        {demo ? (
          <div className="mb-2.5 flex items-start gap-2 rounded-lg bg-gold-500/10 px-2.5 py-2 ring-1 ring-gold-500/20">
            <Database className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold-400" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-gold-400">Demo data active</p>
              <p className="text-[10px] leading-snug text-brand-100/45">
                Sample catalogue, bills and customers. Stored in this browser only.
              </p>
            </div>
          </div>
        ) : null}
        <div className="flex items-center justify-between px-1 text-[10px] text-brand-100/45">
          <span>Local storage</span>
          <span className="num">{info.kb} KB / 5 MB</span>
        </div>
        <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/10">
          <div
            className={cx('h-full rounded-full', info.percent > 80 ? 'bg-rose-400' : 'bg-brand-400')}
            style={{ width: `${Math.max(2, info.percent)}%` }}
          />
        </div>
        <Button
          variant="ghost"
          size="sm"
          icon={RotateCcw}
          onClick={onResetDemo}
          className="mt-2 w-full justify-start !px-2 text-brand-100/50 hover:!bg-white/[0.06] hover:!text-white"
        >
          Reset demo data
        </Button>
      </div>
    </aside>
  )
}
