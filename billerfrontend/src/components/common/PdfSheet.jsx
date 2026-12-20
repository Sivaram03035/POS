import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

const WIDTHS = { a4: '210mm', receipt: '80mm', 'receipt-58': '58mm' }

/**
 * Renders a bill into an off-screen, paper-sized sheet. This is the DOM source
 * used by the PDF engine, so a generated PDF has exactly the same layout and
 * physical width as the selected print mode.
 */
export default function PdfSheet({ children, active = true, mode = 'a4' }) {
  const [host, setHost] = useState(null)

  useEffect(() => {
    let element = document.getElementById('pdf-root')
    if (!element) {
      element = document.createElement('div')
      element.id = 'pdf-root'
      element.setAttribute('aria-hidden', 'true')
      Object.assign(element.style, {
        position: 'fixed',
        left: '0',
        top: '0',
        zIndex: '-1',
        pointerEvents: 'none',
        background: '#fff',
      })
      document.body.appendChild(element)
    }
    setHost(element)
  }, [])

  useEffect(() => {
    if (host) host.style.width = WIDTHS[mode] || WIDTHS.a4
  }, [host, mode])

  if (!active || !host) return null
  return createPortal(children, host)
}
