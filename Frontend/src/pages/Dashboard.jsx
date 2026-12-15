import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  IndianRupee,
  Package,
  Plus,
  ReceiptText,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore.js'
import { dashboardData } from '../services/reportService.js'
import { fmtINR, fmtINRCompact, fmtInt, fmtQty } from '../utils/currency.js'
import { formatDate } from '../utils/date.js'
import { paymentLabel, saleStatusMeta } from '../utils/invoice.js'
import { stockStatus } from '../services/inventoryService.js'
import PageHeader from '../components/common/PageHeader.jsx'
import StatCard from '../components/common/StatCard.jsx'
import Button from '../components/common/Button.jsx'
import Badge from '../components/common/Badge.jsx'
import EmptyState from '../components/common/EmptyState.jsx'
import { cx } from '../utils/cx.js'
import { t, productName } from '../utils/language.js'

const CHART_COLORS = ['#1f7565', '#c99a3c', '#3b82a0', '#a8556f']

function ChartTip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-pos-border bg-pos-surface p-3 shadow-pos-md">
      <p className="text-[11px] font-semibold text-pos-text-secondary">{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="num text-[12.5px] font-semibold text-pos-text-main">
          {p.name}: ₹{Number(p.value).toLocaleString('en-IN')}
        </p>
      ))}
    </div>
  )
}

function rupees(v) {
  return `₹${Number(v || 0).toLocaleString('en-IN')}`
}

