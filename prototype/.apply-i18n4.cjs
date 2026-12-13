const fs = require('fs')
const path = require('path')
const ROOT = 'D:/Startup projects/POS/prototype/src'

const edits = [
  ['pages/CashBank.jsx',
    'text-slate-700">{entry.kind}</span>',
    'text-slate-700">{t(entry.kind)}</span>'],
  ['pages/ExcelImportExport.jsx',
    '<td className="text-[11.5px] text-slate-600">{d.category}</td>',
    '<td className="text-[11.5px] text-slate-600">{t(d.category)}</td>'],
  ['pages/Payments.jsx',
    '<Badge tone={payment.account === \'cash\' ? \'gold\' : \'blue\'}>{payment.method}</Badge>',
    '<Badge tone={payment.account === \'cash\' ? \'gold\' : \'blue\'}>{t(payment.method)}</Badge>'],
  ['pages/Reports.jsx',
    '<p className="text-[10px] text-slate-400">{row.category} · {row.sku}</p>',
    '<p className="text-[10px] text-slate-400">{t(row.category)} · {row.sku}</p>'],
  ['pages/Reports.jsx',
    '<p className="text-[10px] text-slate-400">{p.category} · {p.sku}</p>',
    '<p className="text-[10px] text-slate-400">{t(p.category)} · {p.sku}</p>'],
  ['pages/HomeParties.jsx',
    '<span className="text-[12px] text-slate-700">{row.party}</span>',
    '<span className="text-[12px] text-slate-700">{t(row.party)}</span>'],
]

for (const [rel, from, to] of edits) {
  const file = path.join(ROOT, rel)
  const src = fs.readFileSync(file, 'utf8')
  const count = src.split(from).length - 1
  if (!count) { console.log(`MISS ${rel}: ${from.slice(0, 70)}`); continue }
  fs.writeFileSync(file, src.split(from).join(to), 'utf8')
  console.log(`ok   ${rel} x${count}`)
}
