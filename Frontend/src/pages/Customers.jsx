import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Download,
  Eye,
  IndianRupee,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  ReceiptText,
  SearchX,
  Trash2,
  UserRound,
  Users } from
'lucide-react';
import { useAppStore } from '../store/useAppStore.js';
import { exportCustomers } from '../services/excelService.js';
import { fmtINR, fmtQty } from '../utils/currency.js';
import { formatDate, formatDateTime } from '../utils/date.js';
import { paymentLabel, saleStatusMeta } from '../utils/invoice.js';
import { validateCustomerForm } from '../utils/validation.js';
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
import { Input, Select, Textarea } from '../components/common/Field.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { cx } from '../utils/cx.js';
import { t } from '../utils/language.js';
import { transliterateToTamil } from '../utils/transliterate.js';

const blank = { name: '', name_ta: '', phone: '', area: '', email: '', address: '', preferred_language: 'en' };

export default function Customers() {
  const navigate = useNavigate();
  const toast = useToast();
  const customers = useAppStore((s) => s.customers);
  const sales = useAppStore((s) => s.sales);
  const addCustomer = useAppStore((s) => s.addCustomer);
  const updateCustomer = useAppStore((s) => s.updateCustomer);
  const deleteCustomer = useAppStore((s) => s.deleteCustomer);
  const language = useAppStore((s) => s.settings.language || 'en');

  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [detail, setDetail] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [tamilManual, setTamilManual] = useState(false);

  const stats = useMemo(() => {
    const map = new Map();
    sales.forEach((s) => {
      if (!s.customer_id) return;
      const row = map.get(s.customer_id) || { bills: 0, spend: 0, last: null, units: 0 };
      row.bills += 1;
      row.spend += s.total;
      row.units += s.items.reduce((n, i) => n + i.qty, 0);
      if (!row.last || new Date(s.date) > new Date(row.last)) row.last = s.date;
      map.set(s.customer_id, row);
    });
    return map;
  }, [sales]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.
    filter((c) => !q || `${c.name} ${c.phone} ${c.code} ${c.email}`.toLowerCase().includes(q)).
    map((c) => {
      const st = stats.get(c.id);
      return { ...c, bills: st?.bills || 0, spend: st?.spend || 0, units: st?.units || 0, last: st?.last || null };
    }).
    sort((a, b) => b.spend - a.spend || a.name.localeCompare(b.name));
  }, [customers, stats, query]);

  const page = usePagination(rows, 12);
  const totalSpend = customers.reduce((n, c) => n + (stats.get(c.id)?.spend || 0), 0);
  const activeCount = customers.filter((c) => stats.get(c.id)?.bills).length;

  const openAdd = () => {
    setEditing(null);
    setTamilManual(false);
    setForm(blank);
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (c) => {
    setEditing(c);
    setTamilManual(String(c.name_ta || '').trim().length > 0);
    setForm({
      name: c.name,
      name_ta: c.name_ta || '',
      phone: c.phone,
      area: c.area || '',
      email: c.email || '',
      address: c.address || '',
      preferred_language: c.preferred_language || 'en'
    });
    setErrors({});
    setModalOpen(true);
  };

  const save = () => {
    const found = validateCustomerForm(form);
    if (Object.keys(found).length) {
      setErrors(found);
      return;
    }
    if (editing) {
      updateCustomer(editing.id, form);
      toast.success('Customer updated', `${form.name} saved.`);
    } else {
      addCustomer(form);
      toast.success('Customer added', `${form.name} can now be billed and tracked.`);
    }
    setModalOpen(false);
  };

  const detailSales = detail ?
  sales.filter((s) => s.customer_id === detail.id).sort((a, b) => new Date(b.date) - new Date(a.date)) :
  [];
  const detailStats = detail ? stats.get(detail.id) : null;

  const columns = [
  {
    key: 'name',
    header: 'Customer',
    cell: (c) =>
    <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pos-primary-light text-[11px] font-semibold text-pos-primary">
            {c.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[12.5px] font-semibold text-pos-text-main">{c.name}</p>
            <p className="font-mono text-[10px] text-pos-text-muted">{c.code}</p>
          </div>
        </div>

  },
  {
    key: 'contact',
    header: 'Contact',
    cell: (c) =>
    <div>
          <p className="text-[12px] text-pos-text-secondary">{c.phone}</p>
          <p className="truncate text-[10.5px] text-pos-text-muted">{c.email || t('No email')}</p>
        </div>

  },
  { key: 'bills', header: 'Bills', align: 'center', cell: (c) => <span className="num text-[12px]">{c.bills}</span> },
  {
    key: 'spend',
    header: 'Lifetime spend',
    align: 'right',
    cell: (c) => <span className={cx('num text-[12.5px] font-semibold', c.spend ? 'text-pos-text-main' : 'text-pos-text-muted')}>{fmtINR(c.spend)}</span>
  },
  { key: 'last', header: 'Last visit', cell: (c) => <span className="text-[11.5px] text-pos-text-secondary">{c.last ? formatDate(c.last) : 'Never'}</span> },
  {
    key: 'actions',
    header: '',
    align: 'right',
    cell: (c) =>
    <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="btn-icon h-7 w-7" title={t("View customer")} onClick={() => setDetail(c)}>
            <Eye className="h-3.5 w-3.5" />
          </button>
          <button type="button" className="btn-icon h-7 w-7" title={t("Edit customer")} onClick={() => openEdit(c)}>
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button type="button" className="btn-icon h-7 w-7 hover:!border-pos-danger hover:!bg-pos-danger-bg hover:!text-pos-danger" title={t("Delete customer")} onClick={() => setDeleting(c)}>
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

  }];


  return (
    <div>
      <PageHeader
        title={t("Customers")}
        description={t("Customer accounts used for billing and lifetime spend tracking.")}
        actions={
        <>
            <Button
            variant="secondary"
            size="sm"
            icon={Download}
            onClick={() => {
              exportCustomers(customers, sales);
              toast.success('Customers exported', `${customers.length} accounts downloaded.`);
            }}
          >{t("Export")}</Button>
            <Button variant="primary" size="sm" icon={Plus} onClick={openAdd}>{t("Add customer")}</Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label={t("Customers")} value={fmtQty(customers.length)} icon={Users} hint={`${activeCount} have purchased`} />
        <StatCard label={t("Lifetime revenue")} value={fmtINR(totalSpend)} icon={IndianRupee} accent="brand" hint={t("From identified customers")} />
        <StatCard label={t("Average spend")} value={fmtINR(activeCount ? Math.round(totalSpend / activeCount) : 0)} icon={UserRound} accent="blue" hint={t("Per purchasing customer")} />
        <StatCard label={t("Bills with account")} value={fmtQty(sales.filter((s) => s.customer_id).length)} icon={ReceiptText} accent="gold" hint={t("All new bills require a customer")} />
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-pos-border px-3 py-2.5">
          <SearchInput value={query} onChange={setQuery} placeholder={t("Search name, phone, code…")} className="min-w-[240px] flex-1" />
          <span className="text-[11px] text-pos-text-muted">{rows.length}{' '}{t("of")}{' '}{customers.length}{' '}{t("shown")}</span>
        </div>
        <DataTable
          columns={columns}
          rows={page.pageRows}
          onRowClick={(c) => setDetail(c)}
          empty={
          <EmptyState
            icon={SearchX}
            title={customers.length ? 'No customer matches that search' : 'No customers yet'}
            description={customers.length ? 'Try a phone number or code.' : 'Add a customer to attach bills to a name.'}
            action={<Button variant="primary" size="sm" icon={Plus} onClick={openAdd}>{t("Add customer")}</Button>}
          />
          }
        />
        <Pagination page={page.page} totalPages={page.totalPages} onChange={page.setPage} total={page.total} pageSize={12} label={t("customers")} />
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit customer' : 'Add customer'}
        description={editing ? editing.code : 'Stored in this browser only.'}
        size="md"
        footer={
        <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>{t("Cancel")}</Button>
            <Button variant="primary" onClick={save}>
              {t(editing ? 'Save changes' : 'Add customer')}
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label={t("Name")}
            required
            value={form.name}
            onChange={(e) => {
              const name = e.target.value
              setForm((f) => ({
                ...f,
                name,
                ...(!tamilManual ? { name_ta: transliterateToTamil(name) } : {}),
              }))
            }}
            error={errors.name}
            autoFocus
            wrapperClassName="sm:col-span-2"
          />
          <Input
            label={t("Tamil name")}
            value={form.name_ta}
            onChange={(e) => {
              setTamilManual(true)
              setForm((f) => ({ ...f, name_ta: e.target.value }))
            }}
            error={errors.name_ta}
            placeholder={t("Customer name in Tamil")}
          />
          <Input label={t("Phone")} required value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} error={errors.phone} placeholder="98400 12345" />
          <Input label={t("Area")} required value={form.area} onChange={(e) => setForm((f) => ({ ...f, area: e.target.value }))} error={errors.area} placeholder={t("Neighbourhood / area")} />
          <Select
            label={t("Preferred bill language")}
            value={form.preferred_language}
            onChange={(e) => setForm((f) => ({ ...f, preferred_language: e.target.value }))}
          >
            <option value="en">{t("English")}</option>
            <option value="ta">{t("தமிழ்")}</option>
          </Select>
          <Input label={t("Email")} type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} error={errors.email} placeholder={t("optional")} />

          <Textarea label={t("Address")} rows={2} value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} wrapperClassName="sm:col-span-2" />
        </div>
      </Modal>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={language === 'ta' && detail?.name_ta ? detail.name_ta : detail?.name}
        description={detail ? `${detail.code} · joined ${formatDate(detail.created_at)}` : ''}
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
            <Button variant="primary" icon={ReceiptText} onClick={() => navigate('/billing')}>{t("New bill")}</Button>
          </>
        }
      >
        {detail ?
        <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
            ['Bills', fmtQty(detailStats?.bills || 0)],
            ['Lifetime spend', fmtINR(detailStats?.spend || 0)],
            ['Units bought', fmtQty(detailStats?.units || 0)],
            ['Last visit', detailStats?.last ? formatDate(detailStats.last) : '—']].
            map(([k, v]) =>
            <div key={k} className="rounded-lg border border-pos-border bg-pos-surface-elevated/60 px-3 py-2">
                  <p className="text-[9.5px] uppercase tracking-[0.05em] text-pos-text-muted">{k}</p>
                  <p className="num mt-0.5 text-[13.5px] font-semibold text-pos-text-main">{v}</p>
                </div>
            )}
            </div>

            <div className="grid gap-2 text-[12px] sm:grid-cols-2">
              <p className="flex items-center gap-2 text-pos-text-secondary">
                <Phone className="h-3.5 w-3.5 text-pos-text-muted" /> {detail.phone || '—'}
              </p>
              <p className="flex items-center gap-2 text-pos-text-secondary">
                <MapPin className="h-3.5 w-3.5 text-pos-text-muted" /> {detail.area || 'Area not set'}
              </p>
              <p className="flex items-center gap-2 text-pos-text-secondary">
                <Mail className="h-3.5 w-3.5 text-pos-text-muted" /> {detail.email || '—'}
              </p>
              <p className="flex items-start gap-2 text-pos-text-secondary sm:col-span-2 whitespace-pre-line">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-pos-text-muted" /> {detail.address || 'No address on file'}
              </p>

            </div>

            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.07em] text-pos-text-secondary">{t("Purchase history")}</p>
              {detailSales.length ?
            <div className="overflow-hidden rounded-lg border border-pos-border">
                  <table className="table-shell">
                    <thead>
                      <tr>
                        <th>{t("Invoice")}</th>
                        <th>{t("Date")}</th>
                        <th>{t("Payment")}</th>
                        <th className="text-right">{t("Total")}</th>
                        <th>{t("Status")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailSales.slice(0, 10).map((s) =>
                  <tr key={s.id}>
                          <td className="font-mono text-[11.5px] font-semibold">{s.invoice_no}</td>
                          <td className="whitespace-nowrap text-[11px] text-pos-text-secondary">{formatDateTime(s.date)}</td>
                          <td className="text-[11px]">{t(paymentLabel(s.payment?.method))}</td>
                          <td className="num text-right text-[12px] font-semibold">{fmtINR(s.total)}</td>
                          <td>
                            <Badge tone={saleStatusMeta(s.status).tone}>{t(saleStatusMeta(s.status).label)}</Badge>
                          </td>
                        </tr>
                  )}
                    </tbody>
                  </table>
                </div> :

            <p className="rounded-lg border border-dashed border-pos-border px-3 py-5 text-center text-[11.5px] text-pos-text-muted">{t("No bills recorded for this customer yet.")}</p>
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
        deleting && sales.some((s) => s.customer_id === deleting.id) ?
        'This customer has bills attached and cannot be deleted. Past invoices must keep their customer.' :
        'The customer account will be removed. Bills without a linked account are not affected.'
        }
        confirmLabel={t("Delete customer")}
        onConfirm={() => {
          const res = deleteCustomer(deleting.id);
          if (!res.ok) {
            toast.error('Cannot delete customer', res.error);
            setDeleting(null);
            return;
          }
          toast.success('Customer deleted', `${deleting.name} removed.`);
          setDeleting(null);
        }}
      />
    </div>);

}