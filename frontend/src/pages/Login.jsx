import { useEffect, useState } from 'react'
import { Eye, EyeOff, KeyRound, Lock, Search, Server, ShieldCheck, User, Wifi } from 'lucide-react'
import { useAuthStore } from '../store/useAuthStore.js'
import { getHubUrl, setHubUrl } from '../services/lanSyncService.js'
import Button from '../components/common/Button.jsx'
import { t } from '../utils/language.js'

export default function Login() {
  const login = useAuthStore((s) => s.login)
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [serverUrl, setServerUrl] = useState(() => getHubUrl())
  const [serverState, setServerState] = useState({ status: 'idle', message: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [needsSetup, setNeedsSetup] = useState(false)
  const [setupForm, setSetupForm] = useState({
    setup_key: '',
    username: '',
    employee_id: 'EMP-001',
    full_name: '',
    password: '',
  })

  const applyServerUrl = (value) => {
    const normalized = setHubUrl(value)
    setServerUrl(normalized)
    return normalized
  }

  const testServer = async () => {
    const url = applyServerUrl(serverUrl)
    setServerState({ status: 'testing', message: t('Checking server…') })
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
    const timer = controller ? setTimeout(() => controller.abort(), 3000) : null
    try {
      if (typeof fetch === 'undefined') throw new Error(t('Browser fetch unavailable'))
      const res = await fetch(`${url}/api/health`, { signal: controller?.signal })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.status === 'ok') {
        setServerState({ status: 'ok', message: t('Connected to POS server') })
      } else {
        setServerState({
          status: 'error',
          message: data.detail || `${t('Server returned')} ${res.status}`,
        })
      }
    } catch (err) {
      setServerState({
        status: 'error',
        message:
          err?.name === 'AbortError'
            ? t('Server did not respond')
            : err?.message || t('Server unreachable'),
      })
    } finally {
      if (timer) clearTimeout(timer)
    }
  }

  const discoverServer = async () => {
    if (!window.posDesktop?.discoverServers) return
    setServerState({ status: 'testing', message: t('Searching for POS server…') })
    try {
      const servers = (await window.posDesktop.discoverServers()) || []
      if (servers[0]) {
        const url = applyServerUrl(`http://${servers[0].host}:${servers[0].port || 8000}`)
        setServerState({ status: 'ok', message: `${t('Found')} ${servers[0].name || servers[0].host}` })
      } else {
        setServerState({ status: 'error', message: t('No server found — enter the LAN IP') })
      }
    } catch {
      setServerState({ status: 'error', message: t('Discovery failed') })
    }
  }

  useEffect(() => {
    fetch(`${serverUrl}/api/auth/setup-status`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        setNeedsSetup(Boolean(d?.needs_admin_setup))
      })
      .catch(() => {})
  }, [serverUrl])

  const onSetupSubmit = async (e) => {
    e.preventDefault()
    setError('')
    const url = applyServerUrl(serverUrl)
    setLoading(true)
    try {
      const res = await fetch(`${url}/api/auth/setup-admin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(setupForm),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.detail || 'Admin setup failed')
      localStorage.setItem('pos_admin_token', data.token)
      useAuthStore.setState({
        token: data.token,
        user: data.user,
        counter: null,
        expiresAt: data.expires_at,
        checking: false,
      })
    } catch (err) {
      setError(err.message || 'Setup failed')
    } finally {
      setLoading(false)
    }
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    setError('')
    // Save before login so getApiBase() uses this server for authentication.
    applyServerUrl(serverUrl)
    setLoading(true)
    try {
      await login(identifier.trim(), password)
    } catch (err) {
      setError(err.message || 'Invalid credentials')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="card w-full max-w-md p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-800 text-gold-400">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-[18px] font-bold text-pos-text-main">{t('Admin Portal Login')}</h1>
            <p className="text-[12px] text-pos-text-secondary">{t('Sign in with your Admin username or Employee ID')}</p>
          </div>
        </div>

        <div className="mt-6">
          <label className="mb-1 block text-[12px] font-medium text-pos-text-secondary">
            {t('Server IP / URL')}
          </label>
          <div className="relative">
            <Server className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-pos-text-muted" />
            <input
              type="text"
              required
              spellCheck={false}
              autoComplete="off"
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
              onBlur={() => applyServerUrl(serverUrl)}
              placeholder="192.168.1.10:8000"
              aria-label={t('POS server address')}
              className="input pl-9 pr-20"
            />
            <div className="absolute right-2 top-1/2 flex -translate-y-1/2 gap-1">
              {typeof window !== 'undefined' && window.posDesktop?.discoverServers && (
                <button
                  type="button"
                  aria-label={t('Find POS server')}
                  title={t('Find POS server')}
                  onClick={discoverServer}
                  className="rounded-md p-1 text-pos-text-muted hover:bg-pos-surface-elevated hover:text-pos-primary"
                >
                  <Search className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                aria-label={t('Test server connection')}
                title={t('Test server connection')}
                onClick={testServer}
                className="rounded-md p-1 text-pos-text-muted hover:bg-pos-surface-elevated hover:text-pos-primary"
              >
                <Wifi className="h-4 w-4" />
              </button>
            </div>
          </div>
          <p className="mt-1 text-[11px] text-pos-text-secondary">
            {t('LAN IP of the PC running POS services. Saved on this terminal.')}
          </p>
          {serverState.status === 'ok' && (
            <p className="mt-1 text-[11px] text-pos-success">{serverState.message}</p>
          )}
          {serverState.status === 'error' && (
            <p className="mt-1 text-[11px] text-red-500">{serverState.message}</p>
          )}
          {serverState.status === 'testing' && (
            <p className="mt-1 text-[11px] text-pos-text-muted">{serverState.message}</p>
          )}
        </div>

        {needsSetup ? (
          <form onSubmit={onSetupSubmit} className="mt-4 space-y-3">
            <div className="rounded-lg border border-pos-primary/30 bg-pos-primary/5 px-3 py-2 text-[12px] text-pos-text-secondary">
              {t('No Admin account exists yet. Enter the backend Setup Key to create the first Admin.')}
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-pos-text-secondary">{t('Setup Key')}</label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-pos-text-muted" />
                <input
                  type="password"
                  required
                  autoFocus
                  value={setupForm.setup_key}
                  onChange={(e) => setSetupForm((f) => ({ ...f, setup_key: e.target.value }))}
                  placeholder="ADMIN_SETUP_KEY"
                  className="input pl-9"
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input className="input" required placeholder="Username" value={setupForm.username} onChange={(e) => setSetupForm((f) => ({ ...f, username: e.target.value }))} />
              <input className="input" required placeholder="Employee ID" value={setupForm.employee_id} onChange={(e) => setSetupForm((f) => ({ ...f, employee_id: e.target.value }))} />
            </div>
            <input className="input" required placeholder="Full name" value={setupForm.full_name} onChange={(e) => setSetupForm((f) => ({ ...f, full_name: e.target.value }))} />
            <input className="input" type="password" required minLength={6} placeholder="Password (min 6 chars)" value={setupForm.password} onChange={(e) => setSetupForm((f) => ({ ...f, password: e.target.value }))} />
            {error && (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-500">{error}</div>
            )}
            <Button type="submit" variant="primary" className="w-full" disabled={loading}>
              {loading ? t('Creating Admin…') : t('Create First Admin')}
            </Button>
          </form>
        ) : (
          <form onSubmit={onSubmit} className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-[12px] font-medium text-pos-text-secondary">
                {t('Username or Employee ID')}
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-pos-text-muted" />
                <input
                  type="text"
                  required
                  autoFocus
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="admin or EMP-001"
                  className="input pl-9"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-pos-text-secondary">
                {t('Password')}
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-pos-text-muted" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="input pl-9 pr-9"
                />
                <button
                  type="button"
                  aria-label={showPassword ? t('Hide password') : t('Show password')}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-pos-text-muted hover:text-pos-text-main"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-500">
                {error}
              </div>
            )}

            <Button type="submit" variant="primary" className="w-full" disabled={loading}>
              {loading ? t('Signing in…') : t('Sign in to Admin')}
            </Button>
          </form>
        )}
      </div>
    </div>
  )
}
