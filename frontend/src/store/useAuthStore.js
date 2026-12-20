import { create } from 'zustand'
import { getHubUrl } from '../services/lanSyncService.js'

const TOKEN_KEY = 'pos_admin_token'

export function getApiBase() {
  return getHubUrl()
}

export async function authFetch(path, options = {}) {
  const token = localStorage.getItem(TOKEN_KEY)
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }
  const res = await fetch(`${getApiBase()}${path}`, { ...options, headers })
  if (res.status === 401) {
    useAuthStore.getState().clearSession()
  }
  return res
}

export const useAuthStore = create((set, get) => ({
  token: localStorage.getItem(TOKEN_KEY) || null,
  user: null,
  counter: null,
  expiresAt: null,
  checking: true,

  clearSession: () => {
    localStorage.removeItem(TOKEN_KEY)
    set({ token: null, user: null, counter: null, expiresAt: null, checking: false })
  },

  init: async () => {
    const token = localStorage.getItem(TOKEN_KEY)
    if (!token) {
      set({ checking: false, token: null, user: null })
      return
    }
    try {
      const res = await authFetch('/api/auth/me')
      if (!res.ok) {
        get().clearSession()
        return
      }
      const data = await res.json()
      if (data.user?.role !== 'admin') {
        get().clearSession()
        return
      }
      set({
        token,
        user: data.user,
        counter: data.counter || null,
        expiresAt: data.session?.expires_at || null,
        checking: false,
      })
    } catch {
      set({ checking: false })
    }
  },

  login: async (identifier, password) => {
    const res = await fetch(`${getApiBase()}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password, app_type: 'admin' }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(data.detail || 'Login failed')
    }
    localStorage.setItem(TOKEN_KEY, data.token)
    set({
      token: data.token,
      user: data.user,
      counter: data.counter || null,
      expiresAt: data.expires_at,
      checking: false,
    })
    fetch(`${getApiBase()}/api/sync/state`, { headers: { Authorization: `Bearer ${data.token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        import('./useAppStore.js').then(({ useAppStore }) => {
          if (d?.has_state && d?.state) {
            useAppStore.getState().applyRemoteState(d.state)
          } else if (d) {
            useAppStore.setState({ hydrated: true, syncReady: true })
          }
        })
      })
      .catch(() => {})
    return data
  },

  logout: async () => {
    try {
      await authFetch('/api/auth/logout', { method: 'POST' })
    } catch {
      // ignore network error on logout
    }
    get().clearSession()
  },

  changePassword: async (currentPassword, newPassword) => {
    const res = await authFetch('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.detail || 'Failed to change password')
    return data
  },
}))
