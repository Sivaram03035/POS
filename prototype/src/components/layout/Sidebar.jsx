import { useEffect, useState } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import { ChevronDown, Plus, Store, X } from 'lucide-react'
import { NAV_GROUPS } from '../../config/nav.js'
import { useAppStore } from '../../store/useAppStore.js'
import { t } from '../../utils/language.js'
import { storageInfo } from '../../services/storageService.js'
import { cx } from '../../utils/cx.js'

export default function Sidebar({ open, onClose }) {
  const language = useAppStore((s) => s.settings.language || 'en')
  const settings = useAppStore((s) => s.settings)
  const location = useLocation()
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
        {settings.storeLogo ? (
          <img
            src={settings.storeLogo}
            alt="Store logo"
            className="h-9 w-9 shrink-0 rounded border border-white/20 bg-white object-contain"
          />
        ) : (
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-700 ring-1 ring-white/10">
            <Store className="h-4 w-4 text-gold-400" strokeWidth={1.8} />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13.5px] font-semibold leading-tight text-white">{t("POS System")}</p>
          <p className="truncate text-[10px] uppercase tracking-[0.13em] text-brand-200/60">{t("Billing · Books · Business")}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-brand-100/60 hover:bg-white/10 lg:hidden"
          aria-label={t("Close navigation")}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 pb-3">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="mb-3">
            <p className="mb-1 px-2.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-brand-100/35">
              {t(group.label, language)}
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
                          <span className="flex-1 truncate">{t(item.label, language)}</span>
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
                            aria-label={t(`New ${item.label}`, language)}
                            title={t(`New ${item.label}`, language)}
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
                                <span className="flex-1 truncate">{t(child.label, language)}</span>
                              </NavLink>
                              {child.quickAdd ? (
                                <Link
                                  to={child.quickAdd}
                                  onClick={onClose}
                                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-brand-100/35 transition-colors hover:bg-white/[0.08] hover:text-white"
                                  aria-label={t(`New ${child.label}`, language)}
                                  title={t(`New ${child.label}`, language)}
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
                      <span className="flex-1 truncate">{t(item.label, language)}</span>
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
                        aria-label={t(`New ${item.label}`, language)}
                        title={t(`New ${item.label}`, language)}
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
        <div className="flex items-center justify-between px-1 text-[10px] text-brand-100/45">
          <span>{t("Local storage")}</span>
          <span className="num">{info.kb}{' '}{t("KB / 5 MB")}</span>
        </div>
        <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/10">
          <div
            className={cx('h-full rounded-full', info.percent > 80 ? 'bg-rose-400' : 'bg-brand-400')}
            style={{ width: `${Math.max(2, info.percent)}%` }}
          />
        </div>
      </div>
    </aside>
  )
}
