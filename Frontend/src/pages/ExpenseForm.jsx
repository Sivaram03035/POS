import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams, useParams } from 'react-router-dom'
import { ArrowLeft, Printer, Save, Share2, Trash2, X, Plus, ReceiptText } from 'lucide-react'
import { useAppStore } from '../store/useAppStore.js'
import { computeExpenseTotals, paymentTotal } from '../services/expenseService.js'
import { fmtINR, parseMoneyToPaise, rupeesInput } from '../utils/currency.js'
import { combineDateTime, dateKey, formatDate, formatTime, timeKey } from '../utils/date.js'
import { printDocument } from '../utils/print.js'
import PageHeader from '../components/common/PageHeader.jsx'
import Button from '../components/common/Button.jsx'
import Modal from '../components/common/Modal.jsx'
import ConfirmDialog from '../components/common/ConfirmDialog.jsx'
import PrintSheet from '../components/common/PrintSheet.jsx'
import { Input, Select, Textarea } from '../components/common/Field.jsx'
import { useToast } from '../context/ToastContext.jsx'
import { cx } from '../utils/cx.js'
import { t } from '../utils/language.js'
import { useWhatsAppShare } from '../hooks/useWhatsAppShare.js'
import ShareOptionsModal from '../components/common/ShareOptions.jsx'

