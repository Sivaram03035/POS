import { cx } from '../../utils/cx.js'
import { useLanguage } from '../../hooks/useLanguage.js'
import { localizedChildren } from '../../utils/localizedChildren.js'

export function Badge({ tone = 'neutral', className = '', children }) {
  const language = useLanguage()
  const map = {
    neutral: 'badge-neutral',
    green: 'badge-green',
    gold: 'badge-gold',
    red: 'badge-red',
    blue: 'badge-blue',
  }
  return <span className={cx(map[tone] || map.neutral, className)}>{localizedChildren(children, language)}</span>
}

export default Badge
