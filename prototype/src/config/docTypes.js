/**
 * Non-posting trade documents (estimates, orders, challans, debit notes).
 *
 * These are quotation / fulfilment documents: they carry prices and GST but
 * never move stock or touch the sales and purchase ledgers. Every type shares
 * the same register + form, only the label, prefix and party side differ.
 */
export const DOC_TYPES = {
  estimate: {
    key: 'estimate',
    label: 'Estimate / Quotation',
    short: 'Estimate',
    prefix: 'EST',
    party: 'customer',
    description: 'Price a customer before they confirm. Convert to a sale invoice when they approve.',
  },
  proforma: {
    key: 'proforma',
    label: 'Proforma Invoice',
    short: 'Proforma',
    prefix: 'PRO',
    party: 'customer',
    description: 'A provisional invoice used for advance payment or approval. It does not post revenue.',
  },
  'sale-order': {
    key: 'sale-order',
    label: 'Sale Order',
    short: 'Sale order',
    prefix: 'SO',
    party: 'customer',
    description: 'Confirmed customer order waiting to be fulfilled and invoiced.',
  },
  challan: {
    key: 'challan',
    label: 'Delivery Challan',
    short: 'Challan',
    prefix: 'DC',
    party: 'customer',
    description: 'Goods dispatched against an order. Stock is adjusted only when the invoice is raised.',
  },
  'purchase-order': {
    key: 'purchase-order',
    label: 'Purchase Order',
    short: 'Purchase order',
    prefix: 'PO',
    party: 'supplier',
    description: 'Order stock from a supplier before the bill arrives.',
  },
  'purchase-return': {
    key: 'purchase-return',
    label: 'Purchase Return / Debit Note',
    short: 'Debit note',
    prefix: 'DN',
    party: 'supplier',
    description: 'Send goods back to a supplier and record the debit against their account.',
  },
}

export function documentType(type) {
  return DOC_TYPES[type] || DOC_TYPES.estimate
}

export const DOC_TYPE_OPTIONS = Object.values(DOC_TYPES)
