import { useEffect, useState } from 'react'
import { Camera, CheckCircle2, PackagePlus } from 'lucide-react'
import { useAppStore } from '../store/useAppStore.js'
import { getApiBase } from '../store/useAuthStore.js'
import { parseMoneyToPaise } from '../utils/currency.js'
import Button from '../components/common/Button.jsx'
import CameraBarcodeModal from '../components/modals/CameraBarcodeModal.jsx'
import { useToast } from '../context/ToastContext.jsx'
import { t } from '../utils/language.js'

function getMobileApiBase() {
  // The pairing QR now opens this page on the API origin, so honour its
  // scheme/port. Fall back to the configured hub when opened in Vite dev.
  const { protocol, hostname, port } = window.location
  if (hostname && port && port !== '5173' && port !== '5174') {
    return `${protocol}//${hostname}:${port}`
  }
  return getApiBase()
}

export default function MobileAddProduct() {
  const toast = useToast()
  const addProduct = useAppStore((s) => s.addProduct)
  const categories = useAppStore((s) => s.categories)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [savedCount, setSavedCount] = useState(0)
  const [serviceActive, setServiceActive] = useState(true)
  const [addingCategory, setAddingCategory] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState('')
  const [addingUnit, setAddingUnit] = useState(false)
  const [newUnitName, setNewUnitName] = useState('')

  useEffect(() => {
    const queryStr = window.location.hash.split('?')[1] || ''
    const key = new URLSearchParams(queryStr).get('key') || ''
    const check = () => {
      fetch(`${getMobileApiBase()}/api/mobile-product/status?key=${encodeURIComponent(key)}`)
        .then((r) => (r.ok ? r.json() : { active: false }))
        .then((d) => setServiceActive(Boolean(d?.active)))
        .catch(() => setServiceActive(false))
    }
    check()
    const timer = setInterval(check, 5000)
    return () => clearInterval(timer)
  }, [])
  const [form, setForm] = useState({
    name: '',
    barcode: '',
    category: categories[0]?.name || 'General',
    unit: 'Piece',
    purchase_price: '',
    selling_price: '',
    stock: '1',
  })

  const onSubmit = async (e) => {
    e.preventDefault()
    if (!form.name.trim()) return
    const queryStr = window.location.hash.split('?')[1] || ''
    const key = new URLSearchParams(queryStr).get('key') || ''
    const sellPaise = parseMoneyToPaise(form.selling_price || '0')
    const buyPaise = parseMoneyToPaise(form.purchase_price || '0')
    try {
      const res = await fetch(`${getMobileApiBase()}/api/mobile-product/add`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key,
          name: form.name.trim(),
          barcode: form.barcode.trim(),
          category: form.category,
          purchase_price: buyPaise,
          selling_price: sellPaise,
          mrp: sellPaise,
          stock: Number(form.stock) || 0,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.detail || 'Failed to add product')
      addProduct({
        id: data.id,
        name: form.name.trim(),
        barcode: form.barcode.trim(),
        category: form.category,
        purchase_price: buyPaise,
        selling_price: sellPaise,
        mrp: sellPaise,
        stock: Number(form.stock) || 0,
        min_stock: 5,
        unit: form.unit || 'Piece',
      })
      setSavedCount((c) => c + 1)
      toast.success('Product added', form.name.trim())
      setForm((f) => ({ ...f, name: '', barcode: '', purchase_price: '', selling_price: '', stock: '1' }))
    } catch (err) {
      toast.error('Error', err.message)
    }
  }

  if (!serviceActive) {
    return (
      <div className="mx-auto max-w-md p-6 text-center">
        <div className="card p-6 space-y-2">
          <h1 className="text-[16px] font-bold text-pos-text-main">{t('Mobile Product Service Stopped')}</h1>
          <p className="text-[12px] text-pos-text-secondary">
            {t('This session has been closed by the Admin. Scan a new QR code from Admin → Items to reconnect.')}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-md space-y-4 p-4">
      <div className="card p-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-800 text-gold-400">
            <PackagePlus className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-[16px] font-bold text-pos-text-main">{t('POS Add Product')}</h1>
            <p className="text-[11.5px] text-pos-text-secondary">{t('Scan barcode with phone camera and save directly')}</p>
          </div>
        </div>

        {savedCount > 0 && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[12px] text-emerald-600">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{savedCount} product(s) added this session</span>
          </div>
        )}

        <form onSubmit={onSubmit} className="mt-4 space-y-3">
          <div>
            <label className="mb-1 block text-[12px] font-medium text-pos-text-secondary">{t('Product Name')} *</label>
            <input className="input" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Aashirvaad Atta 5kg" />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium text-pos-text-secondary">{t('Barcode')}</label>
            <div className="flex gap-2">
              <input className="input flex-1" value={form.barcode} onChange={(e) => setForm((f) => ({ ...f, barcode: e.target.value }))} placeholder="Scan or type barcode" />
              <Button type="button" variant="secondary" size="sm" icon={Camera} onClick={() => setCameraOpen(true)}>
                {t('Scan')}
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[12px] font-medium text-pos-text-secondary">{t('Purchase Price (₹)')}</label>
              <input className="input" type="number" step="0.01" min="0" value={form.purchase_price} onChange={(e) => setForm((f) => ({ ...f, purchase_price: e.target.value }))} placeholder="0.00" />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-pos-text-secondary">{t('Selling Price (₹)')} *</label>
              <input className="input" type="number" step="0.01" min="0" required value={form.selling_price} onChange={(e) => setForm((f) => ({ ...f, selling_price: e.target.value }))} placeholder="0.00" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="block text-[12px] font-medium text-pos-text-secondary">{t('Category')}</label>
                <button type="button" className="text-[11px] font-medium text-pos-primary hover:underline" onClick={() => setAddingCategory((v) => !v)}>
                  {addingCategory ? t('Cancel') : '+ ' + t('New')}
                </button>
              </div>
              {addingCategory ? (
                <div className="flex gap-1.5">
                  <input className="input flex-1" value={newCategoryName} onChange={(e) => setNewCategoryName(e.target.value)} placeholder={t('New category')} onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      const name = newCategoryName.trim()
                      if (!name) return
                      try { useAppStore.getState().addCategory({ name }) } catch (_) {}
                      setForm((f) => ({ ...f, category: name }))
                      setNewCategoryName('')
                      setAddingCategory(false)
                    }
                  }} />
                  <Button type="button" variant="secondary" size="sm" onClick={() => {
                    const name = newCategoryName.trim()
                    if (!name) return
                    try { useAppStore.getState().addCategory({ name }) } catch (_) {}
                    setForm((f) => ({ ...f, category: name }))
                    setNewCategoryName('')
                    setAddingCategory(false)
                  }}>{t('Add')}</Button>
                </div>
              ) : (
                <select className="input" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}>
                  {(categories.length ? categories : [{ name: 'General' }]).map((c) => (
                    <option key={c.name} value={c.name}>{c.name}</option>
                  ))}
                </select>
              )}
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="block text-[12px] font-medium text-pos-text-secondary">{t('Unit')}</label>
                <button type="button" className="text-[11px] font-medium text-pos-primary hover:underline" onClick={() => setAddingUnit((v) => !v)}>
                  {addingUnit ? t('Cancel') : '+ ' + t('New')}
                </button>
              </div>
              {addingUnit ? (
                <div className="flex gap-1.5">
                  <input className="input flex-1" value={newUnitName} onChange={(e) => setNewUnitName(e.target.value)} placeholder={t('e.g. Pack')} onKeyDown={(e) => {
                    if (e.key === 'Enter') { e.preventDefault(); const name = newUnitName.trim(); if (!name) return; setForm((f) => ({ ...f, unit: name })); setNewUnitName(''); setAddingUnit(false); }
                  }} />
                  <Button type="button" variant="secondary" size="sm" onClick={() => { const name = newUnitName.trim(); if (!name) return; setForm((f) => ({ ...f, unit: name })); setNewUnitName(''); setAddingUnit(false); }}>{t('Add')}</Button>
                </div>
              ) : (
                <select className="input" value={form.unit} onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}>
                  {[...new Set(['Piece','Packet','Box','Bundle','Roll','Bottle','Kg','Litre','Dozen','Set', form.unit].filter(Boolean))].map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              )}
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium text-pos-text-secondary">{t('Opening Stock')}</label>
            <input className="input" type="number" step="0.01" min="0" value={form.stock} onChange={(e) => setForm((f) => ({ ...f, stock: e.target.value }))} />
          </div>
          <Button type="submit" variant="primary" className="w-full">{t('Save Product')}</Button>
        </form>
      </div>

      <CameraBarcodeModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onDetected={(code) => setForm((f) => ({ ...f, barcode: code }))}
      />
    </div>
  )
}
