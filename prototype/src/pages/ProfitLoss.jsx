import { useMemo, useState } from 'react'
import { ArrowDownRight, ArrowUpRight, Download, TrendingUp } from 'lucide-react'
import { useAppStore } from '../store/useAppStore.js'
import { inRange } from '../services/reportService.js'
import { inCompany } from '../services/expenseService.js'
import { fmtINR, toRupees } from '../utils/currency.js'
import { addDays, dateKey } from '../utils/date.js'
import * as XLSX from 'xlsx'
import PageHeader from '../components/common/PageHeader.jsx'
import Button from '../components/common/Button.jsx'
import StatCard from '../components/common/StatCard.jsx'
import { useToast } from '../context/ToastContext.jsx'
import { t } from '../utils/language.js'

export default function ProfitLoss() {
  const toast = useToast()
  const sales = useAppStore((s) => s.sales)
  const returns = useAppStore((s) => s.returns)
  const expenses = useAppStore((s) => s.expenses)
  const incomes = useAppStore((s) => s.incomes)
  const activeCompanyId = useAppStore((s) => s.activeCompanyId)
  const language = useAppStore((s) => s.settings.language || 'en')
  const [from, setFrom] = useState(() => dateKey(addDays(new Date(), -29)))
  const [to, setTo] = useState(() => dateKey(new Date()))

  const result = useMemo(() => {
    const selectedSales = sales.filter((sale) => inCompany(sale, activeCompanyId) && inRange(sale.date, from, to))
    const selectedReturns = returns.filter((record) => inCompany(record, activeCompanyId) && inRange(record.date, from, to))
    const selectedExpenses = expenses.filter((record) => inCompany(record, activeCompanyId) && inRange(record.date, from, to))
    const selectedIncomes = incomes.filter((record) => inCompany(record, activeCompanyId) && inRange(record.date, from, to))
    const salesRevenue = selectedSales.reduce((sum, sale) => sum + (Number(sale.total) || 0), 0)
    const cogs = selectedSales.reduce(
      (sum, sale) => sum + (sale.items || []).reduce((row, item) => row + Math.round((Number(item.cost_price) || 0) * (Number(item.qty) || 0)), 0),
      0,
    )
    const returnedRevenue = selectedReturns.reduce((sum, record) => sum + (Number(record.refund) || 0), 0)
    const returnedCost = selectedReturns.reduce((sum, record) => {
      const source = selectedSales.find((sale) => sale.id === record.sale_id) || sales.find((sale) => sale.id === record.sale_id)
      return sum + (record.items || []).reduce((itemSum, returned) => {
        const original = source?.items?.find((item) => item.productId === returned.productId)
        return itemSum + Math.round((Number(original?.cost_price) || 0) * (Number(returned.qty) || 0))
      }, 0)
    }, 0)
    const netRevenue = salesRevenue - returnedRevenue
    const netCogs = cogs - returnedCost
    const grossProfit = netRevenue - netCogs
    const operatingExpenses = selectedExpenses.reduce((sum, record) => sum + (Number(record.total) || 0), 0)
    const otherIncome = selectedIncomes.reduce((sum, record) => sum + (Number(record.amount ?? record.total) || 0), 0)
    return {
      salesRevenue,
      returnedRevenue,
      netRevenue,
      netCogs,
      grossProfit,
      operatingExpenses,
      otherIncome,
      netProfit: grossProfit - operatingExpenses + otherIncome,
    }
  }, [sales, returns, expenses, incomes, activeCompanyId, from, to])

  const exportReport = () => {
    const rows = [
      ['Period', `${from} to ${to}`],
      ['Net sales revenue', toRupees(result.netRevenue)],
      ['Cost of goods sold', toRupees(result.netCogs)],
      ['Gross profit', toRupees(result.grossProfit)],
      ['Operating expenses', toRupees(result.operatingExpenses)],
      ['Other income', toRupees(result.otherIncome)],
      ['Net profit / loss', toRupees(result.netProfit)],
    ]
    const workbook = XLSX.utils.book_new()
    const sheet = XLSX.utils.aoa_to_sheet([['Metric', 'Amount (₹)'], ...rows])
    XLSX.utils.book_append_sheet(workbook, sheet, 'Profit & Loss')
    XLSX.writeFile(workbook, `profit-loss-${from}-to-${to}.xlsx`)
    toast.success('Profit & Loss exported', 'The selected period has been downloaded.')
  }

  const rows = [
    [t('Revenue', language), result.netRevenue, 'Net sales revenue, after returns'],
    [t('Cost of goods sold', language), -result.netCogs, 'Product purchase cost for quantities sold'],
    [t('Gross profit', language), result.grossProfit, 'Revenue less cost of goods sold'],
    [t('Operating expenses', language), -result.operatingExpenses, 'Expenses recorded in the selected period'],
    [t('Other income', language), result.otherIncome, 'Additional income recorded in the selected period'],
  ]

  return (
    <div>
      <PageHeader
        title={t('Profit & Loss', language)}
        description={t("A period-based view of sales margin, returns, operating expenses and other income.")}
        actions={<Button variant="secondary" size="sm" icon={Download} onClick={exportReport}>{t("Export")}</Button>}
      />
      <div className="card mb-4 flex flex-wrap items-end gap-3 p-3">
        <label className="grid gap-1 text-[11px] font-medium text-pos-text-secondary">{t("From")}<input type="date" className="input input-sm" value={from} onChange={(event) => setFrom(event.target.value)} />
        </label>
        <label className="grid gap-1 text-[11px] font-medium text-pos-text-secondary">{t("To")}<input type="date" className="input input-sm" value={to} onChange={(event) => setTo(event.target.value)} />
        </label>
      </div>
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label={t('Gross profit', language)} value={fmtINR(result.grossProfit)} icon={TrendingUp} accent="brand" hint={t("After customer returns")} />
        <StatCard label={t('Operating expenses', language)} value={fmtINR(result.operatingExpenses)} icon={ArrowDownRight} accent="gold" hint={t("Recorded expenses in range")} />
        <StatCard label={t('Net profit / loss', language)} value={fmtINR(result.netProfit)} icon={result.netProfit >= 0 ? ArrowUpRight : ArrowDownRight} accent={result.netProfit >= 0 ? 'blue' : 'rose'} hint={t("Gross profit − expenses + other income")} />
      </div>
      <div className="card overflow-hidden">
        <div className="border-b border-pos-border px-4 py-3">
          <h2 className="text-[13px] font-semibold text-pos-text-main">{t("Profit & Loss statement")}</h2>
          <p className="text-[11px] text-pos-text-secondary">{from} — {to}</p>
        </div>
        <div className="divide-y divide-pos-border/70">
          {rows.map(([label, amount, description], index) => (
            <div key={label} className={`flex items-center justify-between gap-4 px-4 py-3 ${index === 2 ? 'bg-pos-surface-elevated font-semibold' : ''}`}>
              <div>
                <p className="text-[12.5px] text-pos-text-main">{label}</p>
                <p className="text-[10.5px] text-pos-text-muted">{t(description)}</p>
              </div>
              <span className={`num text-[13px] font-semibold ${amount < 0 ? 'text-pos-danger' : 'text-pos-text-main'}`}>{amount < 0 ? '−' : ''}{fmtINR(Math.abs(amount))}</span>
            </div>
          ))}
          <div className={`flex items-center justify-between gap-4 px-4 py-4 ${result.netProfit >= 0 ? 'bg-pos-primary-light/60' : 'bg-pos-danger-bg/70'}`}>
            <div>
              <p className="text-[13px] font-bold text-pos-text-main">{t('Net profit / loss', language)}</p>
              <p className="text-[10.5px] text-pos-text-secondary">{t("Gross profit less expenses, plus other income")}</p>
            </div>
            <span className={`num text-[16px] font-bold ${result.netProfit >= 0 ? 'text-pos-primary' : 'text-pos-danger'}`}>{result.netProfit < 0 ? '−' : ''}{fmtINR(Math.abs(result.netProfit))}</span>
          </div>
        </div>
      </div>
      <p className="mt-3 text-[10.5px] text-pos-text-muted">{t("Returned items reduce revenue and their original product cost is removed from cost of goods sold.")}</p>
    </div>
  )
}
