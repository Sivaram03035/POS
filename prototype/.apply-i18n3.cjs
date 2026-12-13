const fs = require('fs')
const path = require('path')
const ROOT = 'D:/Startup projects/POS/prototype/src'

const edits = [
  ['pages/Products.jsx',
    '<p className="text-[12px] text-slate-700">{p.category}</p>',
    '<p className="text-[12px] text-slate-700">{t(p.category)}</p>'],
  ['pages/Products.jsx',
    'description={detail ? `${detail.product_id} · ${detail.category} · ${detail.brand}` : \'\'}',
    'description={detail ? `${detail.product_id} · ${t(detail.category)} · ${detail.brand}` : \'\'}'],
  ['pages/Settings.jsx',
    "<p className=\"mt-1 text-[11.5px] text-slate-700\">{UNITS.join(' · ')}</p>",
    "<p className=\"mt-1 text-[11.5px] text-slate-700\">{UNITS.map((u) => t(u)).join(' · ')}</p>"],
  ['pages/SalesReturns.jsx',
    "custById.get(r.customer_id)?.name || 'Customer not recorded'",
    "custById.get(r.customer_id)?.name || t('Customer not recorded')"],
  ['pages/SalesReturns.jsx',
    "c?.name || 'Customer not recorded'",
    "c?.name || t('Customer not recorded')"],
  ['pages/ExcelImportExport.jsx',
    '<dt className="text-slate-500">{k}</dt>',
    '<dt className="text-slate-500">{t(k)}</dt>'],
  ['pages/CashBank.jsx',
    '<span className="text-[12px] text-slate-600">{entry.party}</span>',
    '<span className="text-[12px] text-slate-600">{t(entry.party)}</span>'],
]

for (const [rel, from, to] of edits) {
  const file = path.join(ROOT, rel)
  const src = fs.readFileSync(file, 'utf8')
  const count = src.split(from).length - 1
  if (!count) { console.log(`MISS ${rel}: ${from.slice(0, 70)}`); continue }
  fs.writeFileSync(file, src.split(from).join(to), 'utf8')
  console.log(`ok   ${rel} x${count}`)
}
