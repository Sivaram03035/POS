import { useEffect, useId } from 'react'
import { cx } from '../../utils/cx.js'

/** Label + control + hint/error wrapper used by every form in the app. */
export function Field({ label, required, error, hint, htmlFor, className = '', children }) {
  return (
    <div className={className}>
      {label ? (
        <label className={cx('label', required && 'label-req')} htmlFor={htmlFor}>
          {label}
        </label>
      ) : null}
      {children}
      {error ? <p className="field-error">{error}</p> : hint ? <p className="mt-1 text-[11.5px] text-slate-500">{hint}</p> : null}
    </div>
  )
}

export function Input({ label, required, error, hint, className = '', wrapperClassName = '', id, ...props }) {
  const autoId = useId()
  const inputId = id || autoId
  const onFocus = (event) => {
    const value = event.currentTarget.value
    if (props.type === 'number' && value !== '' && Number(value) === 0) {
      event.currentTarget.select()
    }
    props.onFocus?.(event)
  }
  const input = (
    <input
      id={inputId}
      className={cx('input', error && 'input-error', className)}
      aria-invalid={error ? 'true' : undefined}
      {...props}
      onFocus={onFocus}
    />
  )
  if (!label && !error && !hint) return input
  return (
    <Field label={label} required={required} error={error} hint={hint} htmlFor={inputId} className={wrapperClassName}>
      {input}
    </Field>
  )
}

export function Select({ label, required, error, hint, className = '', wrapperClassName = '', id, children, ...props }) {
  const autoId = useId()
  const selectId = id || autoId
  const select = (
    <select
      id={selectId}
      className={cx('select', error && 'input-error', className)}
      aria-invalid={error ? 'true' : undefined}
      {...props}
    >
      {children}
    </select>
  )
  if (!label && !error && !hint) return select
  return (
    <Field label={label} required={required} error={error} hint={hint} htmlFor={selectId} className={wrapperClassName}>
      {select}
    </Field>
  )
}

export function Textarea({ label, required, error, hint, className = '', wrapperClassName = '', id, rows = 3, ...props }) {
  const autoId = useId()
  const inputId = id || autoId
  const area = (
    <textarea id={inputId} rows={rows} className={cx('input', error && 'input-error', className)} {...props} />
  )
  if (!label && !error && !hint) return area
  return (
    <Field label={label} required={required} error={error} hint={hint} htmlFor={inputId} className={wrapperClassName}>
      {area}
    </Field>
  )
}

/** Inline error summary for forms with many fields. */
export function FormError({ children }) {
  if (!children) return null
  return (
    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12.5px] font-medium text-rose-700">
      {children}
    </div>
  )
}

export default Input
