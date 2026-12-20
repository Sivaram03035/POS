import { useEffect, useState } from 'react'
import { Download, Play, QrCode, Smartphone, Square } from 'lucide-react'
import Modal from '../common/Modal.jsx'
import Button from '../common/Button.jsx'
import { authFetch, getApiBase } from '../../store/useAuthStore.js'
import { t } from '../../utils/language.js'

const LOCAL_HOSTS = new Set(['', 'localhost', '127.0.0.1', '::1', '[::1]', '0.0.0.0'])

/** Build a phone-reachable origin from the API URL, never from Electron's file:// location. */
function lanOrigin(apiBase, lanIp) {
  try {
    const url = new URL(apiBase)
    const host = LOCAL_HOSTS.has(url.hostname) && lanIp ? lanIp : url.hostname || lanIp
    const scheme = url.protocol || 'http:'
    const port = url.port || (scheme === 'https:' ? '443' : '80')
    const isDefaultPort = (scheme === 'https:' && port === '443') || (scheme === 'http:' && port === '80')
    return `${scheme}//${host}${isDefaultPort ? '' : `:${port}`}`
  } catch {
    return `http://${lanIp || '127.0.0.1'}:8000`
  }
}

export default function MobileAddProductModal({ open, onClose }) {
  const [lanIp, setLanIp] = useState('')
  const [sessionKey, setSessionKey] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    fetch(`${getApiBase()}/api/health`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.lan_ips?.length) setLanIp(d.lan_ips[0])
      })
      .catch(() => {})
  }, [open])

  const handleStart = async () => {
    setLoading(true)
    try {
      const res = await authFetch('/api/mobile-product/start', { method: 'POST' })
      const d = res.ok ? await res.json() : null
      if (d?.key) setSessionKey(d.key)
    } finally {
      setLoading(false)
    }
  }

  const handleStop = async () => {
    setLoading(true)
    try {
      await authFetch('/api/mobile-product/stop', { method: 'POST' })
    } finally {
      setSessionKey('')
      setLoading(false)
    }
  }

  const apiBase = getApiBase()
  const origin = lanOrigin(apiBase, lanIp)
  const needsLanIp = !lanIp && /:\/\/(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)(:|$)/.test(apiBase)
  const mobileUrl = `${origin}/#/mobile-add-product?key=${encodeURIComponent(sessionKey)}`
  const apkUrl = `${origin}/downloads/pos-add-product.apk`
  const qrSrc = (data, size = 220) =>
    `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(data)}`

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Add product via Mobile')}
      subtitle={t('Scan the app QR to install it, then start the service and scan the connection QR.')}
      size="md"
    >
      <div className="space-y-4">
        {needsLanIp && (
          <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11.5px] text-amber-800">
            {t('Start the POS backend service to generate a LAN address for these QR codes.')}
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <section className="rounded-xl border border-pos-border bg-pos-surface-elevated/40 p-3 text-center">
            <p className="flex items-center justify-center gap-1.5 text-[12.5px] font-semibold text-pos-text-main">
              <QrCode className="h-4 w-4 text-pos-primary" />
              {t('Install Android app')}
            </p>
            <div className="mx-auto mt-2 inline-flex items-center justify-center rounded-xl border border-pos-border bg-white p-2.5">
              <img src={qrSrc(apkUrl, 200)} alt={t('APK download QR')} className="h-40 w-40" />
            </div>
            <p className="mt-2 text-[11px] text-pos-text-secondary">
              {t('Scan this QR on your phone to download the app.')}
            </p>
            <div className="mt-2 rounded-lg border border-pos-border bg-pos-surface px-2 py-1.5 text-[10.5px] font-mono text-pos-text-secondary break-all">
              {apkUrl}
            </div>
            <a
              href={apkUrl}
              download="pos-add-product.apk"
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-pos-border bg-pos-surface px-3 py-1.5 text-[12px] font-medium text-pos-text-main hover:bg-pos-surface-elevated"
            >
              <Download className="h-3.5 w-3.5" />
              {t('Download Android App (.apk)')}
            </a>
          </section>

          <section className="rounded-xl border border-pos-border bg-pos-surface-elevated/40 p-3 text-center">
            <p className="flex items-center justify-center gap-1.5 text-[12.5px] font-semibold text-pos-text-main">
              <Smartphone className="h-4 w-4 text-pos-primary" />
              {t('Connect to POS')}
            </p>
            {sessionKey ? (
              <>
                <div className="mx-auto mt-2 inline-flex items-center justify-center rounded-xl border border-pos-border bg-white p-2.5">
                  <img src={qrSrc(mobileUrl, 200)} alt="Mobile Add Product QR" className="h-40 w-40" />
                </div>
                <div className="mt-2 rounded-lg border border-pos-border bg-pos-surface px-2 py-1.5 text-[10.5px] font-mono text-pos-text-secondary break-all">
                  {mobileUrl}
                </div>
                <p className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-pos-text-muted">
                  <Smartphone className="h-3.5 w-3.5" />
                  {t('Service is running. Click Stop Service when done.')}
                </p>
              </>
            ) : (
              <div className="mt-2 flex min-h-[176px] items-center justify-center rounded-xl border border-dashed border-pos-border bg-pos-surface px-4 py-6 text-[11.5px] text-pos-text-secondary">
                {t('Service is stopped. Click Start Service to generate a QR code.')}
              </div>
            )}
            <div className="mt-3 flex justify-center gap-2">
              <Button variant="primary" size="sm" icon={Play} onClick={handleStart} disabled={loading || Boolean(sessionKey)}>
                {t('Start Service')}
              </Button>
              <Button variant="secondary" size="sm" icon={Square} onClick={handleStop} disabled={loading || !sessionKey}>
                {t('Stop Service')}
              </Button>
            </div>
          </section>
        </div>

        <div className="flex justify-end">
          <Button variant="ghost" size="sm" onClick={onClose}>
            {t('Close')}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
