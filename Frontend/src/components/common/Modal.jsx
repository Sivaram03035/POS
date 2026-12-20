import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cx } from '../../utils/cx.js'

let openModalCount = 0
import { useLanguage } from '../../hooks/useLanguage.js'
import { t } from '../../utils/language.js'

const SIZES = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-3xl',
  xl: 'max-w-5xl',
  full: 'max-w-6xl',
}

/**
 * Accessible-ish modal: ESC to close, backdrop click, body scroll lock and
 * focus moved into the panel. Rendered in a portal above the app shell.
 */
export default function Modal({
  open,
  onClose,
  title,
  description,
  size = 'md',
  children,
  footer,
  closeOnBackdrop = true,
  className = '',
  bodyClassName = '',
}) {
  const panelRef = useRef(null)
  const language = useLanguage()
  const translatedTitle = typeof title === 'string' ? t(title, language) : title
  const translatedDescription = typeof description === 'string' ? t(description, language) : description

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', onKey)
    openModalCount += 1
    document.body.style.overflow = 'hidden'
    // Focus the auto-focus element if present, otherwise the panel itself,
    // but never steal focus from an element that already has it.
    const panel = panelRef.current
    const autoFocusEl = panel?.querySelector('[autoFocus]') || panel?.querySelector('[data-modal-autofocus]')
    if (autoFocusEl) {
      autoFocusEl.focus()
    } else if (panel && !panel.contains(document.activeElement)) {
      panel.focus()
    }
    return () => {
      document.removeEventListener('keydown', onKey)
      openModalCount = Math.max(0, openModalCount - 1)
      if (openModalCount === 0) {
        document.body.style.overflow = ''
      }
    }
  }, [open, onClose])

  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto p-4 pt-[6vh] sm:p-6 sm:pt-[8vh]">
      <div
        className="fixed inset-0 bg-ink-900/45 backdrop-blur-[2px] animate-fade-in"
        onClick={closeOnBackdrop ? onClose : undefined}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={typeof translatedTitle === 'string' ? translatedTitle : t('Dialog', language)}
        className={cx(
          'relative z-10 w-full animate-slide-up rounded-xl border border-pos-border bg-pos-surface shadow-float outline-none',
          SIZES[size] || SIZES.md,
          className,
        )}
      >
        {(title || onClose) && (
          <div className="flex items-start justify-between gap-4 border-b border-pos-border px-5 py-4">
            <div>
              {translatedTitle ? <h2 className="text-[15.5px] font-semibold text-pos-text-main">{translatedTitle}</h2> : null}
              {translatedDescription ? <p className="mt-0.5 text-[12.5px] text-pos-text-secondary">{translatedDescription}</p> : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="btn-icon -mr-1 h-8 w-8 shrink-0 border-transparent bg-transparent"
              aria-label={t('Close dialog', language)}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        <div className={cx('max-h-[72vh] overflow-y-auto px-5 py-4', bodyClassName)}>{children}</div>
        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2 rounded-b-xl border-t border-pos-border bg-pos-surface-elevated/70 px-5 py-3.5">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  )
}
