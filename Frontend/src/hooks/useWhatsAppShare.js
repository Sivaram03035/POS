import { useCallback } from 'react'
import { useAppStore } from '../store/useAppStore.js'
import { useToast } from '../context/ToastContext.jsx'
import { shareViaWhatsApp, sharePdfViaWhatsApp, shareTextViaWhatsApp } from '../utils/whatsapp.js'
import { t } from '../utils/language.js'

/**
 * Hook for sharing content via WhatsApp (text or PDF).
 * Returns a function that accepts either:
 * - Simple call: share(message, filename, element) — backward compatible, defaults to PDF
 * - Options object: share({ format, content, element, filename, pdfOptions })
 */
export function useWhatsAppShare() {
  const toast = useToast()
  const language = useAppStore((state) => state.settings.language || 'en')

  const handleResult = useCallback((result, format) => {
    if (result.status === 'shared' || result.status === 'opened') {
      toast.success(t('Shared via WhatsApp', language))
    } else if (result.status === 'cancelled') {
      toast.info(t('Sharing cancelled', language))
    } else if (result.status === 'desktop-fallback') {
      // PDF on desktop: download + opened WhatsApp Web
      if (result.blob) {
        const url = URL.createObjectURL(result.blob)
        const a = document.createElement('a')
        a.href = url
        a.download = result.filename
        a.style.display = 'none'
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        URL.revokeObjectURL(url)
      }
      toast.info(
        t('PDF downloaded', language),
        t('WhatsApp Web opened in a new tab. Attach the downloaded PDF to send.', language),
      )
    } else if (result.status === 'desktop-blocked') {
      if (result.blob) {
        const url = URL.createObjectURL(result.blob)
        const a = document.createElement('a')
        a.href = url
        a.download = result.filename
        a.style.display = 'none'
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        URL.revokeObjectURL(url)
      }
      toast.info(
        t('PDF downloaded', language),
        t('Allow popups for this site to open WhatsApp Web automatically.', language),
      )
    } else if (result.status === 'blocked') {
      toast.info(
        t('Could not open WhatsApp', language),
        t('Allow popups for this site to open WhatsApp Web.', language),
      )
    }
    return result.status
  }, [language, toast])

  const share = useCallback(async (message, filename, element) => {
    // Backward compatible: if first arg is string, treat as PDF share
    if (typeof message === 'string') {
      try {
        const result = await sharePdfViaWhatsApp(message, filename, element)
        return handleResult(result, 'pdf')
      } catch (error) {
        toast.error(t('Could not share PDF', language), error.message)
        return 'failed'
      }
    }

    // New options object format
    const options = message
    try {
      const result = await shareViaWhatsApp(options)
      return handleResult(result, options.format)
    } catch (error) {
      toast.error(t('Could not share', language), error.message)
      return 'failed'
    }
  }, [language, toast, handleResult])

  return share
}

// Backward compatible export
export { useWhatsAppShare as useWhatsAppPdf }