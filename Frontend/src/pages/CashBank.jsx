import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, BookOpen, Landmark, SlidersHorizontal, Wallet } from 'lucide-react';
import { useAppStore } from '../store/useAppStore.js';
import { inCompany } from '../services/expenseService.js';
import { buildFinanceLedger, filterLedger, financeSummary } from '../services/financeService.js';
import { fmtINR, parseMoneyToPaise, rupeesInput } from '../utils/currency.js';
import Modal from '../components/common/Modal.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { dateKey, formatDate, formatTime } from '../utils/date.js';
import PageHeader from '../components/common/PageHeader.jsx';
import Button from '../components/common/Button.jsx';
import Badge from '../components/common/Badge.jsx';
import StatCard from '../components/common/StatCard.jsx';
import SearchInput, { usePagination } from '../components/common/SearchInput.jsx';
import DataTable from '../components/tables/DataTable.jsx';
import Pagination from '../components/common/Pagination.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import { Input, Select } from '../components/common/Field.jsx';
import { cx } from '../utils/cx.js';
import { t } from '../utils/language.js';

export default function CashBank() {
  const sales = useAppStore((s) => s.sales);
  const purchases = useAppStore((s) => s.purchases);
  const returns = useAppStore((s) => s.returns);
  const expenses = useAppStore((s) => s.expenses);
  const incomes = useAppStore((s) => s.incomes);
  const payments = useAppStore((s) => s.payments);
  const customers = useAppStore((s) => s.customers);
  const suppliers = useAppStore((s) => s.suppliers);
  const companies = useAppStore((s) => s.companies);
  const activeCompanyId = useAppStore((s) => s.activeCompanyId);
  const updateCompany = useAppStore((s) => s.updateCompany);
  const toast = useToast();

  const [balanceModalOpen, setBalanceModalOpen] = useState(false);
  const [cashInput, setCashInput] = useState('0');
  const [bankInput, setBankInput] = useState('0');

  const [account, setAccount] = useState('all');
  const [direction, setDirection] = useState('all');
  const [query, setQuery] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const activeCompany = companies.find((company) => company.id === activeCompanyId) || companies[0];

  const ledger = useMemo(
    () =>
    buildFinanceLedger({
      sales: sales.filter((sale) => inCompany(sale, activeCompanyId)),
      purchases: purchases.filter((purchase) => inCompany(purchase, activeCompanyId)),
      returns: returns.filter((ret) => inCompany(ret, activeCompanyId)),
      expenses,
      incomes,
      payments,
      customers,
      suppliers,
      companyId: activeCompanyId
    }),
    [sales, purchases, returns, expenses, incomes, payments, customers, suppliers, activeCompanyId]
  );

  const summary = useMemo(
    () =>
    financeSummary(ledger, {
      openingCash: activeCompany?.opening_cash || 0,
      openingBank: activeCompany?.opening_bank || 0
    }),
    [ledger, activeCompany]
  );

  const rows = useMemo(
    () => filterLedger(ledger, { account, direction, search: query, from, to }),
    [ledger, account, direction, query, from, to]
  );
  const page = usePagination(rows, 14);
  const todayNet = rows.
  filter((entry) => dateKey(entry.date) === dateKey(new Date())).
  reduce((sum, entry) => sum + (entry.flow === 'in' ? entry.amount : -entry.amount), 0);

  return (
    <div>
      <PageHeader
        title={t("Cash & Bank")}
        description={`Every rupee in and out of ${activeCompany?.name || 'this business'}, derived from bills, vouchers and payments.`}
        actions={
        <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={SlidersHorizontal}
              onClick={() => {
                setCashInput(rupeesInput(summary.cash));
                setBankInput(rupeesInput(summary.bank));
                setBalanceModalOpen(true);
              }}
            >
              {t("Set Balances")}
            </Button>
            <Link to="/sale/payment-in">
              <Button variant="secondary" size="sm" icon={ArrowDownLeft}>{t("Payment-In")}</Button>
            </Link>
            <Link to="/purchase/payment-out">
              <Button variant="gold" size="sm" icon={ArrowUpRight}>{t("Payment-Out")}</Button>
            </Link>
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t("Cash balance")} value={fmtINR(summary.cash)} hint={`Opening ${fmtINR(activeCompany?.opening_cash || 0)}`} icon={Wallet} accent="gold" />
        <StatCard label={t("Bank balance")} value={fmtINR(summary.bank)} hint={`Opening ${fmtINR(activeCompany?.opening_bank || 0)}`} icon={Landmark} accent="blue" />
        <StatCard label={t("Total inflow")} value={fmtINR(summary.inflow)} hint={t("Receipts across all accounts")} icon={ArrowDownLeft} accent="brand" />
        <StatCard
          label={t("Total outflow")}
          value={fmtINR(summary.outflow)}
          hint={`Today net ${todayNet >= 0 ? '+' : '−'}${fmtINR(Math.abs(todayNet))}`}
          icon={ArrowUpRight}
          accent="rose"
        />
      </div>

      <div className="mt-5 card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-pos-border px-3 py-2.5">
          <BookOpen className="h-4 w-4 text-pos-text-muted" />
          <p className="text-[12.5px] font-semibold text-pos-text-secondary">{t("Cash book")}</p>
          <span className="text-[11px] text-pos-text-muted">{rows.length}{' '}{t(rows.length === 1 ? "entry" : "entries")}</span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Select
              className="!w-auto !py-1.5 text-[12.5px]"
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              aria-label={t("Filter account")}
            >
              <option value="all">{t("All accounts")}</option>
              <option value="cash">{t("Cash")}</option>
              <option value="bank">{t("Bank")}</option>
            </Select>
            <Select
              className="!w-auto !py-1.5 text-[12.5px]"
              value={direction}
              onChange={(e) => setDirection(e.target.value)}
              aria-label={t("Filter direction")}
            >
              <option value="all">{t("In & out")}</option>
              <option value="in">{t("Money in")}</option>
              <option value="out">{t("Money out")}</option>
            </Select>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label={t("From date")} className="!w-auto !py-1.5 text-[12.5px]" />
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label={t("To date")} className="!w-auto !py-1.5 text-[12.5px]" />
            <SearchInput value={query} onChange={setQuery} placeholder={t("Search voucher, party…")} className="w-full sm:w-56" />
          </div>
        </div>

        <DataTable
          columns={[
          {
            key: 'date',
            header: 'Date',
            cell: (entry) =>
            <div>
                  <p className="text-[12px] font-medium text-pos-text-main">{formatDate(entry.date)}</p>
                  <p className="text-[10.5px] text-pos-text-muted">{formatTime(entry.date)}</p>
                </div>

          },
          { key: 'kind', header: 'Particulars', cell: (entry) => <span className="text-[12px] text-pos-text-secondary">{t(entry.kind)}</span> },
          { key: 'ref', header: 'Voucher', cell: (entry) => <span className="font-mono text-[11.5px] text-pos-text-secondary">{entry.ref}</span> },
          { key: 'party', header: 'Party / head', cell: (entry) => <span className="text-[12px] text-pos-text-secondary">{t(entry.party)}</span> },
          {
            key: 'account',
            header: 'Account',
            cell: (entry) =>
            <div className="flex items-center gap-1.5">
                  <Badge tone={entry.account === 'cash' ? 'gold' : 'blue'}>{t(entry.account === 'cash' ? 'Cash' : 'Bank')}</Badge>
                  <span className="text-[11px] text-pos-text-muted">{t(entry.method)}</span>
                </div>

          },
          {
            key: 'amount',
            header: 'Amount',
            align: 'right',
            cell: (entry) =>
            <span className={cx('num text-[12.5px] font-semibold', entry.flow === 'in' ? 'text-pos-primary' : 'text-pos-text-main')}>
                  {entry.flow === 'in' ? '+' : '−'} {fmtINR(entry.amount)}
                </span>

          }]
          }
          rows={page.pageRows}
          empty={
          <EmptyState
            icon={BookOpen}
            title={t("No cash entries match")}
            description={t("Clear the filters, or record a sale, purchase, expense or payment to build the book.")}
            compact
          />
          }
        />
        <Pagination
          page={page.page}
          totalPages={page.totalPages}
          onChange={page.setPage}
          total={page.total}
          pageSize={14}
          label={t("entries")}
        />
      </div>

      <Modal
        open={balanceModalOpen}
        onClose={() => setBalanceModalOpen(false)}
        title={t("Set Cash & Bank Balances")}
        description={t("Set the current Cash Balance and Bank Balance for this store.")}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setBalanceModalOpen(false)}>{t("Cancel")}</Button>
            <Button
              variant="primary"
              onClick={() => {
                if (!activeCompany) return;
                const targetCash = parseMoneyToPaise(cashInput || '0');
                const targetBank = parseMoneyToPaise(bankInput || '0');
                const ledgerCashNet = summary.cash - (activeCompany.opening_cash || 0);
                const ledgerBankNet = summary.bank - (activeCompany.opening_bank || 0);
                updateCompany(activeCompany.id, {
                  opening_cash: Math.max(0, targetCash - ledgerCashNet),
                  opening_bank: Math.max(0, targetBank - ledgerBankNet),
                });
                toast.success(t("Balances updated"));
                setBalanceModalOpen(false);
              }}
            >
              {t("Save Balances")}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Input
            label={t("Cash Balance (₹)")}
            inputMode="decimal"
            value={cashInput}
            onChange={(e) => setCashInput(e.target.value)}
            data-modal-autofocus
          />
          <Input
            label={t("Bank Balance (₹)")}
            inputMode="decimal"
            value={bankInput}
            onChange={(e) => setBankInput(e.target.value)}
          />
        </div>
      </Modal>
    </div>);

}