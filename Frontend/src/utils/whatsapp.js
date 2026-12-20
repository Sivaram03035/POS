import { fmtINR } from './currency.js'
import { formatDateTime, formatDate } from './date.js'
import { generatePdfBlob } from './pdf.js'

export { generatePdfBlob }

export function whatsappShareUrl(message, phone = '') {
  const digits = String(phone || '').replace(/\D/g, '')
  const target = digits.length === 10 ? `91${digits}` : digits
  return `https://wa.me/${target}?text=${encodeURIComponent(String(message || ''))}`
}

/**
 * Open a WhatsApp share link in a NEW tab only.
 *
 * A blocked popup must never fall back to `window.location` — that navigated
 * the till out of the app and lost the bill. The caller gets 'blocked' so it
 * can ask the user to allow popups instead.
 */
export function shareOnWhatsApp(message) {
  const url = whatsappShareUrl(message)
  const tab = window.open(url, '_blank', 'noopener,noreferrer')
  return tab ? 'opened' : 'blocked'
}

/**
 * Share a PDF via WhatsApp with the best available method:
 * - Browsers with file sharing (mobile or desktop): open the native share sheet
 *   with the PDF attached, so WhatsApp receives the actual document.
 * - Others: open WhatsApp Web with the message and return the blob for a manual
 *   download/attach.
 * Returns: { status: 'shared' | 'cancelled' | 'desktop-fallback' | 'desktop-blocked', blob?, filename? }
 */
export async function sharePdfViaWhatsApp(message, filename, element, phone = '') {
  const { blob, filename: safeFilename } = await generatePdfBlob(message, filename, element)
  const file = new File([blob], safeFilename, { type: 'application/pdf' })

  // Web Share API with files is available on some desktop browsers too. Try the
  // richest payload first, then a files-only payload — some engines reject the
  // combined text/files shape but still accept a document attachment.
  const supportsShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  const attempts = []
  if (supportsShare) {
    const canShare = (data) => {
      try {
        return navigator.canShare ? Boolean(navigator.canShare(data)) : true
      } catch {
        return false
      }
    }
    const withText = { files: [file], title: safeFilename, text: String(message || '') }
    const filesOnly = { files: [file], title: safeFilename }
    if (canShare(withText)) attempts.push(withText)
    if (canShare(filesOnly) && attempts[0] !== filesOnly) attempts.push(filesOnly)
  }

  for (const payload of attempts) {
    try {
      await navigator.share(payload)
      return { status: 'shared' }
    } catch (error) {
      if (error?.name === 'AbortError') {
        return { status: 'cancelled', blob, filename: safeFilename }
      }
      // Try the next payload, then fall through to the manual path.
    }
  }

  // Manual fallback: open WhatsApp Web in a new tab and let the caller offer the
  // downloaded PDF for attachment.
  const waTab = window.open(whatsappShareUrl(message, phone), '_blank', 'noopener,noreferrer')
  return {
    status: waTab ? 'desktop-fallback' : 'desktop-blocked',
    blob,
    filename: safeFilename
  }
}

export function saleShareMessage(sale, customer, storeName = 'Store') {
  const rows = (sale.items || []).map((item) => {
    const name = sale.document_language === 'ta' ? item.name_ta || item.name : item.name
    return `• ${name} × ${item.qty}: ${fmtINR(item.line_total)}`
  })
  return [
    `*${storeName} — Invoice*`,
    `Invoice: ${sale.invoice_no}`,
    `Date: ${formatDateTime(sale.date)}`,
    `Customer: ${customer?.name || sale.customer_name || 'Customer not recorded'}${customer?.phone ? ` (${customer.phone})` : ''}`,
    '',
    ...rows,
    '',
    `Total: ${fmtINR(sale.total)}`,
  ].join('\n')
}

export function documentShareMessage(document, label, storeName = 'Store') {
  const rows = (document.items || []).map((item) => `• ${item.name} × ${item.qty}: ${fmtINR(item.line_total)}`)
  return [
    `*${storeName} — ${label}*`,
    `Reference: ${document.doc_no || document.purchase_no || document.return_no || document.invoice_no || ''}`,
    `Date: ${formatDate(document.date)}`,
    `Party: ${document.party_name || document.supplier_name || document.customer_name || 'Customer'}`,
    '',
    ...rows,
    '',
    `Total: ${fmtINR(document.total ?? document.refund)}`,
  ].join('\n')
}

export function paymentShareMessage(payment, storeName = 'Store') {
  return [
    `*${storeName} — ${payment.direction === 'out' ? 'Payment voucher' : 'Payment receipt'}*`,
    `Voucher: ${payment.voucher_no}`,
    `Date: ${formatDate(payment.date)}`,
    `Party: ${payment.party_name}`,
    `Amount: ${fmtINR(payment.amount)}`,
    `Mode: ${payment.method}`,
    payment.reference ? `Reference: ${payment.reference}` : '',
    payment.notes ? `Notes: ${payment.notes}` : '',
  ].filter(Boolean).join('\n')
}

/**
 * Share plain text via WhatsApp (no PDF generation).
 * Opens WhatsApp Web in a new tab with the message pre-filled.
 */
export async function shareTextViaWhatsApp(message, phone = '') {
  const url = whatsappShareUrl(message, phone)
  const tab = window.open(url, '_blank', 'noopener,noreferrer')
  return tab ? { status: 'opened' } : { status: 'blocked' }
}

/**
 * Unified share function that handles both text and PDF based on format.
 * `options.format` = 'text' | 'pdf'
 * `options.content` = message text (for text) or ignored (for PDF, uses element)
 * `options.element` = DOM element to render as PDF (for pdf format)
 * `options.filename` = filename for PDF
 * `options.pdfOptions` = { customer, items, payment, footer, prices } for PDF
 */
export async function shareViaWhatsApp({ format, content, element, filename, pdfOptions, phone = '' }) {
  if (format === 'text') {
    return shareTextViaWhatsApp(content, phone)
  }
  // PDF format - generate with pdfOptions applied to element
  // For now, pdfOptions are handled by the caller via InvoiceDocument options prop
  return sharePdfViaWhatsApp(content, filename, element, phone)
}
