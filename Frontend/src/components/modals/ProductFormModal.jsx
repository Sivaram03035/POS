import { useEffect, useState } from 'react';
import { Camera, RefreshCw, Sparkles } from 'lucide-react';
import Modal from '../common/Modal.jsx';
import CameraBarcodeModal from './CameraBarcodeModal.jsx';
import Button from '../common/Button.jsx';
import { Input, Select, Textarea } from '../common/Field.jsx';
import { useAppStore } from '../../store/useAppStore.js';
import { validateProductForm, UNITS } from '../../utils/validation.js';
import { rupeesInput, parseMoneyToPaise, toPaise, fmtINR } from '../../utils/currency.js';
import { useToast } from '../../context/ToastContext.jsx';
import { t } from '../../utils/language.js';
import { transliterateToTamil } from '../../utils/transliterate.js';

const blank = {
  name: '',
  name_ta: '',
  product_id: '',
  barcode: '',
  category: 'Uncategorised',
  brand: '',
  unit: 'Piece',
  purchase_price: '',
  selling_price: '',
  mrp: '',
  stock: '0',
  min_stock: '5',
  expiry_date: '',
  discount_type: 'percent',
  discount_value: '0'
};

function randomBarcode() {
  let out = '890';
  for (let i = 0; i < 10; i += 1) out += Math.floor(Math.random() * 10);
  return out;
}

