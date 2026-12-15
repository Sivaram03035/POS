import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { cx } from '../utils/cx.js'
import { useLanguage } from '../hooks/useLanguage.js'
import { t } from '../utils/language.js'

const ToastContext = createContext(null)

const ICONS = {
  success: CheckCircle2,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
}

const TONES = {
  success: 'border-pos-primary/20 bg-pos-surface text-pos-primary',
  error: 'border-pos-danger bg-pos-surface text-pos-danger',
  warning: 'border-pos-warning bg-pos-surface text-pos-warning',
  info: 'border-pos-primary/30 bg-pos-surface text-pos-primary',
}

let seq = 0

export function ToastProvider({ children }) {
  const language = useLanguage()
  const [toasts, setToasts] = useState([])
  const timers = useRef(new Map())

  const dismiss = useCallback((id) => {
    setToasts((list) => list.filter((t) => t.id !== id))
    const timer = timers.current.get(id)
    if (timer) clearTimeout(timer)
    timers.current.delete(id)
  }, [])

  const toast = useCallback(
    ({ title, message, type = 'success', duration = 4200 }) => {
      const id = ++seq
      setToasts((list) => [...list.slice(-3), { id, title, message, type }])
      const timer = setTimeout(() => dismiss(id), duration)
      timers.current.set(id, timer)
      return id
    },
    [dismiss],
  )

  const api = useMemo(
    () => ({
      toast,
      success: (title, message) => toast({ title, message, type: 'success' }),
      error: (title, message) => toast({ title, message, type: 'error', duration: 6000 }),
      warning: (title, message) => toast({ title, message, type: 'warning', duration: 5500 }),
      info: (title, message) => toast({ title, message, type: 'info' }),
      dismiss,
    }),
    [toast, dismiss],
  )

  useEffect(() => () => timers.current.forEach((t) => clearTimeout(t)), [])

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[90] flex w-[min(92vw,380px)] flex-col gap-2">
        {toasts.map((item) => {
          const Icon = ICONS[item.type] || Info
          return (
            <div
              key={item.id}
              role="status"
              className={cx(
                'pointer-events-auto flex animate-slide-in-right items-start gap-2.5 rounded-lg border px-3.5 py-3 shadow-float',
                TONES[item.type] || TONES.info,
              )}
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-pos-text-main">{t(item.title, language)}</p>
                {item.message ? <p className="mt-0.5 text-[12px] leading-snug text-pos-text-secondary">{t(item.message, language)}</p> : null}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="rounded p-0.5 text-pos-text-muted hover:bg-pos-surface-elevated hover:text-pos-text-secondary"
                aria-label={t("Dismiss notification")}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>')
  return ctx
}
