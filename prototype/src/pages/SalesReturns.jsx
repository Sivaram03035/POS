import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Banknote,
  CreditCard,
  History,
  MessageCircle,
  ReceiptText,
  RotateCcw,
  SearchX,
  Smartphone,
  Undo2 } from
'lucide-react';
import { useAppStore } from '../store/useAppStore.js';
import { returnableItems } from '../services/billingService.js';
import { fmtINR, fmtQty } from '../utils/currency.js';
import { formatDateTime } from '../utils/date.js';
import { paymentLabel } from '../utils/invoice.js';
import PageHeader from '../components/common/PageHeader.jsx';
import Button from '../components/common/Button.jsx';
import Badge from '../components/common/Badge.jsx';
import SearchInput, { usePagination } from '../components/common/SearchInput.jsx';
import DataTable from '../components/tables/DataTable.jsx';
import Pagination from '../components/common/Pagination.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import { Textarea } from '../components/common/Field.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { cx } from '../utils/cx.js';
import { documentShareMessage } from '../utils/whatsapp.js';
import { useWhatsAppShare } from '../hooks/useWhatsAppShare.js';
import ShareOptionsModal from '../components/common/ShareOptions.jsx';
import { t, productName } from '../utils/language.js';
import { useLanguage } from '../hooks/useLanguage.js';

const REFUND_METHODS = [
{ key: 'cash', label: 'Cash', icon: Banknote },
{ key: 'upi', label: 'UPI', icon: Smartphone },
{ key: 'card', label: 'Card', icon: CreditCard }];


