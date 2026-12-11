/** Date / time helpers — all timestamps are stored as ISO strings. */

export const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

export const MONTHS_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

export function nowISO() {
  return new Date().toISOString()
}

export function todayKey(date = new Date()) {
  const d = new Date(date)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** yyyy-mm-dd in *local* time (not UTC) — used for <input type="date"> and filters. */
export function dateKey(value) {
  if (!value) return ''
  return todayKey(value instanceof Date ? value : new Date(value))
}

export function startOfDay(value) {
  const d = new Date(value)
  d.setHours(0, 0, 0, 0)
  return d
}

export function endOfDay(value) {
  const d = new Date(value)
  d.setHours(23, 59, 59, 999)
  return d
}

export function addDays(value, days) {
  const d = new Date(value)
  d.setDate(d.getDate() + days)
  return d
}

export function addMonths(value, months) {
  const d = new Date(value)
  d.setMonth(d.getMonth() + months)
  return d
}

export function pad(n) {
  return String(n).padStart(2, '0')
}

export function formatDate(value, opts = {}) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return `${pad(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}${
    opts.weekday ? ` (${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]})` : ''
  }`
}

export function formatDateTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  let h = d.getHours()
  const ampm = h >= 12 ? 'PM' : 'AM'
  h = h % 12 || 12
  return `${pad(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${pad(h)}:${pad(
    d.getMinutes(),
  )} ${ampm}`
}

export function formatTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  let h = d.getHours()
  const ampm = h >= 12 ? 'PM' : 'AM'
  h = h % 12 || 12
  return `${pad(h)}:${pad(d.getMinutes())} ${ampm}`
}

export function monthKey(value) {
  const d = new Date(value)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

export function monthLabel(key) {
  const [y, m] = key.split('-')
  return `${MONTHS[Number(m) - 1]} ${String(y).slice(2)}`
}

/** Inclusive list of the last n day keys, oldest first, ending today. */
export function lastNDays(n, from = new Date()) {
  const out = []
  for (let i = n - 1; i >= 0; i -= 1) out.push(todayKey(addDays(from, -i)))
  return out
}

/** Inclusive list of the last n month keys, oldest first. */
export function lastNMonths(n, from = new Date()) {
  const out = []
  for (let i = n - 1; i >= 0; i -= 1) out.push(monthKey(addMonths(from, -i)))
  return out
}

export function isSameDay(a, b) {
  return todayKey(a) === todayKey(b)
}

export function isWithin(value, fromKey, toKey) {
  const d = todayKey(value)
  if (fromKey && d < fromKey) return false
  if (toKey && d > toKey) return false
  return true
}

export function daysUntil(value) {
  if (!value) return null
  const target = startOfDay(value)
  const today = startOfDay(new Date())
  return Math.round((target - today) / 86400000)
}

/** "in 3 days" / "2 days ago" / "today" */
export function relativeDays(value) {
  const n = daysUntil(value)
  if (n === null) return '—'
  if (n === 0) return 'today'
  if (n === 1) return 'tomorrow'
  if (n === -1) return 'yesterday'
  return n > 0 ? `in ${n} days` : `${Math.abs(n)} days ago`
}

export function nowClock() {
  const d = new Date()
  let h = d.getHours()
  const ampm = h >= 12 ? 'PM' : 'AM'
  h = h % 12 || 12
  return `${pad(h)}:${pad(d.getMinutes())} ${ampm}`
}
