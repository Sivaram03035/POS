import { t } from '../../utils/language.js'
import { cx } from '../../utils/cx.js'

/**
 * Reusable component for selecting which sections to include in PDF/print/share.
 * `options` is an object like { customer: true, items: true, payment: true, footer: true, prices: true }
 * `onChange` receives the updated options object.
 */
export default function PdfIncludeOptions({ options, onChange, className = '', title = 'PDF includes', showPrices = true }) {
  const baseOptions = [
    { key: 'customer', label: 'Customer details' },
    { key: 'items', label: 'Item lines' },
    { key: 'payment', label: 'Payment details' },
    { key: 'footer', label: t('Thank-you & terms') },
  ]

  const priceOption = showPrices ? [{ key: 'prices', label: 'Prices & amounts' }] : []

  const allOptions = [...baseOptions, ...priceOption]

  return (
    <div className={cx('rounded-lg border border-pos-border bg-pos-surface-elevated/60 px-3 py-2', className)}>
      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-pos-text-secondary">{t(title)}</p>
      <div className="flex flex-wrap gap-1.5">
        {allOptions.map((option) => {
          const on = options[option.key] !== false
          return (
            <button
              key={option.key}
              type="button"
              aria-pressed={on}
              onClick={() => onChange((current) => ({ ...current, [option.key]: !on }))}
              className={cx(
                'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition-colors',
                on
                  ? 'border-pos-primary bg-pos-primary text-white'
                  : 'border-pos-border bg-pos-surface text-pos-text-secondary hover:bg-pos-surface-elevated',
              )}
            >
              <span className={cx('h-1.5 w-1.5 rounded-full', on ? 'bg-pos-surface' : 'bg-pos-border')} />
              {t(option.label)}
            </button>
          )
        })}
      </div>
    </div>
  )
}