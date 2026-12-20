/** Print helpers. A4 invoice, thermal receipt and label sheets use CSS pages. */
export function printDocument(mode = 'a4', receiptWidth = '80') {
  const is58 = mode === 'receipt-58'
  const isReceipt = mode === 'receipt' || is58
  const root = document.documentElement
  root.dataset.print = isReceipt ? 'receipt' : 'a4'

  // Inject dynamic @page rule for receipt width (58mm or 80mm)
  const styleId = 'print-receipt-width'
  let styleEl = document.getElementById(styleId)
  if (!styleEl) {
    styleEl = document.createElement('style')
    styleEl.id = styleId
    document.head.appendChild(styleEl)
  }
  const width = is58 ? '58' : isReceipt ? (receiptWidth || '80') : '210' // A4 width in mm
  const pageName = isReceipt ? 'receipt' : 'auto'
  styleEl.textContent = `
    @page ${pageName} {
      size: ${width}mm auto;
      margin: ${isReceipt ? '2mm' : '12mm'};
    }
  `

  let cleaned = false
  const cleanup = () => {
    if (cleaned) return
    cleaned = true
    delete root.dataset.print
    window.removeEventListener('afterprint', cleanup)
  }
  window.addEventListener('afterprint', cleanup)
  // Chrome resolves window.print() immediately; afterprint fires when the dialog
  // closes. The timeout is only a safety net for browsers that never fire it.
  setTimeout(() => window.print(), 80)
  setTimeout(cleanup, 60000)
}

/**
 * Print a sheet of 58 mm stickers. The browser page is set to the exact sheet
 * dimensions with no margin, so CSS millimetres map 1:1 to physical paper and
 * the grid is not scaled or padded by the print dialog.
 */
export function printStickerSheet({ sheetWidthMm, sheetHeightMm } = {}) {
  const root = document.documentElement
  const width = Number(sheetWidthMm)
  const height = Number(sheetHeightMm)
  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) return
  root.dataset.print = 'sticker'

  const styleId = 'print-sticker-size'
  let styleEl = document.getElementById(styleId)
  if (!styleEl) {
    styleEl = document.createElement('style')
    styleEl.id = styleId
    document.head.appendChild(styleEl)
  }
  styleEl.textContent = `
    @page {
      size: ${width}mm ${height}mm;
      margin: 0;
    }
  `

  let cleaned = false
  const cleanup = () => {
    if (cleaned) return
    cleaned = true
    delete root.dataset.print
    styleEl.remove()
    window.removeEventListener('afterprint', cleanup)
  }
  window.addEventListener('afterprint', cleanup)
  setTimeout(() => window.print(), 80)
  setTimeout(cleanup, 60000)
}

/**
 * Barcode scanners act as keyboards. This hook buffers fast keystrokes and fires
 * once on Enter — no driver or native module required.
 */
export function isEditableTarget(target) {
  if (!target) return false
  const tag = target.tagName?.toLowerCase()
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable
}
