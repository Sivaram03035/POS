import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Barcode as BarcodeIcon,
  MessageCircle,
  Minus,
  Package,
  Plus,
  Printer,
  ScanLine,
  SearchX,
  ShoppingCart,
  Smartphone,
  Trash2,
  X } from
'lucide-react';
import { useAppStore } from '../store/useAppStore.js';
import { useCartStore } from '../store/useCartStore.js';
import { cartTotals, validateStock } from '../services/billingService.js';
import { customerDebt } from '../services/debtService.js';
import { inCompany } from '../services/expenseService.js';
import { fmtINR, fmtQty } from '../utils/currency.js';
import { invoiceNoFor } from '../utils/invoice.js';
import { useBarcodeScanner } from '../hooks/index.js';
import { printDocument } from '../utils/print.js';
import PageHeader from '../components/common/PageHeader.jsx';
import Button from '../components/common/Button.jsx';
import Badge from '../components/common/Badge.jsx';
import SearchInput from '../components/common/SearchInput.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import Modal from '../components/common/Modal.jsx';
import PrintSheet from '../components/common/PrintSheet.jsx';
import InvoiceDocument from '../components/common/InvoiceDocument.jsx';
import PdfIncludeOptions from '../components/common/PdfIncludeOptions.jsx';
import { Input } from '../components/common/Field.jsx';
import PaymentModal from '../components/modals/PaymentModal.jsx';
import DiscountInput from '../components/common/DiscountInput.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { cx } from '../utils/cx.js';
import CustomerPicker from '../components/common/CustomerPicker.jsx';
import { t } from '../utils/language.js';
import { saleShareMessage } from '../utils/whatsapp.js';
import { useWhatsAppShare } from '../hooks/useWhatsAppShare.js';
import ShareOptionsModal from '../components/common/ShareOptions.jsx';

const PAGE = 48;

