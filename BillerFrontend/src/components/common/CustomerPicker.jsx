import { useEffect, useMemo, useState } from 'react'
import { Check, Plus, UserRound } from 'lucide-react'
import { validateCustomerForm } from '../../utils/validation.js'
import { useAppStore } from '../../store/useAppStore.js'
import { useToast } from '../../context/ToastContext.jsx'
import { Input, Select } from './Field.jsx'
import Button from './Button.jsx'
import { t } from '../../utils/language.js'
import { transliterateToTamil } from '../../utils/transliterate.js'

/** Return the customer display name in the current language when a Tamil name exists. */
function customerName(customer, language) {
  if (!customer) return ''
  const tamil = String(customer.name_ta || '').trim()
  return language === 'ta' && tamil ? tamil : String(customer.name || '')
}

export default function CustomerPicker({ customers, selectedCustomerId, onSelect, compact = false }) {
  const language = useAppStore((s) => s.settings.language || 'en')
  const addCustomer = useAppStore((s) => s.addCustomer)
  const toast = useToast()
  const [form, setForm] = useState({ name: '', name_ta: '', phone: '', area: '', preferred_language: 'en' })
  const [tamilManual, setTamilManual] = useState(false)
  const [errors, setErrors] = useState({})
  const [editing, setEditing] = useState(!selectedCustomerId)
  const selected = customers.find((customer) => customer.id === selectedCustomerId)

  // Reset editing to false when a customer gets selected (so the "Change" button appears)
  useEffect(() => {
    if (selectedCustomerId) setEditing(false)
  }, [selectedCustomerId])

  const matches = useMemo(() => {
    const name = form.name.trim().toLowerCase()
    const phone = String(form.phone || '').replace(/\D/g, '')
    if (!name && !phone) return []
    return customers
      .filter((customer) => {
        const nameMatch = name && customer.name.toLowerCase().includes(name)
        const customerPhone = String(customer.phone || '').replace(/\D/g, '')
        const phoneMatch = phone && customerPhone.includes(phone)
        return nameMatch || phoneMatch
      })
      .slice(0, 5)
  }, [customers, form.name, form.phone])

  const create = () => {
    const found = validateCustomerForm(form)
    if (Object.keys(found).length) {
      setErrors(found)
      return
    }
    const duplicatePhone = customers.find(
      (customer) => String(customer.phone || '').replace(/\D/g, '') === String(form.phone || '').replace(/\D/g, ''),
    )
    if (duplicatePhone) {
      onSelect(duplicatePhone.id)
      setEditing(false)
      toast.info(t('Existing customer selected', language), duplicatePhone.name)
      return
    }
    const customer = addCustomer(form)
    onSelect(customer.id)
    setForm({ name: '', name_ta: '', phone: '', area: '', preferred_language: 'en' })
    setErrors({})
    setEditing(false)
    toast.success(t('Customer added', language), `${customer.name} · ${customer.phone}`)
  }

  if (selected && !editing) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-pos-primary/20 bg-pos-primary-light/60 px-2.5 py-2">
        <UserRound className="h-4 w-4 shrink-0 text-pos-primary" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12px] font-semibold text-pos-text-main">{customerName(selected, language)}</p>
          <p className="truncate text-[10.5px] text-pos-text-secondary">{selected.phone} · {selected.area || selected.address || t('Area not set', language)}</p>
        </div>
        <Check className="h-4 w-4 text-pos-primary" />
        <button type="button" className="text-[10.5px] font-semibold text-pos-primary hover:underline" onClick={() => setEditing(true)}>
          {t('Change', language)}
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-2 rounded-lg border border-pos-border bg-pos-surface p-2.5">
      <p className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-pos-text-secondary">
        <UserRound className="h-3.5 w-3.5" /> {t('Customer details', language)}
      </p>
      <div className={compact ? 'space-y-2' : 'grid gap-2 sm:grid-cols-3'}>
        <Input
          label={t('Name', language)}
          required
          value={form.name}
          onChange={(event) => {
            const name = event.target.value
            setForm((value) => ({
              ...value,
              name,
              ...(!tamilManual ? { name_ta: transliterateToTamil(name) } : {}),
            }))
            setErrors((value) => ({ ...value, name: '' }))
          }}
          error={errors.name}
          placeholder={t('Customer name', language)}
        />
        <Input
          label={t('Tamil name', language)}
          value={form.name_ta}
          onChange={(event) => {
            setTamilManual(true)
            setForm((value) => ({ ...value, name_ta: event.target.value }))
            setErrors((value) => ({ ...value, name_ta: '' }))
          }}
          placeholder={t('Customer name in Tamil', language)}
        />
        <Input
          label={t('Phone', language)}
          required
          value={form.phone}
          onChange={(event) => {
            setForm((value) => ({ ...value, phone: event.target.value }))
            setErrors((value) => ({ ...value, phone: '' }))
          }}
          error={errors.phone}
          placeholder="98400 12345"
        />
        <Input
          label={t('Area', language)}
          required
          value={form.area}
          onChange={(event) => {
            setForm((value) => ({ ...value, area: event.target.value }))
            setErrors((value) => ({ ...value, area: '' }))
          }}
          error={errors.area}
          placeholder={t('Neighbourhood / area', language)}
        />
        <Select
          label={t('Select customer', language)}
          value={selectedCustomerId || ''}
          onChange={(event) => {
            const id = event.target.value || null
            if (id) {
              onSelect(id)
              setEditing(false)
              setForm({ name: '', name_ta: '', phone: '', area: '', preferred_language: 'en' })
              setErrors({})
            }
          }}
        >
          <option value="">{t('Choose a customer', language)}</option>
          {customers.map((customer) => (
            <option key={customer.id} value={customer.id}>
              {customerName(customer, language)} · {customer.phone}
            </option>
          ))}
        </Select>
      </div>
      <label className="flex items-center gap-2 text-[11px] font-medium text-pos-text-secondary">
        <span>{t('Preferred bill language', language)}</span>
        <select
          className="select h-8 w-auto py-1 text-[11px]"
          value={form.preferred_language}
          onChange={(event) => setForm((value) => ({ ...value, preferred_language: event.target.value }))}
        >
          <option value="en">{t("English")}</option>
          <option value="ta">{t("தமிழ்")}</option>
        </select>
      </label>
      {matches.length ? (
        <div className="overflow-hidden rounded-md border border-pos-border">
          <p className="bg-pos-surface-elevated px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-pos-text-muted">{t('Matching customers', language)}</p>
          {matches.map((customer) => (
            <button
              key={customer.id}
              type="button"
              onClick={() => {
                onSelect(customer.id)
                setEditing(false)
                setForm({ name: '', name_ta: '', phone: '', area: '' })
                setErrors({})
              }}
              className="flex w-full items-center justify-between border-t border-pos-border px-2.5 py-2 text-left hover:bg-pos-primary-light"
            >
              <span>
                <span className="block text-[12px] font-semibold text-pos-text-main">{customerName(customer, language)}</span>
                <span className="block text-[10.5px] text-pos-text-secondary">{customer.phone} · {customer.area || customer.address || t('Area not set', language)}</span>
              </span>
              <span className="text-[10px] font-semibold text-pos-primary">{t('Select', language)}</span>
            </button>
          ))}
        </div>
      ) : form.name.trim() || form.phone.trim() ? (
        <Button type="button" size="sm" variant="primary" icon={Plus} onClick={create}>
          {t('Add as new customer', language)}
        </Button>
      ) : null}
      {selected && editing ? (
        <button
          type="button"
          className="text-[10.5px] font-medium text-pos-text-secondary hover:text-pos-text-main"
          onClick={() => setEditing(false)}
        >
          {t('Keep selected customer', language)}
        </button>
      ) : null}
    </div>
  )
}
