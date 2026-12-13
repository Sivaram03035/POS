import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  Download,
  Eye,
  IndianRupee,
  Mail,
  MapPin,
  PackagePlus,
  Pencil,
  Phone,
  Plus,
  SearchX,
  ShoppingBag,
  Trash2,
  Truck } from
'lucide-react';
import { useAppStore } from '../store/useAppStore.js';
import { exportPurchases } from '../services/excelService.js';
import { fmtINR, fmtQty } from '../utils/currency.js';
import { formatDate, formatDateTime } from '../utils/date.js';
import { validateSupplierForm } from '../utils/validation.js';
import PageHeader from '../components/common/PageHeader.jsx';
import Button from '../components/common/Button.jsx';
import Badge from '../components/common/Badge.jsx';
import SearchInput, { usePagination } from '../components/common/SearchInput.jsx';
import DataTable from '../components/tables/DataTable.jsx';
import Pagination from '../components/common/Pagination.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import Modal from '../components/common/Modal.jsx';
import ConfirmDialog from '../components/common/ConfirmDialog.jsx';
import StatCard from '../components/common/StatCard.jsx';
import { Input, Textarea } from '../components/common/Field.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { t } from '../utils/language.js';

const blank = { name: '', contact_person: '', phone: '', email: '', gstin: '', address: '' };

