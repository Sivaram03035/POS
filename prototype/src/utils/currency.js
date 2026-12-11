/**
 * Money helpers.
 *
 * Convention used across the whole prototype: every monetary value stored in
 * state / LocalStorage / demo data is an INTEGER number of paise (1/100 INR).
 * UI code formats paise for display and converts user input back to paise.
 * This keeps GST, discounts and split payments free of floating point drift.
 */

export const PAISE = 100

/** Convert a rupee amount (number or numeric string) into integer paise. */
export function toPaise(rupees) {
  const n = typeof rupees === 'string' ? Number(rupees.replace(/[₹,\s]/g, '')) : Number(rupees)
  if (!Number.isFinite(n)) return 0
  return Math.round(n * PAISE)
}

/** Convert integer paise to a rupee number (for inputs). */
export function toRupees(paise) {
  return Math.round(Number(paise) || 0) / PAISE
}

/** Multiply a paise amount by a decimal quantity, rounding half-up. */
export function mulPaise(paise, qty) {
  return Math.round((Number(paise) || 0) * (Number(qty) || 0))
}

/** Percentage of a paise amount, rounded half-up. */
export function pctPaise(paise, percent) {
  return Math.round(((Number(paise) || 0) * (Number(percent) || 0)) / 100)
}

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const inrCompact = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  notation: 'compact',
  maximumFractionDigits: 1,
})

const num0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
const num2 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 })

/** ₹1,23,456.78 for an integer paise amount. */
export function fmtINR(paise) {
  if (!Number.isFinite(Number(paise))) return '₹0.00'
  return inr.format((Number(paise) || 0) / PAISE)
}

/** Compact ₹1.2L style — used on dashboard tiles. */
export function fmtINRCompact(paise) {
  if (!Number.isFinite(Number(paise))) return '₹0'
  return inrCompact.format((Number(paise) || 0) / PAISE)
}

/** Plain rupee number without the currency symbol: 1,23,456.78 */
export function fmtRupees(paise) {
  return num2.format((Number(paise) || 0) / PAISE)
}

/** Integer formatting for quantities / counts. */
export function fmtQty(value) {
  const n = Number(value) || 0
  return Number.isInteger(n) ? num0.format(n) : num2.format(n)
}

export function fmtInt(value) {
  return num0.format(Number(value) || 0)
}

export function fmtPercent(value) {
  return `${num2.format(Number(value) || 0)}%`
}

/** Rupee text suitable for an <input value>. */
export function rupeesInput(paise) {
  const v = toRupees(paise)
  return Number.isInteger(v) ? String(v) : v.toFixed(2)
}

/** Parse arbitrary user input into paise, tolerating "₹", commas, spaces. */
export function parseMoneyToPaise(input) {
  return toPaise(input)
}

export function formatQtyWithUnit(qty, unit) {
  return `${fmtQty(qty)}${unit ? ` ${unit}` : ''}`
}
