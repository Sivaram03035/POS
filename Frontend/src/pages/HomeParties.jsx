import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BookUser,
  Coins,
  Landmark,
  Package,
  Pencil,
  Plus,
  ReceiptText,
  ScanBarcode,
  ShoppingBag,
  Trash2,
  Upload,
  Users,
  Wallet,
  X } from
'lucide-react';
import { useAppStore } from '../store/useAppStore.js';
import { inCompany } from '../services/expenseService.js';
import { partyKpis, partyRows, partyTransactionRows } from '../services/partyService.js';
import { monthTotal } from '../services/financeService.js';
import { fmtINR, fmtQty, fmtInt, parseMoneyToPaise, rupeesInput } from '../utils/currency.js';
import { formatDate, formatDateTime } from '../utils/date.js';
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
import { cx, initials } from '../utils/cx.js';
import { validateCustomerForm } from '../utils/validation.js';
import { t, productName } from '../utils/language.js';

const TABS = [
{ key: 'parties', label: 'Parties' },
{ key: 'transactions', label: 'Transactions' },
{ key: 'items', label: 'Items' }];


const SAMPLE_CONTACTS = [
{ name: 'Vasan Provision Store', phone: '9840112233', kind: 'customer' },
{ name: 'Meena Ravi', phone: '9884455661', kind: 'customer' },
{ name: 'Kumar Catering Service', phone: '9600123400', kind: 'customer' },
{ name: 'Noorjahan Fabrics', phone: '9445223344', kind: 'supplier' },
{ name: 'Sakthi Plastics', phone: '9789001122', kind: 'supplier' }];


const blankParty = {
  kind: 'customer',
  name: '',
  phone: '',
  area: '',
  email: '',
  address: '',
  opening_balance: '0'
};

