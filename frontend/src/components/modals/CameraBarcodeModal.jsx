import { useEffect, useRef, useState } from 'react'
import { BrowserMultiFormatReader } from '@zxing/browser'
import { Camera } from 'lucide-react'
import Modal from '../common/Modal'
import Button from '../common/Button'
import { t } from '../../utils/language'

export default function CameraBarcodeModal({ open, onClose, onDetected }) {
  const videoRef = useRef(null)
  const [error, setError] = useState('')
  const [starting, setStarting] = useState(false)

  useEffect(() => {
    if (!open) return undefined

    let active = true
    let controls = null

    const start = async () => {
      setError('')
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(
          t('Camera access requires HTTPS or localhost. On a phone over LAN, enable HTTPS or allow this origin in browser flags.')
        )
        return
      }

      setStarting(true)
      try {
        const reader = new BrowserMultiFormatReader()
        controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: 'environment' } }, audio: false },
          videoRef.current,
          (result) => {
            if (!active || !result) return
            const value = result.getText()?.trim()
            if (value) {
              active = false
              controls?.stop()
              onDetected?.(value)
              onClose?.()
            }
          }
        )
        if (!active) {
          controls?.stop()
          return
        }
        setStarting(false)
      } catch (err) {
        setStarting(false)
        setError(err?.message || t('Unable to access camera. Check browser permissions.'))
      }
    }

    start()

    return () => {
      active = false
      controls?.stop()
    }
  }, [open, onClose, onDetected])

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Camera barcode scanner')}
      subtitle={t('Point your camera at a product barcode')}
      size="md"
    >
      <div className="space-y-3">
        <div className="relative overflow-hidden rounded-xl border border-pos-border bg-black/90 aspect-video flex items-center justify-center">
          <video ref={videoRef} className="h-full w-full object-cover" playsInline muted />
          {starting && !error && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60 text-white text-xs">
              <Camera className="h-6 w-6 animate-pulse" />
              <span>{t('Starting camera…')}</span>
            </div>
          )}
          {!starting && !error && (
            <div className="pointer-events-none absolute inset-6 rounded-lg border-2 border-dashed border-pos-primary/70" />
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-500">
            {error}
          </div>
        )}

        <div className="flex justify-end">
          <Button variant="secondary" size="sm" onClick={onClose}>
            {t('Cancel')}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
