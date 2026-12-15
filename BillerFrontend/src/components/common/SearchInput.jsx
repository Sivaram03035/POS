import { forwardRef, useEffect, useMemo, useState } from 'react'
import { Search, X } from 'lucide-react'
import { cx } from '../../utils/cx.js'
import { useLanguage } from '../../hooks/useLanguage.js'
import { t } from '../../utils/language.js'

/** Search box with clear button and optional keycap hint. */
const SearchInput = forwardRef(function SearchInput(
  {
    value,
    onChange,
    placeholder = 'Search…',
    className = '',
    inputClassName = '',
    autoFocus = false,
    hint,
    id,
    onKeyDown,
    ...props
  },
  ref,
) {
  const language = useLanguage()
  const [local, setLocal] = useState(value || '')
  useEffect(() => setLocal(value || ''), [value])
  const showClear = local.length > 0
  return (
    <div className={cx('relative', className)}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-pos-text-muted" />
      <input
        id={id}
        ref={ref}
        type="search"
        value={local}
        autoFocus={autoFocus}
        placeholder={t(placeholder, language)}
        onChange={(e) => {
          setLocal(e.target.value)
          onChange?.(e.target.value)
        }}
        onKeyDown={onKeyDown}
        className={cx(
          'input pl-8 pr-16 [&::-webkit-search-cancel-button]:appearance-none',
          inputClassName,
        )}
        {...props}
      />
      <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
        {showClear ? (
          <button
            type="button"
            onClick={() => {
              setLocal('')
              onChange?.('')
            }}
            className="rounded p-0.5 text-pos-text-muted hover:bg-pos-surface-elevated hover:text-pos-text-secondary"
            aria-label={t('Clear search', language)}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
        {hint && !showClear ? <span className="kbd">{hint}</span> : null}
      </div>
    </div>
  )
})

export default SearchInput

/** Client-side pagination + memoised page slice. */
export function usePagination(items, pageSize = 10) {
  const [page, setPage] = useState(1)
  const total = items?.length || 0
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])
  useEffect(() => {
    setPage(1)
  }, [total])
  const pageRows = useMemo(
    () => (items || []).slice((page - 1) * pageSize, page * pageSize),
    [items, page, pageSize],
  )
  return { page, setPage, totalPages, pageRows, total }
}
