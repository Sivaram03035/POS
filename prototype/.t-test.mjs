import { t, setLanguage } from './src/utils/language.js'

setLanguage('ta')
const samples = [
  '3 bills · avg ₹500',
  '14 Dec 2026 (Mon)',
  'Remove Anitha Store',
  'Open EST-0001',
  'Search estimate…',
  'Estimate register',
  'New Estimate',
  'Bill completed',
  'Bill saved.',
  'Estimate saved.',
  'PRS-001 · Asset Items saved.',
  'Only 3 Piece left.',
  `${'5'} overdue by more than a week`,
  ' · 12 overdue by more than a week',
  ' · 2 returns',
  '19 in stock',
  'Maximum available quantity in bill',
  'Choose a customer.',
  'Choose a supplier.',
  'Sale receipt',
  'CARD',
  'Card',
  'Completed',
]
for (const s of samples) console.log(JSON.stringify(s), '->', JSON.stringify(t(s)))
