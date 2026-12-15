import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

/** Renders children into #print-root, the only element visible when printing. */
export default function PrintSheet({ children, active = true }) {
  const [host, setHost] = useState(null)
  useEffect(() => {
    setHost(document.getElementById('print-root'))
  }, [])
  if (!active || !host) return null
  return createPortal(children, host)
}
