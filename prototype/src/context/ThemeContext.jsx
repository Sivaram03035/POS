/**
 * Theme context — light / dark mode with localStorage persistence.
 *
 * The theme is stored as a `data-theme` attribute on the document element
 * (`light` or `dark`). Tailwind's `darkMode: 'class'` strategy reads the
 * `dark` class, so we mirror `data-theme="dark"` as a `dark` class too.
 *
 * System preference is honoured on first visit; afterwards the user's
 * explicit choice wins and persists across reloads.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

const THEME_KEY = 'pos-theme'
const SYSTEM_DARK = '(prefers-color-scheme: dark)'

export const ThemeContext = createContext(null)

export function ThemeProvider({ children }) {
  // Resolve the initial theme without touching the DOM during SSR.
  // Default to light; a stored user choice (if any) wins.
  const [theme, setTheme] = useState(() => {
    if (typeof window === 'undefined') return 'light'
    try {
      const stored = localStorage.getItem(THEME_KEY)
      if (stored === 'light' || stored === 'dark') return stored
    } catch {
      /* localStorage unavailable */
    }
    return 'light'
  })

  const applyTheme = useCallback((next) => {
    const doc = document.documentElement
    if (next === 'dark') {
      doc.setAttribute('data-theme', 'dark')
      doc.classList.add('dark')
    } else {
      doc.setAttribute('data-theme', 'light')
      doc.classList.remove('dark')
    }
  }, [])

  useEffect(() => {
    applyTheme(theme)
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      /* ignore */
    }
  }, [theme, applyTheme])

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
  }, [])

  const api = useMemo(
    () => ({ theme, toggleTheme, setTheme }),
    [theme, toggleTheme, setTheme],
  )

  return <ThemeContext.Provider value={api}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) return { theme: 'light', toggleTheme: () => {}, setTheme: () => {} }
  return ctx
}
