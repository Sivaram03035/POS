import { useEffect, useMemo, useState } from 'react'
import { Banknote, CreditCard, Smartphone, SplitSquareHorizontal, Wallet } from 'lucide-react'
import Modal from '../common/Modal.jsx'
import Button from '../common/Button.jsx'
import { fmtINR, parseMoneyToPaise, rupeesInput } from '../../utils/currency.js'
import { cx } from '../../utils/cx.js'

const METHODS = [
  { key: 'cash', label: 'Cash', icon: Banknote },
  { key: 'upi', label: 'UPI', icon: Smartphone },
  { key: 'card', label: 'Card', icon: CreditCard },
  { key: 'split', label: 'Split', icon: SplitSquareHorizontal },
]

export default function PaymentModal({ open, total, onClose, onConfirm, submitting, error, customerName }) {
  const [method, setMethod] = useState('cash')
  const [received, setReceived] = useState('')
  const [splits, setSplits] = useState([
    { method: 'cash', amount: '' },
    { method: 'upi', amount: '' },
  ])
  const [localError, setLocalError] = useState('')

  useEffect(() => {
    if (!open) return
    setMethod('cash')
    setReceived(rupeesInput(total))
    setLocalError('')
    setSplits([
      { method: 'cash', amount: rupeesInput(Math.round(total / 2)) },
      { method: 'upi', amount: rupeesInput(total - Math.round(total / 2)) },
    ])
  }, [open, total])

  const receivedPaise = parseMoneyToPaise(received)
  const change = receivedPaise - total
  const splitTotal = useMemo(
    () => splits.reduce((s, x) => s + parseMoneyToPaise(x.amount), 0),
    [splits],
  )
  const remainder = total - splitTotal

  const submit = () => {
    setLocalError('')
    if (method === 'cash' && receivedPaise < total) {
      setLocalError('Cash received is less than the amount payable.')
      return
    }
    if (method === 'split') {
      const valid = splits.filter((s) => parseMoneyToPaise(s.amount) > 0)
      if (valid.length < 2) {
        setLocalError('Use at least two tenders for a split payment.')
        return
      }
      if (splitTotal !== total) {
        setLocalError(`Tenders must add up to ${fmtINR(total)}. Currently ${fmtINR(splitTotal)}.`)
        return
      }
    }
    onConfirm({
      method,
      received: method === 'cash' ? receivedPaise : total,
      splits: splits.map((s) => ({ method: s.method, amount: parseMoneyToPaise(s.amount) })),
    })
  }

  const quickAmounts = (() => {
    const candidates = [
      total,
      Math.ceil(total / 5000) * 5000,
      50000,
      100000,
      200000,
    ]
    const seen = new Set()
    return candidates
      .filter((value) => value >= total && !seen.has(value) && (seen.add(value), true))
      .slice(0, 5)
      .map((value) => ({
        value,
        label: value === total ? 'Exact' : `₹${(value / 100).toLocaleString('en-IN')}`,
      }))
  })()

  const setSplitAmount = (index, value) => {
    setSplits((rows) => rows.map((r, i) => (i === index ? { ...r, amount: value } : r)))
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Take payment"
      description={customerName ? `Billing to ${customerName}` : 'Walk-in customer'}
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Back to bill
          </Button>
          <Button variant="primary" icon={Wallet} onClick={submit} loading={submitting}>
            Complete sale · {fmtINR(total)}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-lg border border-brand-100 bg-brand-50/60 px-4 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-brand-700/70">Amount payable</p>
          <p className="num mt-0.5 text-[26px] font-semibold text-brand-800">{fmtINR(total)}</p>
          <p className="mt-0.5 text-[11.5px] text-brand-700/60">GST and discounts included</p>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {METHODS.map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() => {
                setMethod(m.key)
                setLocalError('')
              }}
              className={cx(
                'flex flex-col items-center gap-1.5 rounded-lg border py-2.5 text-[11.5px] font-semibold transition-colors',
                method === m.key
                  ? 'border-brand-700 bg-brand-700 text-white shadow-sm'
                  : 'border-line bg-white text-slate-600 hover:bg-slate-50',
              )}
            >
              <m.icon className="h-4 w-4" />
              {m.label}
            </button>
          ))}
        </div>

        {method === 'cash' ? (
          <div className="space-y-3">
            <label className="label" htmlFor="cash-received">
              Cash received
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">₹</span>
              <input
                id="cash-received"
                className="input num pl-7 text-[18px] font-semibold"
                inputMode="decimal"
                value={received}
                onChange={(e) => setReceived(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && submit()}
                autoFocus
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {quickAmounts.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  className="btn btn-secondary btn-sm num"
                  onClick={() => setReceived(rupeesInput(q.value))}
                >
                  {q.label}
                </button>
              ))}
            </div>
            <div className={cx('flex items-center justify-between rounded-lg px-3 py-2 text-[13px]', change < 0 ? 'bg-rose-50 text-rose-700' : 'bg-slate-50 text-slate-700')}>
              <span className="font-medium">{change < 0 ? 'Short by' : 'Change to return'}</span>
              <span className="num font-semibold">{fmtINR(Math.abs(change))}</span>
            </div>
          </div>
        ) : null}

        {method === 'upi' || method === 'card' ? (
          <div className="rounded-lg border border-line bg-slate-50/70 px-4 py-3 text-[12.5px] text-slate-600">
            <p className="font-semibold text-slate-800">{method === 'upi' ? 'UPI collection' : 'Card payment'}</p>
            <p className="mt-0.5">
              Collect {fmtINR(total)} on the {method === 'upi' ? 'UPI terminal or QR code' : 'card machine'}, then confirm here.
            </p>
          </div>
        ) : null}

        {method === 'split' ? (
          <div className="space-y-2">
            {splits.map((row, i) => (
              <div key={i} className="flex items-end gap-2">
                <div className="w-28">
                  <label className="label">Tender</label>
                  <select
                    className="select input-sm"
                    value={row.method}
                    onChange={(e) => setSplits((rows) => rows.map((r, idx) => (idx === i ? { ...r, method: e.target.value } : r)))}
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="card">Card</option>
                  </select>
                </div>
                <div className="flex-1">
                  <label className="label">Amount</label>
                  <input
                    className="input input-sm num"
                    inputMode="decimal"
                    value={row.amount}
                    onChange={(e) => setSplitAmount(i, e.target.value)}
                    placeholder="0.00"
                  />
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSplitAmount(i, rupeesInput(Math.max(0, remainder + parseMoneyToPaise(row.amount))))}
                  disabled={remainder <= 0}
                >
                  Fill
                </Button>
              </div>
            ))}
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-[12.5px]">
              <span className="text-slate-600">Remaining to allocate</span>
              <span className={cx('num font-semibold', remainder === 0 ? 'text-brand-700' : 'text-rose-600')}>{fmtINR(remainder)}</span>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => setSplits((rows) => [...rows, { method: 'card', amount: '' }])}>
                Add tender
              </Button>
              {splits.length > 2 ? (
                <Button variant="ghost" size="sm" onClick={() => setSplits((rows) => rows.slice(0, -1))}>
                  Remove last
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}

        {localError || error ? <p className="rounded-lg bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700">{localError || error}</p> : null}
      </div>
    </Modal>
  )
}
