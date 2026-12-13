import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  MoreVertical,
  Plus,
  Printer,
  ReceiptText,
  Save,
  Settings,
  Share2,
  Trash2,
  Trash,
  X,
} from 'lucide-react'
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

function blankDraft(paymentTypes) {
  return {
    categoryId: '',
    date: dateKey(new Date()),
    time: timeKey(new Date()),
    gstEnabled: false,
    gstRate: '5',
    discount: '0',
    charges: '0',
    roundOff: false,
    items: [newItem(), newItem()],
    payments: [{ key: 'pay-1', typeId: paymentTypes[0]?.id || '', amount: '' }],
    notes: '',
  }
}

function draftFromExpense(expense) {
  return {
    categoryId: expense.category_id || '',
    date: dateKey(expense.date),
    time: timeKey(expense.date),
    gstEnabled: Boolean(expense.gst_enabled),
    gstRate: String(expense.gst_rate ?? 5),
    discount: rupeesInput(expense.discount || 0),
    charges: rupeesInput(expense.charges || 0),
    roundOff: Number(expense.round_off) !== 0,
    items: (expense.items || []).map((item, index) => ({
      key: `line-${index}-${Date.now().toString(36)}`,
      name: item.name || '',
      qty: String(item.qty ?? 1),
      rate: rupeesInput(item.rate || 0),
    })),
    payments: (expense.payments || []).map((payment, index) => ({
      key: `pay-${index}-${Date.now().toString(36)}`,
      typeId: payment.type_id || '',
      amount: rupeesInput(payment.amount || 0),
    })),
    notes: expense.notes || '',
  }
}

