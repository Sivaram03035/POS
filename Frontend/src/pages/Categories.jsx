import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Boxes, Layers, Pencil, Plus, Tags, Trash2, TrendingUp } from 'lucide-react';
import { useAppStore } from '../store/useAppStore.js';
import { categorySales } from '../services/reportService.js';
import { fmtINR, fmtQty } from '../utils/currency.js';
import PageHeader from '../components/common/PageHeader.jsx';
import Button from '../components/common/Button.jsx';
import Modal from '../components/common/Modal.jsx';
import { Input, Textarea } from '../components/common/Field.jsx';
import ConfirmDialog from '../components/common/ConfirmDialog.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import Badge from '../components/common/Badge.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { cx } from '../utils/cx.js';
import { t } from '../utils/language.js';

export default function Categories() {
  const toast = useToast();
  const categories = useAppStore((s) => s.categories);
  const products = useAppStore((s) => s.products);
  const sales = useAppStore((s) => s.sales);
  const addCategory = useAppStore((s) => s.addCategory);
  const updateCategory = useAppStore((s) => s.updateCategory);
  const deleteCategory = useAppStore((s) => s.deleteCategory);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', description: '' });
  const [errors, setErrors] = useState({});
  const [deleting, setDeleting] = useState(null);

  const salesByCategory = useMemo(() => categorySales(sales, products), [sales, products]);
  const rows = useMemo(() => {
    const map = new Map(salesByCategory.map((r) => [r.category, r]));
    return categories.
    map((c) => {
      const items = products.filter((p) => p.category === c.name);
      const sold = map.get(c.name);
      return {
        ...c,
        productCount: items.length,
        stockUnits: items.reduce((s, p) => s + p.stock, 0),
        stockValue: items.reduce((s, p) => s + p.stock * p.purchase_price, 0),
        revenue: sold?.revenue || 0,
        qtySold: sold?.qty || 0
      };
    }).
    sort((a, b) => b.revenue - a.revenue || a.name.localeCompare(b.name));
  }, [categories, products, salesByCategory]);

  const maxRevenue = rows[0]?.revenue || 1;
  const totalRevenue = rows.reduce((s, r) => s + r.revenue, 0);

  const startAdd = () => {
    setEditing(null);
    setForm({ name: '', description: '' });
    setErrors({});
    setOpen(true);
  };

  const startEdit = (c) => {
    setEditing(c);
    setForm({ name: c.name, description: c.description || '' });
    setErrors({});
    setOpen(true);
  };

  const save = () => {
    if (!form.name.trim()) {
      setErrors({ name: 'Category name is required' });
      return;
    }
    try {
      if (editing) {
        updateCategory(editing.id, { name: form.name.trim(), description: form.description.trim() });
        toast.success('Category updated', `Products moved to “${form.name.trim()}”.`);
      } else {
        addCategory({ name: form.name.trim(), description: form.description.trim() });
        toast.success('Category added', `${form.name.trim()} is ready to use.`);
      }
      setOpen(false);
    } catch (err) {
      setErrors({ name: err.message });
    }
  };

  return (
    <div>
      <PageHeader
        title={t("Categories")}
        description={t("Departments group the catalogue and drive category-wise sales reporting.")}
        actions={
        <Button variant="primary" size="sm" icon={Plus} onClick={startAdd}>{t("Add category")}</Button>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <div className="card flex items-center gap-3 px-4 py-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-pos-primary-light text-pos-primary">
            <Tags className="h-4 w-4" />
          </span>
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-pos-text-secondary">{t("Categories")}</p>
            <p className="num text-[16px] font-semibold text-pos-text-main">{categories.length}</p>
          </div>
        </div>
        <div className="card flex items-center gap-3 px-4 py-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-pos-primary-light text-pos-primary">
            <Layers className="h-4 w-4" />
          </span>
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-pos-text-secondary">{t("Products grouped")}</p>
            <p className="num text-[16px] font-semibold text-pos-text-main">
              {fmtQty(products.length)} <span className="text-[11px] font-normal text-pos-text-muted">{t("in")}{' '}{new Set(products.map((p) => p.category)).size}{' '}{t("categories")}</span>
            </p>
          </div>
        </div>
        <div className="card flex items-center gap-3 px-4 py-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-pos-warning-bg text-pos-warning">
            <TrendingUp className="h-4 w-4" />
          </span>
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-pos-text-secondary">{t("Category revenue")}</p>
            <p className="num text-[16px] font-semibold text-pos-text-main">{fmtINR(totalRevenue)}</p>
          </div>
        </div>
      </div>

      {categories.length === 0 ?
      <div className="card">
          <EmptyState icon={Tags} title={t("No categories yet")} description={t("Create categories such as Grocery, Beverages or Household to organise the catalogue.")} action={<Button variant="primary" size="sm" icon={Plus} onClick={startAdd}>{t("Add category")}</Button>} />
        </div> :

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((c) =>
        <div key={c.id} className="card group flex flex-col p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-ink-900 text-[11px] font-semibold uppercase text-gold-400">
                    {c.name.slice(0, 2)}
                  </span>
                  <div>
                    <p className="text-[13.5px] font-semibold text-pos-text-main">{t(c.name)}</p>
                    <p className="text-[10.5px] text-pos-text-muted">{t(c.description || 'No description')}</p>
                  </div>
                </div>
                <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                  <button type="button" className="btn-icon h-7 w-7" onClick={() => startEdit(c)} title={t("Edit category")}>
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" className="btn-icon h-7 w-7 hover:!border-pos-danger hover:!bg-pos-danger-bg hover:!text-pos-danger" onClick={() => setDeleting(c)} title={t("Delete category")}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-pos-border pt-3 text-center">
                <div>
                  <dt className="text-[9.5px] uppercase tracking-[0.05em] text-pos-text-muted">{t("Products")}</dt>
                  <dd className="num text-[13.5px] font-semibold text-pos-text-main">{c.productCount}</dd>
                </div>
                <div>
                  <dt className="text-[9.5px] uppercase tracking-[0.05em] text-pos-text-muted">{t("Units")}</dt>
                  <dd className="num text-[13.5px] font-semibold text-pos-text-main">{fmtQty(c.stockUnits)}</dd>
                </div>
                <div>
                  <dt className="text-[9.5px] uppercase tracking-[0.05em] text-pos-text-muted">{t("Sold")}</dt>
                  <dd className="num text-[13.5px] font-semibold text-pos-text-main">{fmtQty(c.qtySold)}</dd>
                </div>
              </dl>
              <div className="mt-3">
                <div className="flex items-center justify-between text-[10.5px] text-pos-text-secondary">
                  <span>{t("Sales share")}</span>
                  <span className="font-semibold text-pos-text-main">{fmtINR(c.revenue)}</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-pos-surface-elevated">
                  <div className={cx('h-full rounded-full', c.revenue ? 'bg-pos-primary' : 'bg-pos-border')} style={{ width: `${Math.max(2, c.revenue / maxRevenue * 100)}%` }} />
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <Badge tone={c.productCount ? 'green' : 'neutral'}>{t(c.productCount ? `${c.productCount} SKUs` : 'Empty')}</Badge>
                <Link to={`/products?category=${encodeURIComponent(c.name)}`} className="text-[11px] font-semibold text-pos-primary hover:underline">{t("View products")}</Link>
              </div>
            </div>
        )}
        </div>
      }

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit category' : 'Add category'}
        size="sm"
        footer={
        <>
            <Button variant="ghost" onClick={() => setOpen(false)}>{t("Cancel")}</Button>
            <Button variant="primary" onClick={save}>
              {t(editing ? 'Save changes' : 'Add category')}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Input label={t("Category name")} required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} error={errors.name} autoFocus placeholder={t("e.g. Frozen Foods")} />
          <Textarea label={t("Description")} rows={2} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder={t("Optional note shown on the category card")} />
          {editing ? <p className="text-[11.5px] text-pos-text-secondary">{t('Renaming moves every product currently in “{name}” to the new name.').replace('{name}', editing.name)}</p> : null}
          <div className="flex items-start gap-2 rounded-lg bg-pos-surface-elevated px-3 py-2 text-[11px] text-pos-text-secondary">
            <Boxes className="mt-0.5 h-3.5 w-3.5 shrink-0" />{t("A category can only be deleted when no products use it.")}</div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={`Delete “${deleting?.name}”?`}
        description={
        deleting && products.some((p) => p.category === deleting.name) ?
        `This category still has ${products.filter((p) => p.category === deleting.name).length} product(s). Reassign or delete them first.` :
        'The category will be removed. This cannot be undone.'
        }
        confirmLabel={t("Delete category")}
        onConfirm={() => {
          const res = deleteCategory(deleting.id);
          if (!res.ok) {
            toast.error('Cannot delete category', res.error);
            setDeleting(null);
            return;
          }
          toast.success('Category deleted', `${deleting.name} removed.`);
          setDeleting(null);
        }}
      />
    </div>);

}