import { Loader2 } from 'lucide-react'
import { cx } from '../../utils/cx.js'
import { useLanguage } from '../../hooks/useLanguage.js'
import { localizedChildren } from '../../utils/localizedChildren.js'
import { t } from '../../utils/language.js'

const VARIANTS = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  ghost: 'btn-ghost',
  danger: 'btn-danger',
  gold: 'btn-gold',
  success: 'btn-success',
}

/**
 * Standard action button. `loading` disables the button and shows a spinner so
 * double clicks can never fire two invoices.
 */
export default function Button({
  variant = 'secondary',
  size = 'md',
  icon: Icon,
  iconRight: IconRight,
  loading = false,
  className = '',
  children,
  type = 'button',
  ...props
}) {
  const language = useLanguage()
  return (
    <button
      type={type}
      className={cx(VARIANTS[variant] || VARIANTS.secondary, size === 'sm' && 'btn-sm', className)}
      disabled={loading || props.disabled}
      {...props}
      aria-label={typeof props['aria-label'] === 'string' ? t(props['aria-label'], language) : props['aria-label']}
      title={typeof props.title === 'string' ? t(props.title, language) : props.title}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : Icon ? <Icon className="h-4 w-4" aria-hidden="true" /> : null}
      {localizedChildren(children, language)}
      {IconRight ? <IconRight className="h-4 w-4" aria-hidden="true" /> : null}
    </button>
  )
}