export default function Dashboard() {
  const navigate = useNavigate()
  const sales = useAppStore((s) => s.sales)
  const products = useAppStore((s) => s.products)
  const customers = useAppStore((s) => s.customers)
  const purchases = useAppStore((s) => s.purchases)
  const returns = useAppStore((s) => s.returns)
  const settings = useAppStore((s) => s.settings)
  const language = settings.language || 'en'

  const data = useMemo(
    () => dashboardData({ sales, products, customers, purchases, returns, settings }),
    [sales, products, customers, purchases, returns, settings],
  )
  const totalStockUnits = products.reduce((s, p) => s + (Number(p.stock) || 0), 0)
  const paymentData = data.payments.filter((p) => p.amount > 0).map((p) => ({ ...p, value: p.amount / 100 }))
  const lowStock = data.lowStock.slice().sort((a, b) => a.stock - b.stock).slice(0, 6)

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Dashboard")}
        description={t("Live picture of today's trading, stock health and recent bills.")}
        actions={
          <>
            <Button variant="secondary" size="sm" icon={Package} onClick={() => navigate('/excel')}>
              {t("Import products")}
            </Button>
            <Button variant="primary" size="sm" icon={Plus} onClick={() => navigate('/billing')}>
              {t("Start a bill")}
            </Button>
          </>
        }
      />
      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11.5px] text-pos-text-muted">
        <span className="inline-flex items-center gap-1 rounded-md border border-pos-border bg-pos-surface px-2 py-1">
          <span className="h-1.5 w-1.5 rounded-full bg-pos-primary" />
          {formatDate(new Date(), { weekday: true })}
        </span>
        <span>{t("Counter:")}{' '}{settings.cashier}</span>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label={t("Today's sales")}
          value={fmtINRCompact(data.today.revenue)}
          icon={IndianRupee}
          change={data.comparedToYesterday}
          hint={`${fmtInt(data.todayBills)} bills · avg ${fmtINRCompact(data.today.avgBill)}`}
          onClick={() => navigate('/sales')}
        />
        <StatCard
          label={t("Total bills")}
          value={fmtInt(data.bills)}
          icon={ReceiptText}
          hint={`${fmtINRCompact(data.month.revenue)} this month`}
          accent="blue"
          onClick={() => navigate('/sales')}
        />
        <StatCard
          label={t("Products")}
          value={fmtInt(data.productCount)}
          icon={Package}
          hint={`${fmtQty(totalStockUnits)} units on hand`}
          accent="slate"
          onClick={() => navigate('/products')}
        />
        <StatCard
          label={t("Stock value")}
          value={fmtINRCompact(data.stockValue)}
          icon={Boxes}
          hint={t("At purchase cost")}
          accent="brand"
          onClick={() => navigate('/inventory')}
        />
        <StatCard
          label={t("Low stock")}
          value={fmtInt(lowStock.length ? data.lowStock.length : 0)}
          icon={AlertTriangle}
          hint={t("Needs replenishment")}
          accent="rose"
          onClick={() => navigate('/inventory?filter=low')}
        />
        <StatCard
          label={t("Customers")}
          value={fmtInt(data.customers)}
          icon={Users}
          hint={`${fmtInt(data.purchases)} purchases · ${fmtInt(data.returns)} returns`}
          accent="gold"
          onClick={() => navigate('/customers')}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        {/* Daily sales */}
        <div className="card xl:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-pos-border px-4 py-3">
            <div>
              <h3 className="text-[14px] font-semibold text-pos-text-main">{t("Daily sales")}</h3>
              <p className="text-[11.5px] text-pos-text-secondary">{t("Revenue for the last 14 days")}</p>
            </div>
            <div className="text-right">
              <p className="num text-[13px] font-semibold text-pos-text-main">{fmtINR(data.daily.reduce((s, d) => s + d.revenue, 0))}</p>
              <p className="text-[10.5px] text-pos-text-secondary">{t("14-day total")}</p>
            </div>
          </div>
          <div className="h-[248px] px-2 pb-2 pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.daily} margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1f7565" stopOpacity={0.24} />
                    <stop offset="100%" stopColor="#1f7565" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#eef1f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10.5, fill: '#64748b' }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                <YAxis tickFormatter={rupees} tick={{ fontSize: 10.5, fill: '#64748b' }} axisLine={false} tickLine={false} width={58} />
                <Tooltip content={<ChartTip />} cursor={{ stroke: '#1f7565', strokeOpacity: 0.25 }} />
                <Area type="monotone" dataKey="revenueRupees" name="Sales" stroke="#1f7565" strokeWidth={2} fill="url(#salesFill)" dot={false} activeDot={{ r: 4 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Payment methods */}
        <div className="card">
          <div className="border-b border-pos-border px-4 py-3">
            <h3 className="text-[14px] font-semibold text-pos-text-main">{t("Payment methods")}</h3>
            <p className="text-[11.5px] text-pos-text-secondary">{t("All recorded bills")}</p>
          </div>
          {paymentData.length ? (
            <div className="flex flex-col items-center gap-2 px-4 py-3">
              <div className="h-[150px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={paymentData} dataKey="value" nameKey="label" innerRadius={44} outerRadius={64} paddingAngle={2} strokeWidth={0}>
                      {paymentData.map((p, i) => (
                        <Cell key={p.key} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTip />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="w-full space-y-1.5">
                {data.payments.map((p, i) => (
                  <div key={p.key} className="flex items-center gap-2 text-[12px]">
                    <span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
                    <span className="flex-1 text-pos-text-secondary">{t(p.label)}</span>
                    <span className="num font-semibold text-pos-text-main">{fmtINR(p.amount)}</span>
                    <span className="w-9 text-right text-[10.5px] text-pos-text-muted">{p.pct}%</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <EmptyState icon={Wallet} title={t("No payments yet")} description={t("Payments appear here after your first bill.")} compact />
          )}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        {/* Monthly sales */}
        <div className="card">
          <div className="flex items-center justify-between border-b border-pos-border px-4 py-3">
            <div>
              <h3 className="text-[14px] font-semibold text-pos-text-main">{t("Monthly sales")}</h3>
              <p className="text-[11.5px] text-pos-text-secondary">{t("Last six months")}</p>
            </div>
            <TrendingUp className="h-4 w-4 text-pos-primary" />
          </div>
          <div className="h-[228px] px-2 pb-2 pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.monthly} margin={{ top: 4, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#eef1f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10.5, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={rupees} tick={{ fontSize: 10.5, fill: '#64748b' }} axisLine={false} tickLine={false} width={58} />
                <Tooltip content={<ChartTip />} cursor={{ fill: '#1f7565', fillOpacity: 0.06 }} />
                <Bar dataKey="revenueRupees" name="Sales" fill="#c99a3c" radius={[4, 4, 0, 0]} maxBarSize={30} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Top selling */}
        <div className="card">
          <div className="flex items-center justify-between border-b border-pos-border px-4 py-3">
            <div>
              <h3 className="text-[14px] font-semibold text-pos-text-main">{t("Top selling")}</h3>
              <p className="text-[11.5px] text-pos-text-secondary">{t("By revenue, all bills")}</p>
            </div>
            <Link to="/reports" className="text-[11.5px] font-semibold text-pos-primary hover:underline">{t("Reports")}</Link>
          </div>
          {data.topProducts.length ? (
            <ul className="divide-y divide-pos-border/60">
              {data.topProducts.map((p, i) => {
                const max = data.topProducts[0].revenue || 1
                return (
                  <li key={p.productId} className="flex items-center gap-3 px-4 py-2.5">
                    <span className={cx('flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold', i === 0 ? 'bg-pos-warning-bg text-pos-warning' : 'bg-pos-surface-elevated text-pos-text-muted')}>
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-medium text-pos-text-main">{productName(p, language)}</p>
                      <div className="mt-1 h-1 overflow-hidden rounded-full bg-pos-border">
                        <div className="h-full rounded-full bg-pos-primary" style={{ width: `${Math.max(6, (p.revenue / max) * 100)}%` }} />
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="num text-[12px] font-semibold text-pos-text-main">{fmtINR(p.revenue)}</p>
                      <p className="text-[10px] text-pos-text-muted">{fmtQty(p.qty)}{' '}{t("sold")}</p>
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : (
            <EmptyState icon={Package} title={t("No sales yet")} compact />
          )}
        </div>

        {/* Low stock */}
        <div className="card">
          <div className="flex items-center justify-between border-b border-pos-border px-4 py-3">
            <div>
              <h3 className="text-[14px] font-semibold text-pos-text-main">{t("Low stock")}</h3>
              <p className="text-[11.5px] text-pos-text-secondary">{t("Below minimum threshold")}</p>
            </div>
            <Link to="/inventory?filter=low" className="text-[11.5px] font-semibold text-pos-primary hover:underline">{t("View all")}</Link>
          </div>
          {lowStock.length ? (
            <ul className="divide-y divide-pos-border/60">
              {lowStock.map((p) => {
                const st = stockStatus(p, settings)
                return (
                  <li key={p.id} className="flex items-center gap-3 px-4 py-2.5">
                    <div className={cx('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', st === 'out' ? 'bg-pos-danger-bg text-pos-danger' : 'bg-pos-warning-bg text-pos-warning')}>
                      <AlertTriangle className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-medium text-pos-text-main">{productName(p, language)}</p>
                      <p className="text-[10.5px] text-pos-text-secondary">
                        {t(p.category)}{' '}{t("· min")}{' '}{p.min_stock}
                      </p>
                    </div>
                    <Badge tone={st === 'out' ? 'red' : 'gold'}>{fmtQty(p.stock)}{' '}{t("left")}</Badge>
                  </li>
                )
              })}
            </ul>
          ) : (
            <EmptyState icon={Boxes} title={t("Stock levels are healthy")} description={t("No product is below its minimum stock level.")} compact />
          )}
        </div>
      </div>

      {/* Recent transactions */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-pos-border px-4 py-3">
          <div>
            <h3 className="text-[14px] font-semibold text-pos-text-main">{t("Recent transactions")}</h3>
            <p className="text-[11.5px] text-pos-text-secondary">{t("Latest bills recorded on this counter")}</p>
          </div>
          <Link to="/sales" className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-pos-primary hover:underline">{t("Sales history")}{' '}<ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        {data.recent.length ? (
          <div className="overflow-auto">
            <table className="table-shell">
              <thead>
                <tr>
                  <th>{t("Invoice")}</th>
                  <th>{t("Date")}</th>
                  <th>{t("Customer")}</th>
                  <th className="text-center">{t("Items")}</th>
                  <th>{t("Payment")}</th>
                  <th className="text-right">{t("Amount")}</th>
                  <th>{t("Status")}</th>
                </tr>
              </thead>
              <tbody>
                {data.recent.map((s) => {
                  const meta = saleStatusMeta(s.status)
                  const cust = customers.find((c) => c.id === s.customer_id)
                  return (
                    <tr key={s.id} className="cursor-pointer" onClick={() => navigate(`/sales?invoice=${encodeURIComponent(s.invoice_no)}`)}>
                      <td className="font-mono text-[12px] font-semibold text-pos-text-main">{s.invoice_no}</td>
                      <td className="whitespace-nowrap text-[12px] text-pos-text-secondary">
                        {formatDate(s.date)} · {formatDate(s.date)}
                      </td>
                      <td className="max-w-[180px] truncate text-[12px]">{cust?.name || t('Customer not recorded')}</td>
                      <td className="text-center text-[12px]">{s.items.length}</td>
                      <td className="text-[12px] capitalize">{t(paymentLabel(s.payment?.method))}</td>
                      <td className="num text-right text-[12.5px] font-semibold text-pos-text-main">{fmtINR(s.total)}</td>
                      <td>
                        <Badge tone={meta.tone}>{t(meta.label)}</Badge>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={ReceiptText}
            title={t("No bills yet")}
            description={t("Create your first bill to populate the dashboard, sales history and reports.")}
            action={<Button variant="primary" size="sm" icon={Plus} onClick={() => navigate('/billing')}>{t("Start a bill")}</Button>}
          />
        )}
      </div>
    </div>
  )
}
