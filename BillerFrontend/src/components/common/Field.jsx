import { useEffect, useId } from 'react'
import { cx } from '../../utils/cx.js'
import { useLanguage } from '../../hooks/useLanguage.js'
import { localizedChildren } from '../../utils/localizedChildren.js'
import { t } from '../../utils/language.js'

/** Label + control + hint/error wrapper used by every form in the app. */
export function Field({ label, required, error, hint, htmlFor, className = '', children }) {
  const language = useLanguage()
  return (
    <div className={className}>
      {label ? (
        <label className={cx('label', required && 'label-req')} htmlFor={htmlFor}>
          {localizedChildren(label, language)}
        </label>
      ) : null}
      {children}
      {error ? <p className="field-error">{localizedChildren(error, language)}</p> : hint ? <p className="mt-1 text-[11.5px] text-pos-text-secondary">{localizedChildren(hint, language)}</p> : null}
    </div>
  )
}

export function Input({ label, required, error, hint, className = '', wrapperClassName = '', id, ...props }) {
  const autoId = useId()
  const inputId = id || autoId
  const language = useLanguage()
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
      aria-label={typeof props['aria-label'] === 'string' ? t(props['aria-label'], language) : props['aria-label']}
      placeholder={typeof props.placeholder === 'string' ? t(props.placeholder, language) : props.placeholder}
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
  const language = useLanguage()
  const select = (
    <select
      id={selectId}
      className={cx('select', error && 'input-error', className)}
      aria-invalid={error ? 'true' : undefined}
      {...props}
      aria-label={typeof props['aria-label'] === 'string' ? t(props['aria-label'], language) : props['aria-label']}
    >
      {localizedChildren(children, language)}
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
  const language = useLanguage()
  const area = (
    <textarea
      id={inputId}
      rows={rows}
      className={cx('input', error && 'input-error', className)}
      {...props}
      aria-label={typeof props['aria-label'] === 'string' ? t(props['aria-label'], language) : props['aria-label']}
      placeholder={typeof props.placeholder === 'string' ? t(props.placeholder, language) : props.placeholder}
    />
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
    <div className="rounded-lg border border-pos-danger bg-pos-danger-bg px-3 py-2 text-[12.5px] font-medium text-pos-danger">
      {children}
    </div>
  )
}

export default Input
