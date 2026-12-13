import { useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  BarChart3,
  CalendarRange,
  Download,
  IndianRupee,
  PackageSearch,
  Percent,
  ReceiptText,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore.js'
import {
  categorySales,
  dailyRows,
  filterSales,
  gstSummary,
  inRange,
  monthlyRows,
  paymentBreakdown,
  productSalesRows,
  summarize,
} from '../services/reportService.js'
import { exportDailySales, exportReportSheets, exportSales } from '../services/excelService.js'
import { fmtINR, fmtINRCompact, fmtQty, toRupees } from '../utils/currency.js'
import { addDays, dateKey, formatDate } from '../utils/date.js'
import PageHeader from '../components/common/PageHeader.jsx'
import Button from '../components/common/Button.jsx'
import StatCard from '../components/common/StatCard.jsx'
import EmptyState from '../components/common/EmptyState.jsx'
import SearchInput from '../components/common/SearchInput.jsx'
import { cx } from '../utils/cx.js'
import { useToast } from '../context/ToastContext.jsx'
import { t } from '../utils/language.js'

const COLORS = ['#1f7565', '#c99a3c', '#3b82a0', '#a8556f', '#6b7f5a', '#8a6d3b', '#546a7b']

const PRESETS = [
  { key: '7', label: 'Last 7 days' },
  { key: '30', label: 'Last 30 days' },
  { key: '90', label: 'Last 90 days' },
  { key: '150', label: 'Last 150 days' },
  { key: 'all', label: 'All time' },
]

function ChartTip({ active, payload, label, money = true }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-line bg-white px-3 py-2 shadow-float">
      <p className="mb-0.5 text-[11px] font-semibold text-slate-500">{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="num text-[12px] font-semibold text-slate-900">
          {p.name}: {money ? `₹${Number(p.value).toLocaleString('en-IN')}` : Number(p.value).toLocaleString('en-IN')}
        </p>
      ))}
    </div>
  )
}

