/**
 * LAN / WiFi real-time synchronization client for Admin & Biller terminals.
 *
 * Automatically derives the sync hub URL from `window.location.hostname:8000`
 * (so opening http://192.168.x.x:5174 from a tablet on WiFi connects straight
 * to http://192.168.x.x:8000) unless overridden in localStorage.
 * Safe in SSR / jsdom environments where browser WebSocket/fetch may be absent.
 */

const HUB_URL_STORAGE_KEY = 'pos.lan.hubUrl'

export function defaultHubUrl() {
  if (typeof window === 'undefined' || !window.location?.hostname) {
    return 'http://localhost:8000'
  }
  const host = window.location.hostname || 'localhost'
  return `http://${host}:8000`
}

export function getHubUrl() {
  try {
    const saved = typeof localStorage !== 'undefined'
      ? (localStorage.getItem(HUB_URL_STORAGE_KEY) || localStorage.getItem('pos_lan_url'))
      : ''
    if (saved) {
      const clean = String(saved).trim().replace(/\/+$/, '')
      if (clean) return /^https?:\/\//i.test(clean) ? clean : `http://${clean}`
    }
  } catch {
    /* ignore */
  }
  return defaultHubUrl()
}

function normalizeServerUrl(url) {
  const raw = String(url || '').trim().replace(/\/+$/, '')
  if (!raw) return ''
  let value = /^https?:\/\//i.test(raw) ? raw : `http://${raw}`
  try {
    const parsed = new URL(value)
    if (!parsed.port) parsed.port = parsed.protocol === 'https:' ? '443' : '8000'
    parsed.pathname = ''
    parsed.search = ''
    parsed.hash = ''
    return parsed.toString().replace(/\/+$/, '')
  } catch {
    return value
  }
}

export function setHubUrl(url) {
  const clean = normalizeServerUrl(url)
  try {
    if (typeof localStorage !== 'undefined') {
      if (!clean) localStorage.removeItem(HUB_URL_STORAGE_KEY)
      else localStorage.setItem(HUB_URL_STORAGE_KEY, clean)
    }
    if (clean && typeof window !== 'undefined' && window.posDesktop?.saveConfig) {
      const parsed = new URL(clean)
      window.posDesktop.saveConfig({
        serverHost: parsed.hostname,
        serverPort: Number(parsed.port || (parsed.protocol === 'https:' ? 443 : 8000)),
        serverConfigured: true,
      }).catch(() => {})
    }
  } catch {
    /* ignore */
  }
  return clean || defaultHubUrl()
}

export async function hydrateHubUrlFromDesktop() {
  if (typeof window === 'undefined' || !window.posDesktop?.getConfig) return getHubUrl()
  try {
    const cfg = await window.posDesktop.getConfig()
    let host = String(cfg?.serverHost || '').trim()
    if (/^https?:\/\//i.test(host)) {
      host = new URL(host).hostname
    } else {
      host = host.split('/')[0].split(':')[0]
    }
    if (host) {
      const port = Number(cfg.serverPort) || 8000
      const url = `${cfg.serverProtocol === 'https' ? 'https' : 'http'}://${host}:${port}`
      // The packaged desktop config is authoritative: a stale localhost value
      // in localStorage must not keep a remote biller from reaching the server.
      if (typeof localStorage !== 'undefined') localStorage.setItem(HUB_URL_STORAGE_KEY, url)
      return url
    }
  } catch {
    /* ignore */
  }
  return getHubUrl()
}

if (typeof window !== 'undefined' && window.posDesktop?.getConfig) {
  hydrateHubUrlFromDesktop()
}

function toWsUrl(httpUrl, role, name) {
  const wsBase = httpUrl.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:')
  const params = new URLSearchParams({ role, name })
  return `${wsBase}/ws/sync?${params.toString()}`
}

