import { Loader2 } from 'lucide-react'
import { cx } from '../../utils/cx.js'

const VARIANTS = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  ghost: 'btn-ghost',
  danger: 'btn-danger',
  gold: 'btn-gold',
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
  return (
    <button
      type={type}
      className={cx(VARIANTS[variant] || VARIANTS.secondary, size === 'sm' && 'btn-sm', className)}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : Icon ? <Icon className="h-4 w-4" aria-hidden="true" /> : null}
      {children}
      {IconRight ? <IconRight className="h-4 w-4" aria-hidden="true" /> : null}
    </button>
  )
}