export default function SalesReturns() {
  const toast = useToast();
  const shareWhatsApp = useWhatsAppShare();
  const [params, setParams] = useSearchParams();
  const sales = useAppStore((s) => s.sales);
  const customers = useAppStore((s) => s.customers);
  const returns = useAppStore((s) => s.returns);
  const createReturn = useAppStore((s) => s.createReturn);
  const settings = useAppStore((s) => s.settings);
  const language = useLanguage();

  const [query, setQuery] = useState('');
  const [saleId, setSaleId] = useState('');
  const [selections, setSelections] = useState({});
  const [reason, setReason] = useState('');
  const [refundMethod, setRefundMethod] = useState('cash');
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareModalData, setShareModalData] = useState(null);

  const custById = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sales.
    filter((s) => returnableItems(s, returns).some((i) => i.remaining > 0)).
    filter((s) => {
      if (!q) return true;
      const c = custById.get(s.customer_id);
      return `${s.invoice_no} ${c?.name || ''} ${c?.phone || ''}`.toLowerCase().includes(q);
    }).
    slice().
    sort((a, b) => new Date(b.date) - new Date(a.date)).
    slice(0, 8);
  }, [sales, returns, query, custById]);

  const sale = useMemo(() => sales.find((s) => s.id === saleId) || null, [sales, saleId]);
  const items = useMemo(() => sale ? returnableItems(sale, returns) : [], [sale, returns]);
  const saleCustomer = sale ? custById.get(sale.customer_id) : null;

  useEffect(() => {
    const deep = params.get('sale');
    if (deep && sales.some((s) => s.id === deep)) {
      setSaleId(deep);
      setParams({}, { replace: true });
    }
  }, [params, sales, setParams]);

  useEffect(() => {
    setSelections({});
    setFieldErrors({});
    setFormError('');
  }, [saleId]);

  // Keep the originally sold qty on the row (`qty`) and put the return qty in a
  // separate field, otherwise the refund ratio would divide by itself.
  const chosen = items.
  map((it) => ({ ...it, returnQty: Number(selections[it.productId]) || 0 })).
  filter((it) => it.returnQty > 0);

  // Refund mirrors buildReturn(): pro-rate the stored line total by returned qty.
  const refundTotal = chosen.reduce(
    (sum, it) => sum + Math.round(it.line_total * it.returnQty / it.qty),
    0
  );

  const setQty = (item, value) => {
    const raw = Number(value);
    const max = item.remaining;
    const next = Number.isFinite(raw) ? Math.min(max, Math.max(0, raw)) : 0;
    setSelections((s) => ({ ...s, [item.productId]: next }));
    setFieldErrors((e) => ({ ...e, [item.productId]: undefined }));
  };

  const fillAll = () => {
    const next = {};
    items.forEach((it) => {
      if (it.remaining > 0) next[it.productId] = it.remaining;
    });
    setSelections(next);
    setFieldErrors({});
  };

  const submit = () => {
    if (!sale) {
      setFormError('Choose an invoice to return against.');
      return;
    }
    if (!chosen.length) {
      setFormError('Enter a return quantity on at least one line.');
      return;
    }
    setSaving(true);
    const res = createReturn({ saleId: sale.id, selections, refundMethod, reason });
    setSaving(false);
    if (!res.ok) {
      setFormError(res.error);
      if (res.fieldErrors) setFieldErrors(res.fieldErrors);
      return;
    }
    toast.success(
      'Return recorded',
      `${res.ret.return_no} · ${fmtINR(res.ret.refund)} refunded via ${paymentLabel(res.ret.refund_method)}. Stock restored.`
    );
    setSaleId('');
    setQuery('');
    setSelections({});
    setReason('');
    setRefundMethod('cash');
  };

  const history = returns.slice().sort((a, b) => new Date(b.date) - new Date(a.date));
  const historyPage = usePagination(history, 8);

  const historyColumns = [
  { key: 'return_no', header: 'Return no.', cell: (r) => <span className="font-mono text-[12px] font-semibold text-slate-900">{r.return_no}</span> },
  {
    key: 'date',
    header: 'Date',
    cell: (r) => <span className="whitespace-nowrap text-[11.5px] text-slate-600">{formatDateTime(r.date)}</span>
  },
  {
    key: 'invoice',
    header: 'Original invoice',
    cell: (r) =>
    <div>
          <p className="font-mono text-[11.5px] text-slate-700">{r.invoice_no}</p>
          <p className="text-[10px] text-slate-400">{custById.get(r.customer_id)?.name || t('Customer not recorded')}</p>
        </div>

  },
  {
    key: 'items',
    header: 'Items',
    align: 'center',
    cell: (r) =>
    <div className="text-center">
          <p className="num text-[12px] font-semibold text-slate-800">{r.items.length}</p>
          <p className="text-[10px] text-slate-400">{fmtQty(r.items.reduce((n, i) => n + i.qty, 0))}{' '}{t("units")}</p>
        </div>

  },
  {
    key: 'refund',
    header: 'Refund',
    align: 'right',
    cell: (r) => <span className="num text-[12.5px] font-semibold text-rose-600">−{fmtINR(r.refund)}</span>
  },
  {
    key: 'method',
    header: 'Method',
    cell: (r) =>
    <div>
          <p className="text-[11.5px] text-slate-700">{t(paymentLabel(r.refund_method))}</p>
          <Badge tone={r.status === 'full' ? 'red' : 'gold'}>{t(r.status === 'full' ? 'Full' : 'Partial')}</Badge>
        </div>

  },
  { key: 'reason', header: 'Reason', cell: (r) => <span className="text-[11.5px] text-slate-500">{r.reason || '—'}</span> },
  {
    key: 'share',
    header: '',
    align: 'right',
    cell: (record) =>
    <button
      type="button"
      className="btn-icon h-7 w-7"
      title={t("Share return via WhatsApp")}
      onClick={(event) => {
        event.stopPropagation();
        const message = documentShareMessage(record, 'Sales return', settings.storeName)
        setShareModalData({
          defaultMessage: message,
          defaultFilename: `${record.return_no}.pdf`,
          elementRef: null,
          pdfIncludeOptions: {
            customer: true,
            items: true,
            payment: true,
            footer: true,
            prices: true,
          },
        })
        setShareModalOpen(true)
      }}
    >
          <MessageCircle className="h-3.5 w-3.5" />
        </button>

  }];


  return (
    <div>
      <PageHeader
        title={t("Sales returns")}
        description={t("Return sold items against an invoice. Quantities are capped at what is still returnable, stock is restored and the refund is calculated from the original bill.")}
      />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <div className="card overflow-hidden">
            <div className="border-b border-line px-4 py-3">
              <h2 className="text-[14px] font-semibold text-slate-900">{t("1 · Choose invoice")}</h2>
              <p className="text-[11.5px] text-slate-500">{t("Only bills with items still available to return are listed.")}</p>
            </div>
            <div className="p-3">
              <SearchInput value={query} onChange={setQuery} placeholder={t("Search invoice number, customer or phone…")} autoFocus />
              {candidates.length === 0 ?
              <EmptyState
                icon={SearchX}
                title={t("No returnable invoices")}
                description={t("Every bill has been fully returned, or no bill matches that search.")}
                compact
              /> :

              <ul className="mt-2 divide-y divide-line/70">
                  {candidates.map((s) => {
                  const c = custById.get(s.customer_id);
                  const left = returnableItems(s, returns).filter((i) => i.remaining > 0);
                  return (
                    <li key={s.id}>
                        <button
                        type="button"
                        onClick={() => setSaleId(s.id)}
                        className={cx(
                          'flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors',
                          saleId === s.id ? 'bg-brand-50 ring-1 ring-brand-200' : 'hover:bg-slate-50'
                        )}
                      >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                            <ReceiptText className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="font-mono text-[12px] font-semibold text-slate-900">{s.invoice_no}</p>
                            <p className="truncate text-[11px] text-slate-500">
                              {c?.name || t('Customer not recorded')} · {formatDateTime(s.date)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="num text-[12px] font-semibold text-slate-800">{fmtINR(s.total)}</p>
                            <p className="text-[10px] text-gold-600">{left.length}{' '}{t(left.length === 1 ? 'item' : 'items')}{' '}{t("returnable")}</p>
                          </div>
                        </button>
                      </li>);

                })}
                </ul>
              }
            </div>
          </div>

          <div className={cx('card overflow-hidden', !sale && 'opacity-60')}>
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <div>
                <h2 className="text-[14px] font-semibold text-slate-900">{t("2 · Select quantities")}</h2>
                <p className="text-[11.5px] text-slate-500">
                  {sale ? t(`${sale.invoice_no} · ${saleCustomer?.name || t('Customer not recorded')}`) : t('Pick an invoice above to begin.')}
                </p>
              </div>
              {sale ?
              <Button variant="secondary" size="sm" onClick={fillAll}>{t("Return everything")}</Button> :
              null}
            </div>

            {sale ?
            <div className="divide-y divide-line/70">
                {items.map((it) => {
                const qty = Number(selections[it.productId]) || 0;
                const exhausted = it.remaining <= 0;
                const unitRefund = it.qty ? Math.round(it.line_total / it.qty) : 0;
                return (
                  <div key={it.productId} className={cx('flex flex-wrap items-center gap-3 px-4 py-3', exhausted && 'opacity-55')}>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12.5px] font-semibold text-slate-800">{productName(it, language)}</p>
                        <p className="text-[10.5px] text-slate-400">
                          {it.barcode}{' '}{t("· sold")}{' '}{fmtQty(it.qty)} {t(it.unit)} · {fmtINR(it.price)}{' '}{t("each")}
                        </p>
                        <p className="text-[10.5px] text-slate-500">{t("Already returned")}{' '}{fmtQty(it.returned)}{' '}{t("· returnable")}{' '}{fmtQty(it.remaining)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="w-20">
                          <input
                          type="number"
                          min="0"
                          max={it.remaining}
                          step="1"
                          className={cx('input input-sm num text-center', fieldErrors[it.productId] && 'input-error')}
                          value={qty || ''}
                          onChange={(e) => setQty(it, e.target.value)}
                          disabled={exhausted}
                          aria-label={t(`Return quantity for ${productName(it, language)}`)}
                          placeholder="0"
                        />
                        </div>
                        <div className="w-24 text-right">
                          <p className="num text-[12.5px] font-semibold text-slate-900">
                            {fmtINR(qty ? Math.round(it.line_total * qty / it.qty) : 0)}
                          </p>
                          <p className="text-[9.5px] text-slate-400">{fmtINR(unitRefund)}{' '}{t("/ unit")}</p>
                        </div>
                      </div>
                      {fieldErrors[it.productId] ? <p className="w-full text-[11px] font-medium text-rose-600">{fieldErrors[it.productId]}</p> : null}
                    </div>);

              })}
              </div> :

            <EmptyState icon={Undo2} title={t("No invoice selected")} description={t("Search above and choose the bill the customer is returning.")} compact />
            }
          </div>
        </div>

        <div className="card sticky top-[72px] overflow-hidden">
          <div className="border-b border-line px-4 py-3">
            <h2 className="text-[14px] font-semibold text-slate-900">{t("3 · Refund")}</h2>
            <p className="text-[11.5px] text-slate-500">{t("Stock returns to inventory instantly.")}</p>
          </div>
          <div className="space-y-3 px-4 py-3">
            <div className="rounded-lg border border-line bg-slate-50/70 px-3 py-2.5">
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-slate-500">{t("Items selected")}</span>
                <span className="num font-semibold text-slate-800">{chosen.length}</span>
              </div>
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-slate-500">{t("Units returning")}</span>
                <span className="num font-semibold text-slate-800">{fmtQty(chosen.reduce((n, i) => n + i.returnQty, 0))}</span>
              </div>
              <div className="mt-2 flex items-baseline justify-between border-t border-line pt-2">
                <span className="text-[12.5px] font-semibold text-slate-900">{t("Refund amount")}</span>
                <span className="num text-[19px] font-semibold text-brand-800">{fmtINR(refundTotal)}</span>
              </div>
            </div>

            <div>
              <p className="label">{t("Refund method")}</p>
              <div className="grid grid-cols-3 gap-1.5">
                {REFUND_METHODS.map((m) =>
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setRefundMethod(m.key)}
                  className={cx(
                    'flex flex-col items-center gap-1 rounded-lg border py-2 text-[11px] font-semibold transition-colors',
                    refundMethod === m.key ? 'border-brand-700 bg-brand-700 text-white' : 'border-line bg-white text-slate-600 hover:bg-slate-50'
                  )}
                >
                    <m.icon className="h-3.5 w-3.5" /> {t(m.label)}
                  </button>
                )}
              </div>
            </div>

            <Textarea
              label={t("Reason")}
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t("Damaged item, wrong size, customer changed mind…")}
            />

            {formError ? <p className="rounded-lg bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700">{formError}</p> : null}

            <Button variant="primary" className="w-full" icon={RotateCcw} loading={saving} onClick={submit} disabled={!sale || !chosen.length}>{t("Record return ·")}{' '}{fmtINR(refundTotal)}
            </Button>
            <p className="text-center text-[10px] text-slate-400">{t("Refunds are pro-rated from the original line totals, so discounts stay correct.")}</p>
          </div>
        </div>
      </div>

      <div className="card mt-4 overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div>
            <h2 className="text-[14px] font-semibold text-slate-900">{t("Return history")}</h2>
            <p className="text-[11.5px] text-slate-500">{history.length}{' '}{t(history.length === 1 ? 'return' : 'returns')}{' '}{t("recorded")}</p>
          </div>
          <History className="h-4 w-4 text-slate-400" />
        </div>
        <DataTable
          columns={historyColumns}
          rows={historyPage.pageRows}
          empty={<EmptyState icon={Undo2} title={t("No returns yet")} description={t("Returns you record will be listed here with the refund and reason.")} compact />}
        />
        <Pagination page={historyPage.page} totalPages={historyPage.totalPages} onChange={historyPage.setPage} total={historyPage.total} pageSize={8} label={t("returns")} />
      </div>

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
        title={t("Share return via WhatsApp")}
      />
    </div>);

}