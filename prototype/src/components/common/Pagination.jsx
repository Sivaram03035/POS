import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cx } from '../../utils/cx.js'
import { useLanguage } from '../../hooks/useLanguage.js'
import { t } from '../../utils/language.js'

function pageWindow(page, total, span = 2) {
  const pages = new Set([1, total, page])
  for (let i = 1; i <= span; i += 1) {
    if (page - i >= 1) pages.add(page - i)
    if (page + i <= total) pages.add(page + i)
  }
  const sorted = [...pages].sort((a, b) => a - b)
  const out = []
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push('…')
    out.push(p)
  })
  return out
}

export default function Pagination({ page, totalPages, onChange, total, pageSize, label = 'records' }) {
  const language = useLanguage()
  if (totalPages <= 1 && total === undefined) return null
  const from = total ? (page - 1) * pageSize + 1 : 0
  const to = total ? Math.min(total, page * pageSize) : 0
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5">
      <p className="text-[11.5px] text-slate-500">
        {total ? (
          <>
            {t('Showing', language)} <span className="font-semibold text-slate-700">{from}–{to}</span> {t('of', language)}{' '}
            <span className="font-semibold text-slate-700">{total}</span> {t(label, language)}
          </>
        ) : null}
      </p>
      <div className="flex items-center gap-1">
        <button
          type="button"
          className="btn-icon h-7 w-7"
          onClick={() => onChange(page - 1)}
          disabled={page <= 1}
          aria-label={t('Previous page', language)}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        {pageWindow(page, totalPages).map((p, i) =>
          p === '…' ? (
            <span key={`gap-${i}`} className="px-1 text-[12px] text-slate-400">
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onChange(p)}
              className={cx(
                'h-7 min-w-7 rounded-md px-1.5 text-[12px] font-semibold transition-colors',
                p === page ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-100',
              )}
            >
              {p}
            </button>
          ),
        )}
        <button
          type="button"
          className="btn-icon h-7 w-7"
          onClick={() => onChange(page + 1)}
          disabled={page >= totalPages}
          aria-label={t('Next page', language)}
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
