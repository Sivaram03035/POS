import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { cx } from '../../utils/cx.js'
import { useLanguage } from '../../hooks/useLanguage.js'
import { t } from '../../utils/language.js'

/**
 * Dashboard KPI tile. `change` is a percentage; null hides the trend chip.
 */
export default function StatCard({ label, value, hint, icon: Icon, change = null, accent = 'brand', footer, onClick }) {
  const language = useLanguage()
  const positive = change !== null && change > 0
  const negative = change !== null && change < 0
  const accents = {
    brand: 'bg-pos-primary-light text-pos-primary',
    gold: 'bg-pos-warning-bg text-pos-warning',
    blue: 'bg-pos-primary-light text-pos-primary',
    rose: 'bg-pos-danger-bg text-pos-danger',
    slate: 'bg-pos-surface-elevated text-pos-text-secondary',
  }
  return (
    <div
      className={cx(
        'card flex flex-col gap-3 p-4',
        onClick && 'cursor-pointer transition-shadow hover:shadow-float',
      )}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => (e.key === 'Enter' || e.key === ' ') && onClick() : undefined}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11.5px] font-semibold uppercase tracking-[0.07em] text-pos-text-secondary">{typeof label === 'string' ? t(label, language) : label}</p>
        {Icon ? (
          <span className={cx('flex h-8 w-8 items-center justify-center rounded-lg', accents[accent] || accents.brand)}>
            <Icon className="h-4 w-4" strokeWidth={2} />
          </span>
        ) : null}
      </div>
      <div className="flex flex-wrap items-end gap-x-2 gap-y-1">
        <p className="text-[24px] font-semibold leading-none tracking-tight text-pos-text-main">{value}</p>
        {change !== null ? (
          <span
            className={cx(
              'mb-0.5 inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-semibold',
              positive && 'bg-pos-primary-light text-pos-primary',
              negative && 'bg-pos-danger-bg text-pos-danger',
              !positive && !negative && 'bg-pos-surface-elevated text-pos-text-secondary',
            )}
          >
            {positive ? <ArrowUpRight className="h-3 w-3" /> : negative ? <ArrowDownRight className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
            {Math.abs(change)}%
          </span>
        ) : null}
      </div>
      {hint ? <p className="text-[11.5px] text-pos-text-secondary">{typeof hint === 'string' ? t(hint, language) : hint}</p> : null}
      {footer}
    </div>
  )
}