export default function Billing() {
  const navigate = useNavigate();
  const toast = useToast();
  const shareWhatsApp = useWhatsAppShare();
  const products = useAppStore((s) => s.products);
  const categories = useAppStore((s) => s.categories);
  const customers = useAppStore((s) => s.customers);
  const sales = useAppStore((s) => s.sales);
  const settings = useAppStore((s) => s.settings);
  const activeCompanyId = useAppStore((s) => s.activeCompanyId);
  const recordSale = useAppStore((s) => s.recordSale);
  const updateCustomer = useAppStore((s) => s.updateCustomer);

  const items = useCartStore((s) => s.items);
  const customerId = useCartStore((s) => s.customerId);
  const clientId = useCartStore((s) => s.clientId);
  const billDiscount = useCartStore((s) => s.billDiscount || { mode: 'pct', value: 0 });
  const setCustomer = useCartStore((s) => s.setCustomer);
  const setBillDiscount = useCartStore((s) => s.setBillDiscount);
  const billDiscountMode = billDiscount?.mode || 'pct';
  const billDiscountValue = billDiscount?.value || 0;
  const parkedBills = useAppStore((s) => s.parkedBills || []);
  const parkBill = useAppStore((s) => s.parkBill);
  const restoreParkedBill = useAppStore((s) => s.restoreParkedBill);
  const deleteParkedBill = useAppStore((s) => s.deleteParkedBill);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [visible, setVisible] = useState(PAGE);
  const [payOpen, setPayOpen] = useState(false);
  const [payError, setPayError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [invoiceSale, setInvoiceSale] = useState(null);
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [billLanguage, setBillLanguage] = useState('en');
  const [printMode, setPrintMode] = useState('a4');
  const [pdfInclude, setPdfInclude] = useState({
    customer: true,
    items: true,
    gst: true,
    payment: true,
    footer: true,
    prices: true
  });
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareModalData, setShareModalData] = useState(null);
  const [parkedPanelOpen, setParkedPanelOpen] = useState(false);
  const [parkName, setParkName] = useState('');
  const [quantityDrafts, setQuantityDrafts] = useState({});
  const searchRef = useRef(null);
  const invoicePrintRef = useRef(null);

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const lines = useMemo(
    () => items.map((ci) => ({ ...ci, product: byId.get(ci.productId) })).filter((l) => l.product),
    [items, byId]
  );
  const totals = useMemo(() => cartTotals(lines, settings, { mode: billDiscountMode, value: billDiscountValue }), [lines, settings, billDiscountMode, billDiscountValue]);
  const stockErrors = useMemo(() => validateStock(lines, products), [lines, products]);
  const errorCount = Object.keys(stockErrors).length;

  const categoryNames = useMemo(() => {
    const set = new Set(categories.map((c) => c.name));
    products.forEach((p) => set.add(p.category));
    return ['All', ...[...set].sort()];
  }, [categories, products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = products;
    if (category !== 'All') list = list.filter((p) => p.category === category);
    if (q) {
      list = list.filter((p) =>
      `${p.name} ${p.name_ta || ''} ${p.product_id} ${p.barcode} ${p.brand} ${p.category}`.toLowerCase().includes(q)
      );
      list = list.slice().sort((a, b) => {
        const aExact = a.barcode === q || a.product_id.toLowerCase() === q ? 1 : 0;
        const bExact = b.barcode === q || b.product_id.toLowerCase() === q ? 1 : 0;
        if (aExact !== bExact) return bExact - aExact;
        return (b.stock > 0 ? 1 : 0) - (a.stock > 0 ? 1 : 0);
      });
    }
    return list;
  }, [products, query, category]);

  useEffect(() => {
    setVisible(PAGE);
  }, [query, category]);

  useEffect(() => {
    useCartStore.getState().reconcile(products);
  }, [products]);

  const addProduct = (product) => {
    if (!product) return;
    const res = useCartStore.getState().add(product);
    if (!res.ok) toast.error('Cannot add item', res.message);
  };

  const handleScan = (code) => {
    const target = products.find((p) => p.barcode === code || p.product_id?.toLowerCase() === code.toLowerCase());
    if (!target) {
      toast.warning('Barcode not recognised', `${code} is not in the catalogue.`);
      return;
    }
    addProduct(target);
    toast.success('Added to bill', `${target.name} · ${fmtINR(target.selling_price)}`);
  };

  useBarcodeScanner(handleScan, { enabled: true });

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        if (!invoiceOpen) openPayment();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const openPayment = () => {
    if (!lines.length) {
      toast.warning('Bill is empty', 'Scan a barcode or pick a product first.');
      return;
    }
    if (!activeCustomer) {
      toast.warning(t('Select a customer before payment', settings.language), t('Select a customer before payment', settings.language));
      return;
    }
    if (errorCount) {
      toast.error('Fix stock issues', 'Some lines exceed available stock.');
      return;
    }
    setPayError('');
    setPayOpen(true);
  };

  const completeSale = (payment) => {
    setSubmitting(true);
    const res = recordSale({
      lines,
      customerId,
      payment,
      roundOffMode: payment.roundOffMode,
      billDiscount: { mode: billDiscountMode, value: billDiscountValue },
      clientId,
      cashier: settings.cashier,
      documentLanguage: billLanguage
    });
    setSubmitting(false);
    if (!res.ok) {
      setPayError(res.error);
      return;
    }
    setPayOpen(false);
    setInvoiceSale(res.sale);
    setInvoiceOpen(true);
    setPrintMode('a4');
    useCartStore.getState().clear();
    toast.success('Bill completed', `${res.sale.invoice_no} · ${fmtINR(res.sale.total)}`);
  };

  const updateQuantityDraft = (productId, value, maxStock) => {
    setQuantityDrafts((current) => ({ ...current, [productId]: value }));
    if (value.trim() === '') return;
    const quantity = Number(value);
    if (Number.isFinite(quantity) && quantity > 0 && quantity <= maxStock) {
      useCartStore.getState().setQty(productId, quantity, maxStock);
    }
  };

  const commitQuantity = (productId, maxStock) => {
    const draft = quantityDrafts[productId];
    if (draft === undefined) return;
    if (draft.trim() !== '') {
      const quantity = Number(draft);
      if (Number.isFinite(quantity)) {
        const result = useCartStore.getState().setQty(productId, quantity, maxStock);
        if (!result.ok) toast.warning('Quantity limited', result.message);
      }
    }
    setQuantityDrafts((current) => {
      const next = { ...current };
      delete next[productId];
      return next;
    });
  };

  const onSearchKeyDown = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    const exact = products.find((p) => p.barcode === q || p.product_id.toLowerCase() === q.toLowerCase());
    const target = exact || filtered[0];
    if (!target) {
      toast.error('No product found', `Nothing matches “${q}”.`);
      return;
    }
    addProduct(target);
    setQuery('');
  };

  const activeCustomer = customers.find((c) => c.id === customerId);
  useEffect(() => {
    setBillLanguage(activeCustomer?.preferred_language || 'en');
  }, [activeCustomer?.id, activeCustomer?.preferred_language]);
  const activeDebt = useMemo(
    () => customerDebt(sales.filter((sale) => inCompany(sale, activeCompanyId)), customerId),
    [sales, customerId, activeCompanyId]
  );
  const nextInvoice = invoiceNoFor(settings);

  return (
    <div>
      <PageHeader
        title={t("Billing / POS")}
        description={t("Scan barcodes, search the catalogue and complete the bill. Stock is deducted and the invoice is stored the moment payment is taken.")}
        actions={
        <>
            <Button
            variant="secondary"
            size="sm"
            icon={Smartphone}
            className="sm:hidden"
            aria-label={t("Open Mobile POS")}
            onClick={() => navigate('/sale/mobile-pos')}
          >{t("Mobile POS")}</Button>
            <div className="hidden items-center gap-2 rounded-lg border border-line bg-white px-3 py-1.5 sm:flex">
              <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">{t("Next invoice")}</span>
              <span className="num text-[12px] font-semibold text-slate-800">{nextInvoice}</span>
            </div>
            <Button variant="secondary" size="sm" icon={Package} onClick={() => navigate('/products')}>{t("Catalogue")}</Button>
          </>
        }
      />

      <section className="mb-4 grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_230px]">
        <CustomerPicker customers={customers} selectedCustomerId={customerId} onSelect={setCustomer} />
        <label className="card flex flex-col gap-1.5 p-3 text-[11px] font-semibold text-slate-600">
          <span>{t('Bill language', settings.language)}</span>
          <select
            className="select"
            value={billLanguage}
            onChange={(event) => {
              const language = event.target.value === 'ta' ? 'ta' : 'en';
              setBillLanguage(language);
              if (activeCustomer && activeCustomer.preferred_language !== language) {
                updateCustomer(activeCustomer.id, { preferred_language: language });
              }
            }}
          >
            <option value="en">{t("English")}</option>
            <option value="ta">{t("தமிழ்")}</option>
          </select>
          {activeCustomer ?
          <span className="font-normal text-slate-400">{t('Saved as customer preference', settings.language)}</span> :
          null}
        </label>
      </section>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_400px] 2xl:grid-cols-[minmax(0,1fr)_430px]">
        {/* ---------------------------------------------------------- catalogue */}
        <div className="min-w-0 space-y-3">
          <div className="card p-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <SearchInput
                id="pos-search"
                value={query}
                onChange={setQuery}
                onKeyDown={onSearchKeyDown}
                placeholder={t("Scan barcode or search name, SKU, brand…")}
                className="flex-1"
                inputClassName="h-10 text-[13.5px]"
                autoFocus
                ref={searchRef}
                hint={t("F2")}
              />
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 rounded-lg border border-dashed border-line px-2.5 py-2 text-[11px] text-slate-500">
                  <ScanLine className="h-3.5 w-3.5 text-brand-600" />{t("Barcode scanner ready")}</div>
              </div>
            </div>
            <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
              {categoryNames.map((c) =>
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={cx(
                  'shrink-0 rounded-full border px-3 py-1 text-[11.5px] font-medium transition-colors',
                  category === c ?
                  'border-brand-700 bg-brand-700 text-white' :
                  'border-line bg-white text-slate-600 hover:bg-slate-50'
                )}
              >
                  {t(c)}
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between px-1 text-[11.5px] text-slate-500">
            <p>
              {query ?
              <>
                  <span className="font-semibold text-slate-700">{filtered.length}</span>{' '}
                  {filtered.length === 1 ? t('match for') : t('matches for')}{' '}“{query}”
                </> :

              <>
                  <span className="font-semibold text-slate-700">{filtered.length}</span>{' '}{t("products")}{category !== 'All' ? ` · ${t(category)}` : ''}
                </>
              }
            </p>
            <p className="hidden items-center gap-1 sm:flex">
              <span className="kbd">{t("Enter")}</span>{' '}{t("add first match")}<span className="mx-1">·</span>
              <span className="kbd">{t("Ctrl")}</span>+<span className="kbd">↵</span>{' '}{t("pay")}</p>
          </div>

          {filtered.length === 0 ?
          <div className="card">
              <EmptyState
              icon={SearchX}
              title={products.length ? 'Nothing matches that search' : 'No products yet'}
              description={
              products.length ?
              'Try a barcode, product name, SKU or another category.' :
              'Import your catalogue from an Excel file to start billing.'
              }
              action={
              <Button variant="primary" size="sm" onClick={() => navigate(products.length ? '/products' : '/excel')}>
                    {t(products.length ? 'Open products' : 'Import products')}
                  </Button>
              }
            />
            </div> :

          <>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 2xl:grid-cols-4">
                {filtered.slice(0, visible).map((p) => {
                const inCart = lines.find((l) => l.productId === p.id);
                const out = p.stock <= 0;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={out}
                    onClick={() => addProduct(p)}
                    className={cx(
                      'group relative flex flex-col rounded-xl border bg-white p-3 text-left shadow-card transition-all',
                      out ?
                      'cursor-not-allowed border-line opacity-55' :
                      'border-line hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-float',
                      inCart && !out && 'border-brand-400 ring-1 ring-brand-400/30'
                    )}
                  >
                      <div className="flex items-start justify-between gap-2">
                        <p className="line-clamp-2 min-h-[32px] text-[12.5px] font-semibold leading-4 text-slate-800">
                          {settings.language === 'ta' && p.name_ta ? p.name_ta : p.name}
                        </p>
                        {inCart ?
                      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-700 px-1 text-[10px] font-bold text-white">
                            {inCart.qty}
                          </span> :

                      <span className="flex h-5 w-5 items-center justify-center rounded-full border border-line text-slate-400 opacity-0 transition-opacity group-hover:opacity-100">
                            <Plus className="h-3 w-3" />
                          </span>
                      }
                      </div>
                      <p className="mt-1 truncate text-[10.5px] text-slate-400">
                        {p.product_id} · {t(p.unit)}
                      </p>
                      <div className="mt-2 flex items-end justify-between gap-1">
                        <p className="num text-[14px] font-semibold text-slate-900">{fmtINR(p.selling_price)}</p>
                        <span className={cx('badge', out ? 'badge-red' : p.stock <= (p.min_stock ?? 5) ? 'badge-gold' : 'badge-neutral')}>
                          {out ? t("Out") : `${fmtQty(p.stock)} ${t(p.unit)}`}
                        </span>
                      </div>
                      <p className="mt-1 text-[9.5px] font-medium uppercase tracking-[0.05em] text-slate-400">{t("GST")}{' '}{p.gst_percentage}% · {p.brand}
                      </p>
                    </button>);

              })}
              </div>
              {filtered.length > visible ?
            <div className="flex justify-center pt-1">
                  <Button variant="secondary" size="sm" onClick={() => setVisible((v) => v + PAGE)}>{t("Show")}{' '}{Math.min(PAGE, filtered.length - visible)}{' '}{t("more of")}{' '}{filtered.length}
                  </Button>
                </div> :
            null}
            </>
          }
        </div>

        {/* ---------------------------------------------------------------- cart */}
        <div className="card sticky top-[72px] flex max-h-[calc(100vh-92px)] flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div className="flex items-center gap-2">
              <ShoppingCart className="h-4 w-4 text-brand-700" />
              <h2 className="text-[14px] font-semibold text-slate-900">{t("Current bill")}</h2>
              <Badge tone="neutral">{lines.length}{' '}{t("items")}</Badge>
            </div>
            {lines.length ?
            <div className="flex items-center gap-1.5">
                <button
                type="button"
                onClick={() => {
                  setParkName('');
                  setParkedPanelOpen(true);
                }}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11.5px] font-medium text-slate-500 hover:bg-gold-50 hover:text-gold-700"
              >
                  <Package className="h-3.5 w-3.5" />{' '}{t("Park bill")}</button>
                <button
                type="button"
                onClick={() => useCartStore.getState().clear()}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11.5px] font-medium text-slate-500 hover:bg-rose-50 hover:text-rose-600"
              >
                  <Trash2 className="h-3.5 w-3.5" />{' '}{t("Clear")}</button>
              </div> :
            null}
            {parkedBills.length && !lines.length ?
            <button
              type="button"
              onClick={() => setParkedPanelOpen(true)}
              aria-label={t(parkedBills.length > 1 ? 'Open {count} parked bills' : 'Open {count} parked bill').replace('{count}', parkedBills.length)}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11.5px] font-medium text-brand-700 bg-brand-50 hover:bg-brand-100"
            >
                <ShoppingCart className="h-3.5 w-3.5" />
                <span>{t(parkedBills.length > 1 ? '{count} parked bills' : '{count} parked bill').replace('{count}', parkedBills.length)}</span>
              </button> :
            null}
          </div>

          <div className="min-h-[180px] flex-1 overflow-y-auto">
            {lines.length === 0 ?
            <div className="flex h-full flex-col items-center justify-center px-6 py-10 text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-600">
                  <BarcodeIcon className="h-5 w-5" />
                </div>
                <p className="text-[13.5px] font-semibold text-slate-800">{t("Scan a barcode to begin")}</p>
                <p className="mt-1 max-w-[240px] text-[11.5px] leading-relaxed text-slate-500">{t("The USB scanner types into the search field. Products can also be clicked or searched by name and SKU.")}</p>
                <div className="mt-3 flex items-center gap-1.5">
                  <span className="kbd">{t("F2")}</span>
                  <span className="text-[10.5px] text-slate-400">{t("focus search · Enter adds the first match")}</span>
                </div>
              </div> :

            <ul className="divide-y divide-line/70">
                {lines.map((l) => {
                const err = stockErrors[l.productId];
                const maxDiscounted = l.qty >= l.product.stock;
                return (
                  <li key={l.productId} className={cx('px-3 py-2.5', err && 'bg-rose-50/50')}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[12.5px] font-semibold text-slate-800">
                            {settings.language === 'ta' && l.product.name_ta ? l.product.name_ta : l.product.name}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {l.product.barcode} · {t(l.product.unit)}{' '}{t("· GST")}{' '}{l.product.gst_percentage}%
                          </p>
                        </div>
                        <button
                        type="button"
                        onClick={() => useCartStore.getState().remove(l.productId)}
                        className="rounded p-0.5 text-slate-300 hover:bg-rose-50 hover:text-rose-600"
                        aria-label={t(`Remove ${l.product.name}`)}
                      >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <div className="flex items-center rounded-md border border-line bg-white">
                          <button
                          type="button"
                          className="flex h-7 w-7 items-center justify-center text-slate-500 hover:bg-slate-50 disabled:opacity-30"
                          disabled={l.qty <= 1}
                          onClick={() => useCartStore.getState().setQty(l.productId, l.qty - 1, l.product.stock)}
                          aria-label={t("Decrease quantity")}
                        >
                            <Minus className="h-3 w-3" />
                          </button>
                          <input
                          className="h-7 w-9 border-x border-line bg-transparent text-center text-[11.5px] font-semibold text-slate-800 focus:outline-none"
                          value={quantityDrafts[l.productId] ?? String(l.qty)}
                          inputMode="decimal"
                          onFocus={(e) => e.currentTarget.select()}
                          onClick={(e) => e.currentTarget.select()}
                          onChange={(e) => updateQuantityDraft(l.productId, e.target.value, l.product.stock)}
                          onBlur={() => commitQuantity(l.productId, l.product.stock)}
                          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                          aria-label={t("Quantity")}
                        />
                          <button
                          type="button"
                          className="flex h-7 w-7 items-center justify-center text-slate-500 hover:bg-slate-50 disabled:opacity-30"
                          disabled={l.qty >= l.product.stock}
                          onClick={() => useCartStore.getState().setQty(l.productId, l.qty + 1, l.product.stock)}
                          aria-label={t("Increase quantity")}
                        >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                        <div className="flex items-center gap-1">
                          <DiscountInput
                          mode={l.discountMode}
                          value={l.discountValue}
                          basis={(Number(l.product.selling_price) || 0) * (Number(l.qty) || 0)}
                          label={t("Line discount")}
                          toggleLabel={t("Switch discount between rupees and percent")}
                          onChange={(mode, value) =>
                          useCartStore.getState().setDiscount(l.productId, mode, value)
                          }
                        />
                          <p className="num w-20 text-right text-[12.5px] font-semibold text-slate-900">
                            {fmtINR(totals.lines[lines.indexOf(l)]?.lineTotal || 0)}
                          </p>
                        </div>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[10px]">
                        <span className={cx(err ? 'font-medium text-rose-600' : 'text-slate-400')}>
                          {err || t(maxDiscounted ? 'Maximum available quantity in bill' : `${fmtQty(l.product.stock)} in stock`)}
                        </span>
                        <span className="text-slate-400">
                          {fmtINR(l.product.selling_price)} × {fmtQty(l.qty) + (l.product.unit ? ` ${t(l.product.unit)}` : '')}
                        </span>
                      </div>
                    </li>);

              })}
              </ul>
            }
          </div>

          <div className="border-t border-line bg-slate-50/50 px-4 py-3">
            <div className="space-y-1 text-[12px]">
              <div className="flex justify-between text-slate-600">
                <span>{t("Subtotal")}</span>
                <span className="num">{fmtINR(totals.gross)}</span>
              </div>
              {totals.itemDiscount ?
              <div className="flex justify-between text-slate-600">
                  <span>{t("Item discount")}<span className="ml-1 text-[10px] text-slate-400">
                      {totals.gross ? Math.round(totals.itemDiscount / totals.gross * 1000) / 10 : 0}%
                    </span>
                  </span>
                  <span className="num">−{fmtINR(totals.itemDiscount)}</span>
                </div> :
              null}
              <div className="flex items-center justify-between gap-2 text-slate-600">
                <span>{t("Overall discount")}{totals.billDiscount ?
                  <span className="ml-1 text-[10px] text-slate-400">{totals.billDiscountPct}%</span> :
                  null}
                </span>
                <div className="flex items-center gap-2">
                  {totals.billDiscount ?
                  <span className="num text-[11px] text-slate-500">−{fmtINR(totals.billDiscount)}</span> :
                  null}
                  <DiscountInput
                    mode={billDiscountMode}
                    value={billDiscountValue}
                    basis={totals.subtotal}
                    label={t("Bill discount")}
                    onChange={(mode, value) => setBillDiscount({ mode, value })}
                  />
                </div>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>{t("Taxable value")}</span>
                <span className="num">{fmtINR(totals.taxable)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>{t("GST")}</span>
                <span className="num">{fmtINR(totals.tax)}</span>
              </div>
              {totals.roundOff ?
              <div className="flex justify-between text-slate-600">
                  <span>{t("Round off")}</span>
                  <span className="num">
                    {totals.roundOff > 0 ? '+' : '−'}
                    {fmtINR(Math.abs(totals.roundOff))}
                  </span>
                </div> :
              null}
              <div className="mt-1 flex items-baseline justify-between border-t border-line pt-2">
                <span className="text-[13px] font-semibold text-slate-900">{t("Amount payable")}</span>
                <span className="num text-[20px] font-semibold text-brand-800">{fmtINR(totals.total)}</span>
              </div>
            </div>

            <div className="mt-2">
              {activeCustomer && activeDebt.balance > 0 ?
              <div
                className={
                activeDebt.overdue ?
                'mt-1.5 flex items-start gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2 py-1.5 text-[10.5px] text-rose-700' :
                'mt-1.5 flex items-start gap-1.5 rounded-md border border-gold-200 bg-gold-50 px-2 py-1.5 text-[10.5px] text-gold-800'
                }
              >
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                  <span className="flex-1">{t("Outstanding debt")}{' '}<strong className="num">{fmtINR(activeDebt.balance)}</strong>{' '}{t("across")}{' '}
                    {activeDebt.bills}{' '}{t(activeDebt.bills === 1 ? 'bill' : 'bills')}
                    {activeDebt.overdue ?
                  t(` · ${activeDebt.overdue} overdue by more than a week`) :
                  ''}
                    .{' '}
                    <Link to="/debts" className="font-semibold underline underline-offset-2">{t("Review")}</Link>
                  </span>
                </div> :
              null}
            </div>

            {errorCount ?
            <p className="mt-2 flex items-center gap-1.5 rounded-md bg-rose-50 px-2 py-1.5 text-[11px] font-medium text-rose-700">
                <AlertTriangle className="h-3.5 w-3.5" /> {errorCount}{' '}{errorCount > 1 ? t('lines exceed available stock') : t('line exceeds available stock')}</p> :
            null}

            <Button variant="primary" className="mt-3 w-full py-2.5 text-[14px]" onClick={openPayment} disabled={!lines.length || errorCount > 0 || !activeCustomer}>{t("Take payment ·")}{' '}{fmtINR(totals.total)}
              <ArrowRight className="h-4 w-4" />
            </Button>
            <p className="mt-1.5 text-center text-[10px] text-slate-400">{t("Ctrl + Enter to pay · stock updates instantly after the sale")}</p>
          </div>
        </div>
      </div>

      <PaymentModal
        open={payOpen}
        total={totals.taxable + totals.tax}
        initialRoundOffMode={settings.enableRoundOff ? 'nearest' : 'none'}
        onClose={() => setPayOpen(false)}
        onConfirm={completeSale}
        submitting={submitting}
        error={payError}
        customerName={activeCustomer?.name}
      />

      <Modal
        open={invoiceOpen}
        onClose={() => setInvoiceOpen(false)}
        title={t("Invoice")}
        description={invoiceSale ? `${invoiceSale.invoice_no} · ${fmtINR(invoiceSale.total)} · ${invoiceSale.items.reduce((n, i) => n + i.qty, 0)} units` : ''}
        size="lg"
        footer={
        <>
            <Button variant="ghost" onClick={() => setInvoiceOpen(false)}>{t("Close")}</Button>
            <Button variant="secondary" icon={Printer} onClick={() => printDocument(printMode, settings.receiptWidth)}>{t("Print / Save PDF")}</Button>
            <Button
            variant="secondary"
            icon={MessageCircle}
            onClick={() => {
              const customer = customers.find((c) => c.id === invoiceSale.customer_id)
              const message = saleShareMessage(invoiceSale, customer, settings.storeName)
              setShareModalData({
                defaultMessage: message,
                defaultFilename: `${invoiceSale.invoice_no}.pdf`,
                elementRef: invoicePrintRef.current,
                pdfIncludeOptions: pdfInclude,
              })
              setShareModalOpen(true)
            }}
          >
              {t('Share via WhatsApp', settings.language)}
            </Button>
            <Button
            variant="primary"
            onClick={() => {
              setInvoiceOpen(false);
              setTimeout(() => searchRef.current?.focus(), 80);
            }}
          >{t("Start new bill")}</Button>
          </>
        }
      >
        {invoiceSale ?
        <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border border-line bg-slate-50 p-0.5">
                {[
              { key: 'a4', label: 'A4 invoice' },
              { key: 'receipt', label: '80mm receipt' }].
              map((m) =>
              <button
                key={m.key}
                type="button"
                onClick={() => setPrintMode(m.key)}
                className={cx(
                  'rounded-md px-3 py-1 text-[11.5px] font-semibold transition-colors',
                  printMode === m.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                )}
              >
                    {t(m.label)}
                  </button>
              )}
              </div>
              <p className="text-[10.5px] text-slate-400">{t("Choose “Save as PDF” in the browser print dialog to download.")}</p>
            </div>
            <PdfIncludeOptions options={pdfInclude} onChange={setPdfInclude} showPrices />
            <div
            ref={invoicePrintRef}
            className={cx('mx-auto overflow-x-auto rounded-lg bg-white', printMode === 'receipt' && 'max-w-[340px]')}
          >
              <InvoiceDocument
              sale={invoiceSale}
              settings={settings}
              customer={customers.find((c) => c.id === invoiceSale.customer_id)}
              mode={printMode}
              options={pdfInclude}
            />
            </div>
          </div> :
        null}
      </Modal>

      {invoiceSale ?
      <PrintSheet active={invoiceOpen}>
          <InvoiceDocument
          sale={invoiceSale}
          settings={settings}
          customer={customers.find((c) => c.id === invoiceSale.customer_id)}
          mode={printMode}
        />
        </PrintSheet> :
      null}

      {/* Parked bills modal */}
      <Modal
        open={parkedPanelOpen}
        onClose={() => setParkedPanelOpen(false)}
        title={t("Parked bills")}
        description={lines.length ? 'Save the current bill to park it, or pick a parked bill to continue.' : t(parkedBills.length > 1 ? '{count} parked bills waiting.' : '{count} parked bill waiting.').replace('{count}', parkedBills.length)}
        size="lg"
        footer={
        <>
            <Button variant="ghost" onClick={() => setParkedPanelOpen(false)}>{t("Close")}</Button>
          </>
        }
      >
        {lines.length ?
        <div className="mb-4">
            <Input
            label={t("Bill name (optional)")}
            placeholder={t("e.g. Table 5, Customer name, or leave blank")}
            aria-label={t("Bill name")}
            data-modal-autofocus
            value={parkName}
            onChange={(e) => setParkName(e.target.value)}
          />
            <Button variant="primary" icon={Package} className="w-full" onClick={() => {
            const res = parkBill({ name: parkName || undefined, billDiscount: { mode: billDiscountMode, value: billDiscountValue } });
            if (res.ok) {
              toast.success('Bill parked', `${res.parked.name} saved. Cart cleared.`);
              setParkedPanelOpen(false);
              setParkName('');
            } else {
              toast.error('Cannot park bill', res.error);
            }
          }}>{t("Park current bill")}</Button>
          </div> :
        null}

        <div className="space-y-2 max-h-[400px] overflow-auto">
          {parkedBills.length === 0 ?
          <div className="text-center py-6 text-slate-500">
              <Package className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-[13px] font-medium text-slate-700">{t("No parked bills")}</p>
              <p className="text-[11.5px]">{t("Park a bill to save it for later.")}</p>
            </div> :

          parkedBills.map((parked) =>
          <div
            key={parked.id}
            className="flex items-center justify-between gap-3 rounded-lg border border-line bg-white p-3"
          >
                <div className="flex-1 min-w-0">
                  <p className="truncate font-medium text-slate-900">{parked.name}</p>
                  <p className="text-[11.5px] text-slate-500 flex items-center gap-2">
                    <span>{parked.items.length}{' '}{t("item")}{parked.items.length > 1 ? 's' : ''}</span>
                    {parked.customerId &&
                <>
                        <span className="text-slate-300">·</span>
                        <span>{customers.find((c) => c.id === parked.customerId)?.name || t('Customer')}</span>
                      </>
                }
                    <span className="text-slate-300">·</span>
                    <span className="num">{fmtINR(
                    parked.items.reduce((sum, item) => {
                      const product = products.find((p) => p.id === item.productId);
                      return sum + (product?.selling_price || 0) * item.qty;
                    }, 0)
                  )}</span>
                    <span className="text-slate-300">·</span>
                    <span className="text-[10px]">{new Date(parked.createdAt).toLocaleString()}</span>
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button variant="secondary" size="sm" icon={ArrowRight} onClick={() => {
                const res = restoreParkedBill(parked.id);
                if (res.ok) {
                  toast.success('Bill restored', `${parked.name} loaded into cart.`);
                  setParkedPanelOpen(false);
                } else {
                  toast.error('Cannot restore bill', res.error);
                }
              }}>{t("Restore")}</Button>
                  <Button variant="ghost" size="sm" icon={Trash2} tone="red" onClick={() => {
                if (window.confirm(`Delete "${parked.name}" permanently?`)) {
                  deleteParkedBill(parked.id);
                  toast.success('Parked bill deleted');
                }
              }} />
                </div>
              </div>
          )
          }
        </div>
      </Modal>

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
        title={t("Share invoice via WhatsApp")}
      />
    </div>);

}