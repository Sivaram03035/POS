/** Print helpers. A4 invoice vs 80mm thermal receipt use different CSS pages. */
export function printDocument(mode = 'a4') {
  const root = document.documentElement
  root.dataset.print = mode === 'receipt' ? 'receipt' : 'a4'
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
 * Barcode scanners act as keyboards. This hook buffers fast keystrokes and fires
 * once on Enter — no driver or native module required.
 */
export function isEditableTarget(target) {
  if (!target) return false
  const tag = target.tagName?.toLowerCase()
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable
}
