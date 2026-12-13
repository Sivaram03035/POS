const fs = require('fs')
const path = require('path')
const ROOT = 'D:/Startup projects/POS/prototype/src'

const simple = [
  ['pages/Reports.jsx', '              {p.label}\n', '              {t(p.label)}\n'],
  ['pages/Reports.jsx', '<span className="flex-1 text-slate-600">{p.label}</span>', '<span className="flex-1 text-slate-600">{t(p.label)}</span>'],
  ['pages/Inventory.jsx', '<m.icon className="h-4 w-4" /> {m.label}', '<m.icon className="h-4 w-4" /> {t(m.label)}'],
  ['pages/Products.jsx', 'text-slate-500">{s.label}</p>', 'text-slate-500">{t(s.label)}</p>'],
  ['pages/HomeParties.jsx', '                {entry.label}\n', '                {t(entry.label)}\n'],
  ['pages/HomeParties.jsx', '                    {action.label}\n', '                    {t(action.label)}\n'],
  ['pages/HomeParties.jsx', '                  {entry.label}\n', '                  {t(entry.label)}\n'],
  ['pages/Dashboard.jsx', '<span className="flex-1 text-slate-600">{p.label}</span>', '<span className="flex-1 text-slate-600">{t(p.label)}</span>'],
  ['pages/SalesHistory.jsx', '                {r.label}\n', '                {t(r.label)}\n'],
  ['pages/SalesHistory.jsx', '                    {m.label}\n', '                    {t(m.label)}\n'],
  ['pages/SalesReturns.jsx', '<m.icon className="h-3.5 w-3.5" /> {m.label}', '<m.icon className="h-3.5 w-3.5" /> {t(m.label)}'],
  ['pages/Expenses.jsx', '                {entry.label}\n', '                {t(entry.label)}\n'],
  ['pages/Expenses.jsx', '                  {entry.label}\n', '                  {t(entry.label)}\n'],
  ['components/modals/PaymentModal.jsx', '              {m.label}\n', '              {t(m.label)}\n'],
  ['components/modals/PaymentModal.jsx', '                  {q.label}\n', '                  {t(q.label)}\n'],
  ['components/modals/PaymentModal.jsx', "description={customerName ? `Billing to ${customerName}` : 'Select a customer before payment'}", "description={customerName ? t('Billing to {name}').replace('{name}', customerName) : t('Select a customer before payment')}"],
  ['components/modals/PaymentModal.jsx', "{method === 'debt' ? 'Record credit sale' : 'Complete sale'} · {fmtINR(payableTotal)}", "{t(method === 'debt' ? 'Record credit sale' : 'Complete sale')} · {fmtINR(payableTotal)}"],
  ['pages/Documents.jsx', '                  {option.label}\n', '                  {t(option.label)}\n'],
  ['pages/Documents.jsx', 'description={`${config.description} Documents here never move stock or post to the ledgers.`}', "description={t('{description} Documents here never move stock or post to the ledgers.').replace('{description}', config.description || '')}"],
  ['pages/HomeParties.jsx', "        title={editing ? 'Edit party' : 'New party'}", "        title={t(editing ? 'Edit party' : 'New party')}"],
  ['pages/HomeParties.jsx', "              {editing ? 'Save changes' : 'Add party'}", "              {t(editing ? 'Save changes' : 'Add party')}"],
  ['pages/ExcelImportExport.jsx', '                    toast.success(`${e.label} exported`, \'Excel file downloaded.\')', "                    toast.success(t('{name} exported').replace('{name}', t(e.label)), t('Excel file downloaded.'))"],
  ['pages/ExcelImportExport.jsx', '<p className="text-[12.5px] font-semibold text-slate-800">{e.label}</p>', '<p className="text-[12.5px] font-semibold text-slate-800">{t(e.label)}</p>'],
  ['pages/ExcelImportExport.jsx', '<p className="truncate text-[10.5px] text-slate-400">{e.description}</p>', '<p className="truncate text-[10.5px] text-slate-400">{t(e.description)}</p>'],
]

for (const [rel, from, to] of simple) {
  const file = path.join(ROOT, rel)
  const src = fs.readFileSync(file, 'utf8')
  const count = src.split(from).length - 1
  if (!count) { console.log(`MISS ${rel}: ${from.slice(0, 50)}`); continue }
  fs.writeFileSync(file, src.split(from).join(to), 'utf8')
  console.log(`ok   ${rel} x${count}: ${from.slice(0, 40).replace(/\n/g, '')}`)
}

/* Map params named `t` shadow the translation helper — rename them. */
const renames = [
  ['pages/Reports.jsx', 223, 238],
  ['pages/Inventory.jsx', 273, 284],
  ['pages/ExcelImportExport.jsx', 307, 321],
]
for (const [rel, start, end] of renames) {
  const file = path.join(ROOT, rel)
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/)
  for (let i = start - 1; i < end; i += 1) {
    lines[i] = lines[i]
      .replace(/\.map\(\(t\) => \(/, '.map((item) => (')
      .replace(/\{t\.key\}/g, '{item.key}')
      .replace(/\bt\.key\b/g, 'item.key')
      .replace(/<t\.icon/g, '<item.icon')
      .replace(/\{t\.label\}/g, '{t(item.label)}')
  }
  fs.writeFileSync(file, lines.join('\n'), 'utf8')
  console.log(`renamed ${rel} ${start}-${end}`)
}
