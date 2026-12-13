const fs = require('fs')
const path = require('path')
const ROOT = 'D:/Startup projects/POS/prototype/src'

const edits = [
  ['pages/Documents.jsx', 'aria-label={`Delete ${doc.doc_no}`}', "aria-label={t('Delete {name}').replace('{name}', doc.doc_no)}"],
  ['pages/Documents.jsx', "title={`Delete ${deleting?.doc_no || 'this document'}?`}", "title={t('Delete {name}?').replace('{name}', deleting?.doc_no || t('this document'))}"],
  ['pages/ExpenseForm.jsx', "title={`Delete ${expense?.voucher_no || 'this voucher'}?`}", "title={t('Delete {name}?').replace('{name}', expense?.voucher_no || t('this voucher'))}"],
  ['pages/HomeParties.jsx', 'aria-label={`Edit ${row.name}`}', "aria-label={t('Edit {name}').replace('{name}', row.name)}"],
  ['pages/HomeParties.jsx', 'aria-label={`Delete ${row.name}`}', "aria-label={t('Delete {name}').replace('{name}', row.name)}"],
  ['pages/Expenses.jsx', 'aria-label={`Edit ${expense.voucher_no}`}', "aria-label={t('Edit {name}').replace('{name}', expense.voucher_no)}"],
  ['pages/Expenses.jsx', 'aria-label={`Duplicate ${expense.voucher_no}`}', "aria-label={t('Duplicate {name}').replace('{name}', expense.voucher_no)}"],
  ['pages/Expenses.jsx', 'aria-label={`Delete ${expense.voucher_no}`}', "aria-label={t('Delete {name}').replace('{name}', expense.voucher_no)}"],
  ['pages/Expenses.jsx', "title={`Delete ${deleting?.voucher_no || 'this voucher'}?`}", "title={t('Delete {name}?').replace('{name}', deleting?.voucher_no || t('this voucher'))}"],
  ['pages/Incomes.jsx', 'aria-label={`Delete ${income.voucher_no}`}', "aria-label={t('Delete {name}').replace('{name}', income.voucher_no)}"],
  ['pages/Incomes.jsx', "title={`Delete ${deleting?.voucher_no || 'this receipt'}?`}", "title={t('Delete {name}?').replace('{name}', deleting?.voucher_no || t('this receipt'))}"],
  ['pages/Payments.jsx', 'aria-label={`Delete ${payment.voucher_no}`}', "aria-label={t('Delete {name}').replace('{name}', payment.voucher_no)}"],
  ['pages/Payments.jsx', "title={`Delete ${deleting?.voucher_no || 'this payment'}?`}", "title={t('Delete {name}?').replace('{name}', deleting?.voucher_no || t('this payment'))}"],
]

for (const [rel, from, to] of edits) {
  const file = path.join(ROOT, rel)
  const src = fs.readFileSync(file, 'utf8')
  if (!src.includes(from)) {
    console.log(`MISS ${rel}: ${from.slice(0, 50)}`)
    continue
  }
  fs.writeFileSync(file, src.split(from).join(to), 'utf8')
  console.log(`ok   ${rel}: ${from.slice(0, 40)}`)
}
