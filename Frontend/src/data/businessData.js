/**
 * Domain constants shared by the store and the billing/income screens.
 *
 * Payment types and expense categories are legitimate business configuration,
 * not demo data. They are used as fallbacks until the backend supplies the
 * store's real state.
 */
import { nowISO } from '../utils/date.js'

export const DEFAULT_PAYMENT_TYPES = [
  { id: 'pt-cash', name: 'Cash', account: 'cash', created_at: nowISO() },
  { id: 'pt-upi', name: 'UPI', account: 'bank', created_at: nowISO() },
  { id: 'pt-card', name: 'Card', account: 'bank', created_at: nowISO() },
  { id: 'pt-bank', name: 'Bank Transfer', account: 'bank', created_at: nowISO() },
  { id: 'pt-cheque', name: 'Cheque', account: 'bank', created_at: nowISO() },
]

export const DEFAULT_EXPENSE_CATEGORIES = [
  { id: 'ec-electric', name: 'Electric Current', color: 'gold', created_at: nowISO() },
  { id: 'ec-manufacturing', name: 'Manufacturing Expense', color: 'blue', created_at: nowISO() },
  { id: 'ec-petrol', name: 'Petrol', color: 'rose', created_at: nowISO() },
  { id: 'ec-rent', name: 'Rent', color: 'brand', created_at: nowISO() },
  { id: 'ec-salary', name: 'Salary', color: 'slate', created_at: nowISO() },
  { id: 'ec-tea', name: 'Tea', color: 'gold', created_at: nowISO() },
  { id: 'ec-transport', name: 'Transport', color: 'blue', created_at: nowISO() },
  { id: 'ec-office', name: 'Office Supplies', color: 'slate', custom: true, created_at: nowISO() },
  { id: 'ec-internet', name: 'Internet & Phone', color: 'brand', custom: true, created_at: nowISO() },
]

export const INCOME_CATEGORIES = [
  'Commission',
  'Interest',
  'Rent Received',
  'Scrap Sale',
  'Other Income',
]
