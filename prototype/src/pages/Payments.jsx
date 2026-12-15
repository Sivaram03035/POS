import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, Landmark, MessageCircle, Plus, ReceiptText, Trash2, Users } from 'lucide-react';
import { useAppStore } from '../store/useAppStore.js';
import { inCompany } from '../services/expenseService.js';
import { monthTotal } from '../services/financeService.js';
import { fmtINR, parseMoneyToPaise, rupeesInput } from '../utils/currency.js';
import { dateKey, formatDate, formatTime } from '../utils/date.js';
import PageHeader from '../components/common/PageHeader.jsx';
import Button from '../components/common/Button.jsx';
import Badge from '../components/common/Badge.jsx';
import StatCard from '../components/common/StatCard.jsx';
import SearchInput, { usePagination } from '../components/common/SearchInput.jsx';
import DataTable from '../components/tables/DataTable.jsx';
import Pagination from '../components/common/Pagination.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import Modal from '../components/common/Modal.jsx';
import ConfirmDialog from '../components/common/ConfirmDialog.jsx';
import { Input, Select, Textarea } from '../components/common/Field.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { paymentShareMessage } from '../utils/whatsapp.js';
import { useWhatsAppShare } from '../hooks/useWhatsAppShare.js';
import ShareOptionsModal from '../components/common/ShareOptions.jsx';
import { t } from '../utils/language.js';

const blank = (partyId, paymentTypeId) => ({
  partyId,
  amount: '',
  date: dateKey(new Date()),
  paymentTypeId,
  reference: '',
  notes: ''
});

