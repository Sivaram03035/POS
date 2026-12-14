import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  FileText,
  MessageCircle,
  PackageSearch,
  Plus,
  Printer,
  Trash2,
  Truck,
  X } from
'lucide-react';
import { useAppStore } from '../store/useAppStore.js';
import { DOC_TYPE_OPTIONS, documentType } from '../config/docTypes.js';
import { printDocument } from '../utils/print.js';
import { inCompany } from '../services/expenseService.js';
import { computeBillTotals } from '../utils/gst.js';
import { fmtINR, parseMoneyToPaise, rupeesInput } from '../utils/currency.js';
import { dateKey, formatDate } from '../utils/date.js';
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
import PrintSheet from '../components/common/PrintSheet.jsx';
import PdfIncludeOptions from '../components/common/PdfIncludeOptions.jsx';
import ShareOptionsModal from '../components/common/ShareOptions.jsx';
import { Input, Select, Textarea } from '../components/common/Field.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { documentShareMessage } from '../utils/whatsapp.js';
import { useWhatsAppShare } from '../hooks/useWhatsAppShare.js';
import { t, productName } from '../utils/language.js';
import { useLanguage } from '../hooks/useLanguage.js';

const STATUS = {
  open: { label: 'Open', tone: 'gold' },
  accepted: { label: 'Accepted', tone: 'green' },
  closed: { label: 'Closed', tone: 'neutral' }
};

