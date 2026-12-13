import { useEffect, useState } from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import Modal from '../common/Modal.jsx';
import Button from '../common/Button.jsx';
import { Input, Select, Textarea } from '../common/Field.jsx';
import { useAppStore } from '../../store/useAppStore.js';
import { validateProductForm, UNITS } from '../../utils/validation.js';
import { rupeesInput, parseMoneyToPaise, toPaise, fmtINR } from '../../utils/currency.js';
import { useToast } from '../../context/ToastContext.jsx';
import { t } from '../../utils/language.js';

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
  gst_percentage: '18',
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
  const addProduct = useAppStore((s) => s.addProduct);
  const updateProduct = useAppStore((s) => s.updateProduct);
  const toast = useToast();

  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [productIdEdited, setProductIdEdited] = useState(false);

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
        gst_percentage: String(product.gst_percentage ?? 0),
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
      setForm({ ...blank, category: initialCategory || 'Uncategorised', gst_percentage: String(settings.defaultGst ?? 18) });
    }
    setErrors({});
  }, [open, product, initialCategory, settings.defaultGst]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const purchase = parseMoneyToPaise(form.purchase_price);
  const selling = parseMoneyToPaise(form.selling_price);
  const margin = selling ? Math.round((selling - purchase) / selling * 1000) / 10 : 0;

  const categoryOptions = [...new Set([...categories.map((c) => c.name), 'Uncategorised', ...products.map((p) => p.category)])].sort();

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
      gst_percentage: Number(form.gst_percentage) || 0,
      stock: Number(form.stock) || 0,
      min_stock: Number(form.min_stock) || 0,
      expiry_date: form.expiry_date || '',
      discount_type: form.discount_type === 'amount' ? 'amount' : 'percent',
      discount_value:
      form.discount_type === 'amount' ?
      toPaise(form.discount_value) :
      Math.max(0, Math.min(100, Number(form.discount_value) || 0))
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
        {errors._ ? <p className="rounded-lg bg-rose-50 px-3 py-2 text-[12px] text-rose-700">{errors._}</p> : null}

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
            onChange={set('name_ta')}
            placeholder={t("தமிழில் பொருளின் பெயர்")}
            className="sm:col-span-2"
            wrapperClassName="sm:col-span-2"
          />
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
            <label className="label" htmlFor="barcode-input">{t("Barcode")}{' '}<span className="font-normal text-slate-400">{t("(optional)")}</span>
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
                title={t("Generate barcode")}
                onClick={() => setForm((f) => ({ ...f, barcode: randomBarcode() }))}
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>
            {errors.barcode ? <p className="field-error">{errors.barcode}</p> : null}
          </div>
          <Select label={t("Category")} value={form.category} onChange={set('category')}>
            {categoryOptions.map((c) =>
            <option key={c} value={c}>
                {c}
              </option>
            )}
          </Select>
          <Input label={t("Brand")} value={form.brand} onChange={set('brand')} placeholder={t("Aaliya")} />
          <Select label={t("Unit")} value={form.unit} onChange={set('unit')}>
            {UNITS.map((u) =>
            <option key={u} value={u}>
                {t(u)}
              </option>
            )}
          </Select>
          <Input label={t("GST %")} type="number" min="0" max="100" step="0.01" value={form.gst_percentage} onChange={set('gst_percentage')} error={errors.gst_percentage} />
        </div>

        <div className="rounded-lg border border-line bg-slate-50/60 p-3">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.07em] text-slate-500">{t("Pricing (₹)")}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input label={t("Purchase price")} required type="number" min="0" step="0.01" value={form.purchase_price} onChange={set('purchase_price')} error={errors.purchase_price} />
            <Input label={t("Selling price")} required type="number" min="0" step="0.01" value={form.selling_price} onChange={set('selling_price')} error={errors.selling_price} />
            <Input label={t("MRP")} type="number" min="0" step="0.01" value={form.mrp} onChange={set('mrp')} error={errors.mrp} />
          </div>
          <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500">
            <Sparkles className="h-3 w-3 text-gold-500" />{t("Margin")}{' '}{margin}% · {fmtINR(Math.max(0, selling - purchase))}{' '}{t("profit per unit")}</p>
          <div className="mt-3 grid gap-3 border-t border-line/70 pt-3 sm:grid-cols-[160px_minmax(0,1fr)]">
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
    </Modal>);

}