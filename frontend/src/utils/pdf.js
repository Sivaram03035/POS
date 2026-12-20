/**
 * POS PDF engine.
 *
 * Turns a printable DOM sheet into a real PDF file with the installed
 * html2canvas + jsPDF pair. A4 invoices are paginated like sheets of paper;
 * 80mm/58mm receipts keep their physical width as one continuous roll so the
 * print dialog never stretches or shrinks them.
 */

const PAPER_MODES = {
  a4: { widthMm: 210, heightMm: 297, marginMm: 10, continuous: false },
  receipt: { widthMm: 80, marginMm: 2, continuous: true },
  'receipt-80': { widthMm: 80, marginMm: 2, continuous: true },
  'receipt-58': { widthMm: 58, marginMm: 2, continuous: true },
}

export function paperFor(mode) {
  return PAPER_MODES[mode] || PAPER_MODES.a4
}

export function safePdfFilename(filename) {
  const cleaned = String(filename || 'document.pdf')
    .replace(/[\\/:*?"<>|]+/g, '_')
    .trim()
  if (!cleaned) return 'document.pdf'
  return /\.pdf$/i.test(cleaned) ? cleaned : `${cleaned}.pdf`
}

/**
 * Generate a PDF blob. `element` is the paper-sized printable sheet; when it
 * is missing, `message` is rendered into a plain text sheet instead.
 */
export async function generatePdf({
  element,
  message = '',
  filename = 'document.pdf',
  mode = 'a4',
  scale = 2,
} = {}) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas'),
    import('jspdf'),
  ])

  let temporaryElement
  let source = element
  try {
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
      scale,
      useCORS: true,
      logging: false,
      windowWidth: Math.max(source.scrollWidth, source.clientWidth, 1),
    })
    if (!canvas.width || !canvas.height) {
      throw new Error('The printable sheet is empty.')
    }

    const paper = paperFor(mode)
    const contentWidthMm = paper.widthMm - paper.marginMm * 2
    const imageHeightMm = (canvas.height * contentWidthMm) / canvas.width
    const image = canvas.toDataURL('image/png')

    let pdf
    if (paper.continuous) {
      pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: [paper.widthMm, imageHeightMm + paper.marginMm * 2],
        compress: true,
      })
      pdf.addImage(image, 'PNG', paper.marginMm, paper.marginMm, contentWidthMm, imageHeightMm)
    } else {
      pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true })
      const contentHeightMm = paper.heightMm - paper.marginMm * 2
      for (
        let offset = 0, page = 0;
        offset < imageHeightMm;
        offset += contentHeightMm, page += 1
      ) {
        if (page) pdf.addPage()
        pdf.addImage(image, 'PNG', paper.marginMm, paper.marginMm - offset, contentWidthMm, imageHeightMm)
      }
    }

    return { blob: pdf.output('blob'), filename: safePdfFilename(filename) }
  } finally {
    temporaryElement?.remove()
  }
}

/** Backwards-compatible helper used by WhatsApp sharing. */
export async function generatePdfBlob(message, filename, element) {
  return generatePdf({ message, filename, element, mode: 'a4' })
}

/** Save a generated PDF to the user's downloads. */
export function downloadPdf(blob, filename) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = safePdfFilename(filename)
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

/**
 * Print a generated PDF without relying on the browser's "Save as PDF"
 * option. In Electron (sandboxed renderer) the blob is sent to the main
 * process which prints it via Electron's native webContents.print(). In a
 * regular browser the blob is opened in a popup window and printed from there.
 */
export function printPdf(blob) {
  // Electron path: use native printing via IPC (sandboxed renderer can't
  // open/popprint from a blob URL reliably).
  if (typeof window !== 'undefined' && window.posDesktop?.printPdf) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result;
        const base64 = dataUrl.split(',')[1];
        window.posDesktop
          .printPdf(base64)
          .then(resolve)
          .catch(reject);
      };
      reader.onerror = () => reject(new Error('Failed to read PDF blob'));
      reader.readAsDataURL(blob);
    });
  }

  // Browser path: open the blob in a popup and print from there.
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    let win

    const finish = () => {
      try {
        win?.close()
      } catch {
        // ignore
      }
      setTimeout(() => URL.revokeObjectURL(url), 1500)
      resolve()
    }

    const openFallback = () => {
      win = window.open(url, '_blank', 'noopener,noreferrer')
      if (!win) {
        reject(new Error('Popup blocked. Please allow popups for this site.'))
        return
      }
      // Browser print dialog is user-triggered from the new tab.
      win.focus()
      setTimeout(finish, 30000)
    }

    win = window.open(url, '_blank', 'noopener,noreferrer')
    if (!win) {
      openFallback()
      return
    }

    win.addEventListener('load', () => {
      try {
        win.focus()
        win.print()
        // After the print dialog closes, the window regains focus.
        const onFocus = () => {
          win.removeEventListener('focus', onFocus)
          finish()
        }
        win.addEventListener('focus', onFocus)
        // Safety net if focus never returns.
        setTimeout(finish, 30000)
      } catch {
        openFallback()
      }
    })
    win.addEventListener('error', () => {
      openFallback()
    })
  })
}
