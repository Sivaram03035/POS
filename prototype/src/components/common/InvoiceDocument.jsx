import { fmtINR, fmtQty } from '../../utils/currency.js'
import { formatDate, formatDateTime } from '../../utils/date.js'
import { paymentLabel } from '../../utils/invoice.js'
import { gstBreakdown } from '../../utils/gst.js'
import { cx } from '../../utils/cx.js'
import { t } from '../../utils/language.js'

/** Printable invoice. `mode` switches between A4 tax invoice and 80mm receipt. */
export default function InvoiceDocument({ sale, settings, customer, mode = 'a4', options = {}, className = '' }) {
  if (!sale) return null
  const receipt = mode === 'receipt'
  // Optional sections let the counter choose what goes into a shared PDF.
  const show = (key) => options[key] !== false
  const language = sale.document_language === 'ta' ? 'ta' : 'en'
  const rates = gstBreakdown(
    sale.items.map((it) => ({
      gstRate: it.gst_rate,
      finalTaxable: it.taxable,
      finalTax: it.tax,
    })),
  )
  const totalQty = sale.items.reduce((s, it) => s + it.qty, 0)
  // The printed bill shows every reduction as a percentage, however it was
  // keyed at the counter. Gross is derivable from the stored line prices.
  const grossTotal = Number.isFinite(Number(sale.gross_total))
    ? Number(sale.gross_total)
    : sale.items.reduce((s, it) => s + Math.round((Number(it.price) || 0) * (Number(it.qty) || 0)), 0)
  const pctLabel = (amount, base) => `${base ? Math.round((amount / base) * 1000) / 10 : 0}%`
  const lineDiscountPct = (it) => {
    const stored = Number(it.discount_pct)
    if (stored > 0) return stored
    const lineGross = Math.round((Number(it.price) || 0) * (Number(it.qty) || 0))
    return Number(it.discount_amount) > 0 && lineGross
      ? Math.round((Number(it.discount_amount) / lineGross) * 1000) / 10
      : 0
  }
  const billDiscountPct =
    sale.bill_discount_pct !== undefined && sale.bill_discount_pct !== null
      ? Number(sale.bill_discount_pct)
      : sale.bill_discount
        ? Math.round((sale.bill_discount / (sale.subtotal || 1)) * 1000) / 10
        : 0
  const initials = (settings.storeName || 'AT')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase() || 'AT'

  return (
    <div className={cx('sheet bg-white text-slate-900', className)}>
      <div className={cx('sheet-body', receipt ? 'px-1 py-1 text-[10px] leading-snug' : 'p-8 text-[12px]')}>
        {/* header */}
        <div className={cx('flex items-start justify-between gap-6', receipt && 'flex-col items-center gap-1 text-center')}>
          <div className={cx(receipt && 'w-full')}>
            <div className={cx('flex items-center gap-3', receipt && 'justify-center')}>
              <div className={cx('flex items-center justify-center rounded bg-ink-900 font-semibold text-gold-400', receipt ? 'h-7 w-7 text-[10px]' : 'h-11 w-11 text-[14px]')}>
                {initials}
              </div>
              <div>
                <p className={cx('font-semibold uppercase tracking-[0.12em]', receipt ? 'text-[12px]' : 'text-[16px]')}>
                  {settings.storeName}
                </p>
                <p className={cx('text-slate-500', receipt ? 'text-[9px]' : 'text-[11px]')}>{settings.tagline}</p>
              </div>
            </div>
            <p className={cx('mt-2 text-slate-600', receipt ? 'text-[9px]' : 'text-[11px]')}>{settings.address}</p>
            <p className={cx('text-slate-600', receipt ? 'text-[9px]' : 'text-[11px]')}>
              Ph: {settings.phone}
              {settings.gstin ? ` · GSTIN: ${settings.gstin}` : ''}
            </p>
          </div>
          <div className={cx('text-right', receipt && 'w-full text-center')}>
            <p className={cx('font-semibold uppercase tracking-[0.22em] text-slate-500', receipt ? 'text-[10px]' : 'text-[12px]')}>
              {t(sale.status === 'returned' ? 'Credit note' : 'Tax invoice', language)}
            </p>
            <p className={cx('mt-1 font-semibold', receipt ? 'text-[12px]' : 'text-[15px]')}>{sale.invoice_no}</p>
            <p className={cx('text-slate-500', receipt ? 'text-[9px]' : 'text-[11px]')}>{formatDateTime(sale.date)}</p>
            <p className={cx('text-slate-500', receipt ? 'text-[9px]' : 'text-[11px]')}>
              {t('Cashier', language)}: {sale.cashier || settings.cashier}
            </p>
          </div>
        </div>

        <div className={cx('mt-4 flex items-start justify-between gap-4 border-y py-2 text-[11px]', receipt ? 'border-dashed text-[9px]' : 'border-line')}>
          {show('customer') ? (
            <div>
              <p className="text-slate-500">{t('Billed to', language)}</p>
              <p className="font-semibold text-slate-900">{customer?.name || t('Customer not recorded', language)}</p>
              {customer?.phone ? <p className="text-slate-500">{customer.phone}</p> : null}
              {customer?.gstin ? <p className="text-slate-500">GSTIN: {customer.gstin}</p> : null}
            </div>
          ) : (
            <span />
          )}
          <div className={cx('text-right text-slate-500', receipt && 'text-left')}>
            {show('payment') ? (
              <p>
                {t('Payment', language)}: <span className="font-semibold text-slate-900">{t(paymentLabel(sale.payment?.method), language)}</span>
              </p>
            ) : null}
            <p>{t('Items', language)}: {sale.items.length}</p>
            <p>{t('Qty', language)}: {fmtQty(totalQty)}</p>
          </div>
        </div>

        {/* items */}
        {show('items') ? (
          <table className={cx('mt-3 w-full border-collapse', receipt ? 'text-[9px]' : 'text-[11.5px]')}>
            <thead>
              <tr className={cx('border-b text-left uppercase tracking-[0.04em] text-slate-500', receipt ? 'border-slate-300' : 'border-line')}>
                <th className="py-1.5 pr-1 font-semibold">{t('Item', language)}</th>
                <th className="w-20 py-1.5 text-center font-semibold">{t('Qty', language)}</th>
                {show('prices') ? (
                  <>
                    <th className="w-16 py-1.5 text-right font-semibold">{t('Rate', language)}</th>
                    <th className="w-12 py-1.5 text-right font-semibold">{t('Tax', language)}</th>
                    <th className="w-20 py-1.5 text-right font-semibold">{t('Amount', language)}</th>
                  </>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {sale.items.map((it, i) => (
                <tr key={`${it.productId}-${i}`} className={cx('border-b', receipt ? 'border-dashed border-slate-200' : 'border-line/60')}>
                  <td className="py-1.5 pr-1">
                    <p className="font-medium text-slate-900">{language === 'ta' && it.name_ta ? it.name_ta : it.name}</p>
                    <p className="text-[9.5px] text-slate-500">
                      {[it.barcode, lineDiscountPct(it) > 0 ? `${lineDiscountPct(it)}% off` : '', `GST ${it.gst_rate}%`].filter(Boolean).join(' · ')}
                    </p>
                  </td>
                  <td className="py-1.5 text-center text-tabnum">
                    {fmtQty(it.qty) + (it.unit ? ` ${t(it.unit, language)}` : '')}
                  </td>
                  {show('prices') ? (
                    <>
                      <td className="py-1.5 text-right text-tabnum">{fmtINR(it.price)}</td>
                      <td className="py-1.5 text-right text-tabnum">{fmtINR(it.tax)}</td>
                      <td className="py-1.5 text-right font-medium text-tabnum">{fmtINR(it.line_total)}</td>
                    </>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}

        {/* totals */}
        {show('prices') ? (
          <div className={cx('mt-3 flex gap-4', receipt ? 'flex-col' : 'justify-end')}>
            {!receipt && show('gst') ? (
              <div className="flex-1 self-start">
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-500">{t('GST summary', language)}</p>
                <table className="w-full border border-line text-[10.5px]">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-2 py-1 text-left font-semibold">{t('Rate', language)}</th>
                      <th className="px-2 py-1 text-right font-semibold">{t('Taxable', language)}</th>
                      <th className="px-2 py-1 text-right font-semibold">CGST</th>
                      <th className="px-2 py-1 text-right font-semibold">SGST</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rates.map((r) => {
                      const half = Math.round(r.tax / 2)
                      return (
                        <tr key={r.rate} className="border-t border-line/60">
                          <td className="px-2 py-1">{r.rate}%</td>
                          <td className="px-2 py-1 text-right text-tabnum">{fmtINR(r.taxable)}</td>
                          <td className="px-2 py-1 text-right text-tabnum">{fmtINR(half)}</td>
                          <td className="px-2 py-1 text-right text-tabnum">{fmtINR(r.tax - half)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
                <p className="mt-1 text-[9.5px] text-slate-400">Intra-state supply — CGST and SGST shown separately.</p>
              </div>
            ) : null}

            <div className={cx('w-full text-[11px]', receipt ? '' : 'max-w-[260px]')}>
              <div className="flex justify-between py-0.5">
                <span className="text-slate-500">{t('Subtotal', language)}</span>
                <span className="text-tabnum">{fmtINR(grossTotal)}</span>
              </div>
              {sale.item_discount ? (
                <div className="flex justify-between py-0.5">
                  <span className="text-slate-500">
                    {t('Item discount', language)}
                    <span className="ml-1 text-[9.5px] text-slate-400">
                      ({pctLabel(sale.item_discount, grossTotal)})
                    </span>
                  </span>
                  <span className="text-tabnum">−{fmtINR(sale.item_discount)}</span>
                </div>
              ) : null}
              {sale.bill_discount ? (
                <div className="flex justify-between py-0.5">
                  <span className="text-slate-500">
                    {t('Bill discount', language)}
                    <span className="ml-1 text-[9.5px] text-slate-400">({billDiscountPct}%)</span>
                  </span>
                  <span className="text-tabnum">−{fmtINR(sale.bill_discount)}</span>
                </div>
              ) : null}
              <div className="flex justify-between py-0.5">
                <span className="text-slate-500">{t('Taxable value', language)}</span>
                <span className="text-tabnum">{fmtINR(sale.taxable)}</span>
              </div>
              <div className="flex justify-between py-0.5">
                <span className="text-slate-500">{t('GST', language)}</span>
                <span className="text-tabnum">{fmtINR(sale.tax)}</span>
              </div>
              {sale.round_off ? (
                <div className="flex justify-between py-0.5">
                  <span className="text-slate-500">{t('Round off', language)}</span>
                  <span className="text-tabnum">
                    {sale.round_off > 0 ? '+' : '−'}
                    {fmtINR(Math.abs(sale.round_off))}
                  </span>
                </div>
              ) : null}
              <div className={cx('mt-1 flex items-baseline justify-between border-t pt-1.5', receipt ? 'border-slate-300' : 'border-slate-900')}>
                <span className="text-[12px] font-semibold">{t('Grand total', language)}</span>
                <span className={cx('font-semibold text-tabnum', receipt ? 'text-[13px]' : 'text-[15px]')}>{fmtINR(sale.total)}</span>
              </div>
            ) : null}
            {show('payment') && sale.payment?.method === 'split' ? (
              <div className="mt-1 text-[9.5px] text-slate-500">
                {sale.payment.splits.map((sp) => `${paymentLabel(sp.method)} ${fmtINR(sp.amount)}`).join(' + ')}
              </div>
            ) : null}
            {show('payment') && sale.payment?.method === 'cash' ? (
              <>
                <div className="flex justify-between py-0.5 text-[10.5px]">
                  <span className="text-slate-500">{t('Cash received', language)}</span>
                  <span className="text-tabnum">{fmtINR(sale.payment.received)}</span>
                </div>
                <div className="flex justify-between py-0.5 text-[10.5px]">
                  <span className="text-slate-500">{t('Change due', language)}</span>
                  <span className="text-tabnum">{fmtINR(sale.payment.change)}</span>
                </div>
              </>
            ) : null}
            {show('payment') && sale.payment?.method === 'debt' ? (
              <>
                <div className="flex justify-between py-0.5 text-[10.5px]">
                  <span className="text-slate-500">{t('Paid now', language)}</span>
                  <span className="text-tabnum">{fmtINR(sale.amount_paid)}</span>
                </div>
                <div className="flex justify-between py-0.5 text-[10.5px] font-semibold text-rose-700">
                  <span>{t('Balance due', language)}</span>
                  <span className="text-tabnum">{fmtINR(sale.balance_due)}</span>
                </div>
                {sale.due_date ? (
                  <div className="flex justify-between py-0.5 text-[10.5px]">
                    <span className="text-slate-500">{t('Due by', language)}</span>
                    <span className="text-tabnum">{formatDate(sale.due_date)}</span>
                  </div>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
        ) : null}

        {show('footer') ? (
          <div className={cx('mt-4 border-t pt-2 text-center', receipt ? 'border-dashed text-[9px]' : 'border-line text-[10.5px]')}>
            <p className="font-medium text-slate-800">{t(settings.thankYouMessage, language)}</p>
            {!receipt && settings.terms ? <p className="mt-1 text-slate-500">{t(settings.terms, language)}</p> : null}
            <p className="mt-1 text-slate-400">{t('Invoice generated by', language)} {settings.storeName} POS</p>
          </div>
        ) : null}
      </div>
    </div>
  )
}
