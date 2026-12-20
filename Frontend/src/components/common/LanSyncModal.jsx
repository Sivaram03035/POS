import { useEffect, useState } from 'react'
import { Check, Copy, Laptop, MonitorSmartphone, RefreshCw, Search, Wifi, WifiOff } from 'lucide-react'
import Modal from './Modal.jsx'
import Button from './Button.jsx'
import Badge from './Badge.jsx'
import { Input } from './Field.jsx'
import { defaultHubUrl, getHubUrl } from '../../services/lanSyncService.js'
import { formatDateTime } from '../../utils/date.js'
import { cx } from '../../utils/cx.js'

export default function LanSyncModal({ open, onClose, lanStatus, onReconnect, role = 'admin' }) {
  const [urlInput, setUrlInput] = useState(() => getHubUrl())
  const [copied, setCopied] = useState('')
  const [discovering, setDiscovering] = useState(false)
  const [foundServers, setFoundServers] = useState([])

  useEffect(() => {
    if (open) setUrlInput(lanStatus?.hubUrl || getHubUrl())
  }, [open, lanStatus?.hubUrl])

  const copyText = async (label, value) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(label)
      setTimeout(() => setCopied(''), 1800)
    } catch {
      /* ignore */
    }
  }

  const discover = async () => {
    if (!window.posDesktop?.discoverServers) return
    setDiscovering(true)
    setFoundServers([])
    try {
      const servers = (await window.posDesktop.discoverServers()) || []
      setFoundServers(servers)
      if (servers[0]) setUrlInput(`http://${servers[0].host}:${servers[0].port || 8000}`)
    } catch {
      setFoundServers([])
    } finally {
      setDiscovering(false)
    }
  }

  const ips = lanStatus?.lanIps?.length ? lanStatus.lanIps : []
  const primaryIp = ips[0] || (typeof window !== 'undefined' ? window.location.hostname : 'localhost')
  const adminUrl = `http://${primaryIp}:5173/#/billing`
  const billerUrl = `http://${primaryIp}:5174/#/billing`
  const terminals = lanStatus?.terminals || []

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="LAN / WiFi Sync"
      description="Connect Admin and Biller counters over your local WiFi or Ethernet network in real time."
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Close</Button>
          <Button
            variant="primary"
            icon={RefreshCw}
            onClick={() => onReconnect?.(urlInput)}
          >
            Reconnect hub
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Live status banner */}
        <div
          className={cx(
            'flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5',
            lanStatus?.connected
              ? 'border-pos-success/30 bg-pos-success-bg'
              : 'border-pos-warning/30 bg-pos-warning-bg',
          )}
        >
          <div className="flex items-center gap-2.5">
            {lanStatus?.connected ? (
              <Wifi className="h-4 w-4 text-pos-success shrink-0" />
            ) : (
              <WifiOff className="h-4 w-4 text-pos-warning shrink-0" />
            )}
            <div>
              <p className="text-[12.5px] font-semibold text-pos-text-main">
                {lanStatus?.connected ? 'Connected to LAN Sync Hub' : 'LAN Hub offline — running locally'}
              </p>
              <p className="text-[11px] text-pos-text-secondary">
                {lanStatus?.connected
                  ? `Sync v${lanStatus.version || 1}${lanStatus.lastSyncAt ? ` · Last sync ${formatDateTime(lanStatus.lastSyncAt)}` : ''}`
                  : 'Start services/api on port 8000 or enter the host PC LAN IP below.'}
              </p>
            </div>
          </div>
          <Badge tone={lanStatus?.connected ? 'green' : 'gold'}>
            {lanStatus?.connected ? 'Live' : 'Offline'}
          </Badge>
        </div>

        {/* Shareable LAN / WiFi links */}
        <div className="rounded-lg border border-pos-border bg-pos-surface-elevated/60 p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-pos-text-muted">
              WiFi / LAN Counter URLs
            </p>
            <span className="text-[10.5px] text-pos-text-secondary">
              {ips.length ? `Host IP: ${ips.join(', ')}` : 'Same WiFi / LAN'}
            </span>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-lg border border-pos-border bg-pos-surface p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-pos-text-main">
                  <Laptop className="h-3.5 w-3.5 text-pos-primary" /> Admin Frontend
                </span>
                <button
                  type="button"
                  onClick={() => copyText('admin', adminUrl)}
                  className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-pos-primary hover:underline"
                >
                  {copied === 'admin' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copied === 'admin' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="mt-1 truncate font-mono text-[11px] text-pos-text-secondary">{adminUrl}</p>
            </div>

            <div className="rounded-lg border border-pos-border bg-pos-surface p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-pos-text-main">
                  <MonitorSmartphone className="h-3.5 w-3.5 text-pos-success" /> Biller Frontend
                </span>
                <button
                  type="button"
                  onClick={() => copyText('biller', billerUrl)}
                  className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-pos-primary hover:underline"
                >
                  {copied === 'biller' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copied === 'biller' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="mt-1 truncate font-mono text-[11px] text-pos-text-secondary">{billerUrl}</p>
            </div>
          </div>
        </div>

        {/* Custom hub URL */}
        <div className="space-y-1.5">
          <Input
            label="Sync Hub Server URL"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder={defaultHubUrl()}
            hint="Use http://<LAN-IP>:8000 of the PC running POS services."
          />
        </div>

        {typeof window !== 'undefined' && window.posDesktop?.discoverServers && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={Search}
              onClick={discover}
              disabled={discovering}
            >
              {discovering ? 'Searching…' : 'Find POS server'}
            </Button>
            {foundServers.map((server) => (
              <button
                key={`${server.host}:${server.port}`}
                type="button"
                onClick={() => setUrlInput(`http://${server.host}:${server.port || 8000}`)}
                className="rounded-md border border-pos-border bg-pos-surface px-2 py-1 text-[11px] text-pos-text-main hover:border-pos-primary"
              >
                {server.name || server.host} · {server.host}
              </button>
            ))}
            {!discovering && foundServers.length === 0 && (
              <span className="text-[11px] text-pos-text-muted">
                None found — enter the server PC's LAN IP above.
              </span>
            )}
          </div>
        )}

        {/* Connected terminals */}
        <div>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-pos-text-muted">
            Connected terminals ({terminals.length})
          </p>
          {terminals.length === 0 ? (
            <p className="rounded-lg border border-dashed border-pos-border px-3 py-3 text-center text-[11.5px] text-pos-text-muted">
              No active WebSocket terminals detected yet.
            </p>
          ) : (
            <div className="divide-y divide-pos-border rounded-lg border border-pos-border bg-pos-surface">
              {terminals.map((term) => (
                <div key={term.id} className="flex items-center justify-between px-3 py-2 text-[12px]">
                  <div>
                    <p className="font-semibold text-pos-text-main">{term.name}</p>
                    <p className="font-mono text-[10.5px] text-pos-text-muted">{term.ip}</p>
                  </div>
                  <Badge tone={term.role === 'admin' ? 'blue' : 'green'}>
                    {term.role === 'admin' ? 'Admin' : 'Biller'}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}
