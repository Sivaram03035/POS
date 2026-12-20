import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Banknote,
  Clock3,
  CreditCard,
  HandCoins,
  Lock,
  Printer,
  ReceiptText,
  RotateCcw,
  Smartphone,
  UserCheck,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore.js'
import { useAuthStore } from '../store/useAuthStore.js'
import { inCompany } from '../services/expenseService.js'
import { fmtINR, fmtQty, parseMoneyToPaise, rupeesInput } from '../utils/currency.js'
import { formatDateTime } from '../utils/date.js'
import PageHeader from '../components/common/PageHeader.jsx'
import Button from '../components/common/Button.jsx'
import Badge from '../components/common/Badge.jsx'
import StatCard from '../components/common/StatCard.jsx'
import Modal from '../components/common/Modal.jsx'
import { Input } from '../components/common/Field.jsx'
import { useToast } from '../context/ToastContext.jsx'
import { t } from '../utils/language.js'

export default function CounterShift() {
  const toast = useToast()
  const location = useLocation()
  const navigate = useNavigate()
  const shift = useAppStore((s) => s.shift)
  const sales = useAppStore((s) => s.sales)
  const returns = useAppStore((s) => s.returns)
  const activeCompanyId = useAppStore((s) => s.activeCompanyId)
  const startShift = useAppStore((s) => s.startShift)
  const lockShift = useAppStore((s) => s.lockShift)
  const closeAndStartNewShift = useAppStore((s) => s.closeAndStartNewShift)

  const authUser = useAuthStore((s) => s.user)
  const authCounter = useAuthStore((s) => s.counter)
  const isAdmin = authUser?.role === 'admin'
  const dbBillerName = authUser?.full_name || shift?.billerName || 'Cashier 1'
  const dbCounterName = authCounter?.name || shift?.counterName || 'Counter 1'

  const [billerName, setBillerName] = useState(dbBillerName)
  const [counterName, setCounterName] = useState(dbCounterName)
  const [openingFloatStr, setOpeningFloatStr] = useState(rupeesInput(shift?.openingFloat || 0))
  const [closeOpen, setCloseOpen] = useState(false)
  const [nextBiller, setNextBiller] = useState(dbBillerName)
  const [nextCounter, setNextCounter] = useState(dbCounterName)
  const [nextFloatStr, setNextFloatStr] = useState('0')

  useEffect(() => {
    if (new URLSearchParams(location.search).get('close') === '1') {
      setCloseOpen(true)
      navigate('/shift', { replace: true })
    }
  }, [location.search, navigate])

  const shiftStats = useMemo(() => {
    const startedMs = shift?.startedAt ? new Date(shift.startedAt).getTime() : 0
    const shiftId = shift?.shiftId
    const companySales = sales.filter((s) => inCompany(s, activeCompanyId))
    const companyReturns = returns.filter((r) => inCompany(r, activeCompanyId))

    const shiftSales = companySales.filter((s) => {
      if (shiftId && s.shift_id) return s.shift_id === shiftId
      return new Date(s.date).getTime() >= startedMs
    })

    let cashSales = 0
    let upiSales = 0
    let cardSales = 0
    let creditIssued = 0
    let totalBilled = 0

    shiftSales.forEach((s) => {
      totalBilled += Number(s.total) || 0
      creditIssued += Number(s.balance_due) || 0
      ;(s.payment?.splits || []).forEach((sp) => {
        if (sp.method === 'cash') cashSales += Number(sp.amount) || 0
        if (sp.method === 'upi') upiSales += Number(sp.amount) || 0
        if (sp.method === 'card') cardSales += Number(sp.amount) || 0
      })
    })

    let cashCollections = 0
    let digitalCollections = 0
    companySales.forEach((s) => {
      ;(s.payment?.collections || []).forEach((col) => {
        const match = shiftId && col.shift_id ? col.shift_id === shiftId : new Date(col.date).getTime() >= startedMs
        if (!match) return
        if (col.method === 'cash') cashCollections += Number(col.amount) || 0
        else digitalCollections += Number(col.amount) || 0
      })
    })

    let cashRefunds = 0
    let otherRefunds = 0
    companyReturns.forEach((r) => {
      const match = shiftId && r.shift_id ? r.shift_id === shiftId : new Date(r.date).getTime() >= startedMs
      if (!match) return
      if (r.refund_method === 'cash') cashRefunds += Number(r.refund) || 0
      else otherRefunds += Number(r.refund) || 0
    })

    const openingFloat = Number(shift?.openingFloat) || 0
    const expectedDrawerCash = Math.max(0, openingFloat + cashSales + cashCollections - cashRefunds)

    return {
      billCount: shiftSales.length,
      totalBilled,
      cashSales,
      upiSales,
      cardSales,
      creditIssued,
      cashCollections,
      digitalCollections,
      cashRefunds,
      otherRefunds,
      openingFloat,
      expectedDrawerCash,
    }
  }, [sales, returns, activeCompanyId, shift])

  const saveShiftDetails = () => {
    const floatPaise = Math.max(0, parseMoneyToPaise(openingFloatStr))
    startShift({ counterName, billerName, openingFloat: floatPaise })
    navigate('/billing')
    toast.success('Shift updated', `${billerName} on ${counterName}`)
  }

  const handleCloseShift = () => {
    closeAndStartNewShift({
      closingSummary: {
        billerName: shift.billerName,
        counterName: shift.counterName,
        startedAt: shift.startedAt,
        ...shiftStats,
      },
      nextBiller,
      nextCounter,
      nextFloat: parseMoneyToPaise(nextFloatStr),
    })
    setBillerName(nextBiller)
    setCounterName(nextCounter)
    setOpeningFloatStr(nextFloatStr)
    setCloseOpen(false)
    toast.success('Shift closed', `New shift started for ${nextBiller} on ${nextCounter}.`)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('Counter Shift & Cash Drawer')}
        description={t('Manage active biller identity, opening cash float, and live drawer reconciliation for this terminal.')}
        actions={
          <>
            <Button variant="secondary" size="sm" icon={Lock} onClick={lockShift}>
              {t('Lock counter')}
            </Button>
            <Button variant="secondary" size="sm" icon={Printer} onClick={() => window.print()}>
              {t('Print summary')}
            </Button>
            <Button variant="primary" size="sm" icon={Clock3} onClick={() => setCloseOpen(true)}>
              {t('Close & handoff shift')}
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          label="Expected cash in drawer"
          value={fmtINR(shiftStats.expectedDrawerCash)}
          icon={Banknote}
          accent="brand"
          hint={`Float ${fmtINR(shiftStats.openingFloat)}`}
        />
        <StatCard
          label="UPI & Card collected"
          value={fmtINR(shiftStats.upiSales + shiftStats.cardSales + shiftStats.digitalCollections)}
          icon={Smartphone}
          accent="blue"
          hint={`UPI ${fmtINR(shiftStats.upiSales)} · Card ${fmtINR(shiftStats.cardSales)}`}
        />
        <StatCard
          label="Shift bills"
          value={fmtQty(shiftStats.billCount)}
          icon={ReceiptText}
          hint={`Billed ${fmtINR(shiftStats.totalBilled)}`}
        />
        <StatCard
          label="Credit issued / refunds"
          value={fmtINR(shiftStats.creditIssued)}
          icon={RotateCcw}
          accent="gold"
          hint={`Cash refunds ${fmtINR(shiftStats.cashRefunds)}`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Active counter identity */}
        <div className="card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-pos-primary-light text-pos-primary">
                <UserCheck className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-[14px] font-semibold text-pos-text-main">Active Biller & Counter</h2>
                <p className="text-[11.5px] text-pos-text-muted">
                  Started {formatDateTime(shift?.startedAt)}
                </p>
              </div>
            </div>
            <Badge tone="green">Active</Badge>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Biller / Cashier name"
              value={billerName}
              disabled
              readOnly
              placeholder="e.g. Arun"
            />
            <Input
              label="Counter terminal"
              value={counterName}
              disabled={!isAdmin}
              readOnly={!isAdmin}
              onChange={(e) => isAdmin && setCounterName(e.target.value)}
              placeholder="e.g. Counter 1"
            />
            <div className="sm:col-span-2">
              <Input
                label="Opening cash float (₹)"
                inputMode="decimal"
                value={openingFloatStr}
                onChange={(e) => setOpeningFloatStr(e.target.value)}
                hint="Cash placed in the till drawer at the start of this shift."
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button variant="primary" size="sm" onClick={saveShiftDetails}>
              Start shift
            </Button>
          </div>
        </div>

        {/* Drawer breakdown */}
        <div className="card p-5 space-y-3">
          <h2 className="text-[14px] font-semibold text-pos-text-main">Cash Drawer Reconciliation</h2>
          <div className="divide-y divide-pos-border rounded-lg border border-pos-border text-[12.5px]">
            <div className="flex justify-between px-3.5 py-2.5">
              <span className="text-pos-text-secondary">Opening cash float</span>
              <span className="num font-semibold text-pos-text-main">{fmtINR(shiftStats.openingFloat)}</span>
            </div>
            <div className="flex justify-between px-3.5 py-2.5">
              <span className="text-pos-text-secondary">+ Cash sales</span>
              <span className="num font-semibold text-pos-success">{fmtINR(shiftStats.cashSales)}</span>
            </div>
            <div className="flex justify-between px-3.5 py-2.5">
              <span className="text-pos-text-secondary">+ Cash credit collections</span>
              <span className="num font-semibold text-pos-success">{fmtINR(shiftStats.cashCollections)}</span>
            </div>
            <div className="flex justify-between px-3.5 py-2.5">
              <span className="text-pos-text-secondary">− Cash refunds</span>
              <span className="num font-semibold text-pos-danger">−{fmtINR(shiftStats.cashRefunds)}</span>
            </div>
            <div className="flex justify-between bg-pos-surface-elevated px-3.5 py-3">
              <span className="font-semibold text-pos-text-main">Expected cash in drawer</span>
              <span className="num text-[15px] font-bold text-pos-primary">{fmtINR(shiftStats.expectedDrawerCash)}</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 text-[11.5px]">
            <div className="rounded-lg border border-pos-border p-2.5">
              <p className="flex items-center gap-1 text-pos-text-muted"><Smartphone className="h-3 w-3" /> UPI</p>
              <p className="num mt-1 font-semibold text-pos-text-main">{fmtINR(shiftStats.upiSales)}</p>
            </div>
            <div className="rounded-lg border border-pos-border p-2.5">
              <p className="flex items-center gap-1 text-pos-text-muted"><CreditCard className="h-3 w-3" /> Card</p>
              <p className="num mt-1 font-semibold text-pos-text-main">{fmtINR(shiftStats.cardSales)}</p>
            </div>
            <div className="rounded-lg border border-pos-border p-2.5">
              <p className="flex items-center gap-1 text-pos-text-muted"><HandCoins className="h-3 w-3" /> Credit due</p>
              <p className="num mt-1 font-semibold text-pos-warning">{fmtINR(shiftStats.creditIssued)}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Closed shifts history */}
      {(shift?.history || []).length > 0 ? (
        <div className="card overflow-hidden">
          <div className="border-b border-pos-border px-4 py-3">
            <h2 className="text-[14px] font-semibold text-pos-text-main">Previous Counter Shifts</h2>
          </div>
          <div className="divide-y divide-pos-border">
            {shift.history.map((h) => (
              <div key={h.shiftId} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[12px]">
                <div>
                  <p className="font-semibold text-pos-text-main">
                    {h.billerName} · {h.counterName}
                  </p>
                  <p className="text-[10.5px] text-pos-text-muted">
                    {formatDateTime(h.startedAt)} → {formatDateTime(h.closedAt)}
                  </p>
                </div>
                <div className="flex items-center gap-4 text-right">
                  <div>
                    <p className="text-[10px] text-pos-text-muted">Bills</p>
                    <p className="num font-semibold text-pos-text-main">{h.billCount}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-pos-text-muted">Expected cash</p>
                    <p className="num font-semibold text-pos-primary">{fmtINR(h.expectedDrawerCash)}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <Modal
        open={closeOpen}
        onClose={() => setCloseOpen(false)}
        title="Close shift and log out"
        description={`Count ${fmtINR(shiftStats.expectedDrawerCash)} in the cash drawer before closing.`}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCloseOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              onClick={async () => {
                handleCloseShift()
                await useAuthStore.getState().logout()
              }}
            >
              Close shift and log out
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Input label="Counter name" value={nextCounter} disabled readOnly />
          <div>
            <label className="mb-1 block text-[12px] font-medium text-pos-text-secondary">
              Closing Amount (₹)
            </label>
            <input
              type="text"
              inputMode="decimal"
              className="input"
              value={nextFloatStr}
              onChange={(e) => setNextFloatStr(e.target.value)}
            />
          </div>
        </div>
      </Modal>
    </div>
  )
}