export default function ExpenseForm() {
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
  const duplicateExpense = useAppStore((s) => s.duplicateExpense)
  const deleteExpense = useAppStore((s) => s.deleteExpense)
  const addExpenseCategory = useAppStore((s) => s.addExpenseCategory)
  const addPaymentType = useAppStore((s) => s.addPaymentType)
  const settings = useAppStore((s) => s.settings)

  const activeCompany = companies.find((c) => c.id === activeCompanyId) || companies[0]
  const editing = Boolean(expense)

  const [draft, setDraft] = useState(() =>
    expense ? draftFromExpense(expense) : blankDraft(paymentTypes),
  )
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [overflow, setOverflow] = useState(false)
  const [categoryModal, setCategoryModal] = useState(false)
  const [categoryName, setCategoryName] = useState('')
  const [categoryError, setCategoryError] = useState('')
  const [paymentModal, setPaymentModal] = useState(false)
  const [paymentName, setPaymentName] = useState('')
  const [paymentAccount, setPaymentAccount] = useState('cash')
  const [paymentError, setPaymentError] = useState('')
  const [prefsOpen, setPrefsOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [shareModalOpen, setShareModalOpen] = useState(false)
  const [shareModalData, setShareModalData] = useState(null)
  const overflowRef = useRef(null)

  const setField = (patch) => setDraft((current) => ({ ...current, ...patch }))

  const totals = useMemo(
    () =>
      computeExpenseTotals({
        items: draft.items.map((item) => ({
          name: item.name,
          qty: Number(item.qty) || 0,
          rate: parseMoneyToPaise(item.rate),
        })),
        gstEnabled: draft.gstEnabled,
        gstRate: Number(draft.gstRate) || 0,
        discount: parseMoneyToPaise(draft.discount),
        charges: parseMoneyToPaise(draft.charges),
        roundOff: draft.roundOff,
      }),
    [draft.items, draft.gstEnabled, draft.gstRate, draft.discount, draft.charges, draft.roundOff],
  )

  // A single tender always tracks the voucher total; splits are left alone.
  useEffect(() => {
    setDraft((current) => {
      if (current.payments.length !== 1) return current
      const next = rupeesInput(totals.total)
      if (current.payments[0].amount === next) return current
      return { ...current, payments: [{ ...current.payments[0], amount: next }] }
    })
  }, [totals.total])

  useEffect(() => {
    if (!overflow) return undefined
    const onClick = (event) => {
      if (overflowRef.current && !overflowRef.current.contains(event.target)) setOverflow(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [overflow])

  useEffect(() => {
    if (!id) return
    if (expense) {
      setDraft(draftFromExpense(expense))
      setError('')
    }
  }, [id, expense])

  const chosenCategory = expenseCategories.find((category) => category.id === draft.categoryId)
  const effectivePayments = draft.payments.map((payment) =>
    payment.amount === '' ? { ...payment, amount: rupeesInput(totals.total) } : payment,
  )
  const paid = paymentTotal(
    effectivePayments.map((payment) => ({ amount: parseMoneyToPaise(payment.amount) })),
  )
  const remaining = totals.total - paid

  const buildPayload = () => ({
    categoryId: draft.categoryId,
    date: combineDateTime(draft.date, draft.time),
    items: draft.items.map((item) => ({
      name: item.name,
      qty: Number(item.qty) || 0,
      rate: parseMoneyToPaise(item.rate),
    })),
    gstEnabled: draft.gstEnabled,
    gstRate: Number(draft.gstRate) || 0,
    discount: parseMoneyToPaise(draft.discount),
    charges: parseMoneyToPaise(draft.charges),
    roundOff: draft.roundOff,
    payments: effectivePayments.map((payment) => ({
      typeId: payment.typeId,
      amount: parseMoneyToPaise(payment.amount),
    })),
    notes: draft.notes,
  })

  const validate = () => {
    if (!draft.categoryId) return 'Choose an expense category.'
    if (!totals.activeLines.some((line) => line.name && line.amount > 0)) {
      return 'Add at least one billed item with a name and amount.'
    }
    if (!(totals.total > 0)) return 'The voucher total must be greater than zero.'
    if (paid !== totals.total) {
      return `Payments add up to ${(paid / 100).toFixed(2)} but the voucher is ${(totals.total / 100).toFixed(2)}.`
    }
    return ''
  }

  const persist = (andNew = false) => {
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
      toast.error('Voucher not saved', result.error)
      return
    }
    toast.success(
      editing ? 'Voucher updated' : 'Expense saved',
      `${result.expense.voucher_no} · ${fmtINR(result.expense.total)}`,
    )
    if (andNew) {
      setDraft((current) => ({
        ...blankDraft(paymentTypes),
        categoryId: current.categoryId,
        gstEnabled: current.gstEnabled,
        gstRate: current.gstRate,
        roundOff: current.roundOff,
      }))
      return
    }
    navigate('/expenses')
  }

  const addLine = () => setField({ items: [...draft.items, newItem()] })
  const updateLine = (key, patch) =>
    setField({ items: draft.items.map((item) => (item.key === key ? { ...item, ...patch } : item)) })
  const removeLine = (key) => setField({ items: draft.items.filter((item) => item.key !== key) })

  const addSplit = () => {
    const nextType = paymentTypes.find((type) => type.id !== draft.payments[0]?.typeId) || paymentTypes[0]
    setField({
      payments: [
        ...draft.payments,
        {
          key: `pay-${Date.now().toString(36)}`,
          typeId: nextType?.id || '',
          amount: remaining > 0 ? rupeesInput(remaining) : '',
        },
      ],
    })
  }

  const balanceSplit = () => {
    if (draft.payments.length < 2) return
    setField({
      payments: draft.payments.map((payment, index) =>
        index === draft.payments.length - 1
          ? { ...payment, amount: rupeesInput(Math.max(0, remaining + parseMoneyToPaise(payment.amount))) }
          : payment,
      ),
    })
  }

  const saveCategory = () => {
    try {
      const category = addExpenseCategory({ name: categoryName })
      setField({ categoryId: category.id })
      setCategoryModal(false)
      setCategoryName('')
      setCategoryError('')
      toast.success('Category added', `${category.name} is ready for this voucher.`)
    } catch (err) {
      setCategoryError(err.message)
    }
  }

  const savePaymentType = () => {
    try {
      const type = addPaymentType({ name: paymentName, account: paymentAccount })
      setField({
        payments: draft.payments.map((payment, index) =>
          index === draft.payments.length - 1 ? { ...payment, typeId: type.id } : payment,
        ),
      })
      setPaymentModal(false)
      setPaymentName('')
      setPaymentError('')
      toast.success('Payment type added', `${type.name} is available on this voucher.`)
    } catch (err) {
      setPaymentError(err.message)
    }
  }

  const doDuplicate = () => {
    if (!expense) return
    const result = duplicateExpense(expense.id)
    setOverflow(false)
    if (!result.ok) {
      toast.error('Could not duplicate', result.error)
      return
    }
    toast.success('Voucher duplicated', `${result.expense.voucher_no} created as a copy.`)
    navigate(`/expenses/${result.expense.id}/edit`)
  }

  const doDelete = () => {
    if (!expense) return
    deleteExpense(expense.id)
    setConfirmDelete(false)
    setOverflow(false)
    toast.success('Voucher deleted', `${expense.voucher_no} removed from the expense book.`)
    navigate('/expenses')
  }

  const doPrint = () => {
    setOverflow(false)
    printDocument('a4', settings.receiptWidth)
    setPrinting(true)
  }

  useEffect(() => {
    if (!printing) return undefined
    const timer = setTimeout(() => {
      try {
        window.print()
      } catch {
        /* jsdom / unsupported */
      }
      setPrinting(false)
    }, 60)
    return () => clearTimeout(timer)
  }, [printing])

  const doShare = () => {
    setOverflow(false)
    const title = `${editing ? expense.voucher_no : 'Draft expense'} · ${activeCompany?.name || 'Business'}`
    const text = `${title}\n${chosenCategory?.name || 'Expense'} · ${fmtINR(totals.total)}\n${formatDate(
      combineDateTime(draft.date, draft.time),
    )}`
    setShareModalData({
      defaultMessage: text,
      defaultFilename: `${editing ? expense.voucher_no : 'expense'}.pdf`,
      elementRef: null,
      pdfIncludeOptions: {
        customer: true,
        items: true,
        gst: true,
        payment: true,
        footer: true,
        prices: true,
      },
    })
    setShareModalOpen(true)
  }

  if (id && !expense) {
    return (
      <div className="card mx-auto max-w-lg px-6 py-10 text-center">
        <ReceiptText className="mx-auto h-8 w-8 text-slate-400" />
        <h1 className="mt-3 text-[17px] font-semibold text-slate-900">{t("Voucher not found")}</h1>
        <p className="mt-1 text-[12.5px] text-slate-500">{t("It may have been deleted from the expense book.")}</p>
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
        description={
          editing
            ? `${expense.voucher_no} · saved ${formatDate(expense.created_at)}`
            : `New voucher for ${activeCompany?.name || 'this business'} · amounts in Indian Rupees.`
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setField({ gstEnabled: !draft.gstEnabled })}
              className={cx(
                'flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] font-semibold transition-colors',
                draft.gstEnabled
                  ? 'border-brand-300 bg-brand-50 text-brand-800'
                  : 'border-line bg-white text-slate-500 hover:text-slate-800',
              )}
              aria-pressed={draft.gstEnabled}
            >
              <span
                className={cx(
                  'flex h-3.5 w-3.5 items-center justify-center rounded-sm border',
                  draft.gstEnabled ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white',
                )}
              >
                {draft.gstEnabled ? <Check className="h-2.5 w-2.5" /> : null}
              </span>{t("GST")}</button>
            <button
              type="button"
              onClick={() => setPrefsOpen(true)}
              className="btn-icon h-8 w-8"
              aria-label={t("Voucher settings")}
            >
              <Settings className="h-4 w-4" />
            </button>
            <div className="relative" ref={overflowRef}>
              <button
                type="button"
                onClick={() => setOverflow((value) => !value)}
                className="btn-icon h-8 w-8"
                aria-label={t("More voucher actions")}
                aria-expanded={overflow}
              >
                <MoreVertical className="h-4 w-4" />
              </button>
              {overflow ? (
                <div className="absolute right-0 top-[calc(100%+6px)] z-30 w-52 overflow-hidden rounded-lg border border-line bg-white shadow-float">
                  <button
                    type="button"
                    onClick={doDuplicate}
                    disabled={!editing}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12.5px] text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <Copy className="h-3.5 w-3.5 text-slate-400" />{t("Duplicate voucher")}</button>
                  <button
                    type="button"
                    onClick={doPrint}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12.5px] text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5 text-slate-400" />{t("Print voucher")}</button>
                  <button
                    type="button"
                    onClick={doShare}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12.5px] text-slate-700 hover:bg-slate-50"
                  >
                    <Share2 className="h-3.5 w-3.5 text-slate-400" />{t("Share summary")}</button>
                  <button
                    type="button"
                    onClick={() => {
                      setOverflow(false)
                      setConfirmDelete(true)
                    }}
                    disabled={!editing}
                    className="flex w-full items-center gap-2 border-t border-line px-3 py-2 text-left text-[12.5px] font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />{t("Delete voucher")}</button>
                </div>
              ) : null}
            </div>
            <Button variant="secondary" size="sm" icon={ArrowLeft} onClick={() => navigate('/expenses')}>{t("Back")}</Button>
            <Button variant="secondary" size="sm" onClick={() => persist(true)} loading={saving}>{t("Save & New")}</Button>
            <Button variant="primary" size="sm" icon={Save} onClick={() => persist(false)} loading={saving}>{t("Save")}</Button>
          </div>
        }
      />

      {error ? (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12.5px] font-medium text-rose-700">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_372px]">
        <div className="space-y-4">
          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
              <p className="text-[12.5px] font-semibold text-slate-700">{t("Voucher details")}</p>
              <span className="font-mono text-[11.5px] text-slate-400">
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
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <p className="text-[12.5px] font-semibold text-slate-700">{t("Billed items")}</p>
              <Button variant="secondary" size="sm" icon={Plus} onClick={addLine}>{t("Add row")}</Button>
            </div>
            <div className="overflow-x-auto">
              <table className="table-shell">
                <thead>
                  <tr>
                    <th className="w-8">#</th>
                    <th>{t("Item name")}</th>
                    <th className="w-24 text-right">{t("Qty")}</th>
                    <th className="w-32 text-right">{t("Rate (₹)")}</th>
                    <th className="w-32 text-right">{t("Amount")}</th>
                    <th className="w-10" />
                  </tr>
                </thead>
                <tbody>
                  {draft.items.map((item, index) => {
                    const amount = Math.round(parseMoneyToPaise(item.rate) * (Number(item.qty) || 0))
                    return (
                      <tr key={item.key}>
                        <td className="text-[11.5px] text-slate-400">{index + 1}</td>
                        <td>
                          <input
                            className="input !py-1.5 text-[12.5px]"
                            value={item.name}
                            placeholder={t("What was bought or paid for")}
                            aria-label={t(`Item ${index + 1} name`)}
                            onChange={(e) => updateLine(item.key, { name: e.target.value })}
                          />
                        </td>
                        <td>
                          <input
                            className="input !py-1.5 text-right text-[12.5px]"
                            inputMode="decimal"
                            value={item.qty}
                            aria-label={t(`Item ${index + 1} quantity`)}
                            onChange={(e) => updateLine(item.key, { qty: e.target.value })}
                          />
                        </td>
                        <td>
                          <input
                            className="input !py-1.5 text-right text-[12.5px]"
                            inputMode="decimal"
                            value={item.rate}
                            placeholder="0.00"
                            aria-label={t(`Item ${index + 1} rate`)}
                            onChange={(e) => updateLine(item.key, { rate: e.target.value })}
                          />
                        </td>
                        <td className="num text-right text-[12.5px] font-semibold text-slate-800">
                          {fmtINR(amount)}
                        </td>
                        <td className="text-right">
                          <button
                            type="button"
                            onClick={() => removeLine(item.key)}
                            className="btn-icon h-7 w-7 hover:!bg-rose-50 hover:!text-rose-600"
                            aria-label={t(`Remove item ${index + 1}`)}
                          >
                            <Trash className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={2} className="text-[12px] font-semibold text-slate-600">{t("Totals")}</td>
                    <td className="num text-right text-[12.5px] font-semibold text-slate-900">
                      {totals.totalQty}
                    </td>
                    <td className="text-right text-[11px] uppercase tracking-wide text-slate-400">{t("qty")}</td>
                    <td className="num text-right text-[13px] font-semibold text-slate-900">
                      {fmtINR(totals.subTotal)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <div className="card p-4">
            <Textarea
              label={t("Notes")}
              rows={2}
              value={draft.notes}
              onChange={(e) => setField({ notes: e.target.value })}
              placeholder={t("Optional — bill reference, paid to, or why this was spent")}
            />
          </div>
        </div>

        <div className="space-y-4">
          <div className="card overflow-hidden">
            <div className="border-b border-line px-4 py-2.5">
              <p className="text-[12.5px] font-semibold text-slate-700">{t("Tax, discount & charges")}</p>
            </div>
            <div className="space-y-3 p-4">
              {draft.gstEnabled ? (
                <Input
                  label={t("GST rate (%)")}
                  inputMode="decimal"
                  value={draft.gstRate}
                  onChange={(e) => setField({ gstRate: e.target.value })}
                />
              ) : null}
              <Input
                label={t("Discount (₹)")}
                inputMode="decimal"
                value={draft.discount}
                onChange={(e) => setField({ discount: e.target.value })}
              />
              <Input
                label={t("Charges (₹)")}
                inputMode="decimal"
                value={draft.charges}
                onChange={(e) => setField({ charges: e.target.value })}
                hint={t("Freight, labour or any other billed charge")}
              />

              <div className="space-y-1.5 rounded-lg bg-slate-50 px-3 py-2.5 text-[12.5px]">
                <div className="flex justify-between text-slate-600">
                  <span>{t("Sub total")}</span>
                  <span className="num">{fmtINR(totals.subTotal)}</span>
                </div>
                {draft.gstEnabled ? (
                  <div className="flex justify-between text-slate-600">
                    <span>{t("GST @")}{' '}{Number(draft.gstRate) || 0}%</span>
                    <span className="num">{fmtINR(totals.taxAmount)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between text-slate-600">
                  <span>{t("Discount")}</span>
                  <span className="num">− {fmtINR(totals.discount)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>{t("Charges")}</span>
                  <span className="num">+ {fmtINR(totals.charges)}</span>
                </div>
              </div>

              <label className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-2">
                <span className="text-[12.5px] font-medium text-slate-700">{t("Round Off")}</span>
                <span className="flex items-center gap-2">
                  <span className="num text-[12px] text-slate-500">
                    {totals.roundOff > 0 ? '+' : ''}
                    {fmtINR(totals.roundOff)}
                  </span>
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-brand-700"
                    checked={draft.roundOff}
                    onChange={(e) => setField({ roundOff: e.target.checked })}
                    aria-label={t("Round off total")}
                  />
                </span>
              </label>

              <div className="flex items-center justify-between rounded-lg bg-brand-800 px-3 py-2.5 text-white">
                <span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-brand-100/80">{t("Total Amount")}</span>
                <span className="num text-[18px] font-semibold">{fmtINR(totals.total)}</span>
              </div>
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <p className="text-[12.5px] font-semibold text-slate-700">{t("Payment")}</p>
              <button
                type="button"
                onClick={addSplit}
                className="text-[11.5px] font-semibold text-brand-700 hover:underline"
              >{t("+ Split payment")}</button>
            </div>
            <div className="space-y-2.5 p-4">
              {draft.payments.map((payment, index) => (
                <div key={payment.key} className="flex items-center gap-1.5">
                  <Select
                    aria-label={t(`Payment type ${index + 1}`)}
                    value={payment.typeId}
                    onChange={(e) =>
                      setField({
                        payments: draft.payments.map((row) =>
                          row.key === payment.key ? { ...row, typeId: e.target.value } : row,
                        ),
                      })
                    }
                    className="!py-1.5"
                  >
                    {paymentTypes.map((type) => (
                      <option key={type.id} value={type.id}>
                        {t(type.name)}
                      </option>
                    ))}
                  </Select>
                  <input
                    className="input !w-28 !py-1.5 text-right text-[12.5px]"
                    inputMode="decimal"
                    value={payment.amount}
                    placeholder="0.00"
                    aria-label={t(`Payment ${index + 1} amount`)}
                    onChange={(e) =>
                      setField({
                        payments: draft.payments.map((row) =>
                          row.key === payment.key ? { ...row, amount: e.target.value } : row,
                        ),
                      })
                    }
                  />
                  {draft.payments.length > 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setField({
                          payments: draft.payments.filter((row) => row.key !== payment.key),
                        })
                      }
                      className="btn-icon h-7 w-7 shrink-0"
                      aria-label={t(`Remove payment ${index + 1}`)}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <span className="w-7" />
                  )}
                </div>
              ))}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11.5px]">
                <button
                  type="button"
                  onClick={() => setPaymentModal(true)}
                  className="font-semibold text-brand-700 hover:underline"
                >{t("+ Add Payment Type")}</button>
                <span className={cx('num font-semibold', remaining === 0 ? 'text-brand-700' : 'text-rose-600')}>
                  {remaining === 0 ? 'Fully paid' : `${fmtINR(Math.abs(remaining))} ${remaining > 0 ? 'left' : 'over'}`}
                </span>
              </div>

              {draft.payments.length > 1 && remaining !== 0 ? (
                <button
                  type="button"
                  onClick={balanceSplit}
                  className="w-full rounded-md border border-dashed border-line px-2 py-1.5 text-[11.5px] font-semibold text-slate-600 hover:border-brand-300 hover:text-brand-700"
                >{t("Auto-balance last tender")}</button>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={categoryModal}
        onClose={() => setCategoryModal(false)}
        title={t("Add expense category")}
        description={t("Categories power the expense list totals and category cards.")}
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

      <Modal
        open={paymentModal}
        onClose={() => setPaymentModal(false)}
        title={t("Add payment type")}
        description={t("Pick where the money moves so the Cash & Bank book stays accurate.")}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPaymentModal(false)}>{t("Cancel")}</Button>
            <Button variant="primary" onClick={savePaymentType}>{t("Add payment type")}</Button>
          </>
        }
      >
        <div className="space-y-3">
          <Input
            label={t("Name")}
            required
            value={paymentName}
            onChange={(e) => setPaymentName(e.target.value)}
            placeholder={t("e.g. Petty cash, Wallet")}
            error={paymentError}
            autoFocus
          />
          <Select label={t("Account")} value={paymentAccount} onChange={(e) => setPaymentAccount(e.target.value)}>
            <option value="cash">{t("Cash")}</option>
            <option value="bank">{t("Bank")}</option>
          </Select>
        </div>
      </Modal>

      <Modal
        open={prefsOpen}
        onClose={() => setPrefsOpen(false)}
        title={t("Voucher settings")}
        description={t("These apply to the draft you are editing; business defaults live in Settings.")}
        size="sm"
        footer={
          <Button variant="primary" onClick={() => setPrefsOpen(false)}>{t("Done")}</Button>
        }
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-lg border border-line px-3 py-2.5">
            <div>
              <p className="text-[12.5px] font-semibold text-slate-800">{t("GST on this voucher")}</p>
              <p className="text-[11.5px] text-slate-500">{t("Add tax on the billed items at the rate below.")}</p>
            </div>
            <input
              type="checkbox"
              className="h-4 w-4 accent-brand-700"
              checked={draft.gstEnabled}
              onChange={(e) => setField({ gstEnabled: e.target.checked })}
              aria-label={t("Enable GST")}
            />
          </div>
          <Input
            label={t("Default GST rate (%)")}
            inputMode="decimal"
            value={draft.gstRate}
            onChange={(e) => setField({ gstRate: e.target.value })}
          />
          <div className="flex items-center justify-between rounded-lg border border-line px-3 py-2.5">
            <div>
              <p className="text-[12.5px] font-semibold text-slate-800">{t("Round off total")}</p>
              <p className="text-[11.5px] text-slate-500">{t("Nearest ₹1, recorded as a separate voucher line.")}</p>
            </div>
            <input
              type="checkbox"
              className="h-4 w-4 accent-brand-700"
              checked={draft.roundOff}
              onChange={(e) => setField({ roundOff: e.target.checked })}
              aria-label={t("Round voucher total")}
            />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={doDelete}
        title={t('Delete {name}?').replace('{name}', expense?.voucher_no || t('this voucher'))}
        description={t("The voucher and its category totals will be removed. This cannot be undone.")}
        confirmLabel={t("Delete voucher")}
      />

      <PrintSheet active={printing}>
        <div className="sheet mx-auto max-w-[186mm] bg-white p-8 text-slate-900">
          <div className="flex items-start justify-between border-b border-slate-300 pb-4">
            <div>
              <p className="text-[18px] font-semibold">{activeCompany?.name || 'Business'}</p>
              <p className="text-[11.5px] text-slate-600">{activeCompany?.address}</p>
              <p className="text-[11.5px] text-slate-600">
                {activeCompany?.gstin ? `GSTIN ${activeCompany.gstin}` : ''} {activeCompany?.phone || ''}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[14px] font-semibold uppercase tracking-wide">{t("Expense Voucher")}</p>
              <p className="font-mono text-[11.5px]">{editing ? expense.voucher_no : 'DRAFT'}</p>
              <p className="text-[11.5px]">
                {formatDate(printDate)} · {formatTime(printDate)}
              </p>
            </div>
          </div>
          <p className="mt-3 text-[11.5px]">
            <span className="font-semibold">{t("Category:")}</span> {chosenCategory?.name ? t(chosenCategory.name) : '—'}
          </p>
          <table className="mt-3 w-full text-[11.5px]">
            <thead>
              <tr className="border-b border-slate-300 text-left">
                <th className="py-1.5">{t("Item")}</th>
                <th className="py-1.5 text-right">{t("Qty")}</th>
                <th className="py-1.5 text-right">{t("Rate")}</th>
                <th className="py-1.5 text-right">{t("Amount")}</th>
              </tr>
            </thead>
            <tbody>
              {totals.activeLines.map((line, index) => (
                <tr key={`${line.name}-${index}`} className="border-b border-slate-100">
                  <td className="py-1.5">{line.name}</td>
                  <td className="py-1.5 text-right">{line.qty}</td>
                  <td className="py-1.5 text-right">{fmtINR(line.rate)}</td>
                  <td className="py-1.5 text-right">{fmtINR(line.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-3 ml-auto w-64 space-y-1 text-[11.5px]">
            <div className="flex justify-between">
              <span>{t("Sub total")}</span>
              <span>{fmtINR(totals.subTotal)}</span>
            </div>
            {draft.gstEnabled ? (
              <div className="flex justify-between">
                <span>{t("GST")}</span>
                <span>{fmtINR(totals.taxAmount)}</span>
              </div>
            ) : null}
            <div className="flex justify-between">
              <span>{t("Discount")}</span>
              <span>− {fmtINR(totals.discount)}</span>
            </div>
            <div className="flex justify-between">
              <span>{t("Charges")}</span>
              <span>+ {fmtINR(totals.charges)}</span>
            </div>
            <div className="flex justify-between">
              <span>{t("Round off")}</span>
              <span>{fmtINR(totals.roundOff)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-300 pt-1 text-[13px] font-semibold">
              <span>{t("Total")}</span>
              <span>{fmtINR(totals.total)}</span>
            </div>
          </div>
          <p className="mt-4 text-[10.5px] text-slate-500">{t("Paid by")}{' '}{effectivePayments.map((payment) => t(paymentTypes.find((type) => type.id === payment.typeId)?.name || '')).filter(Boolean).join(' + ') || '—'}
            {draft.notes ? ` · ${draft.notes}` : ''}
          </p>
        </div>
      </PrintSheet>

      {/* Share Options Modal */}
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
        title={t("Share expense voucher via WhatsApp")}
      />
    </div>
  )
}