const newItem = () => ({ key: `line-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, name: '', qty: '1', rate: '' })

function blankDraft(paymentTypes, categoryId = '') {
  return {
    categoryId,
    date: dateKey(new Date()),
    time: timeKey(new Date()),
    amount: '',
    paymentTypeId: paymentTypes[0]?.id || '',
    notes: '',
  }
}

function draftFromExpense(expense, paymentTypes) {
  return {
    categoryId: expense.category_id || '',
    date: dateKey(expense.date),
    time: timeKey(expense.date),
    amount: rupeesInput(expense.amount || 0),
    paymentTypeId: (expense.payments?.[0]?.type_id || paymentTypes[0]?.id || ''),
    notes: expense.notes || '',
  }
}

export default function ExpenseForm() {
  const [searchParams] = useSearchParams()
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const shareWhatsApp = useWhatsAppShare()

  const expense = useAppStore((s) => (id ? s.expenses.find((e) => e.id === id) : null))
  const expenseCategories = useAppStore((s) => s.expenseCategories)
  const paymentTypes = useAppStore((s) => s.paymentTypes)
  const companies = useAppStore((s) => s.companies)
  const activeCompanyId = useAppStore((s) => s.activeCompanyId)
  const createExpense = useAppStore((s) => s.createExpense)
  const updateExpense = useAppStore((s) => s.updateExpense)
  const deleteExpense = useAppStore((s) => s.deleteExpense)
  const settings = useAppStore((s) => s.settings)

  const activeCompany = companies.find((c) => c.id === activeCompanyId) || companies[0]
  const editing = Boolean(expense)

  const urlCategoryId = searchParams.get('category') || ''

  const [draft, setDraft] = useState(() => {
    if (expense) return draftFromExpense(expense, paymentTypes)
    return blankDraft(paymentTypes, urlCategoryId)
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [categoryModal, setCategoryModal] = useState(false)
  const [categoryName, setCategoryName] = useState('')
  const [categoryError, setCategoryError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [shareModalOpen, setShareModalOpen] = useState(false)
  const [shareModalData, setShareModalData] = useState(null)

  const setField = (patch) => setDraft((current) => ({ ...current, ...patch }))

  const totals = useMemo(
    () =>
      computeExpenseTotals({
        items: [{ name: draft.notes || 'Expense', qty: 1, rate: parseMoneyToPaise(draft.amount) }],
        discount: 0,
        charges: 0,
        roundOff: false,
      }),
    [draft.amount, draft.notes],
  )

  const chosenCategory = expenseCategories.find((category) => category.id === draft.categoryId)

  useEffect(() => {
    if (!id) return
    if (expense) {
      setDraft(draftFromExpense(expense, paymentTypes))
      setError('')
    }
  }, [id, expense, paymentTypes])

  const saveCategory = () => {
    try {
      const category = addExpenseCategory({ name: categoryName })
      setField({ categoryId: category.id })
      setCategoryModal(false)
      setCategoryName('')
      setCategoryError('')
      toast.success('Category added', `${category.name} is ready for this expense.`)
    } catch (err) {
      setCategoryError(err.message)
    }
  }

  const buildPayload = () => ({
    categoryId: draft.categoryId,
    date: combineDateTime(draft.date, draft.time),
    amount: parseMoneyToPaise(draft.amount),
    items: [{ name: draft.notes || 'Expense', qty: 1, rate: parseMoneyToPaise(draft.amount) }],
    discount: 0,
    charges: 0,
    roundOff: false,
    payments: [{ typeId: draft.paymentTypeId, amount: parseMoneyToPaise(draft.amount) }],
    notes: draft.notes,
  })

  const validate = () => {
    if (!draft.categoryId) return 'Choose an expense category.'
    const amount = parseMoneyToPaise(draft.amount)
    if (!(amount > 0)) return 'Enter an amount greater than zero.'
    return ''
  }

  const persist = () => {
    const message = validate()
    if (message) {
      setError(message)
      return
    }
    setError('')
    setSaving(true)
    const result = editing ? updateExpense(expense.id, buildPayload()) : createExpense(buildPayload())
    setSaving(false)
    if (!result.ok) {
      setError(result.error)
      toast.error('Expense not saved', result.error)
      return
    }
    toast.success(
      editing ? 'Expense updated' : 'Expense saved',
      `${result.expense.voucher_no} · ${fmtINR(result.expense.amount)}`,
    )
    navigate('/expenses')
  }

  const addExpenseCategory = useAppStore((s) => s.addExpenseCategory)

  const doDelete = () => {
    if (!expense) return
    deleteExpense(expense.id)
    setConfirmDelete(false)
    setDeleting(false)
    toast.success('Expense deleted', `${expense.voucher_no} removed from the expense book.`)
    navigate('/expenses')
  }

  const doPrint = () => {
    printDocument('a4', settings.receiptWidth)
    setPrinting(true)
  }

  useEffect(() => {
    if (!printing) return undefined
    const timer = setTimeout(() => {
      try { window.print() } catch { /* jsdom / unsupported */ }
      setPrinting(false)
    }, 60)
    return () => clearTimeout(timer)
  }, [printing])

  const doShare = () => {
    const title = `${editing ? expense.voucher_no : 'Expense'} · ${activeCompany?.name || 'Business'}`
    const text = `${title}\n${chosenCategory?.name || 'Expense'} · ${fmtINR(totals.total)}\n${formatDate(combineDateTime(draft.date, draft.time))}`
    setShareModalData({
      defaultMessage: text,
      defaultFilename: `${editing ? expense.voucher_no : 'expense'}.pdf`,
      elementRef: null,
      pdfIncludeOptions: { customer: true, items: true, payment: true, footer: true, prices: true },
    })
    setShareModalOpen(true)
  }

  if (id && !expense) {
    return (
      <div className="card mx-auto max-w-lg px-6 py-10 text-center">
        <ReceiptText className="mx-auto h-8 w-8 text-pos-text-muted" />
        <h1 className="mt-3 text-[17px] font-semibold text-pos-text-main">{t("Voucher not found")}</h1>
        <p className="mt-1 text-[12.5px] text-pos-text-secondary">{t("It may have been deleted from the expense book.")}</p>
        <div className="mt-4">
          <Button variant="primary" size="sm" icon={ArrowLeft} onClick={() => navigate('/expenses')}>{t("Back to expenses")}</Button>
        </div>
      </div>
    )
  }

  const printDate = combineDateTime(draft.date, draft.time)

  return (
    <div className="pb-6">
      <PageHeader
        title={editing ? 'Edit Expense' : 'Expense'}
        description={editing
          ? `${expense.voucher_no} · saved ${formatDate(expense.created_at)}`
          : `New expense for ${activeCompany?.name || 'this business'} · amount in Indian Rupees.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {editing ? (
              <Button variant="ghost" size="sm" icon={Trash2} onClick={() => setConfirmDelete(true)}>{t("Delete")}</Button>
            ) : null}
            <Button variant="secondary" size="sm" icon={Share2} onClick={doShare}>{t("Share via WhatsApp")}</Button>
            <Button variant="secondary" size="sm" icon={ArrowLeft} onClick={() => navigate('/expenses')}>{t("Back")}</Button>
            <Button variant="primary" size="sm" icon={Save} onClick={persist} loading={saving}>{t("Save")}</Button>
          </div>
        }
      />

      {error ? (
        <div className="mb-4 rounded-lg border border-pos-danger bg-pos-danger-bg px-3.5 py-2.5 text-[12.5px] font-medium text-pos-danger">
          {error}
        </div>
      ) : null}

      <div className="max-w-xl space-y-4">
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-pos-border px-4 py-2.5">
            <p className="text-[12.5px] font-semibold text-pos-text-secondary">{t("Expense details")}</p>
            <span className="font-mono text-[11.5px] text-pos-text-muted">
              {editing ? expense.voucher_no : 'Number assigned on save'}
            </span>
          </div>
          <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              label={t("Expense / Voucher No.")}
              value={editing ? expense.voucher_no : 'Auto (EXP-YEAR-####)'}
              readOnly
              disabled
              className="font-mono text-[12px]"
            />
            <Input
              label={t("Date")}
              type="date"
              value={draft.date}
              onChange={(e) => setField({ date: e.target.value })}
            />
            <Input
              label={t("Time")}
              type="time"
              value={draft.time}
              onChange={(e) => setField({ time: e.target.value })}
            />
            <div>
              <p className="label">{t("Expense category")}</p>
              <div className="flex gap-1.5">
                <Select
                  aria-label={t("Expense category")}
                  value={draft.categoryId}
                  onChange={(e) => setField({ categoryId: e.target.value })}
                  className="!py-1.5"
                >
                  <option value="">{t("Choose category…")}</option>
                  {expenseCategories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {t(category.name)}
                    </option>
                  ))}
                </Select>
                <button
                  type="button"
                  onClick={() => setCategoryModal(true)}
                  className="btn-icon h-[34px] w-9 shrink-0"
                  aria-label={t("Add expense category")}
                  title={t("Add expense category")}
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="p-4">
            <Input
              label={t("Amount (₹)")}
              inputMode="decimal"
              value={draft.amount}
              onChange={(e) => setField({ amount: e.target.value })}
              placeholder="0.00"
              aria-label={t("Amount (₹)")}
              className="text-xl font-semibold"
            />
            <p className="mt-1 text-[11px] text-pos-text-secondary">
              {t("Total")}: <span className="num font-semibold">{fmtINR(totals.total)}</span>
            </p>
          </div>
        </div>

        <div className="card p-4">
          <Textarea
            label={t("Notes")}
            rows={2}
            value={draft.notes}
            onChange={(e) => setField({ notes: e.target.value })}
            placeholder={t("Optional — what was this for?")}
          />
        </div>
      </div>

      <Modal
        open={categoryModal}
        onClose={() => setCategoryModal(false)}
        title={t("Add expense category")}
        description={t("Categories group expenses for the expense report and category totals.")}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCategoryModal(false)}>{t("Cancel")}</Button>
            <Button variant="primary" onClick={saveCategory}>{t("Add category")}</Button>
          </>
        }
      >
        <Input
          label={t("Category name")}
          required
          value={categoryName}
          onChange={(e) => setCategoryName(e.target.value)}
          placeholder={t("e.g. Electricity, Rent, Petrol")}
          error={categoryError}
          autoFocus
        />
      </Modal>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={doDelete}
        title={t('Delete {name}?').replace('{name}', expense?.voucher_no || t('this expense'))}
        description={t("The expense will be removed from the expense book. This cannot be undone.")}
        confirmLabel={t("Delete expense")}
      />

      <PrintSheet active={printing}>
        <div className="sheet mx-auto max-w-[186mm] bg-pos-surface p-8 text-pos-text-main">
          <div className="flex items-start justify-between border-b border-pos-border pb-4">
            <div>
              <p className="text-[18px] font-semibold">{activeCompany?.name || 'Business'}</p>
              <p className="text-[11.5px] text-pos-text-secondary">{activeCompany?.address}</p>
              <p className="text-[11.5px] text-pos-text-secondary">{activeCompany?.phone || ''}</p>
            </div>
            <div className="text-right">
              <p className="text-[14px] font-semibold uppercase tracking-wide">{t("Expense Voucher")}</p>
              <p className="font-mono text-[11.5px]">{editing ? expense.voucher_no : 'DRAFT'}</p>
              <p className="text-[11.5px]">{formatDate(printDate)} · {formatTime(printDate)}</p>
            </div>
          </div>
          <p className="mt-3 text-[11.5px]">
            <span className="font-semibold">{t("Category:")}</span> {chosenCategory?.name ? t(chosenCategory.name) : '—'}
          </p>
          <table className="mt-3 w-full text-[11.5px]">
            <thead>
              <tr className="border-b border-pos-border text-left">
                <th className="py-1.5">{t("Description")}</th>
                <th className="py-1.5 text-right">{t("Amount")}</th>
              </tr>
            </thead>
            <tbody>
              <tr key="expense-1" className="border-b border-slate-100">
                <td className="py-1.5">{draft.notes || t('Expense')}</td>
                <td className="py-1.5 text-right">{fmtINR(totals.total)}</td>
              </tr>
            </tbody>
          </table>
          <div className="mt-3 ml-auto w-64 space-y-1 text-[11.5px]">
            <div className="flex justify-between border-t border-pos-border pt-1 text-[13px] font-semibold">
              <span>{t("Total")}</span>
              <span>{fmtINR(totals.total)}</span>
            </div>
          </div>
          <p className="mt-4 text-[10.5px] text-pos-text-secondary">
            {t("Paid by")}: {paymentTypes.find((type) => type.id === draft.paymentTypeId)?.name || '—'}
            {draft.notes ? ` · ${draft.notes}` : ''}
          </p>
        </div>
      </PrintSheet>

      <ShareOptionsModal
        isOpen={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        onShare={({ format, content }) => {
          shareWhatsApp({ format, content, element: shareModalData?.elementRef, filename: shareModalData?.defaultFilename, pdfOptions: shareModalData?.pdfIncludeOptions })
        }}
        defaultMessage={shareModalData?.defaultMessage}
        defaultFilename={shareModalData?.defaultFilename}
        elementRef={shareModalData?.elementRef}
        pdfIncludeOptions={shareModalData?.pdfIncludeOptions}
        title={t("Share expense via WhatsApp")}
      />
    </div>
  )
}
