import { cx } from '../../utils/cx.js'

export function Badge({ tone = 'neutral', className = '', children }) {
  const map = {
    neutral: 'badge-neutral',
    green: 'badge-green',
    gold: 'badge-gold',
    red: 'badge-red',
    blue: 'badge-blue',
  }
  return <span className={cx(map[tone] || map.neutral, className)}>{children}</span>
}

export default Badge