export default function ProductFormModal({ open, onClose, product, initialCategory, onSaved }) {
  const products = useAppStore((s) => s.products);
  const categories = useAppStore((s) => s.categories);
  const settings = useAppStore((s) => s.settings);
  const activeCompanyId = useAppStore((s) => s.activeCompanyId);
  const addProduct = useAppStore((s) => s.addProduct);
  const updateProduct = useAppStore((s) => s.updateProduct);
  const toast = useToast();

  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [cameraOpen, setCameraOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [productIdEdited, setProductIdEdited] = useState(false);
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [addingUnit, setAddingUnit] = useState(false);
  const [newUnitName, setNewUnitName] = useState('');
  const [tamilManual, setTamilManual] = useState(false);

  const suggestProductId = (name) => {
    const base = String(name || '').
    normalize('NFKD').
    replace(/[\u0300-\u036f]/g, '').
    toUpperCase().
    replace(/[^A-Z0-9]+/g, '-').
    replace(/^-|-$/g, '').
    slice(0, 32);
    if (!base) return '';
    const used = new Set(products.map((item) => String(item.product_id || '').toLowerCase()));
    let candidate = base;
    let suffix = 2;
    while (used.has(candidate.toLowerCase())) {
      const ending = `-${suffix}`;
      candidate = `${base.slice(0, 32 - ending.length)}${ending}`;
      suffix += 1;
    }
    return candidate;
  };

  useEffect(() => {
    if (!open) return;
    if (product) {
      setProductIdEdited(true);
      setTamilManual(String(product.name_ta || '').trim().length > 0);
      setForm({
        name: product.name,
        name_ta: product.name_ta || '',
        product_id: product.product_id,
        barcode: product.barcode,
        category: product.category,
        brand: product.brand || '',
        unit: product.unit || 'Piece',
        purchase_price: rupeesInput(product.purchase_price),
        selling_price: rupeesInput(product.selling_price),
        mrp: rupeesInput(product.mrp),
        stock: String(product.stock ?? 0),
        min_stock: String(product.min_stock ?? 0),
        expiry_date: product.expiry_date || '',
        discount_type: product.discount_type === 'amount' ? 'amount' : 'percent',
        discount_value:
        product.discount_type === 'amount' ?
        rupeesInput(product.discount_value) :
        String(product.discount_value ?? 0)
      });
    } else {
      setProductIdEdited(false);
      setForm({ ...blank, category: initialCategory || 'Uncategorised' });
    }
    setErrors({});
  }, [open, product, initialCategory]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const purchase = parseMoneyToPaise(form.purchase_price);
  const selling = parseMoneyToPaise(form.selling_price);
  const margin = selling ? Math.round((selling - purchase) / selling * 1000) / 10 : 0;

  const categoryOptions = [...new Set([...categories.map((c) => c.name), 'Uncategorised', ...products.map((p) => p.category).filter(Boolean)])].sort();
  const unitOptions = [...new Set([...UNITS, ...products.map((p) => p.unit).filter(Boolean), form.unit].filter(Boolean))];

  const addCategoryInline = () => {
    const name = newCategoryName.trim();
    if (!name) return;
    try { useAppStore.getState().addCategory({ name }); } catch (err) { /* duplicate ok */ }
    setForm((f) => ({ ...f, category: name }));
    setNewCategoryName('');
    setAddingCategory(false);
  };

  const addUnitInline = () => {
    const name = newUnitName.trim();
    if (!name) return;
    setForm((f) => ({ ...f, unit: name }));
    setNewUnitName('');
    setAddingUnit(false);
  };

  const submit = (e) => {
    e.preventDefault();
    const found = validateProductForm(form, products, product?.id);
    if (Object.keys(found).length) {
      setErrors(found);
      return;
    }
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      name_ta: form.name_ta.trim(),
      product_id: form.product_id.trim(),
      barcode: form.barcode.trim(),
      category: form.category || 'Uncategorised',
      brand: form.brand.trim() || 'Unbranded',
      unit: form.unit,
      purchase_price: toPaise(form.purchase_price),
      selling_price: toPaise(form.selling_price),
      mrp: toPaise(form.mrp || form.selling_price),
      stock: Number(form.stock) || 0,
      min_stock: Number(form.min_stock) || 0,
      expiry_date: form.expiry_date || '',
      discount_type: form.discount_type === 'amount' ? 'amount' : 'percent',
      discount_value:
      form.discount_type === 'amount' ?
      toPaise(form.discount_value) :
      Math.max(0, Math.min(100, Number(form.discount_value) || 0)),
      company_id: product?.company_id || activeCompanyId,
    };
    try {
      if (product) {
        updateProduct(product.id, payload);
        toast.success('Product updated', `${payload.name} saved.`);
      } else {
        addProduct(payload);
        toast.success('Product added', `${payload.name} is ready for billing.`);
      }
      setSaving(false);
      onSaved?.();
      onClose();
    } catch (err) {
      setSaving(false);
      setErrors({ _: err.message });
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={product ? 'Edit product' : 'Add product'}
      description={product ? product.product_id : 'Products added here are stored in this browser only.'}
      size="lg"
      footer={
      <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>{t("Cancel")}</Button>
          <Button variant="primary" onClick={submit} loading={saving}>
            {t(product ? 'Save changes' : 'Add product')}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        {errors._ ? <p className="rounded-lg bg-pos-danger-bg px-3 py-2 text-[12px] text-pos-danger">{errors._}</p> : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label={t("Product name")}
            required
            value={form.name}
            onChange={(e) => {
              const name = e.target.value;
              setForm((current) => ({
                ...current,
                name,
                ...(!tamilManual ? { name_ta: transliterateToTamil(name) } : {}),
                ...(!product && !productIdEdited ? { product_id: suggestProductId(name) } : {})
              }));
            }}
            error={errors.name}
            placeholder={t("e.g. Tea Cup (Roll of 80)")}
            className="sm:col-span-2"
            wrapperClassName="sm:col-span-2"
            autoFocus
          />
          <Input
            label={t("Product name (Tamil)")}
            value={form.name_ta}
            onChange={(e) => {
              setTamilManual(true);
              setForm((f) => ({ ...f, name_ta: e.target.value }));
            }}
            placeholder={t("தமிழில் பொருளின் பெயர்")}
            className="sm:col-span-2"
            wrapperClassName="sm:col-span-2"
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="sm:col-span-2 self-start"
            onClick={() => {
              const generated = transliterateToTamil(form.name);
              if (generated) {
                setTamilManual(false);
                setForm((f) => ({ ...f, name_ta: generated }));
              }
            }}
          >
            {t('Regenerate Tamil')}
          </Button>
          <Input
            label={t("Product ID / SKU")}
            required
            value={form.product_id}
            onChange={(e) => {
              setProductIdEdited(true);
              setForm((current) => ({ ...current, product_id: e.target.value }));
            }}
            error={errors.product_id}
            placeholder={t("Generated from product name")}
          />
          <div>
            <label className="label" htmlFor="barcode-input">{t("Barcode")}{' '}<span className="font-normal text-pos-text-muted">{t("(optional)")}</span>
            </label>
            <div className="flex gap-1.5">
              <input
                id="barcode-input"
                className={`input num ${errors.barcode ? 'input-error' : ''}`}
                value={form.barcode}
                onChange={set('barcode')}
                placeholder="8901234567890"
              />
              <button
                type="button"
                className="btn-icon shrink-0"
                title={t("Scan barcode with camera")}
                onClick={() => setCameraOpen(true)}
              >
                <Camera className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                className="btn-icon shrink-0"
                title={t("Generate barcode")}
                onClick={() => setForm((f) => ({ ...f, barcode: randomBarcode() }))}
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>
            {errors.barcode ? <p className="field-error">{errors.barcode}</p> : null}
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="label !mb-0" htmlFor="product-category">{t("Category")}</label>
              <button type="button" className="text-[11px] font-medium text-pos-primary hover:underline" onClick={() => setAddingCategory((v) => !v)}>
                {addingCategory ? t('Cancel') : '+ ' + t('New category')}
              </button>
            </div>
            {addingCategory ? (
              <div className="flex gap-1.5">
                <input id="product-category-new" className="input" value={newCategoryName} onChange={(e) => setNewCategoryName(e.target.value)} placeholder={t('e.g. Beverages')} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCategoryInline(); } }} />
                <Button type="button" variant="secondary" size="sm" onClick={addCategoryInline}>{t('Add')}</Button>
              </div>
            ) : (
              <select id="product-category" className="select" value={form.category} onChange={set('category')}>
                {categoryOptions.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            )}
          </div>
          <Input label={t("Brand")} value={form.brand} onChange={set('brand')} placeholder={t("Aaliya")} />
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="label !mb-0" htmlFor="product-unit">{t("Unit")}</label>
              <button type="button" className="text-[11px] font-medium text-pos-primary hover:underline" onClick={() => setAddingUnit((v) => !v)}>
                {addingUnit ? t('Cancel') : '+ ' + t('New unit')}
              </button>
            </div>
            {addingUnit ? (
              <div className="flex gap-1.5">
                <input id="product-unit-new" className="input" value={newUnitName} onChange={(e) => setNewUnitName(e.target.value)} placeholder={t('e.g. Pack, Jar, Strip')} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addUnitInline(); } }} />
                <Button type="button" variant="secondary" size="sm" onClick={addUnitInline}>{t('Add')}</Button>
              </div>
            ) : (
              <select id="product-unit" className="select" value={form.unit} onChange={set('unit')}>
                {unitOptions.map((u) => <option key={u} value={u}>{t(u)}</option>)}
              </select>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-pos-border bg-pos-surface-elevated/60 p-3">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.07em] text-pos-text-secondary">{t("Pricing (₹)")}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input label={t("Purchase price")} required type="number" min="0" step="0.01" value={form.purchase_price} onChange={set('purchase_price')} error={errors.purchase_price} />
            <Input label={t("Selling price")} required type="number" min="0" step="0.01" value={form.selling_price} onChange={set('selling_price')} error={errors.selling_price} />
            <Input label={t("MRP")} type="number" min="0" step="0.01" value={form.mrp} onChange={set('mrp')} error={errors.mrp} hint={t("Optional — defaults to the selling price")} />
          </div>
          <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-pos-text-secondary">
            <Sparkles className="h-3 w-3 text-pos-warning" />{t("Margin")}{' '}{margin}% · {fmtINR(Math.max(0, selling - purchase))}{' '}{t("profit per unit")}</p>
          <div className="mt-3 grid gap-3 border-t border-pos-border/70 pt-3 sm:grid-cols-[160px_minmax(0,1fr)]">
            <Select
              label={t("Default item discount")}
              value={form.discount_type}
              onChange={set('discount_type')}
              hint={t("Carried into billing")}
            >
              <option value="percent">{t("Percent (%)")}</option>
              <option value="amount">{t("Amount (₹)")}</option>
            </Select>
            <Input
              label={form.discount_type === 'amount' ? 'Discount per bill line (₹)' : 'Discount per bill line (%)'}
              type="number"
              min="0"
              max={form.discount_type === 'percent' ? 100 : undefined}
              step={form.discount_type === 'percent' ? '0.01' : '0.01'}
              value={form.discount_value}
              onChange={set('discount_value')}
              hint={t("Applied when this product is added to a bill; the line total can still be edited.")}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Input label={t("Stock quantity")} type="number" min="0" step="0.01" value={form.stock} onChange={set('stock')} error={errors.stock} />
          <Input label={t("Minimum stock")} type="number" min="0" value={form.min_stock} onChange={set('min_stock')} error={errors.min_stock} hint={t("Low-stock alert level")} />
          <Input label={t("Expiry date")} type="date" value={form.expiry_date} onChange={set('expiry_date')} error={errors.expiry_date} />
        </div>
      </form>
      <CameraBarcodeModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onDetected={(code) => {
          setForm((f) => ({ ...f, barcode: code }));
          setErrors((e) => ({ ...e, barcode: undefined }));
        }}
      />
    </Modal>);

}