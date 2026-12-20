import { useEffect, useMemo, useState } from 'react';
import { Banknote, CreditCard, HandCoins, Smartphone, SplitSquareHorizontal, Wallet } from 'lucide-react';
import Modal from '../common/Modal.jsx';
import Button from '../common/Button.jsx';
import { fmtINR, parseMoneyToPaise, rupeesInput } from '../../utils/currency.js';
import { addDays, dateKey } from '../../utils/date.js';
import { cx } from '../../utils/cx.js';
import { t } from '../../utils/language.js';

const METHODS = [
{ key: 'cash', label: 'Cash', icon: Banknote },
{ key: 'upi', label: 'UPI', icon: Smartphone },
{ key: 'card', label: 'Card', icon: CreditCard },
{ key: 'split', label: 'Split', icon: SplitSquareHorizontal },
{ key: 'debt', label: 'Debt', icon: HandCoins }];


function dueDateInput(date = new Date()) {
  return dateKey(addDays(date, 7));
}

function roundOffFor(total, mode) {
  if (mode === 'up') return Math.ceil(total / 100) * 100 - total;
  if (mode === 'down') return Math.floor(total / 100) * 100 - total;
  if (mode === 'nearest') return Math.round(total / 100) * 100 - total;
  return 0;
}

export default function PaymentModal({
  open,
  total,
  initialRoundOffMode = 'none',
  onClose,
  onConfirm,
  submitting,
  error,
  customerName,
  walkIn = false
}) {
  const [method, setMethod] = useState('cash');
  const [received, setReceived] = useState('');
  const [advance, setAdvance] = useState('0');
  const [advanceMethod, setAdvanceMethod] = useState('cash');
  const [dueDate, setDueDate] = useState('');
  const [roundOffMode, setRoundOffMode] = useState(initialRoundOffMode);
  const [splits, setSplits] = useState([
  { method: 'cash', amount: '' },
  { method: 'upi', amount: '' }]
  );
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (!open) return;
    const roundOff = roundOffFor(total, initialRoundOffMode);
    const payableTotal = total + roundOff;
    setRoundOffMode(initialRoundOffMode);
    setMethod('cash');
    setReceived(rupeesInput(payableTotal));
    setAdvance('0');
    setAdvanceMethod('cash');
    setDueDate(dueDateInput());
    setLocalError('');
    setSplits([
    { method: 'cash', amount: rupeesInput(Math.round(payableTotal / 2)) },
    { method: 'upi', amount: rupeesInput(payableTotal - Math.round(payableTotal / 2)) }]
    );
  }, [open, total, initialRoundOffMode]);

  const receivedPaise = parseMoneyToPaise(received);
  const roundOff = roundOffFor(total, roundOffMode);
  const payableTotal = total + roundOff;
  const change = receivedPaise - payableTotal;
  const advancePaise = Math.max(0, Math.min(payableTotal, parseMoneyToPaise(advance)));
  const creditBalance = Math.max(0, payableTotal - advancePaise);
  const splitTotal = useMemo(
    () => splits.reduce((s, x) => s + parseMoneyToPaise(x.amount), 0),
    [splits]
  );
  const remainder = payableTotal - splitTotal;

  const changeRoundOff = (mode) => {
    const nextTotal = total + roundOffFor(total, mode);
    if (receivedPaise === payableTotal) setReceived(rupeesInput(nextTotal));
    setSplits((rows) => {
      const currentTotal = rows.reduce((sum, row) => sum + parseMoneyToPaise(row.amount), 0);
      if (currentTotal !== payableTotal || !rows.length) return rows;
      const last = rows.length - 1;
      return rows.map((row, index) =>
      index === last ?
      { ...row, amount: rupeesInput(parseMoneyToPaise(row.amount) + nextTotal - payableTotal) } :
      row
      );
    });
    setRoundOffMode(mode);
    setLocalError('');
  };

  const submit = () => {
    setLocalError('');
    if (method === 'cash' && receivedPaise < payableTotal) {
      setLocalError('Cash received is less than the amount payable.');
      return;
    }
    if (method === 'split') {
      const valid = splits.filter((s) => parseMoneyToPaise(s.amount) > 0);
      if (valid.length < 2) {
        setLocalError('Use at least two tenders for a split payment.');
        return;
      }
      if (splitTotal !== payableTotal) {
        setLocalError(`Tenders must add up to ${fmtINR(payableTotal)}. Currently ${fmtINR(splitTotal)}.`);
        return;
      }
    }
    if (method === 'debt') {
      if (!customerName) {
        setLocalError('Choose the customer first — a credit bill is tracked against their name.');
        return;
      }
      if (!dueDate) {
        setLocalError('Choose the date by which this debt should be cleared.');
        return;
      }
    }
    onConfirm({
      method,
      received: method === 'cash' ? receivedPaise : method === 'debt' ? advancePaise : payableTotal,
      advance: method === 'debt' ? advancePaise : 0,
      advanceMethod: method === 'debt' ? advanceMethod : undefined,
      dueDate: method === 'debt' ? new Date(`${dueDate}T23:59:59`).toISOString() : undefined,
      splits: splits.map((s) => ({ method: s.method, amount: parseMoneyToPaise(s.amount) })),
      roundOffMode
    });
  };

  const quickAmounts = (() => {
    const candidates = [
    payableTotal,
    Math.ceil(payableTotal / 5000) * 5000,
    50000,
    100000,
    200000];

    const seen = new Set();
    return candidates.
    filter((value) => value >= payableTotal && !seen.has(value) && (seen.add(value), true)).
    slice(0, 5).
    map((value) => ({
      value,
      label: value === payableTotal ? 'Exact' : `₹${(value / 100).toLocaleString('en-IN')}`
    }));
  })();

  const setSplitAmount = (index, value) => {
    setSplits((rows) => rows.map((r, i) => i === index ? { ...r, amount: value } : r));
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("Take payment")}
      description={customerName ? t('Billing to {name}').replace('{name}', customerName) : walkIn ? t('Walk-in customer') : t('Select a customer before payment')}
      size="md"
      footer={
      <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>{t("Back to bill")}</Button>
          <Button variant="success" icon={Wallet} onClick={submit} loading={submitting}>
            {t(method === 'debt' ? 'Record credit sale' : 'Complete sale')} · {fmtINR(payableTotal)}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-lg border border-pos-primary/20 bg-pos-primary-light/60 px-4 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-pos-primary/70">{t("Amount payable")}</p>
          <p className="num mt-0.5 text-[26px] font-semibold text-pos-primary">{fmtINR(payableTotal)}</p>

          <div className="mt-2 flex items-center justify-between gap-3 border-t border-pos-primary/20 pt-2">
            <label htmlFor="payment-round-off" className="text-[11.5px] font-medium text-pos-primary">{t("Round off")}</label>
            <select
              id="payment-round-off"
              aria-label={t("Round off")}
              className="select input-sm max-w-[190px] bg-pos-surface"
              value={roundOffMode}
              onChange={(e) => changeRoundOff(e.target.value)}
            >
              <option value="none">{t("No round off")}</option>
              <option value="nearest">{t("Nearest rupee")}</option>
              <option value="up">{t("Round up")}</option>
              <option value="down">{t("Round down")}</option>
            </select>
          </div>
          {roundOff !== 0 ?
          <div className="mt-1 flex justify-between text-[11.5px] text-pos-primary/70">
              <span>{t("Round-off adjustment")}</span>
              <span className="num">{roundOff > 0 ? '+' : '−'}{fmtINR(Math.abs(roundOff))}</span>
            </div> :
          null}
        </div>

        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {METHODS.map((m) =>
          <button
            key={m.key}
            type="button"
            onClick={() => {
              setMethod(m.key);
              setLocalError('');
            }}
            className={cx(
              'flex flex-col items-center gap-1.5 rounded-lg border py-2.5 text-[11.5px] font-semibold transition-colors',
              method === m.key ?
              'border-pos-primary bg-pos-primary text-white shadow-sm' :
              'border-pos-border bg-pos-surface text-pos-text-secondary hover:bg-pos-surface-elevated'
            )}
          >
              <m.icon className="h-4 w-4" />
              {t(m.label)}
            </button>
          )}
        </div>

        {method === 'cash' ?
        <div className="space-y-3">
            <label className="label" htmlFor="cash-received">{t("Cash received")}</label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-pos-text-muted">₹</span>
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
              {quickAmounts.map((q) =>
            <button
              key={q.label}
              type="button"
              className="btn btn-secondary btn-sm num"
              onClick={() => setReceived(rupeesInput(q.value))}
            >
                  {t(q.label)}
                </button>
            )}
            </div>
            <div className={cx('flex items-center justify-between rounded-lg px-3 py-2 text-[13px]', change < 0 ? 'bg-pos-danger-bg text-pos-danger' : 'bg-pos-surface-elevated text-pos-text-secondary')}>
              <span className="font-medium">{t(change < 0 ? 'Short by' : 'Change to return')}</span>
              <span className="num font-semibold">{fmtINR(Math.abs(change))}</span>
            </div>
          </div> :
        null}

        {method === 'upi' || method === 'card' ?
        <div className="rounded-lg border border-pos-border bg-pos-surface-elevated/70 px-4 py-3 text-[12.5px] text-pos-text-secondary">
            <p className="font-semibold text-pos-text-main">{method === 'upi' ? t('UPI collection') : t('Card payment')}</p>
            <p className="mt-0.5">
              {t(
              method === 'upi' ?
              'Collect {amount} on the UPI terminal or QR code, then confirm here.' :
              'Collect {amount} on the card machine, then confirm here.'
            ).replace('{amount}', fmtINR(payableTotal))}
            </p>
          </div> :
        null}

        {method === 'debt' ?
        <div className="space-y-3">
            <div className="rounded-lg border border-pos-warning bg-pos-warning-bg/70 px-4 py-3 text-[12.5px] text-pos-warning">
              <p className="flex items-center gap-1.5 font-semibold">
                <HandCoins className="h-3.5 w-3.5" />{' '}{t("Buy now, pay later")}</p>
              <p className="mt-0.5 leading-relaxed">{t("The full bill is delivered and stock is deducted now. The unpaid balance is tracked as customer debt and flagged when it crosses the due date.")}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="debt-advance">{t("Advance paid now (₹)")}</label>
                <input
                id="debt-advance"
                className="input num"
                inputMode="decimal"
                value={advance}
                onChange={(e) => setAdvance(e.target.value)}
                onFocus={(e) => {
                  if (e.currentTarget.value !== '' && Number(e.currentTarget.value) === 0) e.currentTarget.select();
                }}
                onKeyDown={(e) => e.key === 'Enter' && submit()}
                autoFocus
              />
              </div>
              <div>
                <label className="label" htmlFor="debt-advance-method">{t("Advance tender")}</label>
                <select
                id="debt-advance-method"
                className="select"
                value={advanceMethod}
                onChange={(e) => setAdvanceMethod(e.target.value)}
              >
                  <option value="cash">{t("Cash")}</option>
                  <option value="upi">{t("UPI")}</option>
                  <option value="card">{t("Card")}</option>
                </select>
              </div>
            </div>
            <div>
              <label className="label" htmlFor="debt-due">{t("Due by")}</label>
              <input
              id="debt-due"
              type="date"
              className="input"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[0, 0.25, 0.5].map((share) =>
            <button
              key={share}
              type="button"
              className="btn btn-secondary btn-sm num"
              onClick={() => setAdvance(rupeesInput(Math.round(payableTotal * share)))}
            >
                  {t(share === 0 ? 'No advance' : `${share * 100}% advance`)}
                </button>
            )}
            </div>
            <div className="flex items-center justify-between rounded-lg bg-pos-surface-elevated px-3 py-2 text-[13px]">
              <span className="font-medium text-pos-text-secondary">{t("Balance carried as debt")}</span>
              <span className="num font-semibold text-pos-text-main">{fmtINR(creditBalance)}</span>
            </div>
            {!customerName ?
          <p className="rounded-lg bg-pos-danger-bg px-3 py-2 text-[12px] font-medium text-pos-danger">{t("Pick a customer on the bill before recording a credit sale.")}</p> :
          null}
          </div> :
        null}

        {method === 'split' ?
        <div className="space-y-2">
            {splits.map((row, i) =>
          <div key={i} className="flex items-end gap-2">
                <div className="w-28">
                  <label className="label">{t("Tender")}</label>
                  <select
                className="select input-sm"
                value={row.method}
                onChange={(e) => setSplits((rows) => rows.map((r, idx) => idx === i ? { ...r, method: e.target.value } : r))}
              >
                    <option value="cash">{t("Cash")}</option>
                    <option value="upi">{t("UPI")}</option>
                    <option value="card">{t("Card")}</option>
                  </select>
                </div>
                <div className="flex-1">
                  <label className="label">{t("Amount")}</label>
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
            >{t("Fill")}</Button>
              </div>
          )}
            <div className="flex items-center justify-between rounded-lg bg-pos-surface-elevated px-3 py-2 text-[12.5px]">
              <span className="text-pos-text-secondary">{t("Remaining to allocate")}</span>
              <span className={cx('num font-semibold', remainder === 0 ? 'text-pos-primary' : 'text-pos-danger')}>{fmtINR(remainder)}</span>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => setSplits((rows) => [...rows, { method: 'card', amount: '' }])}>{t("Add tender")}</Button>
              {splits.length > 2 ?
            <Button variant="ghost" size="sm" onClick={() => setSplits((rows) => rows.slice(0, -1))}>{t("Remove last")}</Button> :
            null}
            </div>
          </div> :
        null}

        {localError || error ? <p className="rounded-lg bg-pos-danger-bg px-3 py-2 text-[12px] font-medium text-pos-danger">{localError || error}</p> : null}
      </div>
    </Modal>);

}