function blankLine(product, saleSide) {
  return {
    key: `${product.id}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    productId: product.id,
    name: product.name,
    unit: product.unit,
    qty: '1',
    price: rupeesInput(saleSide ? product.selling_price : product.purchase_price),
    gstRate: product.gst_percentage
  };
}

export default function Documents({ type = 'estimate' }) {
  const navigate = useNavigate();
  const toast = useToast();
  const shareWhatsApp = useWhatsAppShare();
  const config = documentType(type);

  const documents = useAppStore((s) => s.documents);
  const products = useAppStore((s) => s.products);
  const customers = useAppStore((s) => s.customers);
  const suppliers = useAppStore((s) => s.suppliers);
  const companies = useAppStore((s) => s.companies);
  const activeCompanyId = useAppStore((s) => s.activeCompanyId);
  const createDocument = useAppStore((s) => s.createDocument);
  const updateDocumentStatus = useAppStore((s) => s.updateDocumentStatus);
  const convertDocumentToSale = useAppStore((s) => s.convertDocumentToSale);
  const updateDocumentAddress = useAppStore((s) => s.updateDocumentAddress);
  const deleteDocument = useAppStore((s) => s.deleteDocument);
  const settings = useAppStore((s) => s.settings);
  const language = useLanguage();

  const activeCompany = companies.find((company) => company.id === activeCompanyId) || companies[0];
  const saleSide = config.party === 'customer';
  const parties = saleSide ? customers : suppliers;

  const [query, setQuery] = useState('');
  const [modal, setModal] = useState(false);
  const [partyId, setPartyId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [date, setDate] = useState(dateKey(new Date()));
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState([]);
  const [pickId, setPickId] = useState('');
  const [error, setError] = useState('');
  const [detail, setDetail] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [printing, setPrinting] = useState(null);
  const [printOptions, setPrintOptions] = useState({});
  const [pdfInclude, setPdfInclude] = useState({
    customer: true,
    items: true,
    gst: true,
    payment: true,
    footer: true,
    prices: true
  })
  const [shareModalOpen, setShareModalOpen] = useState(false)
  const [shareModalData, setShareModalData] = useState(null)
  const [addressEditOpen, setAddressEditOpen] = useState(false)
  const [addressMode, setAddressMode] = useState('edit')
  const [addrFrom, setAddrFrom] = useState('')
  const [addrTo, setAddrTo] = useState('')
  const [converting, setConverting] = useState(false)

  const typeRows = useMemo(() => {
    return documents.
    filter((doc) => doc.type === type && inCompany(doc, activeCompanyId)).
    sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [documents, type, activeCompanyId]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return typeRows.filter(
      (doc) => !q || `${doc.doc_no} ${doc.party_name} ${doc.notes || ''}`.toLowerCase().includes(q),
    );
  }, [typeRows, query]);

  const page = usePagination(rows, 10);
  // Headline totals cover the register, not just the current search.
  const openValue = typeRows.filter((doc) => doc.status === 'open').reduce((sum, doc) => sum + (Number(doc.total) || 0), 0);
  const totalValue = typeRows.reduce((sum, doc) => sum + (Number(doc.total) || 0), 0);

  const lineTotals = useMemo(
    () =>
    computeBillTotals(
      lines.map((line) => ({
        price: parseMoneyToPaise(line.price),
        qty: Number(line.qty) || 0,
        gstRate: line.gstRate,
        discountPct: 0
      })),
      { inclusive: false }
    ),
    [lines]
  );

  const openCreate = () => {
    setPartyId(parties[0]?.id || '');
    setFrom(type === 'challan' ? (settings.address || '') : '');
    setTo('');
    setDate(dateKey(new Date()));
    setNotes('');
    setLines([]);
    setPickId('');
    setError('');
    setModal(true);
  };

  const addProduct = (productId) => {
    const product = products.find((p) => p.id === productId);
    if (!product) return;
    setLines((current) => [...current, blankLine(product, saleSide)]);
  };

  const updateLine = (key, patch) =>
  setLines((current) => current.map((line) => line.key === key ? { ...line, ...patch } : line));
  const removeLine = (key) => setLines((current) => current.filter((line) => line.key !== key));

  const submit = () => {
    if (!partyId) {
      setError(t(`Choose a ${t(config.party)}.`));
      return;
    }
    if (!lines.length) {
      setError('Add at least one item.');
      return;
    }
    if (lines.some((line) => !(Number(line.qty) > 0))) {
      setError('Every line needs a quantity above zero.');
      return;
    }
    if (!date) {
      setError('Choose a document date.');
      return;
    }
    const result = createDocument({
      type,
      partyId,
      from,
      to,
      date: new Date(`${date}T12:00:00`),
      notes,
      items: lines.map((line) => ({
        productId: line.productId,
        name: line.name,
        qty: Number(line.qty) || 0,
        price: parseMoneyToPaise(line.price),
        gstRate: line.gstRate
      }))
    });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(`${config.short} saved`, `${result.document.doc_no} · ${fmtINR(result.document.total)}`);
    setModal(false);
  };

  const openAddresses = (doc, mode) => {
    const customer = customers.find((c) => c.id === doc.party_id);
    setAddrFrom(doc.from || settings.address || '');
    setAddrTo(doc.to || customer?.address || '');
    setAddressMode(mode);
    setError('');
    setAddressEditOpen(true);
  };

  const goToInvoice = (sale) => {
    setDetail(null);
    setAddressEditOpen(false);
    navigate(`/sales?invoice=${encodeURIComponent(sale.invoice_no)}`);
  };

  const convertToSale = () => {
    if (!detail || converting) return;
    setError('');
    if (detail.type === 'challan' && (!String(detail.from || '').trim() || !String(detail.to || '').trim())) {
      openAddresses(detail, 'convert');
      return;
    }
    setConverting(true);
    const res = convertDocumentToSale(detail.id);
    setConverting(false);
    if (!res.ok) {
      setError(res.error || 'Could not convert this document.');
      return;
    }
    toast.success(
      res.duplicate ? 'Invoice already raised' : 'Converted to invoice',
      `${res.sale.invoice_no} · ${fmtINR(res.sale.total)}`,
    );
    goToInvoice(res.sale);
  };

  const saveAddresses = () => {
    if (!detail) return;
    const nextFrom = addrFrom.trim();
    const nextTo = addrTo.trim();
    setError('');
    if (!nextFrom || !nextTo) {
      setError('Add both the From and To addresses.');
      return;
    }
    updateDocumentAddress(detail.id, nextFrom, nextTo);
    setDetail({ ...detail, from: nextFrom, to: nextTo });
    if (addressMode !== 'convert') {
      setAddressEditOpen(false);
      toast.success('Delivery addresses saved', detail.doc_no);
      return;
    }
    setConverting(true);
    const res = convertDocumentToSale(detail.id);
    setConverting(false);
    if (!res.ok) {
      setError(res.error || 'Could not convert this document.');
      return;
    }
    toast.success(
      res.duplicate ? 'Invoice already raised' : 'Converted to invoice',
      `${res.sale.invoice_no} · ${fmtINR(res.sale.total)}`,
    );
    goToInvoice(res.sale);
  };

  const confirmDelete = () => {
    if (!deleting) return;
    deleteDocument(deleting.id);
    toast.success('Document deleted', `${deleting.doc_no} removed from the register.`);
    setDeleting(null);
  };

  const print = (doc) => {
    setDetail(null);
    setError('');
    setPrintOptions(pdfInclude);
    // Render the document into #print-root first, then open the dialog once.
    setPrinting(doc);
  };

  useEffect(() => {
    if (!printing) return undefined;
    const timer = setTimeout(() => {
      try {
        printDocument('a4', settings.receiptWidth);
      } catch {

        /* jsdom / unsupported */}
    }, 120);
    return () => clearTimeout(timer);
  }, [printing, settings.receiptWidth]);

  return (
    <div>
      <PageHeader
        title={config.label}
        description={t('{description} Documents here never move stock or post to the ledgers.').replace('{description}', t(config.description || ''))}
        actions={
        <>
            <Select
            className="!w-auto !py-1.5 text-[12.5px]"
            value={type}
            onChange={(e) => navigate(`/documents/${e.target.value}`)}
            aria-label={t("Switch document type")}
          >
              {DOC_TYPE_OPTIONS.map((option) =>
            <option key={option.key} value={option.key}>
                  {t(option.label)}
                </option>
            )}
            </Select>
            <Button variant="primary" size="sm" icon={Plus} onClick={openCreate}>{t("New")}{' '}{t(config.short)}
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t("Documents")} value={String(rows.length)} hint={`${t(config.short)} register`} icon={FileText} accent="brand" />
        <StatCard label={t("Open value")} value={fmtINR(openValue)} hint={`${rows.filter((doc) => doc.status === 'open').length} awaiting action`} icon={ArrowLeftRight} accent="gold" />
        <StatCard label={t("Total value")} value={fmtINR(totalValue)} hint={t("All documents of this type")} icon={PackageSearch} accent="blue" />
        <StatCard
          label={saleSide ? 'Customers' : 'Suppliers'}
          value={String(parties.length)}
          hint={t("Available parties")}
          icon={saleSide ? Truck : PackageSearch}
          accent="rose"
        />
      </div>

      <div className="mt-5 card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5">
          <p className="text-[12.5px] font-semibold text-slate-700">{t(config.short)}{' '}{t("register")}</p>
          <div className="ml-auto">
            <SearchInput value={query} onChange={setQuery} placeholder={`Search ${t(config.short)}…`} className="w-full sm:w-64" />
          </div>
        </div>
        <DataTable
          columns={[
          {
            key: 'doc_no',
            header: 'Number',
            cell: (doc) =>
            <div>
                  <p className="font-mono text-[12px] font-semibold text-slate-900">{doc.doc_no}</p>
                  <p className="text-[10.5px] text-slate-400">{formatDate(doc.date)}</p>
                </div>

          },
          { key: 'party', header: config.party === 'customer' ? 'Customer' : 'Supplier', cell: (doc) => <span className="text-[12.5px] text-slate-700">{doc.party_name}</span> },
          {
            key: 'items',
            header: 'Items',
            cell: (doc) =>
            <span className="text-[12px] text-slate-500">
                  {(doc.items || []).length}{' '}{t((doc.items || []).length === 1 ? 'line' : 'lines')} ·{' '}
                  {(doc.items || []).reduce((n, item) => n + (Number(item.qty) || 0), 0)}{' '}{t("qty")}</span>

          },
          {
            key: 'status',
            header: 'Status',
            cell: (doc) => <Badge tone={STATUS[doc.status]?.tone || 'neutral'}>{STATUS[doc.status]?.label || doc.status}</Badge>
          },
          { key: 'total', header: 'Total', align: 'right', cell: (doc) => <span className="num text-[12.5px] font-semibold text-slate-900">{fmtINR(doc.total)}</span> },
          {
            key: 'actions',
            header: '',
            align: 'right',
            cell: (doc) =>
            <div className="flex justify-end gap-1">
                  <button type="button" onClick={() => setDetail(doc)} className="btn-icon h-7 w-7" aria-label={t(`Open ${doc.doc_no}`)}>
                    <FileText className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => print(doc)} className="btn-icon h-7 w-7" aria-label={t(`Print ${doc.doc_no}`)}>
                    <Printer className="h-3.5 w-3.5" />
                  </button>
                  <button
                type="button"
                onClick={() => setDeleting(doc)}
                className="btn-icon h-7 w-7 hover:!bg-rose-50 hover:!text-rose-600"
                aria-label={t('Delete {name}').replace('{name}', doc.doc_no)}
              >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

          }]
          }
          rows={page.pageRows}
          empty={
          <EmptyState
            icon={FileText}
            title={`No ${t(config.short)} yet`}
            description={t(config.description)}
            actionLabel={`New ${t(config.short)}`}
            onAction={openCreate}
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
          label={t("documents")}
        />
      </div>

      <Modal
        open={modal}
        onClose={() => setModal(false)}
        title={`New ${t(config.short)}`}
        description={t(config.description)}
        size="lg"
        footer={
        <>
            <Button variant="ghost" onClick={() => setModal(false)}>{t("Cancel")}</Button>
            <Button variant="primary" onClick={submit}>{t("Save")}{' '}{config.short}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Select label={config.party === 'customer' ? 'Customer' : 'Supplier'} required value={partyId} onChange={(e) => setPartyId(e.target.value)}>
              <option value="">{t("Choose…")}</option>
              {parties.map((party) =>
              <option key={party.id} value={party.id}>
                  {party.name}
                </option>
              )}
            </Select>
            {type === 'challan' ? (
            <div className="grid gap-3 sm:col-span-3 sm:grid-cols-2">
              <Textarea label={t("From")} value={from} onChange={(e) => setFrom(e.target.value)} rows={3} hint={t("Press Enter to add a new line.")} placeholder={t("Shop / godown address…")} />
              <Textarea label={t("To")} value={to} onChange={(e) => setTo(e.target.value)} rows={3} hint={t("Press Enter to add a new line.")} placeholder={t("Delivery address…")} />
            </div>
            ) : null}
            <Input label={t("Date")} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <Select
              label={t("Add item")}
              value={pickId}
              onChange={(e) => {
                addProduct(e.target.value);
                setPickId('');
              }}
            >
              <option value="">{t("Pick a product…")}</option>
              {products.map((product) =>
              <option key={product.id} value={product.id}>
                  {productName(product, language)}
                </option>
              )}
            </Select>
          </div>

          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="table-shell">
              <thead>
                <tr>
                  <th>{t("Item")}</th>
                  <th className="w-20 text-right">{t("Qty")}</th>
                  <th className="w-28 text-right">{t("Rate (₹)")}</th>
                  <th className="w-28 text-right">{t("Amount")}</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody>
                {lines.length === 0 ?
                <tr>
                    <td colSpan={5} className="!border-0 px-3 py-6 text-center text-[12px] text-slate-400">{t("Pick a product to add the first line.")}</td>
                  </tr> :

                lines.map((line) =>
                <tr key={line.key}>
                      <td className="text-[12.5px] text-slate-700">{productName(line, language, products)}</td>
                      <td>
                        <input
                      className="input !py-1.5 text-right text-[12px]"
                      inputMode="decimal"
                      value={line.qty}
                      aria-label={t(`Quantity for ${productName(line, language, products)}`)}
                      onChange={(e) => updateLine(line.key, { qty: e.target.value })}
                    />
                      </td>
                      <td>
                        <input
                      className="input !py-1.5 text-right text-[12px]"
                      inputMode="decimal"
                      value={line.price}
                      aria-label={t(`Rate for ${productName(line, language, products)}`)}
                      onChange={(e) => updateLine(line.key, { price: e.target.value })}
                    />
                      </td>
                      <td className="num text-right text-[12px] font-semibold">
                        {fmtINR(Math.round(parseMoneyToPaise(line.price) * (Number(line.qty) || 0)))}
                      </td>
                      <td className="text-right">
                        <button
                      type="button"
                      onClick={() => removeLine(line.key)}
                      className="btn-icon h-7 w-7"
                      aria-label={t(`Remove ${productName(line, language, products)}`)}
                    >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                )
                }
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3} className="text-right text-[12px] font-semibold text-slate-600">{t("Subtotal / GST / Total")}</td>
                  <td className="num text-right text-[11.5px] text-slate-600">
                    {fmtINR(lineTotals.subtotal)} / {fmtINR(lineTotals.tax)} /{' '}
                    <span className="text-[12.5px] font-semibold text-slate-900">{fmtINR(lineTotals.total)}</span>
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>

          <Textarea
            label={t("Notes / terms")}
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t("Validity, delivery terms, reference…")}
          />

          {error ?
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700">{error}</p> :
          null}
        </div>
      </Modal>

      <Modal
        open={Boolean(detail)}
        onClose={() => { setDetail(null); setError(''); }}
        title={detail ? `${t(config.short)} ${detail.doc_no}` : ''}
        description={detail ? `${detail.party_name} · ${formatDate(detail.date)}` : ''}
        size="lg"
        footer={
        <>
            <Button variant="ghost" onClick={() => setDetail(null)}>{t("Close")}</Button>
            {detail && detail.status !== 'accepted' ?
          <Button
            variant="secondary"
            icon={CheckCircle2}
            onClick={() => {
              updateDocumentStatus(detail.id, 'accepted');
              setDetail({ ...detail, status: 'accepted' });
              toast.success('Document accepted', `${detail.doc_no} marked as accepted.`);
            }}
          >{t("Mark accepted")}</Button> :
          null}
            <Button
            variant="secondary"
            icon={MessageCircle}
            onClick={() => {
              const message = documentShareMessage(detail, config.label, activeCompany?.name)
              setShareModalData({
                defaultMessage: message,
                defaultFilename: `${detail.doc_no || config.label}.pdf`,
                elementRef: null, // Documents don't have a print ref, will generate from message
                pdfIncludeOptions: pdfInclude,
              })
              setShareModalOpen(true)
            }}
          >{t("Share via WhatsApp")}</Button>
            {detail && detail.type === 'challan' ?
            <Button variant="secondary" icon={Truck} onClick={() => openAddresses(detail, 'edit')} disabled={converting}>
              {t("Delivery addresses")}
            </Button> :
            null}
            {detail && detail.converted_sale_id ?
            <Button variant="secondary" icon={FileText} onClick={() => goToInvoice({ invoice_no: detail.converted_invoice_no })}>
              {t("View invoice")}{' '}{detail.converted_invoice_no}
            </Button> :
            detail && (detail.type === 'sale-order' || detail.type === 'challan') ?
            <Button variant="primary" icon={ArrowRight} onClick={convertToSale} loading={converting} disabled={converting}>
              {t("Convert to Invoice")}
            </Button> :
            null}
            <Button variant="primary" icon={Printer} onClick={() => print(detail)}>{t("Print")}</Button>
          </>
        }
      >
        {detail ?
        <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Badge tone={STATUS[detail.status]?.tone || 'neutral'}>{STATUS[detail.status]?.label || detail.status}</Badge>
              <Badge tone="neutral">{detail.items.length}{' '}{t("items")}</Badge>
              {detail.converted_invoice_no ?
            <Badge tone="green">{t("Invoiced")} · {detail.converted_invoice_no}</Badge> :
            null}
            </div>
            {error ?
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700">{error}</p> :
          null}
            {detail.type === 'challan' && (detail.to || detail.from) ?
          <div className="grid gap-3 rounded-lg border border-line bg-slate-50/60 p-3 sm:grid-cols-2">
                <div>
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">{t("To")}</p>
                  <p className="whitespace-pre-line text-[12px] leading-relaxed text-slate-700">{detail.to || '—'}</p>
                </div>
                <div>
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">{t("From")}</p>
                  <p className="whitespace-pre-line text-[12px] leading-relaxed text-slate-700">{detail.from || '—'}</p>
                </div>
              </div> :
          null}
            <PdfIncludeOptions options={pdfInclude} onChange={setPdfInclude} showPrices />
            <div className="overflow-hidden rounded-lg border border-line">
              <table className="table-shell">
                <thead>
                  <tr>
                    <th>{t("Item")}</th>
                    <th className="text-right">{t("Qty")}</th>
                    <th className="text-right">{t("Rate")}</th>
                    <th className="text-right">{t("Tax")}</th>
                    <th className="text-right">{t("Total")}</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.items.map((item, index) =>
                <tr key={`${item.name}-${index}`}>
                      <td className="text-[12.5px] text-slate-700">{productName(item, language, products)}</td>
                      <td className="num text-right text-[12px]">{item.qty + (item.unit ? ` ${t(item.unit)}` : '')}</td>
                      <td className="num text-right text-[12px]">{fmtINR(item.price)}</td>
                      <td className="num text-right text-[12px]">{fmtINR(item.tax)}</td>
                      <td className="num text-right text-[12.5px] font-semibold">{fmtINR(item.line_total)}</td>
                    </tr>
                )}
                </tbody>
              </table>
            </div>
            <div className="ml-auto w-64 space-y-1 text-[12.5px]">
              <div className="flex justify-between text-slate-600">
                <span>{t("Subtotal")}</span>
                <span className="num">{fmtINR(detail.subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>{t("GST")}</span>
                <span className="num">{fmtINR(detail.tax)}</span>
              </div>
              <div className="flex justify-between border-t border-line pt-1 text-[14px] font-semibold text-slate-900">
                <span>{t("Total")}</span>
                <span className="num">{fmtINR(detail.total)}</span>
              </div>
            </div>
            {detail.notes ? <p className="text-[12px] text-slate-500">{detail.notes}</p> : null}
          </div> :
        null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        title={t('Delete {name}?').replace('{name}', deleting?.doc_no || t('this document'))}
        description={t("The document will be removed from the register. Stock and ledgers were never affected.")}
        confirmLabel={t("Delete document")}
      />

      <PrintSheet active={Boolean(printing)}>
        {printing && type === 'challan' ?
        <div className="sheet mx-auto max-w-[186mm] bg-white p-8 text-slate-900">
            {/* Header follows the shop's delivery-order template: logo + store block first. */}
            <div className="flex items-start gap-4 border-b border-slate-300 pb-3">
              {settings.storeLogo ?
            <img
              src={settings.storeLogo}
              alt={`${activeCompany?.name || settings.storeName || 'Store'} logo`}
              className="h-16 w-16 shrink-0 rounded object-contain" /> :
            null}
              <div className="min-w-0">
                <p className="text-[20px] font-semibold leading-tight">{activeCompany?.name || settings.storeName}</p>
                <p className="whitespace-pre-line text-[11.5px] leading-snug text-slate-600">
                  {activeCompany?.address || settings.address}
                </p>
                <p className="text-[11.5px] text-slate-600">{activeCompany?.phone || settings.phone}</p>
              </div>
              <div className="ml-auto shrink-0 text-right">
                <p className="font-mono text-[11.5px] font-semibold">{printing.doc_no}</p>
                <p className="text-[11.5px]">{formatDate(printing.date)}</p>
              </div>
            </div>

            <p className="mt-4 text-[15px] font-semibold uppercase tracking-[0.18em]">{t("Delivery Order")}</p>

            {printOptions.customer !== false && (
              <p className="mt-3 text-[12px]">
                <span className="font-semibold">{t("Customer")}:</span>{' '}
                {printing.party_name}
              </p>
            )}

            <div className="mt-3 space-y-3 text-[12px]">
              <div>
                <p className="font-semibold text-slate-600">{t("To")}:</p>
                <p className="whitespace-pre-line leading-relaxed">{printing.to || '—'}</p>
              </div>
              <div>
                <p className="font-semibold text-slate-600">{t("From")}:</p>
                <p className="whitespace-pre-line leading-relaxed">
                  {printing.from || activeCompany?.address || settings.address || '—'}
                </p>
              </div>
            </div>

            {printOptions.items !== false && (
              <table className="mt-5 w-full text-[11.5px]">
                <thead>
                  <tr className="border-b border-slate-300 text-left">
                    <th className="py-1.5">{t("Item")}</th>
                    <th className="w-20 py-1.5 text-right">{t("Qty")}</th>
                  </tr>
                </thead>
                <tbody>
                  {printing.items.map((item, index) =>
                <tr key={`${item.name}-${index}`} className="border-b border-slate-100">
                      <td className="py-1.5">{productName(item, language, products)}</td>
                      <td className="py-1.5 text-right">{item.qty}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}

            {/* The delivery order only carries the order value — no rate, GST or
                subtotal breakdown ever prints on this document. */}
            {printOptions.prices !== false && (
              <div className="mt-4 flex justify-end gap-3 border-t border-slate-300 pt-2 text-[13px] font-semibold">
                <span>{t("Total")}</span>
                <span className="num">{fmtINR(printing.total)}</span>
              </div>
            )}

            {printOptions.footer !== false && printing.notes ?
          <p className="mt-5 whitespace-pre-line text-[10.5px] text-slate-500">{printing.notes}</p> :
          null}
          </div> :
        printing ?
        <div className="sheet mx-auto max-w-[186mm] bg-white p-8 text-slate-900">
            <div className="flex items-start justify-between border-b border-slate-300 pb-4">
              <div className="flex items-start gap-3">
                {settings.storeLogo ?
              <img
                src={settings.storeLogo}
                alt={`${activeCompany?.name || settings.storeName || 'Store'} logo`}
                className="h-14 w-14 shrink-0 rounded object-contain" /> :
              null}
                <div>
                  <p className="text-[18px] font-semibold">{activeCompany?.name || 'Business'}</p>
                  <p className="text-[11.5px] text-slate-600">{activeCompany?.address}</p>
                  <p className="text-[11.5px] text-slate-600">{activeCompany?.phone}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-[14px] font-semibold uppercase tracking-wide">{t(config.label)}</p>
                <p className="font-mono text-[11.5px]">{printing.doc_no}</p>
                <p className="text-[11.5px]">{formatDate(printing.date)}</p>
              </div>
            </div>
            {printOptions.customer !== false && (
              <p className="mt-3 text-[12px]">
                <span className="font-semibold">{t(config.party === 'customer' ? 'Customer' : 'Supplier')}:</span>{' '}
                {printing.party_name}
              </p>
            )}
            {printOptions.items !== false && (
              <table className="mt-3 w-full text-[11.5px]">
                <thead>
                  <tr className="border-b border-slate-300 text-left">
                    <th className="py-1.5">{t("Item")}</th>
                    <th className="py-1.5 text-right">{t("Qty")}</th>
                    {printOptions.prices !== false && (
                      <>
                        <th className="py-1.5 text-right">{t("Rate")}</th>
                        <th className="py-1.5 text-right">{t("Amount")}</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {printing.items.map((item, index) =>
                <tr key={`${item.name}-${index}`} className="border-b border-slate-100">
                      <td className="py-1.5">{productName(item, language, products)}</td>
                      <td className="py-1.5 text-right">{item.qty}</td>
                      {printOptions.prices !== false && (
                        <>
                          <td className="py-1.5 text-right">{fmtINR(item.price)}</td>
                          <td className="py-1.5 text-right">{fmtINR(item.line_total)}</td>
                        </>
                      )}
                    </tr>
                  )}
                </tbody>
              </table>
            )}
            {printOptions.prices !== false && (
              <div className="mt-3 ml-auto w-64 space-y-1 text-[11.5px]">
                <div className="flex justify-between">
                  <span>{t("Subtotal")}</span>
                  <span>{fmtINR(printing.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>{t("GST")}</span>
                  <span>{fmtINR(printing.tax)}</span>
                </div>
                <div className="flex justify-between border-t border-slate-300 pt-1 text-[13px] font-semibold">
                  <span>{t("Total")}</span>
                  <span>{fmtINR(printing.total)}</span>
                </div>
              </div>
            )}
            {printOptions.footer !== false && printing.notes ? <p className="mt-4 text-[10.5px] text-slate-500">{printing.notes}</p> : null}
          </div> :
        null}
      </PrintSheet>

      {/* Address Edit Modal for Delivery Order */}
      {type === 'challan' && (
      <Modal
        open={addressEditOpen}
        onClose={() => setAddressEditOpen(false)}
        title={t("Delivery Address")}
        description={addressMode === 'convert'
          ? t("Add the delivery addresses, then raise the invoice.")
          : t("These addresses appear on the printed delivery order.")}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setAddressEditOpen(false)} disabled={converting}>{t("Cancel")}</Button>
            <Button variant="primary" onClick={saveAddresses} loading={converting} disabled={converting}>
              {addressMode === 'convert' ? t("Save & Convert") : t("Save addresses")}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Textarea
            label={t("From Address")}
            value={addrFrom}
            onChange={(e) => setAddrFrom(e.target.value)}
            rows={4}
            hint={t("Press Enter to add a new line.")}
            placeholder={t("Shop / godown address…")}
          />
          <Textarea
            label={t("To Address")}
            value={addrTo}
            onChange={(e) => setAddrTo(e.target.value)}
            rows={4}
            hint={t("Press Enter to add a new line.")}
            placeholder={t("Delivery address…")}
          />
          {error ?
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700">{error}</p> :
          null}
          <p className="text-[11px] text-slate-500">{t("Line breaks are kept on the printed delivery order.")}</p>
        </div>
      </Modal>
      )}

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
        title={t("Share document via WhatsApp")}
      />
    </div>);

}