export function createLanSyncClient({
  role = 'admin',
  getTerminalName = () => (role === 'admin' ? 'Admin Terminal' : 'Biller Counter'),
  onRemoteState,
  onSeedRequested,
  onStatusChange,
}) {
  let ws = null
  let reconnectTimer = null
  let pingTimer = null
  let pushTimer = null
  let clientId = null
  let started = false
  let stopped = false

  const status = {
    connected: false,
    connecting: false,
    hubUrl: getHubUrl(),
    version: 0,
    lanIps: [],
    terminals: [],
    lastSyncAt: null,
    error: null,
  }

  const emitStatus = (patch = {}) => {
    Object.assign(status, patch)
    onStatusChange?.({ ...status })
  }

  const clearTimers = () => {
    if (reconnectTimer) clearTimeout(reconnectTimer)
    if (pingTimer) clearInterval(pingTimer)
    if (pushTimer) clearTimeout(pushTimer)
    reconnectTimer = null
    pingTimer = null
    pushTimer = null
  }

  const connect = () => {
    if (typeof window === 'undefined' || typeof WebSocket === 'undefined' || stopped) return
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return

    const hubUrl = getHubUrl()
    emitStatus({ hubUrl, connecting: true, error: null })

    try {
      const socket = new WebSocket(toWsUrl(hubUrl, role, getTerminalName()))
      ws = socket

      socket.onopen = () => {
        emitStatus({ connected: true, connecting: false, error: null })
        pingTimer = setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) {
            try {
              socket.send('ping')
            } catch {
              /* ignore */
            }
          }
        }, 20000)
      }

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data)
          if (msg.event === 'pong') return
          if (msg.client_id) clientId = msg.client_id
          if (msg.lan_ips) emitStatus({ lanIps: msg.lan_ips })
          if (msg.terminals) emitStatus({ terminals: msg.terminals })

          if (msg.event === 'hello') {
            emitStatus({
              version: msg.version || 0,
              lanIps: msg.lan_ips || [],
              terminals: msg.terminals || [],
              lastSyncAt: new Date().toISOString(),
            })
            if (msg.has_state && msg.state) {
              onRemoteState?.(msg.state, { reason: 'hello', version: msg.version })
            } else if (!msg.has_state) {
              onSeedRequested?.()
            }
          } else if (msg.event === 'state_sync' && msg.state) {
            emitStatus({
              version: msg.version || status.version,
              lastSyncAt: msg.updated_at || new Date().toISOString(),
            })
            onRemoteState?.(msg.state, { reason: 'state_sync', version: msg.version })
          } else if (msg.event === 'terminals_changed') {
            emitStatus({ terminals: msg.terminals || [] })
          }
        } catch {
          /* ignore malformed frames */
        }
      }

      socket.onerror = () => {
        emitStatus({ error: 'LAN sync server unreachable' })
      }

      socket.onclose = () => {
        if (pingTimer) clearInterval(pingTimer)
        pingTimer = null
        ws = null
        emitStatus({ connected: false, connecting: false })
        if (!stopped) {
          reconnectTimer = setTimeout(connect, 4000)
        }
      }
    } catch (err) {
      emitStatus({ connected: false, connecting: false, error: err?.message || 'Connection failed' })
      if (!stopped) {
        reconnectTimer = setTimeout(connect, 5000)
      }
    }
  }

  const start = () => {
    if (started) return
    started = true
    stopped = false
    connect()
  }

  const reconnect = (newUrl) => {
    if (newUrl !== undefined) setHubUrl(newUrl)
    stopped = false
    clearTimers()
    if (ws) {
      try {
        ws.close()
      } catch {
        /* ignore */
      }
      ws = null
    }
    connect()
  }

  const stop = () => {
    stopped = true
    started = false
    clearTimers()
    if (ws) {
      try {
        ws.close()
      } catch {
        /* ignore */
      }
      ws = null
    }
  }

  const postJson = async (path, body) => {
    if (typeof fetch === 'undefined') return { ok: false, offline: true }
    const hubUrl = getHubUrl()
    try {
      const token = typeof localStorage !== 'undefined' ? localStorage.getItem('pos_biller_token') : null
      const headers = { 'Content-Type': 'application/json' }
      if (token) headers.Authorization = `Bearer ${token}`
      const res = await fetch(`${hubUrl}${path}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ ...body, clientId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        return { ok: false, status: res.status, error: data.detail || data.error || 'Sync failed' }
      }
      emitStatus({
        version: data.version || status.version,
        lastSyncAt: new Date().toISOString(),
        error: null,
      })
      return { ok: true, ...data }
    } catch (err) {
      return { ok: false, offline: true, error: err?.message || 'LAN hub offline' }
    }
  }

  const seedState = (state, force = false) => postJson('/api/sync/seed', { state, force })

  const pushAdminStateDebounced = (getSnapshot) => {
    if (!status.connected) return
    if (pushTimer) clearTimeout(pushTimer)
    pushTimer = setTimeout(async () => {
      const state = getSnapshot()
      await postJson('/api/sync/admin-state', { state })
    }, 300)
  }

  return {
    start,
    stop,
    reconnect,
    getStatus: () => ({ ...status }),
    seedState,
    pushAdminStateDebounced,
    postJson,
  }
}