export default function Reports() {
  const toast = useToast()
  const sales = useAppStore((s) => s.sales)
  const products = useAppStore((s) => s.products)
  const customers = useAppStore((s) => s.customers)
  const storeReturns = useAppStore((s) => s.returns)

  const [preset, setPreset] = useState('30')
  const [from, setFrom] = useState(() => dateKey(addDays(new Date(), -29)))
  const [to, setTo] = useState(() => dateKey(new Date()))
  const [tab, setTab] = useState('overview')
  const [itemQuery, setItemQuery] = useState('')

  const applyPreset = (key) => {
    setPreset(key)
    if (key === 'all') {
      const first = sales.reduce((min, s) => (!min || new Date(s.date) < new Date(min) ? s.date : min), null)
      setFrom(first ? dateKey(first) : '')
      setTo(dateKey(new Date()))
      return
    }
    setFrom(dateKey(addDays(new Date(), -(Number(key) - 1))))
    setTo(dateKey(new Date()))
  }

  const filtered = useMemo(() => filterSales(sales, { from, to }), [sales, from, to])
  const summary = useMemo(() => summarize(filtered), [filtered])
  const daily = useMemo(() => dailyRows(filtered, 45).slice().reverse(), [filtered])
  const monthly = useMemo(() => monthlyRows(filtered).slice().reverse().slice(-6), [filtered])
  const byCategory = useMemo(() => categorySales(filtered, products), [filtered, products])
  const byProduct = useMemo(() => productSalesRows(filtered, products), [filtered, products])
  const itemRows = useMemo(() => {
    const q = itemQuery.trim().toLowerCase()
    if (!q) return byProduct
    return byProduct.filter((row) =>
      `${row.name} ${row.sku} ${row.category}`.toLowerCase().includes(q),
    )
  }, [byProduct, itemQuery])
  const itemTotals = useMemo(() => {
    const sum = byProduct.reduce(
      (acc, row) => ({
        qty: acc.qty + row.qty,
        revenue: acc.revenue + row.revenue,
        tax: acc.tax + row.tax,
        discount: acc.discount + row.discount,
        profit: acc.profit + row.profit,
      }),
      { qty: 0, revenue: 0, tax: 0, discount: 0, profit: 0 },
    )
    return { ...sum, items: byProduct.length, margin: sum.revenue ? Math.round((sum.profit / sum.revenue) * 1000) / 10 : 0 }
  }, [byProduct])
  const gst = useMemo(() => gstSummary(filtered), [filtered])
  const payments = useMemo(() => paymentBreakdown(filtered).filter((p) => p.amount > 0), [filtered])

  // Refunds are not subtracted from billed revenue (GST reports need the gross
  // figure), but the net number is what the counter actually kept.
  const rangeReturns = useMemo(
    () => storeReturns.filter((r) => inRange(r.date, from, to)),
    [storeReturns, from, to],
  )
  const refunds = useMemo(() => rangeReturns.reduce((sum, r) => sum + r.refund, 0), [rangeReturns])

  const hourly = useMemo(() => {
    const map = new Map()
    filtered.forEach((s) => {
      const h = new Date(s.date).getHours()
      const row = map.get(h) || { hour: h, label: `${String(h).padStart(2, '0')}:00`, revenue: 0, bills: 0 }
      row.revenue += s.total
      row.bills += 1
      map.set(h, row)
    })
    return [...map.values()].sort((a, b) => a.hour - b.hour).map((r) => ({ ...r, revenueRupees: r.revenue / 100 }))
  }, [filtered])

  const peakHour = hourly.slice().sort((a, b) => b.revenue - a.revenue)[0]
  const bestDay = daily.slice().sort((a, b) => b.revenue - a.revenue)[0]

  const exportWorkbook = () => {
    exportReportSheets(
      [
        {
          name: 'Summary',
          header: ['metric', 'value'],
          rows: [
            { metric: 'Period', value: `${from || 'start'} to ${to || 'today'}` },
            { metric: 'Bills', value: summary.bills },
            { metric: 'Revenue (₹)', value: toRupees(summary.revenue) },
            { metric: 'Taxable value (₹)', value: toRupees(summary.taxable) },
            { metric: 'GST (₹)', value: toRupees(summary.tax) },
            { metric: 'Discounts (₹)', value: toRupees(summary.discount) },
            { metric: 'Gross profit (₹)', value: toRupees(summary.profit) },
            { metric: 'Average bill (₹)', value: toRupees(summary.avgBill) },
          ],
        },
        {
          name: 'Daily sales',
          header: ['date', 'bills', 'units', 'revenue', 'tax', 'discount'],
          rows: daily.map((d) => ({
            date: d.date,
            bills: d.bills,
            units: d.units,
            revenue: toRupees(d.revenue),
            tax: toRupees(d.tax),
            discount: toRupees(d.discount),
          })),
        },
        {
          name: 'By category',
          header: ['category', 'units', 'revenue', 'tax'],
          rows: byCategory.map((c) => ({ category: c.category, units: c.qty, revenue: toRupees(c.revenue), tax: toRupees(c.tax) })),
        },
        {
          name: 'By product',
          header: ['product', 'sku', 'units', 'revenue', 'profit', 'margin'],
          rows: byProduct.map((p) => ({ product: p.name, sku: p.sku, units: p.qty, revenue: toRupees(p.revenue), profit: toRupees(p.profit), margin: p.margin })),
        },
        {
          name: 'GST summary',
          header: ['rate', 'taxable', 'tax', 'gross'],
          rows: gst.map((g) => ({ rate: g.rate, taxable: toRupees(g.taxable), tax: toRupees(g.tax), gross: toRupees(g.gross) })),
        },
      ],
      `sales-report-${from || 'all'}-to-${to || 'today'}.xlsx`,
    )
    toast.success('Report exported', 'Five sheets written to Excel.')
  }

  return (
    <div>
      <PageHeader
        title={t("Reports")}
        description={t("Sales, GST, margin and category performance for any date range — all computed from the bills stored in this browser.")}
        actions={
          <>
            <Button variant="secondary" size="sm" icon={Download} onClick={() => { exportSales(filtered, customers); toast.success('Sales exported', `${filtered.length} bills downloaded.`) }}>{t("Sales Excel")}</Button>
            <Button variant="secondary" size="sm" icon={Download} onClick={() => { exportDailySales(filtered); toast.success('Daily summary exported', 'Excel file downloaded.') }}>{t("Daily Excel")}</Button>
            <Button variant="primary" size="sm" icon={BarChart3} onClick={exportWorkbook}>{t("Full report")}</Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap gap-1.5">
        {[
          { key: 'overview', label: 'Overview', icon: BarChart3 },
          { key: 'items', label: 'Item sales', icon: PackageSearch },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={cx(
              'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-colors',
              tab === item.key
                ? 'border-brand-700 bg-brand-700 text-white'
                : 'border-line bg-white text-slate-600 hover:bg-slate-50',
            )}
            aria-pressed={tab === item.key}
          >
            <item.icon className="h-3.5 w-3.5" />
            {t(item.label)}
          </button>
        ))}
      </div>

      {tab === 'items' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label={t("Units sold")} value={fmtQty(itemTotals.qty)} icon={PackageSearch} accent="blue" hint={`${itemTotals.items} products sold`} />
            <StatCard label={t("Item sales")} value={fmtINRCompact(itemTotals.revenue)} icon={IndianRupee} hint={`${summary.bills} bills in range`} />
            <StatCard label={t("Item discounts")} value={fmtINRCompact(itemTotals.discount)} icon={Percent} accent="gold" hint={t("Line-level reductions")} />
            <StatCard label={t("Gross profit")} value={fmtINRCompact(itemTotals.profit)} icon={TrendingUp} accent="brand" hint={`${itemTotals.margin}% margin`} />
          </div>

          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
              <div>
                <h3 className="text-[14px] font-semibold text-slate-900">{t("Item sales report")}</h3>
                <p className="text-[11.5px] text-slate-500">{t("Units, revenue and margin for every product sold in the selected range")}</p>
              </div>
              <SearchInput
                value={itemQuery}
                onChange={setItemQuery}
                placeholder={t("Search item, SKU or category…")}
                className="w-full sm:w-72"
              />
            </div>
            {itemRows.length === 0 ? (
              <EmptyState
                icon={PackageSearch}
                title={byProduct.length ? 'No item matches this search' : 'No item sales in this range'}
                description={byProduct.length ? 'Clear the search to see every product.' : 'Pick a wider date range or record a bill.'}
                compact
              />
            ) : (
              <div className="overflow-auto">
                <table className="table-shell">
                  <thead>
                    <tr>
                      <th>{t("Item")}</th>
                      <th className="text-center">{t("Bills")}</th>
                      <th className="text-center">{t("Units")}</th>
                      <th className="text-right">{t("Discount")}</th>
                      <th className="text-right">{t("Tax")}</th>
                      <th className="text-right">{t("Revenue")}</th>
                      <th className="text-right">{t("Profit")}</th>
                      <th className="text-right">{t("Margin")}</th>
                      <th className="text-right">{t("Share")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {itemRows.map((row) => (
                      <tr key={row.productId}>
                        <td>
                          <p className="text-[12px] font-medium text-slate-800">{row.name}</p>
                          <p className="text-[10px] text-slate-400">{t(row.category)} · {row.sku}</p>
                        </td>
                        <td className="num text-center text-[11.5px] text-slate-500">{row.bills}</td>
                        <td className="num text-center text-[11.5px]">{fmtQty(row.qty)}</td>
                        <td className="num text-right text-[11.5px] text-slate-600">{row.discount ? `−${fmtINR(row.discount)}` : '—'}</td>
                        <td className="num text-right text-[11.5px] text-slate-500">{fmtINR(row.tax)}</td>
                        <td className="num text-right text-[12px] font-semibold">{fmtINR(row.revenue)}</td>
                        <td className={cx('num text-right text-[11.5px]', row.profit >= 0 ? 'text-brand-700' : 'text-rose-600')}>{fmtINR(row.profit)}</td>
                        <td className="text-right text-[11px] text-slate-500">{row.margin}%</td>
                        <td className="text-right text-[11px] text-slate-500">
                          {itemTotals.revenue ? `${Math.round((row.revenue / itemTotals.revenue) * 1000) / 10}%` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-line bg-slate-50/60 font-semibold">
                      <td className="text-[12px]">{t("Range total")}</td>
                      <td className="text-center text-[11.5px]">{summary.bills}</td>
                      <td className="num text-center text-[11.5px]">{fmtQty(itemTotals.qty)}</td>
                      <td className="num text-right text-[11.5px]">{itemTotals.discount ? `−${fmtINR(itemTotals.discount)}` : '—'}</td>
                      <td className="num text-right text-[11.5px]">{fmtINR(itemTotals.tax)}</td>
                      <td className="num text-right text-[12px]">{fmtINR(itemTotals.revenue)}</td>
                      <td className="num text-right text-[11.5px]">{fmtINR(itemTotals.profit)}</td>
                      <td className="text-right text-[11px]">{itemTotals.margin}%</td>
                      <td className="text-right text-[11px]">100%</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
      <div className="card mb-4 flex flex-wrap items-end gap-3 p-3">
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => applyPreset(p.key)}
              className={cx(
                'rounded-full border px-3 py-1 text-[11.5px] font-medium transition-colors',
                preset === p.key ? 'border-brand-700 bg-brand-700 text-white' : 'border-line bg-white text-slate-600 hover:bg-slate-50',
              )}
            >
              {t(p.label)}
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <label className="text-[11px] font-medium text-slate-500" htmlFor="report-from">{t("From")}</label>
          <input id="report-from" type="date" className="input input-sm w-auto" value={from} onChange={(e) => { setFrom(e.target.value); setPreset('custom') }} />
          <label className="text-[11px] font-medium text-slate-500" htmlFor="report-to">{t("To")}</label>
          <input id="report-to" type="date" className="input input-sm w-auto" value={to} onChange={(e) => { setTo(e.target.value); setPreset('custom') }} />
          <span className="rounded-md bg-slate-100 px-2 py-1 text-[10.5px] font-medium text-slate-500">
            {summary.bills}{' '}{t("bills")}{rangeReturns.length ? t(` · ${rangeReturns.length} returns`) : ''}
          </span>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label={t("Revenue")}
          value={fmtINRCompact(summary.revenue)}
          icon={IndianRupee}
          hint={refunds ? `${fmtINR(summary.revenue)} billed · net ${fmtINR(summary.revenue - refunds)}` : `${fmtINR(summary.revenue)} incl. GST`}
        />
        <StatCard label={t("Bills")} value={fmtQty(summary.bills)} icon={ReceiptText} accent="blue" hint={`Avg ${fmtINR(summary.avgBill)}`} />
        <StatCard label={t("Taxable value")} value={fmtINRCompact(summary.taxable)} icon={Wallet} accent="slate" hint={`GST ${fmtINR(summary.tax)}`} />
        <StatCard label={t("Discounts")} value={fmtINRCompact(summary.discount)} icon={Percent} accent="gold" hint={t("Item + bill level")} />
        <StatCard label={t("Gross profit")} value={fmtINRCompact(summary.profit)} icon={TrendingUp} accent="brand" hint={`${summary.margin}% margin`} />
        <StatCard
          label={t("Peak hour")}
          value={peakHour?.label || '—'}
          icon={CalendarRange}
          accent="rose"
          hint={peakHour ? `${fmtINR(peakHour.revenue)} taken` : 'No sales in range'}
        />
      </div>

      {filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={BarChart3}
            title={t("No sales in this date range")}
            description={t("Pick a wider range or record a bill to populate the reports.")}
            action={<Button variant="secondary" size="sm" onClick={() => applyPreset('all')}>{t("Show all time")}</Button>}
          />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-3">
            <div className="card xl:col-span-2">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line px-4 py-3">
                <div>
                  <h3 className="text-[14px] font-semibold text-slate-900">{t("Daily revenue")}</h3>
                  <p className="text-[11.5px] text-slate-500">{t("Up to the last 45 selling days in range")}</p>
                </div>
                <div className="text-right">
                  <p className="num text-[13px] font-semibold text-slate-900">{fmtINR(summary.revenue)}</p>
                  <p className="text-[10.5px] text-slate-500">
                    {bestDay ? t(`Best day ${bestDay.date.slice(8, 10)}/${bestDay.date.slice(5, 7)} · ${fmtINR(bestDay.revenue)}`) : ''}
                  </p>
                </div>
              </div>
              <div className="h-[260px] px-2 pb-2 pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={daily} margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="reportFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#1f7565" stopOpacity={0.3} />
                        <stop offset="100%" stopColor="#1f7565" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#eef1f0" vertical={false} />
                    <XAxis dataKey="date" tickFormatter={(v) => `${v.slice(8, 10)}/${v.slice(5, 7)}`} tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                    <YAxis tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} width={50} />
                    <Tooltip content={<ChartTip />} />
                    <Area type="monotone" dataKey="revenueRupees" name="Revenue" stroke="#1f7565" strokeWidth={2} fill="url(#reportFill)" dot={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card">
              <div className="border-b border-line px-4 py-3">
                <h3 className="text-[14px] font-semibold text-slate-900">{t("Payment mix")}</h3>
                <p className="text-[11.5px] text-slate-500">{t("Split bills counted per tender")}</p>
              </div>
              <div className="px-4 py-3">
                <div className="h-[150px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={payments.map((p) => ({ ...p, value: p.amount / 100 }))} dataKey="value" nameKey="label" innerRadius={42} outerRadius={63} paddingAngle={2} strokeWidth={0}>
                        {payments.map((p, i) => (
                          <Cell key={p.key} fill={COLORS[i % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip content={<ChartTip />} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-1.5">
                  {payments.map((p, i) => (
                    <div key={p.key} className="flex items-center gap-2 text-[12px]">
                      <span className="h-2 w-2 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                      <span className="flex-1 text-slate-600">{t(p.label)}</span>
                      <span className="num font-semibold text-slate-900">{fmtINR(p.amount)}</span>
                      <span className="w-9 text-right text-[10.5px] text-slate-400">{p.pct}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <div className="card">
              <div className="border-b border-line px-4 py-3">
                <h3 className="text-[14px] font-semibold text-slate-900">{t("Monthly trend")}</h3>
                <p className="text-[11.5px] text-slate-500">{t("Last six months in range")}</p>
              </div>
              <div className="h-[240px] px-2 pb-2 pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthly} margin={{ top: 4, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="#eef1f0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 10.5, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} tick={{ fontSize: 10.5, fill: '#64748b' }} axisLine={false} tickLine={false} width={50} />
                    <Tooltip content={<ChartTip />} cursor={{ fill: '#1f7565', fillOpacity: 0.06 }} />
                    <Bar dataKey="revenueRupees" name="Revenue" fill="#1f7565" radius={[4, 4, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card">
              <div className="border-b border-line px-4 py-3">
                <h3 className="text-[14px] font-semibold text-slate-900">{t("Revenue by hour")}</h3>
                <p className="text-[11.5px] text-slate-500">{t("Helps plan counter staffing")}</p>
              </div>
              <div className="h-[240px] px-2 pb-2 pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={hourly} margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="#eef1f0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} width={50} />
                    <Tooltip content={<ChartTip />} />
                    <Line type="monotone" dataKey="revenueRupees" name="Revenue" stroke="#c99a3c" strokeWidth={2} dot={{ r: 2 }} activeDot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <div className="card">
              <div className="border-b border-line px-4 py-3">
                <h3 className="text-[14px] font-semibold text-slate-900">{t("Category performance")}</h3>
                <p className="text-[11.5px] text-slate-500">{t("Revenue share by department")}</p>
              </div>
              <div className="h-[260px] px-2 pb-2 pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byCategory.map((c) => ({ ...c, revenueRupees: c.revenue / 100 }))} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
                    <CartesianGrid stroke="#eef1f0" horizontal={false} />
                    <XAxis type="number" tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="category" width={110} tick={{ fontSize: 10.5, fill: '#475569' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<ChartTip />} cursor={{ fill: '#1f7565', fillOpacity: 0.06 }} />
                    <Bar dataKey="revenueRupees" name="Revenue" fill="#3b82a0" radius={[0, 4, 4, 0]} maxBarSize={18} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card">
              <div className="border-b border-line px-4 py-3">
                <h3 className="text-[14px] font-semibold text-slate-900">{t("Top products")}</h3>
                <p className="text-[11.5px] text-slate-500">{t("By revenue in the selected range")}</p>
              </div>
              <div className="overflow-auto">
                <table className="table-shell">
                  <thead>
                    <tr>
                      <th>{t("Product")}</th>
                      <th className="text-center">{t("Sold")}</th>
                      <th className="text-right">{t("Revenue")}</th>
                      <th className="text-right">{t("Profit")}</th>
                      <th className="text-right">{t("Margin")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {byProduct.slice(0, 8).map((p) => (
                      <tr key={p.productId}>
                        <td>
                          <p className="text-[12px] font-medium text-slate-800">{p.name}</p>
                          <p className="text-[10px] text-slate-400">{t(p.category)} · {p.sku}</p>
                        </td>
                        <td className="num text-center text-[11.5px]">{fmtQty(p.qty)}</td>
                        <td className="num text-right text-[12px] font-semibold">{fmtINR(p.revenue)}</td>
                        <td className={cx('num text-right text-[11.5px]', p.profit >= 0 ? 'text-brand-700' : 'text-rose-600')}>{fmtINR(p.profit)}</td>
                        <td className="text-right text-[11px] text-slate-500">{p.margin}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <div>
                <h3 className="text-[14px] font-semibold text-slate-900">{t("GST summary")}</h3>
                <p className="text-[11.5px] text-slate-500">{t("Tax collected by rate — useful for GSTR-1 prep")}</p>
              </div>
              <span className="num text-[13px] font-semibold text-slate-900">{fmtINR(summary.tax)}</span>
            </div>
            <div className="overflow-auto">
              <table className="table-shell">
                <thead>
                  <tr>
                    <th>{t("GST rate")}</th>
                    <th className="text-right">{t("Taxable value")}</th>
                    <th className="text-right">{t("CGST (half)")}</th>
                    <th className="text-right">{t("SGST (half)")}</th>
                    <th className="text-right">{t("Total tax")}</th>
                    <th className="text-right">{t("Gross")}</th>
                  </tr>
                </thead>
                <tbody>
                  {gst.map((g) => (
                    <tr key={g.rate}>
                      <td className="font-medium">{g.rate}%</td>
                      <td className="num text-right">{fmtINR(g.taxable)}</td>
                      <td className="num text-right text-slate-600">{fmtINR(Math.round(g.tax / 2))}</td>
                      <td className="num text-right text-slate-600">{fmtINR(g.tax - Math.round(g.tax / 2))}</td>
                      <td className="num text-right font-semibold">{fmtINR(g.tax)}</td>
                      <td className="num text-right">{fmtINR(g.gross)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-line bg-slate-50/60 px-4 py-2 text-[11px] text-slate-500">{t("Displayed as CGST + SGST because the store sells intra-state. Period")}{' '}{from ? formatDate(from) : 'start'} – {to ? formatDate(to) : 'today'}.
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  )
}
