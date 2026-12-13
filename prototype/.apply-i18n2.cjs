const fs = require('fs')
const path = require('path')
const ROOT = 'D:/Startup projects/POS/prototype/src'

const edits = [
  ['pages/Products.jsx',
    '<span className={`${STOCK_META[st].className} !px-1.5 !py-0`}>{STOCK_META[st].label}</span>',
    '<span className={`${STOCK_META[st].className} !px-1.5 !py-0`}>{t(STOCK_META[st].label)}</span>'],
  ['pages/Products.jsx',
    '<option key={c}>{c}</option>',
    '<option key={c}>{t(c)}</option>'],
  ['pages/Categories.jsx',
    "<p className=\"text-[10.5px] text-slate-400\">{c.description || 'No description'}</p>",
    "<p className=\"text-[10.5px] text-slate-400\">{t(c.description || 'No description')}</p>"],
  ['pages/SalesHistory.jsx',
    "c?.name || 'Customer not recorded'",
    "c?.name || t('Customer not recorded')"],
  ['pages/SalesHistory.jsx',
    "c?.phone || 'No customer details'",
    "c?.phone || t('No customer details')"],
  ['pages/Expenses.jsx',
    'text-slate-700">{expense.category_name}</span>',
    'text-slate-700">{t(expense.category_name)}</span>'],
  ['pages/Expenses.jsx',
    '<p className="text-[10.5px] text-slate-400">{item.category_name}</p>',
    '<p className="text-[10.5px] text-slate-400">{t(item.category_name)}</p>'],
  ['pages/CashBank.jsx',
    '<span className="text-[11px] text-slate-400">{entry.method}</span>',
    '<span className="text-[11px] text-slate-400">{t(entry.method)}</span>'],
]

for (const [rel, from, to] of edits) {
  const file = path.join(ROOT, rel)
  const src = fs.readFileSync(file, 'utf8')
  const count = src.split(from).length - 1
  if (!count) { console.log(`MISS ${rel}: ${from.slice(0, 60)}`); continue }
  fs.writeFileSync(file, src.split(from).join(to), 'utf8')
  console.log(`ok   ${rel} x${count}`)
}