export default function HomeParties() {
  const navigate = useNavigate();
  const toast = useToast();

  const customers = useAppStore((s) => s.customers);
  const suppliers = useAppStore((s) => s.suppliers);
  const sales = useAppStore((s) => s.sales);
  const purchases = useAppStore((s) => s.purchases);
  const returns = useAppStore((s) => s.returns);
  const expenses = useAppStore((s) => s.expenses);
  const incomes = useAppStore((s) => s.incomes);
  const products = useAppStore((s) => s.products);
  const settings = useAppStore((s) => s.settings);
  const activeCompanyId = useAppStore((s) => s.activeCompanyId);
  const language = settings.language || 'en';
  const companies = useAppStore((s) => s.companies);
  const addParty = useAppStore((s) => s.addParty);
  const updateParty = useAppStore((s) => s.updateParty);
  const deleteParty = useAppStore((s) => s.deleteParty);
  const importParties = useAppStore((s) => s.importParties);
  const dismissPartiesBanner = useAppStore((s) => s.dismissPartiesBanner);

  const activeCompany = companies.find((c) => c.id === activeCompanyId) || companies[0];
  const scopedSales = useMemo(() => sales.filter((s) => inCompany(s, activeCompanyId)), [sales, activeCompanyId]);
  const scopedPurchases = useMemo(
    () => purchases.filter((p) => inCompany(p, activeCompanyId)),
    [purchases, activeCompanyId]
  );
  const scopedReturns = useMemo(
    () => returns.filter((r) => inCompany(r, activeCompanyId)),
    [returns, activeCompanyId]
  );
  const scopedExpenses = useMemo(
    () => expenses.filter((e) => inCompany(e, activeCompanyId)),
    [expenses, activeCompanyId]
  );
  const scopedIncomes = useMemo(
    () => incomes.filter((i) => inCompany(i, activeCompanyId)),
    [incomes, activeCompanyId]
  );

  const rows = useMemo(
    () =>
    partyRows({
      customers,
      suppliers,
      sales: scopedSales,
      purchases: scopedPurchases,
      returns: scopedReturns,
      companyId: activeCompanyId
    }),
    [customers, suppliers, scopedSales, scopedPurchases, scopedReturns, activeCompanyId]
  );
  const kpis = useMemo(() => partyKpis(rows), [rows]);

  const now = new Date();
  const monthSale = monthTotal(scopedSales, 'date', now, 'total');
  const monthPurchase = monthTotal(scopedPurchases, 'date', now, 'total');
  const monthExpense = monthTotal(scopedExpenses, 'date', now, 'total');
  const monthIncome = monthTotal(scopedIncomes, 'date', now, 'amount');

  const [tab, setTab] = useState('parties');
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('all');
  const [partyModal, setPartyModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blankParty);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(null);
  const [quickOpen, setQuickOpen] = useState(false);

  const q = query.trim().toLowerCase();
  const partyList = useMemo(
    () =>
    rows.
    filter((row) => kind === 'all' || row.kind === kind).
    filter(
      (row) =>
      !q ||
      `${row.name} ${row.phone || ''} ${row.email || ''}`.
      toLowerCase().
      includes(q)
    ),
    [rows, kind, q]
  );

  const transactions = useMemo(
    () =>
    partyTransactionRows({
      sales: scopedSales,
      purchases: scopedPurchases,
      returns: scopedReturns,
      expenses: scopedExpenses,
      incomes: scopedIncomes,
      customers,
      suppliers,
      companyId: activeCompanyId
    }).filter(
      (row) =>
      !q ||
      `${row.type} ${row.ref} ${row.party}`.toLowerCase().includes(q)
    ),
    [scopedSales, scopedPurchases, scopedReturns, scopedExpenses, scopedIncomes, customers, suppliers, activeCompanyId, q]
  );

  const itemRows = useMemo(
    () =>
    products.
    filter((p) => !q || `${p.name} ${p.name_ta || ''} ${p.category} ${p.barcode} ${p.product_id}`.toLowerCase().includes(q)).
    map((p) => ({ ...p, stock_value: (Number(p.stock) || 0) * (Number(p.purchase_price) || 0) })).
    sort((a, b) => b.stock_value - a.stock_value),
    [products, q]
  );

  const page = usePagination(partyList, 8);
  const txPage = usePagination(transactions, 10);
  const itemPage = usePagination(itemRows, 10);

  const openAdd = (presetKind = 'customer') => {
    setEditing(null);
    setForm({ ...blankParty, kind: presetKind });
    setError('');
    setPartyModal(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({
      kind: row.kind,
      name: row.name || '',
      phone: row.phone || '',
      area: row.area || '',
      email: row.email || '',
      address: row.address || '',
      opening_balance: rupeesInput(row.opening_balance || 0)
    });
    setError('');
    setPartyModal(true);
  };

  const saveParty = () => {
    if (!form.name.trim()) {
      setError('Party name is required.');
      return;
    }
    if (form.kind === 'customer') {
      const errors = validateCustomerForm(form);
      const message = errors.name || errors.phone || errors.area || errors.email;
      if (message) {
        setError(message);
        return;
      }
    }
    const payload = {
      ...form,
      name: form.name.trim(),
      opening_balance: Math.max(0, parseMoneyToPaise(form.opening_balance)),
      company_id: editing?.company_id || activeCompanyId
    };
    if (editing) {
      updateParty(editing.kind, editing.id, payload);
      toast.success('Party updated', `${payload.name} saved with its opening balance.`);
    } else {
      addParty(payload);
      toast.success('Party added', `${payload.name} is ready for billing and payments.`);
    }
    setPartyModal(false);
  };

  const confirmDelete = () => {
    if (!deleting) return;
    const result = deleteParty(deleting.kind, deleting.id);
    setDeleting(null);
    if (!result?.ok) {
      toast.error('Party not removed', result?.error || 'It has transaction history.');
      return;
    }
    toast.success('Party removed', 'The address book has been updated.');
  };

  const importContacts = () => {
    const result = importParties(SAMPLE_CONTACTS);
    if (!result.created) {
      toast.info('Nothing new to import', 'Those contacts are already in your address book.');
      return;
    }
    toast.success(
      `${result.created} ${result.created === 1 ? 'party' : 'parties'} imported`,
      'Device contacts were added to the address book.'
    );
  };

  const quickActions = [
  { label: 'Sale invoice', to: '/billing', icon: ScanBarcode },
  { label: 'Purchase bill', to: '/purchase/bills', icon: ShoppingBag },
  { label: 'Expense voucher', to: '/expenses/new', icon: ReceiptText },
  { label: 'Payment-In', to: '/sale/payment-in', icon: ArrowDownLeft },
  { label: 'Payment-Out', to: '/purchase/payment-out', icon: ArrowUpRight },
  { label: 'Other income', to: '/incomes/new', icon: Coins }];


  return (
    <div className="pb-24">
      <PageHeader
        title={t("Home & Parties")}
        description={`Balances, activity and catalogue for ${activeCompany?.name || 'this business'}. Parties are shared across the workspace.`}
        actions={
        <>
            <Button variant="secondary" size="sm" icon={Upload} onClick={importContacts}>{t("Import parties")}</Button>
            <Button variant="primary" size="sm" icon={Plus} onClick={() => openAdd('customer')}>{t("New Party")}</Button>
          </>
        }
      />

      {!settings.partiesBannerDismissed ?
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-pos-primary/20 bg-pos-primary-light/70 px-3.5 py-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-pos-surface text-pos-primary ring-1 ring-pos-primary/20">
            <BookUser className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-pos-primary">{t("Bring your address book with you")}</p>
            <p className="text-[11.5px] leading-snug text-pos-primary/70">{t("Import customers and suppliers from device contacts once, then keep balances and activity in one list.")}</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" icon={Upload} onClick={importContacts}>{t("Import from device")}</Button>
            <button
            type="button"
            onClick={dismissPartiesBanner}
            className="btn-icon h-8 w-8 border-transparent bg-transparent"
            aria-label={t("Dismiss import banner")}
          >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div> :
      null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t("You'll Give")}
          value={fmtINR(kpis.payables)}
          hint={`${kpis.suppliers} suppliers · payables`}
          icon={ArrowUpRight}
          accent="gold"
        />
        <StatCard
          label={t("You'll Get")}
          value={fmtINR(kpis.receivables)}
          hint={`${kpis.customers} customers · receivables`}
          icon={ArrowDownLeft}
          accent="brand"
        />
        <StatCard
          label={t("Purchase this month")}
          value={fmtINR(monthPurchase)}
          hint={`${scopedPurchases.length} bills on record`}
          icon={ShoppingBag}
          accent="blue"
        />
        <StatCard
          label={t("Sale this month")}
          value={fmtINR(monthSale)}
          hint={`Expenses ${fmtINR(monthExpense)} · Income ${fmtINR(monthIncome)}`}
          icon={Wallet}
          accent="rose"
        />
      </div>

      <div className="mt-5 card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-pos-border px-3 py-2.5">
          <div className="flex rounded-lg bg-pos-surface-elevated p-0.5">
            {TABS.map((entry) =>
            <button
              key={entry.key}
              type="button"
              onClick={() => setTab(entry.key)}
              className={cx(
                'rounded-md px-3 py-1.5 text-[12.5px] font-semibold transition-colors',
                tab === entry.key ? 'bg-pos-surface text-pos-text-main shadow-card' : 'text-pos-text-secondary hover:text-pos-text-main'
              )}
            >
                {t(entry.label)}
              </button>
            )}
          </div>

          <div className="ml-auto flex flex-1 flex-wrap items-center justify-end gap-2">
            {tab === 'parties' ?
            <Select
              className="!w-auto !py-1.5 text-[12.5px]"
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              aria-label={t("Filter parties")}
            >
                <option value="all">{t("All parties")}</option>
                <option value="customer">{t("Customers")}</option>
                <option value="supplier">{t("Suppliers")}</option>
              </Select> :
            null}
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder={t(tab === 'items' ? 'Search items…' : tab === 'transactions' ? 'Search transactions…' : 'Search parties…')}
              className="w-full sm:w-64"
            />
          </div>
        </div>

        {tab === 'parties' ?
        <>
            <DataTable
            columns={[
            {
              key: 'party',
              header: 'Party',
              cell: (row) =>
              <div className="flex items-center gap-2.5">
                      <span
                  className={cx(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[10.5px] font-semibold',
                    row.kind === 'supplier' ?
                    'bg-pos-warning-bg text-pos-warning' :
                    'bg-pos-primary-light text-pos-primary'
                  )}
                >
                        {initials(row.name)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[12.5px] font-semibold text-pos-text-main">{row.name}</p>
                        <p className="truncate text-[11px] text-pos-text-muted">
                          {row.phone || row.email || (row.kind === 'supplier' ? 'Supplier' : 'Customer')}
                        </p>
                      </div>
                    </div>

            },
            {
              key: 'kind',
              header: 'Type',
              cell: (row) =>
              <Badge tone={row.kind === 'supplier' ? 'gold' : 'green'}>
                      {t(row.kind === 'supplier' ? 'Supplier' : 'Customer')}
                    </Badge>

            },
            {
              key: 'last_activity',
              header: 'Last activity',
              cell: (row) =>
              <span className="text-[12px] text-pos-text-secondary">
                      {row.last_activity ? formatDate(row.last_activity) : 'No activity yet'}
                    </span>

            },
            {
              key: 'balance',
              header: 'Balance',
              align: 'right',
              cell: (row) =>
              <div className="text-right">
                      <p className="num text-[12.5px] font-semibold text-pos-text-main">{fmtINR(row.balance)}</p>
                      <p
                  className={cx(
                    'text-[10.5px] font-semibold',
                    row.balance_label === "You'll Give" ?
                    'text-pos-danger' :
                    row.balance_label === "You'll Get" ?
                    'text-pos-primary' :
                    'text-pos-text-muted'
                  )}
                >
                        {t(row.balance_label)}
                      </p>
                    </div>

            },
            {
              key: 'actions',
              header: '',
              align: 'right',
              cell: (row) =>
              <div className="flex justify-end gap-1">
                      <button
                  type="button"
                  onClick={() => openEdit(row)}
                  className="btn-icon h-7 w-7"
                  aria-label={t('Edit {name}').replace('{name}', row.name)}
                >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                  type="button"
                  onClick={() => setDeleting(row)}
                  className="btn-icon h-7 w-7 hover:!bg-pos-danger-bg hover:!text-pos-danger"
                  aria-label={t('Delete {name}').replace('{name}', row.name)}
                >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

            }]
            }
            rows={page.pageRows}
            empty={
            <EmptyState
              icon={Users}
              title={t("No parties match")}
              description={t("Add your first customer or supplier to start tracking balances.")}
              actionLabel="New Party"
              onAction={() => openAdd('customer')}
              compact
            />
            }
          />
            <Pagination
            page={page.page}
            totalPages={page.totalPages}
            onChange={page.setPage}
            total={page.total}
            pageSize={8}
            label={t("parties")}
          />
          </> :
        null}

        {tab === 'transactions' ?
        <>
            <DataTable
            columns={[
            {
              key: 'date',
              header: 'Date',
              cell: (row) =>
              <div>
                      <p className="text-[12px] font-medium text-pos-text-main">{formatDate(row.date)}</p>
                      <p className="text-[10.5px] text-pos-text-muted">{formatDateTime(row.date).split(', ')[1] || ''}</p>
                    </div>

            },
            { key: 'type', header: 'Type', cell: (row) => <span className="text-[12px] text-pos-text-secondary">{row.type}</span> },
            {
              key: 'ref',
              header: 'Voucher',
              cell: (row) => <span className="font-mono text-[11.5px] text-pos-text-secondary">{row.ref}</span>
            },
            {
              key: 'party',
              header: 'Party',
              cell: (row) => <span className="text-[12px] text-pos-text-secondary">{t(row.party)}</span>
            },
            {
              key: 'amount',
              header: 'Amount',
              align: 'right',
              cell: (row) =>
              <span
                className={cx(
                  'num text-[12.5px] font-semibold',
                  row.flow === 'in' ? 'text-pos-primary' : 'text-pos-text-main'
                )}
              >
                      {row.flow === 'in' ? '+' : '−'} {fmtINR(row.amount)}
                    </span>

            }]
            }
            rows={txPage.pageRows}
            empty={
            <EmptyState
              icon={ReceiptText}
              title={t("No transactions yet")}
              description={t("Bills, vouchers and payments will appear here as they are recorded.")}
              compact
            />
            }
          />
            <Pagination
            page={txPage.page}
            totalPages={txPage.totalPages}
            onChange={txPage.setPage}
            total={txPage.total}
            pageSize={10}
            label={t("transactions")}
          />
          </> :
        null}

        {tab === 'items' ?
        <>
            <DataTable
            columns={[
            {
              key: 'name',
              header: 'Item',
              cell: (row) =>
              <div>
                      <p className="text-[12.5px] font-semibold text-pos-text-main">{productName(row, language)}</p>
                      <p className="text-[10.5px] text-pos-text-muted">{t(row.category)} · {t(row.unit)}</p>
                    </div>

            },
            {
              key: 'stock',
              header: 'Stock',
              align: 'right',
              cell: (row) =>
              <Badge tone={row.stock <= 0 ? 'red' : row.stock <= (row.min_stock || 0) ? 'gold' : 'neutral'}>
                      {fmtQty(row.stock)} {t(row.unit)}
                    </Badge>

            },
            {
              key: 'selling_price',
              header: 'Selling price',
              align: 'right',
              cell: (row) => <span className="num text-[12px] text-pos-text-secondary">{fmtINR(row.selling_price)}</span>
            },
            {
              key: 'stock_value',
              header: 'Stock value',
              align: 'right',
              cell: (row) => <span className="num text-[12.5px] font-semibold text-pos-text-main">{fmtINR(row.stock_value)}</span>
            }]
            }
            rows={itemPage.pageRows}
            empty={
            <EmptyState
              icon={Package}
              title={t("No items match")}
              description={t("Try a different product name, barcode or category.")}
              compact
            />
            }
          />
            <Pagination
            page={itemPage.page}
            totalPages={itemPage.totalPages}
            onChange={itemPage.setPage}
            total={itemPage.total}
            pageSize={10}
            label={t("items")}
          />
          </> :
        null}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-pos-border bg-pos-surface/95 backdrop-blur-md lg:left-[248px]">
        <div className="mx-auto flex w-full max-w-[1600px] items-center justify-between gap-3 px-4 py-2.5 lg:px-6">
          <Button variant="secondary" size="sm" icon={ShoppingBag} onClick={() => navigate('/purchase/bills')}>{t("Add Purchase")}</Button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setQuickOpen((value) => !value)}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-pos-primary text-white shadow-float transition-colors hover:bg-pos-primary-hover"
              aria-label={t("Quick create")}
              aria-expanded={quickOpen}
            >
              <Plus className={cx('h-5 w-5 transition-transform', quickOpen && 'rotate-45')} />
            </button>
            {quickOpen ?
            <div className="absolute bottom-[calc(100%+8px)] left-1/2 z-10 w-56 -translate-x-1/2 overflow-hidden rounded-xl border border-pos-border bg-pos-surface shadow-float">
                {quickActions.map((action) =>
              <button
                key={action.to}
                type="button"
                onClick={() => {
                  setQuickOpen(false);
                  navigate(action.to);
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12.5px] text-pos-text-secondary hover:bg-pos-surface-elevated"
              >
                    <action.icon className="h-3.5 w-3.5 text-pos-text-muted" />
                    {t(action.label)}
                  </button>
              )}
                <button
                type="button"
                onClick={() => {
                  setQuickOpen(false);
                  openAdd('customer');
                }}
                className="flex w-full items-center gap-2 border-t border-pos-border px-3 py-2 text-left text-[12.5px] font-semibold text-pos-primary hover:bg-pos-primary-light"
              >
                  <Users className="h-3.5 w-3.5" />{t("New party")}</button>
              </div> :
            null}
          </div>
          <Button variant="gold" size="sm" icon={ScanBarcode} onClick={() => navigate('/billing')}>{t("Add Sale")}</Button>
        </div>
      </div>

      <Modal
        open={partyModal}
        onClose={() => setPartyModal(false)}
        title={t(editing ? 'Edit party' : 'New party')}
        description={t("One address book for customers and suppliers. Opening balance is what they already owe or you already owe.")}
        footer={
        <>
            <Button variant="ghost" onClick={() => setPartyModal(false)}>{t("Cancel")}</Button>
            <Button variant="primary" onClick={saveParty}>
              {t(editing ? 'Save changes' : 'Add party')}
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <p className="label">{t("Party type")}</p>
            <div className="flex rounded-lg bg-pos-surface-elevated p-0.5">
              {[
              { key: 'customer', label: 'Customer' },
              { key: 'supplier', label: 'Supplier' }].
              map((entry) =>
              <button
                key={entry.key}
                type="button"
                disabled={Boolean(editing)}
                title={editing ? t("Party type cannot be changed after creation.") : undefined}
                aria-disabled={Boolean(editing)}
                onClick={() => setForm({ ...form, kind: entry.key })}
                className={cx(
                  'flex-1 rounded-md px-3 py-1.5 text-[12.5px] font-semibold transition-colors',
                  form.kind === entry.key ? 'bg-pos-surface text-pos-text-main shadow-card' : 'text-pos-text-secondary',
                  editing && 'cursor-not-allowed',
                )}
              >
                  {t(entry.label)}
                </button>
              )}
            </div>
          </div>
          <Input
            label={t("Name")}
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder={t("Party or business name")}
            wrapperClassName="sm:col-span-2"
          />
          <Input
            label={t("Phone")}
            required={form.kind === 'customer'}
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            placeholder={t("10-digit mobile")}
          />
          {form.kind === 'customer' ?
          <Input
            label={t("Area")}
            required
            value={form.area}
            onChange={(e) => setForm({ ...form, area: e.target.value })}
            placeholder={t("Neighbourhood / area")}
          /> :
          null}
          <Input
            label={t("Email")}
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder={t("name@business.in")}
          />
          <Input
            label={t("Opening balance (₹)")}
            inputMode="decimal"
            value={form.opening_balance}
            onChange={(e) => setForm({ ...form, opening_balance: e.target.value })}
            placeholder="0"
          />
          <Textarea
            label={t("Address")}
            rows={2}
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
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
        title={`Remove ${deleting?.name || 'this party'}?`}
        description={t("Parties with bills, purchases or returns cannot be removed. Their history is always kept.")}
        confirmLabel={t("Remove party")}
      />
    </div>);

}