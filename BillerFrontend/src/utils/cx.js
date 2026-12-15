/** Tiny class-name joiner (no dependency). */
export function cx(...parts) {
  return parts
    .flat(Infinity)
    .filter(Boolean)
    .map((p) => String(p).trim())
    .filter(Boolean)
    .join(' ')
}

export function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n))
}

export function titleize(value) {
  return String(value || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

export function initials(name) {
  return String(name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('')
}
