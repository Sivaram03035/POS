import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { AlertCircle, Bell, LogOut, Sun, Moon, User } from 'lucide-react'
import Sidebar from './Sidebar.jsx'
import Topbar from './Topbar.jsx'
import { useAppStore } from '../../store/useAppStore.js'
import { setLanguage, t } from '../../utils/language.js'
import { useTheme } from '../../context/ThemeContext.jsx'

export default function AppLayout() {
  const [navOpen, setNavOpen] = useState(false)
  const location = useLocation()
  const { theme, toggleTheme } = useTheme()
  const storageError = useAppStore((s) => s.storageError)
  const language = useAppStore((s) => s.settings.language || 'en')
  setLanguage(language)

  useEffect(() => {
    window.scrollTo({ top: 0 })
    setNavOpen(false)
  }, [location.pathname])

  return (
    <div className="min-h-screen bg-pos-bg">
      <Sidebar open={navOpen} onClose={() => setNavOpen(false)} />

      {navOpen ? (
        <div
          className="fixed inset-0 z-40 bg-black/30 backdrop-blur-sm lg:hidden"
          onClick={() => setNavOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      <div className="lg:pl-[256px]">
        <Topbar onMenu={() => setNavOpen(true)} theme={theme} toggleTheme={toggleTheme} />

        {storageError ? (
          <div className="mx-4 mt-3 flex items-start gap-2 rounded-lg border border-pos-danger bg-pos-danger-bg px-3 py-2 text-[12.5px] text-pos-danger lg:mx-6">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{storageError}</p>
          </div>
        ) : null}

        <main className="mx-auto w-full max-w-[1700px] px-4 py-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>

        <footer className="mx-auto flex w-full max-w-[1700px] flex-wrap items-center justify-between gap-2 px-4 pb-8 pt-4 text-[10.5px] text-pos-text-muted lg:px-8">
          <p>{t('Store data is saved locally in this browser.', language)}</p>
          <p>© {new Date().getFullYear()} Fenrora Technologies. All rights reserved.</p>
        </footer>
      </div>
    </div>
  )
}