export default function Payments({ direction = 'in' }) {
  const navigate = useNavigate();
  const toast = useToast();
  const shareWhatsApp = useWhatsAppShare();
  const isIn = direction === 'in';
  const payments = useAppStore((s) => s.payments);
  const customers = useAppStore((s) => s.customers);
  const suppliers = useAppStore((s) => s.suppliers);
  const paymentTypes = useAppStore((s) => s.paymentTypes);
  const storeName = useAppStore((s) => s.settings.storeName);
  const activeCompanyId = useAppStore((s) => s.activeCompanyId);
  const recordPayment = useAppStore((s) => s.recordPayment);
  const deletePayment = useAppStore((s) => s.deletePayment);

  const parties = isIn ? customers : suppliers;
  const [query, setQuery] = useState('');
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(() => blank(parties[0]?.id || '', paymentTypes[0]?.id || ''));
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareModalData, setShareModalData] = useState(null);

  useEffect(() => {
    setForm(blank(parties[0]?.id || '', paymentTypes[0]?.id || ''));
  }, [direction]); // eslint-disable-line react-hooks/exhaustive-deps

  const directionRows = useMemo(() => {
    return payments.
    filter((payment) => payment.direction === direction && inCompany(payment, activeCompanyId)).
    sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [payments, direction, activeCompanyId]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return directionRows.filter(
      (payment) => !q || `${payment.voucher_no} ${payment.party_name} ${payment.reference || ''}`.toLowerCase().includes(q),
    );
  }, [directionRows, query]);

  // Headline totals describe the whole book, not the search result.
  const month = monthTotal(directionRows, 'date', new Date(), 'amount');
  const allTime = directionRows.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
  const cashShare = directionRows.
  filter((payment) => (payment.account || 'cash') === 'cash').
  reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
  const page = usePagination(rows, 10);

  const open = () => {
    setForm(blank(parties[0]?.id || '', paymentTypes[0]?.id || ''));
    setError('');
    setModal(true);
  };

  const submit = () => {
    const party = parties.find((p) => p.id === form.partyId);
    if (!party) {
      setError('Choose the party this payment belongs to.');
      return;
    }
    const amount = parseMoneyToPaise(form.amount);
    if (!(amount > 0)) {
      setError('Enter an amount greater than zero.');
      return;
    }
    if (!form.date) {
      setError('Choose a payment date.');
      return;
    }
    const result = recordPayment({
      direction,
      partyId: party.id,
      partyName: party.name,
      amount,
      date: new Date(`${form.date}T12:00:00`),
      paymentTypeId: form.paymentTypeId,
      reference: form.reference,
      notes: form.notes
    });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(
      isIn ? 'Payment received' : 'Payment made',
      `${result.payment.voucher_no} · ${fmtINR(result.payment.amount)}`
    );
    setModal(false);
  };

  const confirmDelete = () => {
    if (!deleting) return;
    deletePayment(deleting.id);
    toast.success('Payment removed', `${deleting.voucher_no} deleted from the cash book.`);
    setDeleting(null);
  };

  return (
    <div>
      <PageHeader
        title={isIn ? 'Payment-In' : 'Payment-Out'}
        description={
        isIn ?
        'Record money received from customers outside a sale invoice — advance, dues or a part payment.' :
        'Record money paid to suppliers outside a purchase bill — advances, dues or part payments.'
        }
        actions={
        <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => navigate(isIn ? '/purchase/payment-out' : '/sale/payment-in')}>
              {t(isIn ? 'Go to Payment-Out' : 'Go to Payment-In')}
            </Button>
            <Button variant="primary" size="sm" icon={Plus} onClick={open}>
              {t(isIn ? 'New Payment-In' : 'New Payment-Out')}
            </Button>
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t("This month")}
          value={fmtINR(month)}
          hint={isIn ? t('{count} receipts on record').replace('{count}', rows.length) : t('{count} payments on record').replace('{count}', rows.length)}
          icon={isIn ? ArrowDownLeft : ArrowUpRight}
          accent={isIn ? 'brand' : 'gold'}
        />
        <StatCard label={t("All time")} value={fmtINR(allTime)} hint={isIn ? 'Received from parties' : 'Paid to parties'} icon={ReceiptText} accent={isIn ? 'blue' : 'rose'} />
        <StatCard label={t("Settled in cash")} value={fmtINR(cashShare)} hint={t("Remaining moved through bank accounts")} icon={Landmark} accent="slate" />
        <StatCard label={isIn ? 'Customers' : 'Suppliers'} value={String(parties.length)} hint={t("Available parties for this book")} icon={Users} accent="brand" />
      </div>

      <div className="mt-5 card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-pos-border px-3 py-2.5">
          <p className="text-[12.5px] font-semibold text-pos-text-secondary">{t(isIn ? 'Receipts' : 'Payments')}</p>
          <div className="ml-auto">
            <SearchInput value={query} onChange={setQuery} placeholder={t("Search party, voucher…")} className="w-full sm:w-64" />
          </div>
        </div>
        <DataTable
          columns={[
          {
            key: 'voucher',
            header: 'Voucher',
            cell: (payment) =>
            <div>
                  <p className="font-mono text-[12px] font-semibold text-pos-text-main">{payment.voucher_no}</p>
                  <p className="text-[10.5px] text-pos-text-muted">
                    {formatDate(payment.date)} · {formatTime(payment.date)}
                  </p>
                </div>

          },
          {
            key: 'party',
            header: 'Party',
            cell: (payment) =>
            <div>
                  <p className="text-[12.5px] font-semibold text-pos-text-main">{payment.party_name}</p>
                  <p className="text-[10.5px] text-pos-text-muted">{payment.reference || 'No reference'}</p>
                </div>

          },
          {
            key: 'method',
            header: 'Mode',
            cell: (payment) => <Badge tone={payment.account === 'cash' ? 'gold' : 'blue'}>{t(payment.method)}</Badge>
          },
          {
            key: 'notes',
            header: 'Notes',
            cell: (payment) => <span className="text-[12px] text-pos-text-secondary">{payment.notes || '—'}</span>
          },
          {
            key: 'amount',
            header: 'Amount',
            align: 'right',
            cell: (payment) =>
            <span className={isIn ? 'num text-[12.5px] font-semibold text-pos-primary' : 'num text-[12.5px] font-semibold text-pos-text-main'}>
                  {fmtINR(payment.amount)}
                </span>

          },
          {
            key: 'actions',
            header: '',
            align: 'right',
            cell: (payment) =>
            <div className="flex justify-end gap-1">
                  <button
                type="button"
                onClick={() => {
                  const message = paymentShareMessage(payment, storeName)
                  setShareModalData({
                    defaultMessage: message,
                    defaultFilename: `${payment.voucher_no}.pdf`,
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
                className="btn-icon h-7 w-7"
                aria-label={t(`Share ${payment.voucher_no} via WhatsApp`)}
                title={t("Share via WhatsApp")}
              >
                    <MessageCircle className="h-3.5 w-3.5" />
                  </button>
                  <button
                type="button"
                onClick={() => setDeleting(payment)}
                className="btn-icon h-7 w-7 hover:!bg-pos-danger-bg hover:!text-pos-danger"
                aria-label={t('Delete {name}').replace('{name}', payment.voucher_no)}
              >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

          }]
          }
          rows={page.pageRows}
          empty={
          <EmptyState
            icon={isIn ? ArrowDownLeft : ArrowUpRight}
            title={isIn ? 'No payments received' : 'No payments made'}
            description={
            isIn ?
            'Receipts recorded outside a sale invoice will appear here.' :
            'Payments recorded outside a purchase bill will appear here.'
            }
            actionLabel={isIn ? 'New Payment-In' : 'New Payment-Out'}
            onAction={open}
            compact
          />
          }
        />
        <Pagination
          page={page.page}
          totalPages={page.totalPages}
          onChange={page.setPage}
          total={page.total}
          pageSize={10}
          label={isIn ? 'receipts' : 'payments'}
        />
      </div>

      <Modal
        open={modal}
        onClose={() => setModal(false)}
        title={isIn ? 'Record Payment-In' : 'Record Payment-Out'}
        description={t("A numbered voucher for money moving without a bill.")}
        footer={
        <>
            <Button variant="ghost" onClick={() => setModal(false)}>{t("Cancel")}</Button>
            <Button variant="primary" onClick={submit}>
              {t(isIn ? 'Receive payment' : 'Record payment')}
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label={t("Party")}
            required
            value={form.partyId}
            onChange={(e) => setForm({ ...form, partyId: e.target.value })}
            wrapperClassName="sm:col-span-2"
          >
            <option value="">{t("Choose")}{' '}{t(isIn ? 'customer' : 'supplier')}…</option>
            {parties.map((party) =>
            <option key={party.id} value={party.id}>
                {party.name}
              </option>
            )}
          </Select>
          <Input
            label={t("Amount (₹)")}
            required
            inputMode="decimal"
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
            placeholder="0.00"
          />
          <Input
            label={t("Date")}
            type="date"
            value={form.date}
            onChange={(e) => setForm({ ...form, date: e.target.value })}
          />
          <Select
            label={t("Mode")}
            value={form.paymentTypeId}
            onChange={(e) => setForm({ ...form, paymentTypeId: e.target.value })}
          >
            {paymentTypes.map((type) =>
            <option key={type.id} value={type.id}>
                {t(type.name)}
              </option>
            )}
          </Select>
          <Input
            label={t("Reference")}
            value={form.reference}
            onChange={(e) => setForm({ ...form, reference: e.target.value })}
            placeholder={t("Cheque no., UTR…")}
          />
          <Textarea
            label={t("Notes")}
            rows={2}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder={t("Advance, dues settlement…")}
            wrapperClassName="sm:col-span-2"
          />
          {error ?
          <p className="rounded-lg border border-pos-danger bg-pos-danger-bg px-3 py-2 text-[12px] font-medium text-pos-danger sm:col-span-2">
              {error}
            </p> :
          null}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        title={t('Delete {name}?').replace('{name}', deleting?.voucher_no || t('this payment'))}
        description={t("The voucher will be removed from the Cash & Bank book.")}
        confirmLabel={t("Delete payment")}
      />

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
        title={t("Share payment voucher via WhatsApp")}
      />
    </div>);

}