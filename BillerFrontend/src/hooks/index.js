import { useEffect, useRef, useState } from 'react'
import { isEditableTarget } from '../utils/print.js'

export function useDebounced(value, delay = 220) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return debounced
}

/** Ticking clock for the top bar. */
export function useClock(intervalMs = 30000) {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}

/**
 * USB HID barcode scanner support (keyboard wedge).
 * Keystrokes arriving faster than `maxGap` ms are treated as one scan and the
 * pending Enter finalises it. Ignored while typing in a text field so normal
 * typing never adds products by accident.
 */
export function useBarcodeScanner(onScan, { enabled = true, minLength = 4, maxGap = 90 } = {}) {
  const buffer = useRef('')
  const lastKey = useRef(0)
  const handler = useRef(onScan)
  const [lastScan, setLastScan] = useState(null)
  handler.current = onScan

  useEffect(() => {
    if (!enabled) return undefined
    const onKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (isEditableTarget(e.target)) return
      const now = Date.now()
      if (now - lastKey.current > maxGap) buffer.current = ''
      lastKey.current = now
      if (e.key === 'Enter') {
        const code = buffer.current
        buffer.current = ''
        if (code.length >= minLength) {
          e.preventDefault()
          setLastScan({ code, at: now })
          handler.current?.(code)
        }
        return
      }
      if (e.key.length === 1 && /[0-9a-zA-Z-]/.test(e.key)) {
        buffer.current += e.key
        if (buffer.current.length > 64) buffer.current = buffer.current.slice(-64)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [enabled, minLength, maxGap])

  return { lastScan }
}

/** Persist a value in LocalStorage (used for UI preferences only). */
export function useLocalPref(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw === null ? initial : JSON.parse(raw)
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* ignore */
    }
  }, [key, value])
  return [value, setValue]
}
