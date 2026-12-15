import { cx } from '../../utils/cx.js'
import Button from './Button.jsx'
import { useLanguage } from '../../hooks/useLanguage.js'
import { t } from '../../utils/language.js'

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
  const language = useLanguage()
  return (
    <div className={cx('flex flex-col items-center justify-center px-6 text-center', compact ? 'py-8' : 'py-14', className)}>
      {Icon ? (
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-pos-surface-elevated text-pos-text-muted">
          <Icon className="h-5 w-5" strokeWidth={1.75} />
        </div>
      ) : null}
      <p className="text-[14px] font-semibold text-pos-text-main">{typeof title === 'string' ? t(title, language) : title}</p>
      {description ? <p className="mt-1 max-w-sm text-[12.5px] leading-relaxed text-pos-text-secondary">{typeof description === 'string' ? t(description, language) : description}</p> : null}
      {action || (actionLabel && onAction) ? (
        <div className="mt-4">
          {action || (
            <Button variant="secondary" size="sm" onClick={onAction}>
              {typeof actionLabel === 'string' ? t(actionLabel, language) : actionLabel}
            </Button>
          )}
        </div>
      ) : null}
    </div>
  )
}
