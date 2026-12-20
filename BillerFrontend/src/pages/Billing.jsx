import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Barcode as BarcodeIcon,
  Camera,
  ChevronRight,
  Clock3,
  Download,
  MessageCircle,
  Package,
  Printer,
  ReceiptText,
  ScanLine,
  SearchX,
  ShoppingCart,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore.js';
import { useCartStore } from '../store/useCartStore.js';
import { cartTotals, validateStock } from '../services/billingService.js';
import { customerDebt } from '../services/debtService.js';
import { inCompany } from '../services/expenseService.js';
import { fmtINR } from '../utils/currency.js';
import { invoiceNoFor } from '../utils/invoice.js';
import { useBarcodeScanner } from '../hooks/index.js';
import { downloadPdf, generatePdf, printPdf } from '../utils/pdf.js';
import PageHeader from '../components/common/PageHeader.jsx';
import Button from '../components/common/Button.jsx';
import Badge from '../components/common/Badge.jsx';
import SearchInput from '../components/common/SearchInput.jsx';
import CameraBarcodeModal from '../components/modals/CameraBarcodeModal.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import Modal from '../components/common/Modal.jsx';
import PrintSheet from '../components/common/PrintSheet.jsx';
import PdfSheet from '../components/common/PdfSheet.jsx';
import InvoiceDocument from '../components/common/InvoiceDocument.jsx';
import PdfIncludeOptions from '../components/common/PdfIncludeOptions.jsx';
import { Input } from '../components/common/Field.jsx';
import PaymentModal from '../components/modals/PaymentModal.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { cx } from '../utils/cx.js';
import CustomerPicker from '../components/common/CustomerPicker.jsx';
import { t } from '../utils/language.js';
import { saleShareMessage } from '../utils/whatsapp.js';
import { useWhatsAppShare } from '../hooks/useWhatsAppShare.js';
import ShareOptionsModal from '../components/common/ShareOptions.jsx';
import CategoryFilter from '../components/common/CategoryFilter.jsx';
import ProductGrid from '../components/common/ProductGrid.jsx';
import CartItem from '../components/common/CartItem.jsx';
import CartSummary from '../components/common/CartSummary.jsx';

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
  const shift = useAppStore((s) => s.shift);
  const activeCompanyId = useAppStore((s) => s.activeCompanyId);
  const recordSale = useAppStore((s) => s.recordSale);

  const items = useCartStore((s) => s.items);
  const customerId = useCartStore((s) => s.customerId);
  const clientId = useCartStore((s) => s.clientId);
  const [walkIn, setWalkIn] = useState(false);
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
  const [printMode, setPrintMode] = useState('receipt');
  const [pdfInclude, setPdfInclude] = useState({
    customer: true,
    items: true,
    payment: true,
    footer: true,
    prices: true,
  });
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareModalData, setShareModalData] = useState(null);
  const [parkedPanelOpen, setParkedPanelOpen] = useState(false);
  const [parkName, setParkName] = useState('');
  const [quantityDrafts, setQuantityDrafts] = useState({});
  const searchRef = useRef(null);
  const invoicePrintRef = useRef(null);
  const pdfSheetRef = useRef(null);
  const [pdfBusy, setPdfBusy] = useState('');

  const buildInvoicePdf = async () => {
    if (!invoiceSale || !pdfSheetRef.current) return null;
    return generatePdf({
      element: pdfSheetRef.current,
      filename: `${invoiceSale.invoice_no}.pdf`,
      mode: printMode,
    });
  };

  const handleDownloadPdf = async () => {
    setPdfBusy('download');
    try {
      const pdf = await buildInvoicePdf();
      if (!pdf) return;
      downloadPdf(pdf.blob, pdf.filename);
      toast.success(t('PDF downloaded'), t('The bill was saved as a PDF file.', settings.language));
    } catch (error) {
      toast.error(t('Could not generate PDF'), error?.message);
    } finally {
      setPdfBusy('');
    }
  };

  const handlePrintPdf = async () => {
    setPdfBusy('print');
    try {
      const pdf = await buildInvoicePdf();
      if (!pdf) return;
      await printPdf(pdf.blob);
    } catch (error) {
      toast.error(t('Could not print PDF'), error?.message);
    } finally {
      setPdfBusy('');
    }
  };

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const lines = useMemo(
    () => items.map((ci) => ({ ...ci, product: byId.get(ci.productId) })).filter((l) => l.product),
    [items, byId],
  );
  const totals = useMemo(
    () => cartTotals(lines, settings, { mode: billDiscountMode, value: billDiscountValue }),
    [lines, settings, billDiscountMode, billDiscountValue],
  );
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
        `${p.name} ${p.name_ta || ''} ${p.product_id} ${p.barcode} ${p.brand} ${p.category}`
          .toLowerCase()
          .includes(q),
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
    const target = products.find(
      (p) => p.barcode === code || p.product_id?.toLowerCase() === code.toLowerCase(),
    );
    if (!target) {
      toast.warning('Barcode not recognised', `${code} is not in the catalogue.`);
      return;
    }
    addProduct(target);
    toast.success(
      'Added to bill',
      `${settings.language === 'ta' && target.name_ta ? target.name_ta : target.name} · ${fmtINR(target.selling_price)}`,
    );
  };

  useBarcodeScanner(handleScan, { enabled: true });
  const [cameraOpen, setCameraOpen] = useState(false);

  const activeCustomer = customers.find((c) => c.id === customerId);

  const openPayment = () => {
    if (!lines.length) {
      toast.warning('Bill is empty', 'Scan a barcode or pick a product first.');
      return;
    }
    if (!walkIn && !activeCustomer) {
      toast.warning(
        t('Select a customer before payment', settings.language),
        t('Select a customer before payment', settings.language),
      );
      return;
    }
    if (errorCount) {
      toast.error('Fix stock issues', 'Some lines exceed available stock.');
      return;
    }
    setPayError('');
    setPayOpen(true);
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
      if (e.key === 'F4') {
        e.preventDefault();
        setQuery('');
        setCategory('All');
      }
      if (e.key === 'F8') {
        e.preventDefault();
        openPayment();
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        if (invoiceOpen) setInvoiceOpen(false);
        else if (payOpen) setPayOpen(false);
        else if (parkedPanelOpen) setParkedPanelOpen(false);
      }
      if (e.key === 'Delete') {
        e.preventDefault();
        const focused = document.activeElement;
        if (focused && focused.closest('[data-cart-line]')) {
          const id = focused.closest('[data-cart-line]').dataset.cartLine;
          if (id) useCartStore.getState().remove(id);
        }
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        if (!invoiceOpen) openPayment();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [invoiceOpen, payOpen, parkedPanelOpen, walkIn, lines, activeCustomer, errorCount]);

  const completeSale = async (payment) => {
    setSubmitting(true);
    const res = await recordSale({
      lines,
      customerId: walkIn ? null : customerId,
      walkIn,
      customerName: walkIn ? t('Walk-in customer', settings.language) : undefined,
      payment,
      roundOffMode: payment.roundOffMode,
      billDiscount: { mode: billDiscountMode, value: billDiscountValue },
      clientId,
      cashier: shift?.billerName
        ? `${shift.billerName} (${shift.counterName || 'Counter 1'})`
        : settings.cashier,
      documentLanguage: billLanguage,
    });
    setSubmitting(false);
    if (!res.ok) {
      setPayError(res.error);
      return;
    }
    setPayOpen(false);
    setInvoiceSale(res.sale);
    setInvoiceOpen(true);
    setPrintMode('receipt');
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
    const exact = products.find(
      (p) => p.barcode === q || p.product_id.toLowerCase() === q.toLowerCase(),
    );
    const target = exact || filtered[0];
    if (!target) {
      toast.error('No product found', `Nothing matches “${q}”.`);
      return;
    }
    addProduct(target);
    setQuery('');
  };

  useEffect(() => {
    setBillLanguage(activeCustomer?.preferred_language || 'en');
  }, [activeCustomer?.id, activeCustomer?.preferred_language]);

  useEffect(() => {
    if (walkIn) setCustomer(null);
  }, [walkIn, setCustomer]);

  const activeDebt = useMemo(
    () => customerDebt(sales.filter((sale) => inCompany(sale, activeCompanyId)), customerId),
    [sales, customerId, activeCompanyId],
  );
  const nextInvoice = invoiceNoFor(settings);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('Billing / POS')}
        description={t(
          'Scan barcodes, search the catalogue and complete the bill. Stock and invoices sync live to Admin.',
        )}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              icon={Smartphone}
              className="sm:hidden"
              aria-label={t('Open Touch POS')}
              onClick={() => navigate('/mobile-pos')}
            >
              {t('Touch POS')}
            </Button>
            <div className="hidden items-center gap-2 rounded-lg border border-pos-border bg-pos-surface px-3 py-1.5 sm:flex">
              <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-pos-text-muted">
                {t('Next invoice')}
              </span>
              <span className="num text-[12px] font-semibold text-pos-text-main">{nextInvoice}</span>
            </div>
            <Button variant="secondary" size="sm" icon={ReceiptText} onClick={() => navigate('/bills')}>
              {t("Today's Bills")}
            </Button>
            <Button variant="secondary" size="sm" icon={Clock3} onClick={() => navigate('/shift')}>
              {shift?.counterName || 'Counter 1'}
            </Button>
          </>
        }
      />

      {/* Customer selection */}
      <div className="card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-pos-text-muted">
              {t('Customer')}
            </p>
            <p className="mt-0.5 text-[12px] text-pos-text-secondary">
              {t('Select an existing customer or add a new one before checkout.')}
            </p>
          </div>
          {parkedBills.length > 0 ? (
            <Button
              variant="secondary"
              size="sm"
              icon={Package}
              onClick={() => setParkedPanelOpen(true)}
            >
              {parkedBills.length} parked {parkedBills.length === 1 ? 'bill' : 'bills'}
            </Button>
          ) : null}
        </div>
        <div className="flex items-center gap-2 mb-3">
          <input
            type="checkbox"
            checked={walkIn}
            onChange={(e) => setWalkIn(e.target.checked)}
            className="h-4 w-4 shrink-0 text-pos-primary rounded border-pos-border"
          />
          <label className="text-[12px] font-medium text-pos-text-main cursor-pointer select-none">
            {t('Walk-in customer')}
          </label>
        </div>
        {!walkIn && (
          <CustomerPicker
            customers={customers}
            selectedCustomerId={customerId}
            onSelect={(id) => {
              setWalkIn(false);
              setCustomer(id);
            }}
          />
        )}
      </div>

      {/* Two-panel billing layout */}
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_420px]">
        {/* Left panel: product discovery */}
        <div className="min-w-0 space-y-3">
          <div className="card p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <SearchInput
                id="pos-search"
                value={query}
                onChange={setQuery}
                onKeyDown={onSearchKeyDown}
                placeholder={t('Scan barcode or search name, SKU, brand…')}
                className="flex-1"
                inputClassName="h-11 text-[13.5px]"
                autoFocus
                ref={searchRef}
                hint={t('F2')}
              />
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Camera}
                  onClick={() => setCameraOpen(true)}
                >
                  {t('Camera')}
                </Button>
                <div className="flex items-center gap-1.5 rounded-lg border border-pos-border-dashed px-3 py-2.5 text-[11px] text-pos-text-muted">
                  <ScanLine className="h-3.5 w-3.5 text-pos-primary" />
                  {t('Barcode scanner ready')}
                </div>
              </div>
            </div>

            <CategoryFilter
              className="mt-3"
              categories={categoryNames.filter((c) => c !== 'All')}
              value={category}
              onChange={setCategory}
              language={settings.language || 'en'}
            />
          </div>

          <div className="flex items-center justify-between px-1 text-[11.5px] text-pos-text-muted">
            <p>
              {query ? (
                <>
                  <span className="font-semibold text-pos-text-main">{filtered.length}</span>{' '}
                  {filtered.length === 1 ? t('match for') : t('matches for')} “{query}”
                </>
              ) : (
                <>
                  <span className="font-semibold text-pos-text-main">{filtered.length}</span>{' '}
                  {t('products')}
                  {category !== 'All' ? ` · ${t(category)}` : ''}
                </>
              )}
            </p>
            <p className="hidden items-center gap-1 sm:flex">
              <span className="kbd">{t('Enter')}</span> {t('add first match')}
              <span className="mx-1">·</span>
              <span className="kbd">{t('Ctrl')}</span>+<span className="kbd">↵</span> {t('pay')}
            </p>
          </div>

          {filtered.length === 0 ? (
            <div className="card p-8 text-center">
              <EmptyState
                icon={SearchX}
                title={products.length ? 'Nothing matches that search' : 'No products synced yet'}
                description={
                  products.length
                    ? 'Try a barcode, product name, SKU or another category.'
                    : 'Connect to the LAN Sync Hub or ask Admin to open the store catalogue.'
                }
                action={
                  query || category !== 'All' ? (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        setQuery('');
                        setCategory('All');
                      }}
                    >
                      Clear search
                    </Button>
                  ) : null
                }
              />
            </div>
          ) : (
            <>
              <ProductGrid
                products={filtered.slice(0, visible)}
                lines={lines}
                language={settings.language || 'en'}
                onAdd={addProduct}
              />
              {filtered.length > visible ? (
                <div className="flex justify-center pt-1">
                  <Button variant="secondary" size="sm" onClick={() => setVisible((v) => v + PAGE)}>
                    {t('Show')} {Math.min(PAGE, filtered.length - visible)} {t('more of')}{' '}
                    {filtered.length}
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </div>

        {/* Right panel: cart & checkout */}
        <div className="card sticky top-6 flex max-h-[calc(100vh-72px)] flex-col overflow-hidden">
          <div className="border-b border-pos-border px-4 py-3.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4 text-pos-primary" />
                <h2 className="text-[14px] font-semibold text-pos-text-main">{t('Current bill')}</h2>
                <Badge tone="neutral">
                  {lines.length} {t(lines.length === 1 ? 'item' : 'items')}
                </Badge>
              </div>
              <div className="flex items-center gap-1.5">
                {lines.length ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setParkName('');
                        setParkedPanelOpen(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-medium text-pos-text-muted hover:bg-pos-warning-bg hover:text-pos-warning"
                    >
                      <Package className="h-3.5 w-3.5" /> {t('Park bill')}
                    </button>
                    <button
                      type="button"
                      onClick={() => useCartStore.getState().clear()}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-medium text-pos-text-muted hover:bg-pos-danger-bg hover:text-pos-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> {t('Clear')}
                    </button>
                  </>
                ) : null}
                {parkedBills.length && !lines.length ? (
                  <button
                    type="button"
                    onClick={() => setParkedPanelOpen(true)}
                    aria-label={t(
                      parkedBills.length > 1 ? 'Open {count} parked bills' : 'Open {count} parked bill',
                    ).replace('{count}', parkedBills.length)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-medium text-pos-primary bg-pos-primary/10 hover:bg-pos-primary/20"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" />
                    <span>
                      {t(
                        parkedBills.length > 1 ? '{count} parked bills' : '{count} parked bill',
                      ).replace('{count}', parkedBills.length)}
                    </span>
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          <div className="min-h-[160px] flex-1 overflow-y-auto">
            {lines.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-6 py-12 text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-pos-primary/10 text-pos-primary">
                  <BarcodeIcon className="h-5 w-5" />
                </div>
                <p className="text-[13.5px] font-semibold text-pos-text-main">
                  {t('Scan a barcode to begin')}
                </p>
                <p className="mt-1 max-w-[240px] text-[11.5px] leading-relaxed text-pos-text-secondary">
                  {t(
                    'The USB scanner types into the search field. Products can also be clicked or searched by name and SKU.',
                  )}
                </p>
                <div className="mt-4 flex items-center gap-1.5">
                  <span className="kbd">{t('F2')}</span>
                  <span className="text-[10.5px] text-pos-text-muted">
                    {t('focus search · Enter adds the first match')}
                  </span>
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-pos-border/60">
                {lines.map((l) => (
                  <CartItem
                    key={l.productId}
                    line={l}
                    language={settings.language || 'en'}
                    error={stockErrors[l.productId]}
                    lineTotal={totals.lines[lines.indexOf(l)]?.lineTotal || 0}
                    quantityDraft={quantityDrafts[l.productId]}
                    onQtyChange={(value) => {
                      if (typeof value === 'number') {
                        useCartStore.getState().setQty(l.productId, value, l.product.stock);
                        return;
                      }
                      updateQuantityDraft(l.productId, value, l.product.stock);
                    }}
                    onQtyCommit={() => commitQuantity(l.productId, l.product.stock)}
                    onRemove={() => useCartStore.getState().remove(l.productId)}
                    onDiscountChange={(mode, value) =>
                      useCartStore.getState().setDiscount(l.productId, mode, value)
                    }
                  />
                ))}
              </ul>
            )}
          </div>

          <div className="border-t border-pos-border bg-pos-surface/50 px-4 py-3.5 shrink-0">
            <CartSummary
              totals={totals}
              language={settings.language || 'en'}
              billDiscount={{ mode: billDiscountMode, value: billDiscountValue }}
              onBillDiscountChange={(mode, value) => setBillDiscount({ mode, value })}
            />

            <div className="mt-3">
              {activeCustomer && activeDebt.balance > 0 ? (
                <div
                  className={cx(
                    activeDebt.overdue
                      ? 'mt-1.5 flex items-start gap-1.5 rounded-md border border-pos-danger bg-pos-danger-bg px-2.5 py-2 text-[10.5px] text-pos-danger'
                      : 'mt-1.5 flex items-start gap-1.5 rounded-md border border-pos-warning bg-pos-warning-bg px-2.5 py-2 text-[10.5px] text-pos-warning',
                  )}
                >
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                  <span className="flex-1">
                    {t('Outstanding debt')} <strong className="num">{fmtINR(activeDebt.balance)}</strong>{' '}
                    {t('across')} {activeDebt.bills} {t(activeDebt.bills === 1 ? 'bill' : 'bills')}
                    {activeDebt.overdue
                      ? t(` · ${activeDebt.overdue} overdue by more than a week`)
                      : ''}
                    .{' '}
                    <Link to="/collections" className="font-semibold underline underline-offset-2">
                      {t('Collect')}
                    </Link>
                  </span>
                </div>
              ) : null}
            </div>

            {errorCount ? (
              <p className="mt-2 flex items-center gap-1.5 rounded-md bg-pos-danger-bg px-2 py-1.5 text-[11px] font-medium text-pos-danger">
                <AlertTriangle className="h-3.5 w-3.5" /> {errorCount}{' '}
                {errorCount > 1
                  ? t('lines exceed available stock')
                  : t('line exceeds available stock')}
              </p>
            ) : null}

            <Button
              variant="success"
              className="mt-4 w-full py-3 text-[15px]"
              onClick={openPayment}
              disabled={!lines.length || errorCount > 0 || (!walkIn && !activeCustomer)}
            >
              {t('Take payment ·')} {fmtINR(totals.total)}
              <ArrowRight className="h-4 w-4 ml-1" />
            </Button>
            <p className="mt-2 text-center text-[10px] text-pos-text-muted">
              {t('Ctrl + Enter to pay · stock updates instantly after the sale')}
            </p>
          </div>
        </div>
      </div>

      <PaymentModal
        open={payOpen}
        total={totals.total}
        initialRoundOffMode={settings.enableRoundOff ? 'nearest' : 'none'}
        onClose={() => setPayOpen(false)}
        onConfirm={completeSale}
        submitting={submitting}
        error={payError}
        customerName={activeCustomer?.name}
        walkIn={walkIn}
      />

      <Modal
        open={invoiceOpen}
        onClose={() => setInvoiceOpen(false)}
        title={t('Invoice')}
        description={
          invoiceSale
            ? `${invoiceSale.invoice_no} · ${fmtINR(invoiceSale.total)} · ${invoiceSale.items.reduce(
                (n, i) => n + i.qty,
                0,
              )} units`
            : ''
        }
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setInvoiceOpen(false)}>
              {t('Close')}
            </Button>
            <Button
              variant="secondary"
              icon={Download}
              loading={pdfBusy === 'download'}
              onClick={handleDownloadPdf}
            >
              {t('Download PDF')}
            </Button>
            <Button
              variant="secondary"
              icon={Printer}
              loading={pdfBusy === 'print'}
              onClick={handlePrintPdf}
            >
              {t('Print PDF')}
            </Button>
            <Button
              variant="secondary"
              icon={MessageCircle}
              onClick={() => {
                const customer = customers.find((c) => c.id === invoiceSale.customer_id);
                const message = saleShareMessage(invoiceSale, customer, settings.storeName);
                setShareModalData({
                  defaultMessage: message,
                  defaultFilename: `${invoiceSale.invoice_no}.pdf`,
                  elementRef: pdfSheetRef.current,
                  pdfIncludeOptions: pdfInclude,
                  phone: customer?.phone || invoiceSale?.customer_phone || '',
                });
                setShareModalOpen(true);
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
            >
              {t('Start new bill')}
            </Button>
          </>
        }
      >
        {invoiceSale ? (
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border border-pos-border bg-pos-surface p-0.5">
                {[
                  { key: 'receipt', label: '80mm receipt' },
                  { key: 'receipt-58', label: '58mm receipt' },
                  { key: 'a4', label: 'A4 invoice' },
                ].map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setPrintMode(m.key)}
                    className={cx(
                      'rounded-md px-3 py-1 text-[11.5px] font-semibold transition-colors',
                      printMode === m.key
                        ? 'bg-pos-surface text-pos-text-main shadow-pos-sm'
                        : 'text-pos-text-muted',
                    )}
                  >
                    {t(m.label)}
                  </button>
                ))}
              </div>
              <p className="text-[10.5px] text-pos-text-muted">
                {t('PDF ready from the selected layout.', settings.language)}
              </p>
            </div>
            <PdfIncludeOptions options={pdfInclude} onChange={setPdfInclude} showPrices />
            <div
              ref={invoicePrintRef}
              className={cx(
                'mx-auto overflow-x-auto rounded-lg bg-pos-surface',
                printMode === 'receipt' && 'max-w-[340px]',
              )}
            >
              <InvoiceDocument
                sale={invoiceSale}
                settings={settings}
                customer={customers.find((c) => c.id === invoiceSale.customer_id)}
                mode={printMode}
                options={pdfInclude}
              />
            </div>
          </div>
        ) : null}
      </Modal>

      {invoiceSale ? (
        <PrintSheet active={invoiceOpen}>
          <InvoiceDocument
            sale={invoiceSale}
            settings={settings}
            customer={customers.find((c) => c.id === invoiceSale.customer_id)}
            mode={printMode}
            options={pdfInclude}
          />
        </PrintSheet>
      ) : null}

      {invoiceSale ? (
        <PdfSheet active={invoiceOpen} mode={printMode}>
          <div ref={pdfSheetRef} className="bg-white">
            <InvoiceDocument
              sale={invoiceSale}
              settings={settings}
              customer={customers.find((c) => c.id === invoiceSale.customer_id)}
              mode={printMode}
              options={pdfInclude}
            />
          </div>
        </PdfSheet>
      ) : null}

      <Modal
        open={parkedPanelOpen}
        onClose={() => setParkedPanelOpen(false)}
        title={t('Parked bills')}
        description={
          lines.length
            ? 'Save the current bill to park it, or pick a parked bill to continue.'
            : t(
                parkedBills.length > 1 ? '{count} parked bills waiting.' : '{count} parked bill waiting.',
              ).replace('{count}', parkedBills.length)
        }
        size="lg"
        footer={
          <Button variant="ghost" onClick={() => setParkedPanelOpen(false)}>
            {t('Close')}
          </Button>
        }
      >
        {lines.length ? (
          <div className="mb-4">
            <Input
              label={t('Bill name (optional)')}
              placeholder={t('e.g. Table 5, Customer name, or leave blank')}
              aria-label={t('Bill name')}
              data-modal-autofocus
              value={parkName}
              onChange={(e) => setParkName(e.target.value)}
            />
            <Button
              variant="primary"
              icon={Package}
              className="w-full"
              onClick={() => {
                const res = parkBill({
                  name: parkName || undefined,
                  billDiscount: { mode: billDiscountMode, value: billDiscountValue },
                });
                if (res.ok) {
                  toast.success('Bill parked', `${res.parked.name} saved. Cart cleared.`);
                  setParkedPanelOpen(false);
                  setParkName('');
                } else {
                  toast.error('Cannot park bill', res.error);
                }
              }}
            >
              {t('Park current bill')}
            </Button>
          </div>
        ) : null}

        <div className="space-y-2 max-h-[400px] overflow-auto">
          {parkedBills.length === 0 ? (
            <div className="text-center py-8 text-pos-text-muted">
              <Package className="mx-auto h-8 w-8 text-pos-text-muted" />
              <p className="mt-2 text-[13px] font-medium text-pos-text-main">
                {t('No parked bills')}
              </p>
              <p className="text-[11.5px]">{t('Park a bill to save it for later.')}</p>
            </div>
          ) : (
            parkedBills.map((parked) => (
              <div
                key={parked.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-pos-border bg-pos-surface p-3"
              >
                <div className="flex-1 min-w-0">
                  <p className="truncate font-medium text-pos-text-main">{parked.name}</p>
                  <p className="text-[11.5px] text-pos-text-muted flex flex-wrap items-center gap-2">
                    <span>
                      {parked.items.length} {t('item')}
                      {parked.items.length > 1 ? 's' : ''}
                    </span>
                    {parked.customerId && (
                      <>
                        <span className="text-pos-text-muted">·</span>
                        <span>
                          {customers.find((c) => c.id === parked.customerId)?.name || t('Customer')}
                        </span>
                      </>
                    )}
                    <span className="text-pos-text-muted">·</span>
                    <span className="num">
                      {fmtINR(
                        cartTotals(
                          parked.items
                            .map((item) => ({
                              ...item,
                              product: products.find((p) => p.id === item.productId),
                            }))
                            .filter((item) => item.product),
                          settings,
                          parked.billDiscount,
                        ).total,
                      )}
                    </span>
                    {parked.counterName ? (
                      <>
                        <span className="text-pos-text-muted">·</span>
                        <span>{parked.counterName}</span>
                      </>
                    ) : null}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={ChevronRight}
                    onClick={() => {
                      const res = restoreParkedBill(parked.id);
                      if (res.ok) {
                        toast.success('Bill restored', `${parked.name} loaded into cart.`);
                        setParkedPanelOpen(false);
                      } else {
                        toast.error('Cannot restore bill', res.error);
                      }
                    }}
                  >
                    {t('Restore')}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={Trash2}
                    tone="red"
                    onClick={() => {
                      if (window.confirm(`Delete "${parked.name}" permanently?`)) {
                        deleteParkedBill(parked.id);
                        toast.success('Parked bill deleted');
                      }
                    }}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </Modal>

      <ShareOptionsModal
        isOpen={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        onShare={({ format, content }) => {
          shareWhatsApp({
            format,
            content,
            element: shareModalData?.elementRef,
            filename: shareModalData?.defaultFilename,
            pdfOptions: shareModalData?.pdfIncludeOptions,
            phone: shareModalData?.phone,
          });
        }}
        defaultMessage={shareModalData?.defaultMessage}
        defaultFilename={shareModalData?.defaultFilename}
        elementRef={shareModalData?.elementRef}
        pdfIncludeOptions={shareModalData?.pdfIncludeOptions}
        title={t('Share invoice via WhatsApp')}
      />
      <CameraBarcodeModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onDetected={handleScan}
      />
    </div>
  );
}
