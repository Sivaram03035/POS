const fs = require('fs')
const path = require('path')
const ROOT = 'D:/Startup projects/POS/prototype/src'

const edits = [
  // ---- Inventory ----
  ['pages/Inventory.jsx',
    '>{STOCK_META[stockStatus(p, settings)].label}</span>',
    '>{t(STOCK_META[stockStatus(p, settings)].label)}</span>'],
  ['pages/Inventory.jsx',
    '{p.product_id} · {p.unit}',
    '{p.product_id} · {t(p.unit)}'],
  ['pages/Inventory.jsx',
    '<span className="text-[12px] text-slate-600">{p.category}</span>',
    '<span className="text-[12px] text-slate-600">{t(p.category)}</span>'],
  ['pages/Inventory.jsx',
    "{e.status === 'expired' ? 'Expired' : relativeDays(p.expiry_date)}",
    "{t(e.status === 'expired' ? 'Expired' : relativeDays(p.expiry_date))}"],
  ['pages/Inventory.jsx',
    'hint={`Stock after adjustment: ${fmtQty(adjustAfter)} ${adjusting.unit}`}',
    'hint={t(`Stock after adjustment: ${fmtQty(adjustAfter)} ${adjusting.unit}`)}'],
  ['pages/Inventory.jsx',
    "description={adjusting ? `${adjusting.product_id} · currently ${fmtQty(adjusting.stock)} ${adjusting.unit}` : ''}",
    "description={adjusting ? t(`${adjusting.product_id} · currently ${fmtQty(adjusting.stock)} ${adjusting.unit}`) : ''}"],
  ['pages/Inventory.jsx',
    'hint={`${fmtQty(summary.units)} units across ${summary.skus} SKUs`}',
    'hint={t(`${fmtQty(summary.units)} units across ${summary.skus} SKUs`)}'],

  // ---- Products ----
  ['pages/Products.jsx',
    'text-slate-600">{p.unit}</span>',
    'text-slate-600">{t(p.unit)}</span>'],
  ['pages/Products.jsx',
    "['Stock on hand', `${fmtQty(detail.stock)} ${detail.unit}`]",
    "['Stock on hand', `${fmtQty(detail.stock)} ${t(detail.unit)}`]"],
  ['pages/Products.jsx',
    '{STOCK_META[stockStatus(detail, settings)].label}',
    '{t(STOCK_META[stockStatus(detail, settings)].label)}'],
  ['pages/Products.jsx',
    'text-slate-400">{k}</dt>',
    'text-slate-400">{t(k)}</dt>'],

  // ---- Dashboard ----
  ['pages/Dashboard.jsx',
    '{p.category}{\' \'}{t("· min")}',
    '{t(p.category)}{\' \'}{t("· min")}'],

  // ---- Settings ----
  ['pages/Settings.jsx',
    '<dt className="flex-1 text-slate-500">{label}</dt>',
    '<dt className="flex-1 text-slate-500">{t(label)}</dt>'],

  // ---- Billing ----
  ['pages/Billing.jsx',
    '{p.product_id} · {p.unit}',
    '{p.product_id} · {t(p.unit)}'],
  ['pages/Billing.jsx',
    '${fmtQty(p.stock)} ${p.unit}',
    '${fmtQty(p.stock)} ${t(p.unit)}'],
  ['pages/Billing.jsx',
    "{l.product.barcode} · {l.product.unit}{' '}",
    "{l.product.barcode} · {t(l.product.unit)}{' '}"],
  ['pages/Billing.jsx',
    "?.name || 'Customer'}",
    "?.name || t('Customer')}"],
  ['pages/Billing.jsx',
    "{ key: 'footer', label: 'Thank-you & terms' }",
    "{ key: 'footer', label: t('Thank-you & terms') }"],

  // ---- SalesReturns ----
  ['pages/SalesReturns.jsx',
    '{fmtQty(it.qty)} {it.unit} ·',
    '{fmtQty(it.qty)} {t(it.unit)} ·'],
  ['pages/SalesReturns.jsx',
    "? `${sale.invoice_no} · ${saleCustomer?.name || 'Customer not recorded'}` : 'Pick an invoice above to begin.'",
    "? t(`${sale.invoice_no} · ${saleCustomer?.name || t('Customer not recorded')}`) : t('Pick an invoice above to begin.')"],

  // ---- MobilePos ----
  ['pages/MobilePos.jsx',
    '{fmtQty(product.stock)} {product.unit}',
    '{fmtQty(product.stock)} {t(product.unit)}'],

  // ---- HomeParties ----
  ['pages/HomeParties.jsx',
    '{row.category} · {row.unit}',
    '{t(row.category)} · {t(row.unit)}'],
  ['pages/HomeParties.jsx',
    '{fmtQty(row.stock)} {row.unit}',
    '{fmtQty(row.stock)} {t(row.unit)}'],

  // ---- Expenses ----
  ['pages/Expenses.jsx',
    'value={topCategory ? topCategory.name : \'-\'}',
    "value={topCategory ? t(topCategory.name) : '-'}"],
  ['pages/Expenses.jsx',
    '<option key={category.id} value={category.id}>\n                  {category.name}',
    '<option key={category.id} value={category.id}>\n                  {t(category.name)}'],
  ['pages/Expenses.jsx',
    'text-slate-900">{category.name}</span>',
    'text-slate-900">{t(category.name)}</span>'],
  ['pages/Expenses.jsx',
    "(expense.items || [])[0]?.name || 'No item'",
    "(expense.items || [])[0]?.name || t('No item')"],

  // ---- Incomes ----
  ['pages/Incomes.jsx',
    '{ key: \'category\', header: \'Category\', cell: (income) => <span className="text-[12px] text-slate-700">{income.category}</span> }',
    '{ key: \'category\', header: \'Category\', cell: (income) => <span className="text-[12px] text-slate-700">{t(income.category)}</span> }'],
  ['pages/Incomes.jsx',
    '<option key={category} value={category}>\n                {category}',
    '<option key={category} value={category}>\n                {t(category)}'],
  ['pages/Incomes.jsx',
    '<option key={type.id} value={type.id}>\n                {type.name}',
    '<option key={type.id} value={type.id}>\n                {t(type.name)}'],

  // ---- ExpenseForm ----
  ['pages/ExpenseForm.jsx',
    '<option key={category.id} value={category.id}>\n                        {category.name}',
    '<option key={category.id} value={category.id}>\n                        {t(category.name)}'],
  ['pages/ExpenseForm.jsx',
    '<option key={type.id} value={type.id}>\n                        {type.name}',
    '<option key={type.id} value={type.id}>\n                        {t(type.name)}'],
  ['pages/ExpenseForm.jsx',
    '{chosenCategory?.name || \'—\'}',
    "{chosenCategory?.name ? t(chosenCategory.name) : '—'}"],
  ['pages/ExpenseForm.jsx',
    "effectivePayments.map((payment) => paymentTypes.find((t) => t.id === payment.typeId)?.name).filter(Boolean).join(' + ')",
    "effectivePayments.map((payment) => t(paymentTypes.find((type) => type.id === payment.typeId)?.name || '')).filter(Boolean).join(' + ')"],

  // ---- Payments ----
  ['pages/Payments.jsx',
    '<option key={type.id} value={type.id}>\n                {type.name}',
    '<option key={type.id} value={type.id}>\n                {t(type.name)}'],

  // ---- Debts ----
  ['pages/Debts.jsx',
    "customer?.name || 'Customer not recorded'",
    "customer?.name || t('Customer not recorded')"],
  ['pages/Debts.jsx',
    "customer?.phone || 'No phone on file'",
    "customer?.phone || t('No phone on file')"],
  ['pages/Debts.jsx',
    "{row.status === 'overdue' ? `Overdue ${row.overdue_days}d` : STATUS_META[row.status].label}",
    "{row.status === 'overdue' ? t(`Overdue ${row.overdue_days}d`) : t(STATUS_META[row.status].label)}"],
  ['pages/Debts.jsx',
    "? `${collecting.invoice_no} · ${customerById.get(collecting.customer_id)?.name || 'Customer not recorded'} · balance ${fmtINR(collecting.balance)}`",
    "? t(`${collecting.invoice_no} · ${customerById.get(collecting.customer_id)?.name || t('Customer not recorded')} · ${t('balance')} ${fmtINR(collecting.balance)}`)"],

  // ---- Reports ----
  ['pages/Reports.jsx',
    "{bestDay ? `Best day ${bestDay.date.slice(8, 10)}/${bestDay.date.slice(5, 7)} · ${fmtINR(bestDay.revenue)}` : ''}",
    "{bestDay ? t(`Best day ${bestDay.date.slice(8, 10)}/${bestDay.date.slice(5, 7)} · ${fmtINR(bestDay.revenue)}`) : ''}"],

  // ---- SalesHistory ----
  ['pages/SalesHistory.jsx',
    "s.payment.splits.map((x) => x.method).join(' + ')",
    "s.payment.splits.map((x) => t(x.method)).join(' + ')"],

  // ---- Customers ----
  ['pages/Customers.jsx',
    "c.gstin || c.email || 'No GSTIN'",
    "c.gstin || c.email || t('No GSTIN')"],

  // ---- Categories ----
  ['pages/Categories.jsx',
    'text-slate-900">{c.name}</p>',
    'text-slate-900">{t(c.name)}</p>'],

  // ---- Excel help copy ----
  ['pages/ExcelImportExport.jsx',
    '<p className="text-[12px] font-semibold text-slate-800">{title}</p>',
    '<p className="text-[12px] font-semibold text-slate-800">{t(title)}</p>'],
  ['pages/ExcelImportExport.jsx',
    '<p className="mt-0.5 text-[11.5px] leading-relaxed text-slate-500">{body}</p>',
    '<p className="mt-0.5 text-[11.5px] leading-relaxed text-slate-500">{t(body)}</p>'],

  // ---- Invoice footer copy ----
  ['components/common/InvoiceDocument.jsx',
    '<p className="font-medium text-slate-800">{settings.thankYouMessage}</p>',
    '<p className="font-medium text-slate-800">{t(settings.thankYouMessage, language)}</p>'],
  ['components/common/InvoiceDocument.jsx',
    '{!receipt && settings.terms ? <p className="mt-1 text-slate-500">{settings.terms}</p> : null}',
    '{!receipt && settings.terms ? <p className="mt-1 text-slate-500">{t(settings.terms, language)}</p> : null}'],

  // ---- Product form taxonomy ----
  ['components/modals/ProductFormModal.jsx',
    '<option key={u} value={u}>\n                {u}',
    '<option key={u} value={u}>\n                {t(u)}'],
]

let misses = 0
for (const [rel, from, to] of edits) {
  const file = path.join(ROOT, rel)
  const src = fs.readFileSync(file, 'utf8')
  const count = src.split(from).length - 1
  if (!count) {
    console.log(`MISS ${rel}: ${from.slice(0, 60).replace(/\n/g, '\\n')}`)
    misses += 1
    continue
  }
  fs.writeFileSync(file, src.split(from).join(to), 'utf8')
  console.log(`ok   ${rel} x${count}`)
}
console.log(`misses: ${misses}`)