export default function Suppliers() {
  const navigate = useNavigate();
  const toast = useToast();
  const suppliers = useAppStore((s) => s.suppliers);
  const purchases = useAppStore((s) => s.purchases);
  const addSupplier = useAppStore((s) => s.addSupplier);
  const updateSupplier = useAppStore((s) => s.updateSupplier);
  const deleteSupplier = useAppStore((s) => s.deleteSupplier);

  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [detail, setDetail] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const stats = useMemo(() => {
    const map = new Map();
    purchases.forEach((p) => {
      const row = map.get(p.supplier_id) || { orders: 0, spend: 0, last: null, units: 0 };
      row.orders += 1;
      row.spend += p.total;
      row.units += p.items.reduce((n, i) => n + i.qty, 0);
      if (!row.last || new Date(p.date) > new Date(row.last)) row.last = p.date;
      map.set(p.supplier_id, row);
    });
    return map;
  }, [purchases]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return suppliers.
    filter((s) => !q || `${s.name} ${s.contact_person} ${s.phone} ${s.code} ${s.gstin}`.toLowerCase().includes(q)).
    map((s) => {
      const st = stats.get(s.id);
      return { ...s, orders: st?.orders || 0, spend: st?.spend || 0, units: st?.units || 0, last: st?.last || null };
    }).
    sort((a, b) => b.spend - a.spend || a.name.localeCompare(b.name));
  }, [suppliers, stats, query]);

  const page = usePagination(rows, 10);
  const totalSpend = purchases.reduce((n, p) => n + p.total, 0);

  const openAdd = () => {
    setEditing(null);
    setForm(blank);
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (s) => {
    setEditing(s);
    setForm({
      name: s.name,
      contact_person: s.contact_person || '',
      phone: s.phone,
      email: s.email || '',
      gstin: s.gstin || '',
      address: s.address || ''
    });
    setErrors({});
    setModalOpen(true);
  };

  const save = () => {
    const found = validateSupplierForm(form);
    if (Object.keys(found).length) {
      setErrors(found);
      return;
    }
    if (editing) {
      updateSupplier(editing.id, form);
      toast.success('Supplier updated', `${form.name} saved.`);
    } else {
      addSupplier(form);
      toast.success('Supplier added', `${form.name} can now receive purchase orders.`);
    }
    setModalOpen(false);
  };

  const detailPurchases = detail ?
  purchases.filter((p) => p.supplier_id === detail.id).sort((a, b) => new Date(b.date) - new Date(a.date)) :
  [];

  const columns = [
  {
    key: 'name',
    header: 'Supplier',
    cell: (s) =>
    <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
            <Building2 className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[12.5px] font-semibold text-slate-900">{s.name}</p>
            <p className="font-mono text-[10px] text-slate-400">{s.code}</p>
          </div>
        </div>

  },
  {
    key: 'contact',
    header: 'Contact',
    cell: (s) =>
    <div>
          <p className="text-[12px] text-slate-700">{s.contact_person || '—'}</p>
          <p className="text-[10.5px] text-slate-400">{s.phone}</p>
        </div>

  },
  { key: 'orders', header: 'Orders', align: 'center', cell: (s) => <span className="num text-[12px]">{s.orders}</span> },
  { key: 'spend', header: 'Purchased', align: 'right', cell: (s) => <span className="num text-[12.5px] font-semibold text-slate-900">{fmtINR(s.spend)}</span> },
  { key: 'last', header: 'Last order', cell: (s) => <span className="text-[11.5px] text-slate-500">{s.last ? formatDate(s.last) : 'Never'}</span> },
  {
    key: 'actions',
    header: '',
    align: 'right',
    cell: (s) =>
    <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="btn-icon h-7 w-7" title={t("View supplier")} onClick={() => setDetail(s)}>
            <Eye className="h-3.5 w-3.5" />
          </button>
          <button type="button" className="btn-icon h-7 w-7" title={t("Edit supplier")} onClick={() => openEdit(s)}>
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button type="button" className="btn-icon h-7 w-7 hover:!border-rose-200 hover:!bg-rose-50 hover:!text-rose-600" title={t("Delete supplier")} onClick={() => setDeleting(s)}>
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

  }];


  return (
    <div>
      <PageHeader
        title={t("Suppliers")}
        description={t("Vendors you buy stock from, with purchase history and GST details.")}
        actions={
        <>
            <Button
            variant="secondary"
            size="sm"
            icon={Download}
            onClick={() => {
              exportPurchases(purchases, suppliers);
              toast.success('Purchases exported', 'Excel file downloaded.');
            }}
          >{t("Export purchases")}</Button>
            <Button variant="primary" size="sm" icon={Plus} onClick={openAdd}>{t("Add supplier")}</Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label={t("Suppliers")} value={fmtQty(suppliers.length)} icon={Truck} hint={t("Active vendor accounts")} />
        <StatCard label={t("Purchase orders")} value={fmtQty(purchases.length)} icon={ShoppingBag} accent="blue" hint={t("Recorded in this store")} />
        <StatCard label={t("Total purchased")} value={fmtINR(totalSpend)} icon={IndianRupee} accent="brand" hint={t("Including GST")} />
        <StatCard label={t("Units received")} value={fmtQty(purchases.reduce((n, p) => n + p.items.reduce((x, i) => x + i.qty, 0), 0))} icon={PackagePlus} accent="gold" hint={t("Across all orders")} />
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5">
          <SearchInput value={query} onChange={setQuery} placeholder={t("Search supplier, contact, phone or code…")} className="min-w-[240px] flex-1" />
          <span className="text-[11px] text-slate-400">{rows.length}{' '}{t("of")}{' '}{suppliers.length}{' '}{t("shown")}</span>
        </div>
        <DataTable
          columns={columns}
          rows={page.pageRows}
          onRowClick={(s) => setDetail(s)}
          empty={
          <EmptyState
            icon={SearchX}
            title={suppliers.length ? 'No supplier matches that search' : 'No suppliers yet'}
            description={suppliers.length ? 'Try a different name or code.' : 'Add a vendor to record purchases and replenish stock.'}
            action={<Button variant="primary" size="sm" icon={Plus} onClick={openAdd}>{t("Add supplier")}</Button>}
          />
          }
        />
        <Pagination page={page.page} totalPages={page.totalPages} onChange={page.setPage} total={page.total} pageSize={10} label={t("suppliers")} />
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit supplier' : 'Add supplier'}
        description={editing ? editing.code : 'Stored in this browser only.'}
        size="md"
        footer={
        <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>{t("Cancel")}</Button>
            <Button variant="primary" onClick={save}>
              {t(editing ? 'Save changes' : 'Add supplier')}
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label={t("Supplier name")} required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} error={errors.name} autoFocus wrapperClassName="sm:col-span-2" />
          <Input label={t("Contact person")} value={form.contact_person} onChange={(e) => setForm((f) => ({ ...f, contact_person: e.target.value }))} />
          <Input label={t("Phone")} required value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} error={errors.phone} />
          <Input label={t("Email")} type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} error={errors.email} />
          <Input label={t("GSTIN")} value={form.gstin} onChange={(e) => setForm((f) => ({ ...f, gstin: e.target.value }))} error={errors.gstin} />
          <Textarea label={t("Address")} rows={2} value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} wrapperClassName="sm:col-span-2" />
        </div>
      </Modal>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.name}
        description={detail ? `${detail.code} · ${detail.contact_person || 'No contact person'}` : ''}
        size="lg"
        footer={
        <>
            <Button variant="ghost" onClick={() => setDetail(null)}>{t("Close")}</Button>
            <Button
            variant="secondary"
            icon={Pencil}
            onClick={() => {
              openEdit(detail);
              setDetail(null);
            }}
          >{t("Edit")}</Button>
            <Button variant="primary" icon={ShoppingBag} onClick={() => navigate('/purchases')}>{t("Record purchase")}</Button>
          </>
        }
      >
        {detail ?
        <div className="space-y-4">
            <div className="grid gap-2 text-[12px] sm:grid-cols-2">
              <p className="flex items-center gap-2 text-slate-600">
                <Phone className="h-3.5 w-3.5 text-slate-400" /> {detail.phone || '—'}
              </p>
              <p className="flex items-center gap-2 text-slate-600">
                <Mail className="h-3.5 w-3.5 text-slate-400" /> {detail.email || '—'}
              </p>
              <p className="flex items-start gap-2 text-slate-600 sm:col-span-2">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" /> {detail.address || 'No address on file'}
              </p>
              {detail.gstin ? <p className="font-mono text-[11.5px] text-slate-600 sm:col-span-2">{t("GSTIN:")}{' '}{detail.gstin}</p> : null}
            </div>

            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.07em] text-slate-500">{t("Purchase history")}</p>
              {detailPurchases.length ?
            <div className="overflow-hidden rounded-lg border border-line">
                  <table className="table-shell">
                    <thead>
                      <tr>
                        <th>{t("Purchase no.")}</th>
                        <th>{t("Date")}</th>
                        <th className="text-center">{t("Items")}</th>
                        <th className="text-right">{t("Total")}</th>
                        <th>{t("Status")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailPurchases.slice(0, 10).map((p) =>
                  <tr key={p.id}>
                          <td className="font-mono text-[11.5px] font-semibold">{p.purchase_no}</td>
                          <td className="whitespace-nowrap text-[11px] text-slate-500">{formatDateTime(p.date)}</td>
                          <td className="text-center text-[11px]">{p.items.length}</td>
                          <td className="num text-right text-[12px] font-semibold">{fmtINR(p.total)}</td>
                          <td>
                            <Badge tone={p.payment_status === 'paid' ? 'green' : 'gold'}>{t(p.payment_status === 'paid' ? 'Paid' : 'Pending')}</Badge>
                          </td>
                        </tr>
                  )}
                    </tbody>
                  </table>
                </div> :

            <p className="rounded-lg border border-dashed border-line px-3 py-5 text-center text-[11.5px] text-slate-400">{t("No purchases recorded from this supplier yet.")}</p>
            }
            </div>
          </div> :
        null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={`Delete “${deleting?.name}”?`}
        description={
        deleting && purchases.some((p) => p.supplier_id === deleting.id) ?
        'This supplier has purchase records and cannot be deleted.' :
        'The supplier account will be removed. This cannot be undone.'
        }
        confirmLabel={t("Delete supplier")}
        onConfirm={() => {
          const res = deleteSupplier(deleting.id);
          if (!res.ok) {
            toast.error('Cannot delete supplier', res.error);
            setDeleting(null);
            return;
          }
          toast.success('Supplier deleted', `${deleting.name} removed.`);
          setDeleting(null);
        }}
      />
    </div>);

}