import { useEffect, useState } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import { ChevronDown, Plus, X } from 'lucide-react'
import { NAV_GROUPS } from '../../config/nav.js'
import { useAppStore } from '../../store/useAppStore.js'
import { t } from '../../utils/language.js'
import { storageInfo } from '../../services/storageService.js'
import { cx } from '../../utils/cx.js'
import fenroraLogo from '../../assets/fenrora-logo.png'

export default function Sidebar({ open, onClose }) {
  const language = useAppStore((s) => s.settings.language || 'en')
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
        'fixed inset-y-0 left-0 z-50 flex w-[256px] flex-col bg-pos-surface text-pos-text-main border-r border-pos-border transition-transform duration-300 lg:translate-x-0',
        open ? 'translate-x-0 shadow-pos-lg' : '-translate-x-full',
      )}
      aria-label="Main navigation"
    >
      <div className="flex items-center gap-2.5 px-5 pb-3 pt-5 shrink-0">
        <img
          src={fenroraLogo}
          alt="Fenrora Technologies"
          className="h-8 w-8 shrink-0 rounded-lg border border-pos-border bg-pos-surface object-contain"
          draggable={false}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold leading-tight text-pos-text-main">{t("POS System")}</p>
          <p className="truncate text-[10px] uppercase tracking-[0.13em] text-pos-text-muted">
            {t("Billing · Books · Business")}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-1.5 text-pos-text-muted hover:bg-pos-surface-elevated hover:text-pos-text-main lg:hidden transition-colors"
          aria-label={t("Close navigation")}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="mb-4">
            <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.15em] text-pos-text-muted">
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
                          <item.icon className="h-4 w-4 shrink-0 text-pos-text-muted" strokeWidth={1.9} />
                          <span className="flex-1 truncate">{t(item.label, language)}</span>
                          <ChevronDown
                            className={cx(
                              'h-3.5 w-3.5 shrink-0 text-pos-text-muted transition-transform duration-200',
                              isOpen && 'rotate-180',
                            )}
                          />
                        </button>
                        {item.quickAdd ? (
                          <Link
                            to={item.quickAdd}
                            onClick={onClose}
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-pos-text-muted transition-colors hover:bg-pos-primary-light hover:text-pos-primary"
                            aria-label={t(`New ${item.label}`, language)}
                            title={t(`New ${item.label}`, language)}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </Link>
                        ) : null}
                      </div>
                      {isOpen ? (
                        <div className="ml-5 mt-1 space-y-0.5 border-l border-pos-border pl-3">
                          {item.children.map((child) => (
                            <div key={`${item.to}-${child.to}-${child.label}`} className="flex items-center gap-0.5">
                              <NavLink
                                to={child.to}
                                end={child.end}
                                onClick={onClose}
                                className={({ isActive }) =>
                                  cx(
                                    'flex flex-1 items-center rounded-lg px-3 py-[7px] text-[12.5px] font-medium text-pos-text-secondary transition-colors hover:bg-pos-surface-elevated hover:text-pos-text-main',
                                    isActive && 'bg-pos-primary/10 text-pos-primary',
                                  )
                                }
                              >
                                <span className="flex-1 truncate">{t(child.label, language)}</span>
                              </NavLink>
                              {child.quickAdd ? (
                                <Link
                                  to={child.quickAdd}
                                  onClick={onClose}
                                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-pos-text-muted transition-colors hover:bg-pos-surface-elevated hover:text-pos-text-main"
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
                      <item.icon className="h-4 w-4 shrink-0 text-pos-text-muted" strokeWidth={1.9} />
                      <span className="flex-1 truncate">{t(item.label, language)}</span>
                      {item.badge ? (
                        <span className="rounded border border-pos-border px-1.5 py-px font-mono text-[9px] text-pos-text-muted">
                          {item.badge}
                        </span>
                      ) : null}
                    </NavLink>
                    {item.quickAdd ? (
                      <Link
                        to={item.quickAdd}
                        onClick={onClose}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-pos-text-muted transition-colors hover:bg-pos-primary-light hover:text-pos-primary"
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

      <div className="border-t border-pos-border px-4 py-4 shrink-0">
        <div className="flex items-center justify-between px-1 text-[10px] text-pos-text-muted">
          <span>{t("Local storage")}</span>
          <span className="num">{info.kb}{' '}{t("KB / 5 MB")}</span>
        </div>
        <div className="mt-1 h-1 overflow-hidden rounded-full bg-pos-border">
          <div
            className="h-full rounded-full bg-pos-primary"
            style={{ width: `${Math.max(2, info.percent)}%` }}
          />
        </div>
      </div>
    </aside>
  )
}
