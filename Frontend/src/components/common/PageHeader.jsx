import { cx } from '../../utils/cx.js'
import { useLanguage } from '../../hooks/useLanguage.js'
import { localizedChildren } from '../../utils/localizedChildren.js'
import { t } from '../../utils/language.js'

export default function PageHeader({ title, description, actions, children, className = '' }) {
  const language = useLanguage()
  return (
    <div className={cx('mb-6 flex flex-wrap items-start justify-between gap-3', className)}>
      <div className="min-w-0">
        <h1 className="text-[20px] font-semibold leading-tight text-pos-text-main">{typeof title === 'string' ? t(title, language) : title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-pos-text-secondary">{typeof description === 'string' ? t(description, language) : description}</p> : null}
        {localizedChildren(children, language)}
      </div>
      {localizedChildren(actions, language) ? <div className="flex flex-wrap items-center gap-2">{localizedChildren(actions, language)}</div> : null}
    </div>
  )
}
