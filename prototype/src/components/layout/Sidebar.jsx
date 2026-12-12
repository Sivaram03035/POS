import { useEffect, useState } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import { ChevronDown, Database, Plus, RotateCcw, Store, X } from 'lucide-react'
import { NAV_GROUPS } from '../../config/nav.js'
import { useAppStore } from '../../store/useAppStore.js'
import { storageInfo } from '../../services/storageService.js'
import { cx } from '../../utils/cx.js'
import Button from '../common/Button.jsx'

export default function Sidebar({ open, onClose, onResetDemo }) {
  const location = useLocation()
  const demo = useAppStore((s) => s.demo)
  const salesCount = useAppStore((s) => s.sales.length)
  const productsCount = useAppStore((s) => s.products.length)
  const [info, setInfo] = useState(() => storageInfo())
  const [expanded, setExpanded] = useState({})

  useEffect(() => {
    setInfo(storageInfo())
  }, [salesCount, productsCount])

  useEffect(() => {
    setExpanded({})
  }, [location.pathname])

  return (
    <aside
      className={cx(
        'fixed inset-y-0 left-0 z-50 flex w-[248px] flex-col bg-ink-900 text-white transition-transform duration-200 lg:translate-x-0',
        open ? 'translate-x-0 shadow-float' : '-translate-x-full',
      )}
    >
      <div className="flex items-center gap-2.5 px-4 pb-2.5 pt-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-700 ring-1 ring-white/10">
          <Store className="h-4 w-4 text-gold-400" strokeWidth={1.8} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13.5px] font-semibold leading-tight text-white">POS System</p>
          <p className="truncate text-[10px] uppercase tracking-[0.13em] text-brand-200/60">
            Billing · Books · Business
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
              {group.items.map((item) => {
                const parentActive =
                  location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)
                const isOpen = expanded[item.to] ?? parentActive

                if (item.children) {
                  return (
                    <div key={item.to}>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => setExpanded((prev) => ({ ...prev, [item.to]: !isOpen }))}
                          className={cx('nav-link flex-1 text-left', parentActive && 'nav-link-active')}
                          aria-expanded={isOpen}
                        >
                          <item.icon className="h-4 w-4 shrink-0 opacity-80" strokeWidth={1.9} />
                          <span className="flex-1 truncate">{item.label}</span>
                          <ChevronDown
                            className={cx(
                              'h-3.5 w-3.5 shrink-0 opacity-50 transition-transform',
                              isOpen && 'rotate-180',
                            )}
                          />
                        </button>
                        {item.quickAdd ? (
                          <Link
                            to={item.quickAdd}
                            onClick={onClose}
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-brand-100/40 transition-colors hover:bg-white/[0.08] hover:text-white"
                            aria-label={`New ${item.label}`}
                            title={`New ${item.label}`}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </Link>
                        ) : null}
                      </div>
                      {isOpen ? (
                        <div className="ml-4 mt-0.5 space-y-0.5 border-l border-white/10 pl-2">
                          {item.children.map((child) => (
                            <div key={`${item.to}-${child.to}-${child.label}`} className="flex items-center gap-0.5">
                              <NavLink
                                to={child.to}
                                end={child.end}
                                onClick={onClose}
                                className={({ isActive }) =>
                                  cx(
                                    'flex flex-1 items-center rounded-md px-2.5 py-[6px] text-[12.5px] font-medium text-brand-100/60 transition-colors hover:bg-white/[0.06] hover:text-white',
                                    isActive && 'bg-white/[0.08] text-white',
                                  )
                                }
                              >
                                <span className="flex-1 truncate">{child.label}</span>
                              </NavLink>
                              {child.quickAdd ? (
                                <Link
                                  to={child.quickAdd}
                                  onClick={onClose}
                                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-brand-100/35 transition-colors hover:bg-white/[0.08] hover:text-white"
                                  aria-label={`New ${child.label}`}
                                  title={`New ${child.label}`}
                                >
                                  <Plus className="h-3 w-3" />
                                </Link>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  )
                }

                return (
                  <div key={item.to} className="flex items-center gap-0.5">
                    <NavLink
                      to={item.to}
                      end={item.end}
                      onClick={onClose}
                      className={({ isActive }) => cx('nav-link flex-1', isActive && 'nav-link-active')}
                    >
                      <item.icon className="h-4 w-4 shrink-0 opacity-80" strokeWidth={1.9} />
                      <span className="flex-1 truncate">{item.label}</span>
                      {item.badge ? (
                        <span className="rounded border border-white/15 px-1 py-px font-mono text-[9px] text-brand-100/50">
                          {item.badge}
                        </span>
                      ) : null}
                    </NavLink>
                    {item.quickAdd ? (
                      <Link
                        to={item.quickAdd}
                        onClick={onClose}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-brand-100/40 transition-colors hover:bg-white/[0.08] hover:text-white"
                        aria-label={`New ${item.label}`}
                        title={`New ${item.label}`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Link>
                    ) : null}
                  </div>
                )
              })}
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
                Sample catalogue, bills and vouchers. Stored in this browser only.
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
