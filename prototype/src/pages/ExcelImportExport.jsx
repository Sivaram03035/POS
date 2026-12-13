import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  Download,
  FileCheck2,
  FileSpreadsheet,
  FileUp,
  Info,
  Package,
  RefreshCw,
  Rows3,
  ShieldAlert,
  Truck,
  UploadCloud,
  Users,
  Wallet,
  X } from
'lucide-react';
import { useAppStore } from '../store/useAppStore.js';
import {
  ACCEPTED_EXT,
  exportCustomers,
  exportDailySales,
  exportInventory,
  exportLowStock,
  exportProducts,
  exportPurchases,
  exportSales,
  exportTemplate,
  readWorkbookFile } from
'../services/excelService.js';
import { validateImportRows } from '../utils/validation.js';
import { fmtQty } from '../utils/currency.js';
import PageHeader from '../components/common/PageHeader.jsx';
import Button from '../components/common/Button.jsx';
import Badge from '../components/common/Badge.jsx';
import Pagination from '../components/common/Pagination.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { cx } from '../utils/cx.js';
import { t } from '../utils/language.js';

const PREVIEW_PAGE = 25;

const EXPORTS = [
{ key: 'products', label: 'Products', description: 'Full catalogue in the re-importable template layout', icon: Package, run: (s) => exportProducts(s.products) },
{ key: 'inventory', label: 'Inventory', description: 'Stock on hand, cost and retail valuation', icon: Database, run: (s) => exportInventory(s.products, s.settings) },
{ key: 'sales', label: 'Sales history', description: 'Every bill with totals, GST and payment mode', icon: FileSpreadsheet, run: (s) => exportSales(s.sales, s.customers) },
{ key: 'purchases', label: 'Purchases', description: 'Supplier purchase orders', icon: Truck, run: (s) => exportPurchases(s.purchases, s.suppliers) },
{ key: 'customers', label: 'Customers', description: 'Accounts with lifetime spend', icon: Users, run: (s) => exportCustomers(s.customers, s.sales) },
{ key: 'low', label: 'Low stock', description: 'Reorder list with suggested quantities', icon: AlertTriangle, run: (s) => exportLowStock(s.products, s.settings) },
{ key: 'daily', label: 'Daily sales', description: 'One row per day with bills, units and tax', icon: Wallet, run: (s) => exportDailySales(s.sales) }];


