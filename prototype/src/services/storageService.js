/**
 * LocalStorage persistence + JSON backup helpers.
 *
 * NOTE: LocalStorage is a demo store, not a production database. It is roughly
 * 5 MB per origin in Chrome/Edge and is wiped when site data is cleared.
 */
import { nowISO } from '../utils/date.js'

export const STORAGE_KEY = 'aaliya.department-store.v1'
export const BACKUP_APP = 'aaliya-department-store-pos'
export const BACKUP_VERSION = 1

export const PERSISTED_KEYS = [
  'schemaVersion',
  'seeded',
  'demo',
  'products',
  'categories',
  'customers',
  'suppliers',
  'purchases',
  'sales',
  'returns',
  'stockMovements',
  'parkedBills',
  'companies',
  'activeCompanyId',
  'expenseCategories',
  'paymentTypes',
  'expenses',
  'incomes',
  'documents',
  'payments',
  'settings',
  'counters',
  'meta',
]

export function snapshotState(state) {
  const out = {}
  PERSISTED_KEYS.forEach((k) => {
    if (state[k] !== undefined) out[k] = state[k]
  })
  return out
}

let writeTimer = null
let lastError = null

/** Debounced write — keeps typing in forms from hammering LocalStorage. */
export function writeStoredState(state, { immediate = false, onError = null, onSuccess = null } = {}) {
  const payload = snapshotState(state)
  const commit = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
      lastError = null
      if (onSuccess) onSuccess()
      return { ok: true }
    } catch (err) {
      lastError = err?.name === 'QuotaExceededError'
        ? 'Browser storage is full. Export a JSON backup, then reset demo data or remove products.'
        : `Could not save data: ${err?.message || err}`
      if (onError) onError(lastError)
      return { ok: false, error: lastError }
    }
  }
  if (immediate) {
    clearTimeout(writeTimer)
    return commit()
  }
  clearTimeout(writeTimer)
  writeTimer = setTimeout(commit, 250)
  return { ok: true, queued: true }
}

export function readStoredState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch (err) {
    console.warn('Stored demo data is unreadable, starting fresh.', err)
    return null
  }
}

export function clearStoredState() {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* ignore */
  }
}

export function lastStorageError() {
  return lastError
}

export function storageInfo() {
  let bytes = 0
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || ''
    bytes = new Blob([raw]).size
  } catch {
    bytes = 0
  }
  return {
    bytes,
    kb: Math.round((bytes / 1024) * 10) / 10,
    mb: Math.round((bytes / (1024 * 1024)) * 100) / 100,
    approxLimitMb: 5,
    percent: Math.min(100, Math.round((bytes / (5 * 1024 * 1024)) * 1000) / 10),
  }
}

/* ------------------------------------------------------------- backup io */
export function buildBackup(state) {
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exported_at: nowISO(),
    store: state.settings?.storeName || 'Department Store',
    counts: {
      products: state.products?.length || 0,
      sales: state.sales?.length || 0,
      purchases: state.purchases?.length || 0,
      customers: state.customers?.length || 0,
    },
    data: snapshotState(state),
  }
}

export function validateBackup(obj) {
  if (!obj || typeof obj !== 'object') return { ok: false, error: 'File does not contain a JSON object' }
  const data = obj.app === BACKUP_APP ? obj.data : obj
  if (!data || typeof data !== 'object') return { ok: false, error: 'Backup is missing its data section' }
  if (!Array.isArray(data.products)) return { ok: false, error: 'Backup has no product list' }
  if (data.settings && typeof data.settings !== 'object') return { ok: false, error: 'Backup settings are malformed' }
  const arrays = [
    'categories',
    'customers',
    'suppliers',
    'sales',
    'purchases',
    'returns',
    'stockMovements',
    'companies',
    'expenseCategories',
    'paymentTypes',
    'expenses',
    'incomes',
    'documents',
    'payments',
  ]
  for (const key of arrays) {
    if (data[key] !== undefined && !Array.isArray(data[key])) {
      return { ok: false, error: `Backup "${key}" section is malformed` }
    }
  }
  return { ok: true, data }
}

export function downloadJSON(filename, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2500)
}

export function readJSONFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read the selected file'))
    reader.onload = () => {
      try {
        resolve(JSON.parse(String(reader.result)))
      } catch {
        reject(new Error('That file is not valid JSON'))
      }
    }
    reader.readAsText(file)
  })
}

export function backupFilename(prefix = 'aaliya-pos-backup') {
  const d = new Date()
  return `${prefix}-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}.json`
}

/** Suggested filename for a demo data reset. */
export function csvSafe(value) {
  return String(value ?? '').replace(/[\\/:*?"<>|]+/g, '-')
}
