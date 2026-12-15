import { useEffect, useState } from 'react'
import { parseMoneyToPaise, toRupees } from '../../utils/currency.js'
import { cx } from '../../utils/cx.js'
import { t } from '../../utils/language.js'

/**
 * Discount box that can be typed in rupees or percent. It keeps the typed
 * string locally (so "1." can still become "1.5") and converts the value when
 * the ₹ / % toggle is pressed, using `basis` (the gross paise the discount
 * applies to) so no money is lost in the switch.
 */
export default function DiscountInput({
  mode = 'pct',
  value = 0,
  basis = 0,
  onChange,
  label = 'Discount',
  toggleLabel,
  className = '',
  inputClassName = '',
}) {
  const isAmount = mode === 'amt'
  const format = (m, v) => (m === 'amt' ? String(toRupees(v)) : String(Number(v) || 0))
  const [text, setText] = useState(() => format(mode, value))
  const [isFocused, setIsFocused] = useState(false)

  // The cart can change underneath us (bill cleared, parked bill restored);
  // re-seed the box unless the cashier is mid-typing.
  useEffect(() => {
    if (!isFocused) setText(format(mode, value))
  }, [mode, value, isFocused])

  const commit = (raw) => {
    setText(raw)
    onChange?.(mode, isAmount ? parseMoneyToPaise(raw) : Math.max(0, Math.min(100, Number(raw) || 0)))
  }

  const toggle = () => {
    const nextMode = isAmount ? 'pct' : 'amt'
    const current = Number(value) || 0
    const nextValue = nextMode === 'amt'
      ? Math.round((Number(basis) || 0) * current / 100)
      : basis
        ? Math.round((current / Number(basis)) * 10000) / 100
        : 0
    onChange?.(nextMode, nextValue)
    setText(format(nextMode, nextValue))
  }

  return (
    <div className={cx('flex items-center rounded-md border border-pos-border bg-pos-surface', className)}>
      <input
        className={cx('h-7 w-12 bg-transparent text-center text-[11px] font-medium text-pos-text-secondary focus:outline-none', inputClassName)}
        value={text}
        inputMode="decimal"
        onChange={(e) => commit(e.target.value)}
        onFocus={(e) => {
          setIsFocused(true)
          e.currentTarget.select()
        }}
        onClick={(e) => e.currentTarget.select()}
        onBlur={() => {
          setIsFocused(false)
          setText(format(mode, value))
        }}
        aria-label={`${label} ${t(isAmount ? 'in rupees' : 'in percent')}`}
        title={`${label} ${isAmount ? '₹' : '%'}`}
      />
      <button
        type="button"
        onClick={toggle}
        className="h-7 w-6 border-l border-pos-border text-[9.5px] font-semibold text-pos-text-secondary hover:bg-pos-surface-elevated"
        aria-label={toggleLabel || t('Switch {label} between rupees and percent').replace('{label}', label.toLowerCase())}
        title={t("Switch ₹ / %")}
      >
        {isAmount ? '₹' : '%'}
      </button>
    </div>
  )
}
