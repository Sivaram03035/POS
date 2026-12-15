import { AlertTriangle, HelpCircle } from 'lucide-react'
import Modal from './Modal.jsx'
import Button from './Button.jsx'
import { cx } from '../../utils/cx.js'
import { useLanguage } from '../../hooks/useLanguage.js'
import { t } from '../../utils/language.js'

export default function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title = 'Are you sure?',
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  loading = false,
  children,
}) {
  const language = useLanguage()
  const Icon = tone === 'danger' ? AlertTriangle : HelpCircle
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={null}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            {typeof cancelLabel === 'string' ? t(cancelLabel, language) : cancelLabel}
          </Button>
          <Button variant={tone} onClick={onConfirm} loading={loading}>
            {typeof confirmLabel === 'string' ? t(confirmLabel, language) : confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex gap-3.5">
        <div
          className={cx(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
            tone === 'danger' ? 'bg-pos-danger-bg text-pos-danger' : 'bg-pos-warning-bg text-pos-warning',
          )}
        >
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0 pt-0.5">
          <h3 className="text-[15px] font-semibold text-pos-text-main">{typeof title === 'string' ? t(title, language) : title}</h3>
          {description ? <p className="mt-1 text-[13px] leading-relaxed text-pos-text-secondary">{typeof description === 'string' ? t(description, language) : description}</p> : null}
          {children}
        </div>
      </div>
    </Modal>
  )
}
