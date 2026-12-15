import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { AlertCircle, Lock, Unlock } from 'lucide-react'
import Sidebar from './Sidebar.jsx'
import Topbar from './Topbar.jsx'
import Button from '../common/Button.jsx'
import { Input } from '../common/Field.jsx'
import { useAppStore } from '../../store/useAppStore.js'
import { setLanguage, t } from '../../utils/language.js'
import { useTheme } from '../../context/ThemeContext.jsx'

export default function AppLayout() {
  const [navOpen, setNavOpen] = useState(false)
  const location = useLocation()
  const { theme, toggleTheme } = useTheme()
  const storageError = useAppStore((s) => s.storageError)
  const language = useAppStore((s) => s.settings.language || 'en')
  const storeName = useAppStore((s) => s.settings.storeName || 'Store')
  const shift = useAppStore((s) => s.shift)
  const unlockShift = useAppStore((s) => s.unlockShift)
  const updateShiftIdentity = useAppStore((s) => s.updateShiftIdentity)
  const [billerInput, setBillerInput] = useState(shift?.billerName || 'Cashier 1')
  const [counterInput, setCounterInput] = useState(shift?.counterName || 'Counter 1')

  setLanguage(language)

  useEffect(() => {
    window.scrollTo({ top: 0 })
    setNavOpen(false)
  }, [location.pathname])

  useEffect(() => {
    setBillerInput(shift?.billerName || 'Cashier 1')
    setCounterInput(shift?.counterName || 'Counter 1')
  }, [shift?.billerName, shift?.counterName, shift?.locked])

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

      <div className="lg:pl-[240px]">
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
          <p>{storeName} · Biller Counter Terminal (synced over LAN/WiFi)</p>
          <p>© {new Date().getFullYear()} Fenrora Technologies. All rights reserved.</p>
        </footer>
      </div>

      {shift?.locked ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="card w-full max-w-md p-6 shadow-pos-lg">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-pos-primary-light text-pos-primary">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-[17px] font-bold text-pos-text-main">Counter Locked</h2>
                <p className="text-[12px] text-pos-text-secondary">
                  Confirm biller & counter name to resume billing at {storeName}.
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-3">
              <Input
                label="Biller / Cashier name"
                value={billerInput}
                onChange={(e) => setBillerInput(e.target.value)}
                placeholder="e.g. Arun, Priya"
              />
              <Input
                label="Counter name"
                value={counterInput}
                onChange={(e) => setCounterInput(e.target.value)}
                placeholder="e.g. Counter 1"
              />
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <Button variant="secondary" onClick={unlockShift}>
                Resume as {shift.billerName}
              </Button>
              <Button
                variant="primary"
                icon={Unlock}
                onClick={() => updateShiftIdentity({ billerName: billerInput, counterName: counterInput })}
              >
                Unlock counter
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
