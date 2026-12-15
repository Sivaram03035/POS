import { fmtINR } from './currency.js'
import { formatDateTime, formatDate } from './date.js'

export function whatsappShareUrl(message) {
  return `https://wa.me/?text=${encodeURIComponent(String(message || ''))}`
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
 * Detect if we're on a mobile device where navigator.share with files works.
 */
function isMobile() {
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)
}

/**
 * Generate a PDF from an element or message text and return the blob + filename.
 * Does NOT trigger download or sharing - caller decides what to do with the blob.
 */
export async function generatePdfBlob(message, filename, element) {
  let temporaryElement
  try {
    const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
      import('html2canvas'),
      import('jspdf'),
    ])
    let source = element
    if (!source) {
      temporaryElement = document.createElement('pre')
      temporaryElement.textContent = String(message || '').replace(/\*/g, '')
      Object.assign(temporaryElement.style, {
        position: 'fixed',
        left: '-10000px',
        top: '0',
        width: '760px',
        boxSizing: 'border-box',
        padding: '36px',
        margin: '0',
        background: '#fff',
        color: '#172033',
        font: '16px/1.6 Arial, sans-serif',
        whiteSpace: 'pre-wrap',
        overflowWrap: 'anywhere',
      })
      document.body.appendChild(temporaryElement)
      source = temporaryElement
    }

    const canvas = await html2canvas(source, {
      backgroundColor: '#ffffff',
      scale: 2,
      useCORS: true,
      windowWidth: Math.max(source.scrollWidth, source.clientWidth),
    })
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
    const margin = 10
    const pageWidth = pdf.internal.pageSize.getWidth()
    const pageHeight = pdf.internal.pageSize.getHeight()
    const imageWidth = pageWidth - margin * 2
    const imageHeight = (canvas.height * imageWidth) / canvas.width
    const contentHeight = pageHeight - margin * 2
    const image = canvas.toDataURL('image/png')

    for (let offset = 0, page = 0; offset < imageHeight; offset += contentHeight, page += 1) {
      if (page) pdf.addPage()
      pdf.addImage(image, 'PNG', margin, margin - offset, imageWidth, imageHeight)
    }

    const safeFilename = String(filename || 'document.pdf').replace(/[\\/:*?"<>|]+/g, '_')
    const blob = pdf.output('blob')
    return { blob, filename: safeFilename }
  } finally {
    temporaryElement?.remove()
  }
}

/**
 * Share a PDF via WhatsApp with the best available method:
 * - Mobile: Use navigator.share with the PDF file (opens native share sheet)
 * - Desktop: Open WhatsApp Web in new tab, return blob for manual download/attach
 * Returns: { status: 'shared' | 'cancelled' | 'desktop-fallback', blob?, filename? }
 */
export async function sharePdfViaWhatsApp(message, filename, element) {
  const { blob, filename: safeFilename } = await generatePdfBlob(message, filename, element)
  const file = new File([blob], safeFilename, { type: 'application/pdf' })

  // Mobile: try native share with file
  if (isMobile() && navigator.share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: safeFilename, text: String(message || '') })
      return { status: 'shared' }
    } catch (error) {
      if (error?.name === 'AbortError') {
        return { status: 'cancelled', blob, filename: safeFilename }
      }
      // Fall through to desktop fallback on other errors
    }
  }

  // Desktop fallback: open WhatsApp Web in new tab, caller handles blob download
  const waTab = window.open(whatsappShareUrl(message), '_blank', 'noopener,noreferrer')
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
export async function shareTextViaWhatsApp(message) {
  const url = whatsappShareUrl(message)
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
export async function shareViaWhatsApp({ format, content, element, filename, pdfOptions }) {
  if (format === 'text') {
    return shareTextViaWhatsApp(content)
  }
  // PDF format - generate with pdfOptions applied to element
  // For now, pdfOptions are handled by the caller via InvoiceDocument options prop
  return sharePdfViaWhatsApp(content, filename, element)
}
