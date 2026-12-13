import { useCallback } from 'react'
import { useAppStore } from '../store/useAppStore.js'
import { useToast } from '../context/ToastContext.jsx'
import { sharePdfViaWhatsApp } from '../utils/whatsapp.js'
import { t } from '../utils/language.js'

export function useWhatsAppPdf() {
  const toast = useToast()
  const language = useAppStore((state) => state.settings.language || 'en')

  return useCallback(async (message, filename, element) => {
    try {
      const result = await sharePdfViaWhatsApp(message, filename, element)
      if (result.status === 'shared') {
        toast.success(t('Shared via WhatsApp', language))
      } else if (result.status === 'cancelled') {
        toast.info(t('Sharing cancelled', language))
      } else if (result.status === 'desktop-fallback') {
        // Desktop: provide download link and opened WhatsApp Web
        const url = URL.createObjectURL(result.blob)
        const a = document.createElement('a')
        a.href = url
        a.download = result.filename
        a.style.display = 'none'
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        URL.revokeObjectURL(url)
        
        toast.info(
          t('PDF downloaded', language),
          t('WhatsApp Web opened in a new tab. Attach the downloaded PDF to send.', language),
        )
      } else if (result.status === 'desktop-blocked') {
        // Popup blocked, still provide download
        const url = URL.createObjectURL(result.blob)
        const a = document.createElement('a')
        a.href = url
        a.download = result.filename
        a.style.display = 'none'
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        URL.revokeObjectURL(url)
        
        toast.info(
          t('PDF downloaded', language),
          t('Allow popups for this site to open WhatsApp Web automatically.', language),
        )
      }
      return result.status
    } catch (error) {
      toast.error(t('Could not share PDF', language), error.message)
      return 'failed'
    }
  }, [language, toast])
}
