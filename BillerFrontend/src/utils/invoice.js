/** Invoice numbering, status helpers. Invoice numbers are sequential per prefix. */

export function padNumber(n, size = 4) {
  return String(Math.max(0, Math.floor(Number(n) || 0))).padStart(size, '0')
}

/**
 * Build the next invoice number. Format: PREFIX-YYYY-0001
 * Keeps a single running counter (settings.nextInvoiceNumber) so numbers never
 * repeat even across years, while the year segment documents issue date.
 */
export function buildInvoiceNo({ prefix = 'INV', number = 1, date = new Date() }) {
  const year = new Date(date).getFullYear()
  return `${String(prefix || 'INV').trim().toUpperCase()}-${year}-${padNumber(number)}`
}

export function invoiceNoFor(settings, date = new Date()) {
  return buildInvoiceNo({
    prefix: settings?.invoicePrefix || 'INV',
    number: settings?.nextInvoiceNumber || 1,
    date,
  })
}

/** Scan existing numbers with the same prefix/year and report the next free counter. */
export function highestNumberUsed(invoices, prefix) {
  const head = `${String(prefix || 'INV').trim().toUpperCase()}-`
  let max = 0
  ;(invoices || []).forEach((inv) => {
    const no = inv.invoice_no || inv.invoiceNo
    if (!no || !no.startsWith(head)) return
    const tail = Number(no.split('-').pop())
    if (Number.isFinite(tail)) max = Math.max(max, tail)
  })
  return max
}

export const SALE_STATUS = {
  completed: { label: 'Completed', tone: 'green' },
  partially_returned: { label: 'Partly returned', tone: 'gold' },
  returned: { label: 'Returned', tone: 'red' },
}

export function saleStatusMeta(status) {
  return SALE_STATUS[status] || SALE_STATUS.completed
}

export const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash', short: 'Cash' },
  { value: 'upi', label: 'UPI', short: 'UPI' },
  { value: 'card', label: 'Card', short: 'Card' },
  { value: 'split', label: 'Split payment', short: 'Split' },
  { value: 'debt', label: 'Debt / Installment', short: 'Debt' },
]

export function paymentLabel(method) {
  return PAYMENT_METHODS.find((m) => m.value === method)?.label || 'Cash'
}

export function returnNoFor(settings, count) {
  return `${String(settings?.invoicePrefix || 'INV').trim().toUpperCase()}-R${padNumber(count, 3)}`
}
