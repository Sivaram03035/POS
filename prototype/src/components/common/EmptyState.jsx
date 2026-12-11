import { cx } from '../../utils/cx.js'
import Button from './Button.jsx'

/** Consistent empty state for tables, search results and new modules. */
export default function EmptyState({
  icon: Icon,
  title = 'Nothing here yet',
  description,
  action,
  actionLabel,
  onAction,
  className = '',
  compact = false,
}) {
  return (
    <div className={cx('flex flex-col items-center justify-center px-6 text-center', compact ? 'py-8' : 'py-14', className)}>
      {Icon ? (
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
          <Icon className="h-5 w-5" strokeWidth={1.75} />
        </div>
      ) : null}
      <p className="text-[14px] font-semibold text-slate-800">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-[12.5px] leading-relaxed text-slate-500">{description}</p> : null}
      {action || (actionLabel && onAction) ? (
        <div className="mt-4">
          {action || (
            <Button variant="secondary" size="sm" onClick={onAction}>
              {actionLabel}
            </Button>
          )}
        </div>
      ) : null}
    </div>
  )
}
