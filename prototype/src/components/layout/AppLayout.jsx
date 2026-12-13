import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { AlertCircle } from 'lucide-react'
import Sidebar from './Sidebar.jsx'
import Topbar from './Topbar.jsx'
import { useAppStore } from '../../store/useAppStore.js'
import { setLanguage, t } from '../../utils/language.js'

export default function AppLayout() {
  const [navOpen, setNavOpen] = useState(false)
  const location = useLocation()
  const storageError = useAppStore((s) => s.storageError)
  const language = useAppStore((s) => s.settings.language || 'en')
  setLanguage(language)

  useEffect(() => {
    window.scrollTo({ top: 0 })
    setNavOpen(false)
  }, [location.pathname])

  return (
    <div className="min-h-screen bg-canvas">
      <Sidebar
        open={navOpen}
        onClose={() => setNavOpen(false)}
      />

      {navOpen ? (
        <div
          className="fixed inset-0 z-40 bg-ink-900/40 backdrop-blur-sm lg:hidden"
          onClick={() => setNavOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      <div className="lg:pl-[248px]">
        <Topbar onMenu={() => setNavOpen(true)} />

        {storageError ? (
          <div className="mx-4 mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12.5px] text-rose-700 lg:mx-6">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{storageError}</p>
          </div>
        ) : null}

        <main className="mx-auto w-full max-w-[1600px] px-4 py-5 lg:px-6 lg:py-6">
          <Outlet />
        </main>

        <footer className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center justify-between gap-2 px-4 pb-6 pt-2 text-[10.5px] text-slate-400 lg:px-6">
          <p>{t('Store data is saved locally in this browser.', language)}</p>
          <p className="num">{t("v1.0.0")}</p>
        </footer>
      </div>
    </div>
  )
}