export default function ExcelImportExport() {
  const toast = useToast();
  const products = useAppStore((s) => s.products);
  const sales = useAppStore((s) => s.sales);
  const customers = useAppStore((s) => s.customers);
  const suppliers = useAppStore((s) => s.suppliers);
  const purchases = useAppStore((s) => s.purchases);
  const settings = useAppStore((s) => s.settings);
  const importProducts = useAppStore((s) => s.importProducts);

  const fileRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [reading, setReading] = useState(false);
  const [fileName, setFileName] = useState('');
  const [headers, setHeaders] = useState([]);
  const [missing, setMissing] = useState([]);
  const [rows, setRows] = useState(null);
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [allowUpdates, setAllowUpdates] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [importing, setImporting] = useState(false);

  const stateForExport = { products, sales, customers, suppliers, purchases, settings };

  const summary = useMemo(() => {
    if (!rows) return null;
    const selectedRows = rows.filter((r) => r.selected && r.action !== 'invalid');
    return {
      total: rows.length,
      newRows: rows.filter((r) => r.action === 'new').length,
      updateRows: rows.filter((r) => r.action === 'update').length,
      invalid: rows.filter((r) => r.action === 'invalid').length,
      selected: selectedRows.length,
      selectedNew: selectedRows.filter((r) => r.action === 'new').length,
      selectedUpdates: selectedRows.filter((r) => r.action === 'update').length
    };
  }, [rows]);

  const visibleRows = useMemo(() => {
    if (!rows) return [];
    return rows.filter((r) => {
      if (filter === 'all') return true;
      if (filter === 'invalid') return r.action === 'invalid';
      if (filter === 'updates') return r.action === 'update';
      if (filter === 'new') return r.action === 'new';
      if (filter === 'selected') return r.selected;
      return true;
    });
  }, [rows, filter]);

  const totalPages = Math.max(1, Math.ceil(visibleRows.length / PREVIEW_PAGE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = visibleRows.slice((currentPage - 1) * PREVIEW_PAGE, currentPage * PREVIEW_PAGE);
  const allVisibleSelected = visibleRows.length > 0 && visibleRows.every((r) => r.selected || r.action === 'invalid');

  const reset = () => {
    setRows(null);
    setResult(null);
    setError('');
    setFileName('');
    setHeaders([]);
    setMissing([]);
    setFilter('all');
    setPage(1);
    setAllowUpdates(false);
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleFile = async (file) => {
    if (!file) return;
    setError('');
    setResult(null);
    setRows(null);
    setReading(true);
    setFileName(file.name);
    try {
      const parsed = await readWorkbookFile(file);
      setHeaders(parsed.headers);
      setMissing(parsed.missing);
      if (parsed.missing.length) {
        setError(
          `The file is missing required column${parsed.missing.length > 1 ? 's' : ''}: ${parsed.missing.join(', ')}. Download the template to see the expected headers.`
        );
        setRows(null);
        setReading(false);
        return;
      }
      const validated = validateImportRows(parsed.rows, products);
      setRows(validated.rows);
      setFilter(validated.summary.invalidRows ? 'all' : 'new');
      setPage(1);
      setReading(false);
    } catch (err) {
      setError(err.message);
      setRows(null);
      setReading(false);
    }
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  const toggleRow = (key) => {
    setRows((list) =>
    list.map((r) => {
      if (r.key !== key || r.action === 'invalid') return r;
      if (r.action === 'update' && !allowUpdates) return r;
      return { ...r, selected: !r.selected };
    })
    );
  };

  const toggleVisible = () => {
    const next = !allVisibleSelected;
    const keys = new Set(visibleRows.filter((r) => r.action === 'new' || r.action === 'update' && allowUpdates).map((r) => r.key));
    setRows((list) => list.map((r) => keys.has(r.key) ? { ...r, selected: next } : r));
  };

  const runImport = () => {
    if (!rows) return;
    const chosen = rows.filter((r) => r.selected && r.action !== 'invalid');
    if (!chosen.length) {
      setError('Select at least one valid row to import.');
      return;
    }
    setImporting(true);
    const res = importProducts(chosen, { allowUpdates });
    setImporting(false);
    setResult(res);
    setRows(null);
    setFilter('all');
    setError('');
    toast.success('Import complete', `${res.imported} new product(s), ${res.updated} updated.`);
  };

  const downloadTemplate = () => {
    exportTemplate();
    toast.success('Template downloaded', 'products-template.xlsx with the exact import columns.');
  };

  return (
    <div>
      <PageHeader
        title={t("Excel import / export")}
        description={t("Bulk-load a catalogue from .xlsx, .xls or .csv, or export any part of the store to Excel. Everything happens in this browser — nothing is uploaded.")}
        actions={
        <>
            <Button variant="secondary" size="sm" icon={Download} onClick={downloadTemplate}>{t("Download template")}</Button>
            <Button variant="primary" size="sm" icon={FileSpreadsheet} onClick={() => fileRef.current?.click()}>{t("Upload file")}</Button>
          </>
        }
      />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={cx(
              'card flex flex-col items-center justify-center px-6 py-9 text-center transition-colors',
              dragging ? 'border-brand-400 bg-brand-50/60' : 'border-dashed'
            )}
          >
            <div className={cx('mb-3 flex h-12 w-12 items-center justify-center rounded-full', dragging ? 'bg-brand-100 text-brand-700' : 'bg-slate-100 text-slate-400')}>
              <UploadCloud className="h-5 w-5" />
            </div>
            <p className="text-[14px] font-semibold text-slate-800">
              {t(dragging ? 'Drop the workbook to preview' : 'Drag a workbook here, or choose a file')}
            </p>
            <p className="mt-1 max-w-md text-[12px] leading-relaxed text-slate-500">{t("Accepted:")}{' '}{ACCEPTED_EXT.join(', ')}{' '}{t("· up to 12 MB · first sheet is imported. Required columns:")}{' '}
              <span className="font-mono text-[11px] text-slate-700">{t("product_name, barcode, selling_price")}</span>.
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <Button variant="primary" size="sm" icon={FileUp} onClick={() => fileRef.current?.click()} loading={reading}>
                {t(reading ? 'Reading…' : 'Choose file')}
              </Button>
              <Button variant="ghost" size="sm" icon={Download} onClick={downloadTemplate}>{t("Template")}</Button>
              {rows || result ?
              <Button variant="ghost" size="sm" icon={RefreshCw} onClick={reset}>{t("Start over")}</Button> :
              null}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                // Clear the input so choosing the same file twice (after an
                // import or "start over") still fires a change event.
                e.target.value = '';
                handleFile(file);
              }}
            />
            {fileName ? <p className="mt-2 font-mono text-[11px] text-slate-500">{fileName}</p> : null}
          </div>

          {error ?
          <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12.5px] text-rose-700">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="flex-1">{error}</p>
              <button type="button" onClick={() => setError('')} aria-label={t("Dismiss")}>
                <X className="h-4 w-4" />
              </button>
            </div> :
          null}

          {result ?
          <div className="card border-brand-200 p-4">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
                  <CheckCircle2 className="h-4 w-4" />
                </span>
                <div className="flex-1">
                  <p className="text-[14px] font-semibold text-slate-900">{t("Import finished")}</p>
                  <p className="text-[12px] text-slate-500">
                    {result.imported}{' '}{t("product(s) added ·")}{' '}{result.updated}{' '}{t("updated ·")}{' '}{result.skipped}{' '}{t("skipped ·")}{' '}{result.stockMovements}{' '}{t("stock movements written.")}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge tone="green">{result.imported}{' '}{t("new")}</Badge>
                    <Badge tone="gold">{result.updated}{' '}{t("updated")}</Badge>
                    {result.skipped ? <Badge tone="neutral">{result.skipped}{' '}{t("skipped")}</Badge> : null}
                    {result.invalid ? <Badge tone="red">{result.invalid}{' '}{t("invalid")}</Badge> : null}
                  </div>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setResult(null)}>{t("Dismiss")}</Button>
              </div>
            </div> :
          null}

          {rows ?
          <div className="card overflow-hidden">
              <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5">
                <div className="flex gap-0.5 rounded-lg bg-slate-100 p-0.5">
                  {[
                { key: 'all', label: `All ${rows.length}` },
                { key: 'new', label: `New ${summary?.newRows || 0}` },
                { key: 'updates', label: `Updates ${summary?.updateRows || 0}` },
                { key: 'invalid', label: `Invalid ${summary?.invalid || 0}` },
                { key: 'selected', label: `Selected ${summary?.selected || 0}` }].
                map((item) =>
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setFilter(item.key);
                    setPage(1);
                  }}
                  className={cx(
                    'rounded-md px-2 py-1 text-[11px] font-semibold transition-colors',
                    filter === item.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                  )}
                >
                      {t(item.label)}
                    </button>
                )}
                </div>
                <div className="ml-auto flex flex-wrap items-center gap-2">
                  <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-600">
                    <input
                    type="checkbox"
                    checked={allowUpdates}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setAllowUpdates(checked);
                      if (!checked) {
                        setRows((list) => list.map((r) => r.action === 'update' ? { ...r, selected: false } : r));
                      }
                    }}
                    className="h-3.5 w-3.5 rounded border-slate-300"
                  />{t("Allow updates to existing products")}</label>
                  <Button variant="secondary" size="sm" onClick={toggleVisible}>
                    {t(allVisibleSelected ? 'Unselect visible' : 'Select visible')}
                  </Button>
                  <Button variant="primary" size="sm" icon={FileCheck2} onClick={runImport} loading={importing}>{t("Import")}{' '}{summary?.selected || 0}{' '}{t(summary?.selected === 1 ? 'row' : 'rows')}
                  </Button>
                </div>
              </div>

              <div className="overflow-auto">
                <table className="table-shell">
                  <thead>
                    <tr>
                      <th className="w-8">
                        <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleVisible}
                        aria-label={t("Select all visible rows")}
                        className="h-3.5 w-3.5 rounded border-slate-300"
                      />
                      </th>
                      <th className="w-10">{t("Row")}</th>
                      <th>{t("Product")}</th>
                      <th>{t("Barcode")}</th>
                      <th>{t("Category")}</th>
                      <th className="text-right">{t("Sell ₹")}</th>
                      <th className="text-center">{t("GST")}</th>
                      <th className="text-center">{t("Stock")}</th>
                      <th>{t("Status")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows.map((r) => {
                    const invalid = r.action === 'invalid';
                    const d = r.data;
                    return (
                      <tr
                        key={r.key}
                        className={cx(
                          invalid && 'bg-rose-50/60',
                          r.action === 'update' && 'bg-amber-50/40',
                          !invalid && r.selected && 'bg-brand-50/30'
                        )}
                      >
                          <td>
                            <input
                            type="checkbox"
                            checked={Boolean(r.selected)}
                            onChange={() => toggleRow(r.key)}
                            disabled={invalid || r.action === 'update' && !allowUpdates}
                            aria-label={t(`Select row ${r.rowNumber}`)}
                            className="h-3.5 w-3.5 rounded border-slate-300"
                          />
                          </td>
                          <td className="num text-[11px] text-slate-400">{r.rowNumber}</td>
                          <td>
                            <p className="text-[12px] font-medium text-slate-800">{d.name || <span className="text-rose-500">{t("Missing name")}</span>}</p>
                            <p className="font-mono text-[10px] text-slate-400">{d.product_id || 'no SKU'}</p>
                          </td>
                          <td className="font-mono text-[10.5px] text-slate-600">{d.barcode || <span className="text-rose-500">{t("missing")}</span>}</td>
                          <td className="text-[11.5px] text-slate-600">{t(d.category)}</td>
                          <td className="num text-right text-[11.5px]">{(d.selling_price / 100).toFixed(2)}</td>
                          <td className="text-center text-[11px] text-slate-600">{d.gst_percentage}%</td>
                          <td className="num text-center text-[11.5px]">{fmtQty(d.stock)}</td>
                          <td>
                            {invalid ?
                          <div>
                                <Badge tone="red">{t("Invalid")}</Badge>
                                <p className="mt-0.5 text-[10px] leading-tight text-rose-600">{Object.values(r.errors)[0]}</p>
                              </div> :
                          r.action === 'update' ?
                          <div>
                                <Badge tone="gold">{t("Update")}</Badge>
                                <p className="mt-0.5 text-[10px] leading-tight text-amber-700">
                                  {r.matchedProduct?.name}{' '}{t("· stock")}{' '}{fmtQty(r.matchedProduct?.stock ?? 0)}
                                </p>
                              </div> :

                          <div>
                                <Badge tone="green">{t("New")}</Badge>
                                {r.warnings.length ?
                            <p className="mt-0.5 text-[10px] leading-tight text-slate-500">{r.warnings[0]}</p> :
                            null}
                              </div>
                          }
                          </td>
                        </tr>);

                  })}
                  </tbody>
                </table>
              </div>
              <Pagination page={currentPage} totalPages={totalPages} onChange={setPage} total={visibleRows.length} pageSize={PREVIEW_PAGE} label={t("rows")} />
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line bg-slate-50/60 px-3 py-2 text-[10.5px] text-slate-500">
                <span className="inline-flex items-center gap-1"><Rows3 className="h-3 w-3" /> {headers.length}{' '}{t("columns detected")}</span>
                <span className="inline-flex items-center gap-1"><FileCheck2 className="h-3 w-3" /> {summary?.selectedNew || 0}{' '}{t("new rows selected")}</span>
                <span className="inline-flex items-center gap-1"><RefreshCw className="h-3 w-3" /> {summary?.selectedUpdates || 0}{' '}{t("updates selected")}</span>
                <span className="inline-flex items-center gap-1"><AlertTriangle className="h-3 w-3" /> {summary?.invalid || 0}{' '}{t("rows need fixing in Excel")}</span>
              </div>
            </div> :

          <div className="card overflow-hidden">
              <div className="border-b border-line px-4 py-3">
                <h2 className="flex items-center gap-2 text-[14px] font-semibold text-slate-900">
                  <Info className="h-4 w-4 text-brand-700" />{' '}{t("How the import works")}</h2>
              </div>
              <div className="grid gap-3 p-4 sm:grid-cols-2">
                {[
              ['1 · Exact template columns', 'product_id, barcode, product_name, category, brand, unit, purchase_price, selling_price, mrp, gst_percentage, stock_quantity, minimum_stock, expiry_date.'],
              ['2 · Preview before writing', 'Every row is validated. Invalid rows are highlighted and never imported. Nothing is saved until you press Import.'],
              ['3 · Duplicates are never silent', 'A product ID or barcode that already exists is treated as an update. Updates are opt-in — the default skips them.'],
              ['4 · Stock becomes a movement', 'New stock and changed stock quantities write an Excel import movement, so inventory history stays complete.']].
              map(([title, body]) =>
              <div key={title} className="rounded-lg border border-line bg-slate-50/50 p-3">
                    <p className="text-[12px] font-semibold text-slate-800">{t(title)}</p>
                    <p className="mt-0.5 text-[11.5px] leading-relaxed text-slate-500">{t(body)}</p>
                  </div>
              )}
              </div>
              <div className="border-t border-line px-4 py-2.5 text-[11px] text-slate-500">{t("Prices in the workbook are rupees, not paise. Dates accept YYYY-MM-DD, DD-MM-YYYY or Excel date cells.")}</div>
            </div>
          }
        </div>

        <div className="space-y-4">
          <div className="card overflow-hidden">
            <div className="border-b border-line px-4 py-3">
              <h2 className="flex items-center gap-2 text-[14px] font-semibold text-slate-900">
                <Download className="h-4 w-4 text-brand-700" />{' '}{t("Export data")}</h2>
              <p className="text-[11.5px] text-slate-500">{t("Opens as a real .xlsx download.")}</p>
            </div>
            <div className="divide-y divide-line/70">
              {EXPORTS.map((e) =>
              <button
                key={e.key}
                type="button"
                onClick={() => {
                  e.run(stateForExport);
                  toast.success(t('{name} exported').replace('{name}', t(e.label)), t('Excel file downloaded.'));
                  void buildTemplateWorkbook;
                }}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-slate-50"
              >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                    <e.icon className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] font-semibold text-slate-800">{t(e.label)}</p>
                    <p className="truncate text-[10.5px] text-slate-400">{t(e.description)}</p>
                  </div>
                  <Download className="h-3.5 w-3.5 text-slate-300" />
                </button>
              )}
            </div>
          </div>

          <div className="card p-4">
            <h3 className="text-[12.5px] font-semibold text-slate-800">{t("Import tips for large files")}</h3>
            <ul className="mt-2 space-y-1.5 text-[11.5px] leading-relaxed text-slate-500">
              <li className="flex gap-1.5"><ArrowRight className="mt-0.5 h-3 w-3 shrink-0 text-brand-600" />{' '}{t("2,000–10,000 rows import in a few seconds. LocalStorage is the only limit (~5 MB).")}</li>
              <li className="flex gap-1.5"><ArrowRight className="mt-0.5 h-3 w-3 shrink-0 text-brand-600" />{' '}{t("Barcodes stored as numbers in Excel keep every digit — no scientific notation.")}</li>
              <li className="flex gap-1.5"><ArrowRight className="mt-0.5 h-3 w-3 shrink-0 text-brand-600" />{' '}{t("Use ASCII barcodes. Duplicate barcodes inside the file are rejected.")}</li>
              <li className="flex gap-1.5"><ArrowRight className="mt-0.5 h-3 w-3 shrink-0 text-brand-600" />{' '}{t("Export a JSON backup from Settings before a huge import.")}</li>
            </ul>
          </div>

          <div className="card p-4">
            <h3 className="flex items-center gap-2 text-[12.5px] font-semibold text-slate-800">
              <Database className="h-3.5 w-3.5 text-gold-500" />{' '}{t("Current store")}</h3>
            <dl className="mt-2 space-y-1.5 text-[11.5px]">
              {[
              ['Products', products.length],
              ['Sales', sales.length],
              ['Customers', customers.length],
              ['Suppliers', suppliers.length],
              ['Purchases', purchases.length]].
              map(([k, v]) =>
              <div key={k} className="flex items-center justify-between">
                  <dt className="text-slate-500">{t(k)}</dt>
                  <dd className="num font-semibold text-slate-800">{fmtQty(v)}</dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      </div>
    </div>);

}