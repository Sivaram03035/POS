import { fmtINR, fmtQty } from '../../utils/currency.js'
import { formatDate, formatDateTime } from '../../utils/date.js'
import { paymentLabel } from '../../utils/invoice.js'
import { cx } from '../../utils/cx.js'
import { t } from '../../utils/language.js'

/** Printable invoice. `mode` switches between A4 invoice and 80mm receipt. */
export default function InvoiceDocument({ sale, settings, customer, mode = 'a4', options = {}, className = '' }) {
  if (!sale) return null
  const is58 = mode === 'receipt-58'
  const receipt = mode === 'receipt' || is58
  // Optional sections let the counter choose what goes into a shared PDF.
  const show = (key) => options[key] !== false
  const language = sale.document_language === 'ta' ? 'ta' : 'en'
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
  // Only used when the shop has not uploaded a logo, so the bill never shows
  // an empty gap where the mark should be.
  const initials = (settings.storeName || 'AT')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase() || 'AT'
  const logo = settings.storeLogo || ''
  const logoAlt = `${settings.storeName || 'Store'} logo`

  return (
    <div className={cx('sheet bg-pos-surface text-pos-text-main', className)}>
      <div className={cx('sheet-body', receipt ? (is58 ? 'mx-auto max-w-[58mm] px-1 py-1 text-[9px] leading-snug' : 'px-1 py-1 text-[10px] leading-snug') : 'p-8 text-[12px]')}>
        {/* header */}
        <div className={cx('flex items-start justify-between gap-6', receipt && 'flex-col items-center gap-1 text-center')}>
          <div className={cx(receipt && 'w-full')}>
            <div className={cx('flex items-center gap-3', receipt && 'justify-center')}>
              {logo ? (
                <img
                  src={logo}
                  alt={logoAlt}
                  className={cx(
                    'shrink-0 rounded border border-pos-border bg-pos-surface object-contain',
                    receipt ? 'h-8 w-8' : 'h-12 w-12',
                  )}
                />
              ) : (
                <div className={cx('flex items-center justify-center rounded bg-ink-900 font-semibold text-gold-400', receipt ? 'h-7 w-7 text-[10px]' : 'h-11 w-11 text-[14px]')}>
                  {initials}
                </div>
              )}
              <div>
                <p className={cx('font-semibold uppercase tracking-[0.12em]', receipt ? 'text-[12px]' : 'text-[16px]')}>
                  {settings.storeName}
                </p>
                <p className={cx('text-pos-text-secondary', receipt ? 'text-[9px]' : 'text-[11px]')}>{settings.tagline}</p>
              </div>
            </div>
            <p className={cx('mt-2 text-pos-text-secondary whitespace-pre-line', receipt ? 'text-[9px]' : 'text-[11px]')}>{settings.address}</p>
            <p className={cx('text-pos-text-secondary', receipt ? 'text-[9px]' : 'text-[11px]')}>
              Ph: {settings.phone}
            </p>
          </div>
          <div className={cx('text-right', receipt && 'w-full text-center')}>
            <p className={cx('font-semibold uppercase tracking-[0.22em] text-pos-text-secondary', receipt ? 'text-[10px]' : 'text-[12px]')}>
              {t('Invoice', language)}
            </p>
            <p className={cx('mt-1 font-semibold', receipt ? 'text-[12px]' : 'text-[15px]')}>{sale.invoice_no}</p>
            <p className={cx('text-pos-text-secondary', receipt ? 'text-[9px]' : 'text-[11px]')}>{formatDateTime(sale.date)}</p>
            <p className={cx('text-pos-text-secondary', receipt ? 'text-[9px]' : 'text-[11px]')}>
              {t('Cashier', language)}: {sale.cashier || settings.cashier}
            </p>
          </div>
        </div>

        <div className={cx('mt-4 flex items-start justify-between gap-4 border-y py-2 text-[11px]', receipt ? 'border-dashed text-[9px]' : 'border-pos-border')}>
          {show('customer') ? (
            <div>
              <p className="text-pos-text-secondary">{t('Billed to', language)}</p>
              <p className="font-semibold text-pos-text-main">{customer?.name || sale.customer_name || t('Customer not recorded', language)}</p>
              {customer?.phone ? <p className="text-pos-text-secondary">{customer.phone}</p> : null}
            </div>
          ) : (
            <span />
          )}
          <div className={cx('text-right text-pos-text-secondary', receipt && 'text-left')}>
            {show('payment') ? (
              <p>
                {t('Payment', language)}: <span className="font-semibold text-pos-text-main">{t(paymentLabel(sale.payment?.method), language)}</span>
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
              <tr className={cx('border-b text-left uppercase tracking-[0.04em] text-pos-text-secondary', receipt ? 'border-pos-border' : 'border-pos-border')}>
                <th className="py-1.5 pr-1 font-semibold">{t('Item', language)}</th>
                <th className="w-20 py-1.5 text-center font-semibold">{t('Qty', language)}</th>
                {show('prices') ? (
                  <>
                    <th className="w-16 py-1.5 text-right font-semibold">{t('Rate', language)}</th>
                    <th className="w-16 py-1.5 text-right font-semibold">{t('MRP', language)}</th>
                    <th className="w-20 py-1.5 text-right font-semibold">{t('Amount', language)}</th>
                  </>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {sale.items.map((it, i) => (
                <tr key={`${it.productId}-${i}`} className={cx('border-b', receipt ? 'border-dashed border-pos-border' : 'border-pos-border/60')}>
                  <td className="py-1.5 pr-1">
                    <p className="font-medium text-pos-text-main">{language === 'ta' && it.name_ta ? it.name_ta : it.name}</p>
                    {lineDiscountPct(it) > 0 ? (
                      <p className="text-[9.5px] text-pos-text-secondary">{`${lineDiscountPct(it)}% off`}</p>
                    ) : null}
                  </td>
                  <td className="py-1.5 text-center text-tabnum">
                    {fmtQty(it.qty) + (it.unit ? ` ${t(it.unit, language)}` : '')}
                  </td>
                  {show('prices') ? (
                    <>
                      <td className="py-1.5 text-right text-tabnum">{fmtINR(it.price)}</td>
                      <td className="py-1.5 text-right text-tabnum">{fmtINR(it.mrp || it.price)}</td>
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
            <div className={cx('w-full text-[11px]', receipt ? '' : 'max-w-[260px]')}>
              <div className="flex justify-between py-0.5">
                <span className="text-pos-text-secondary">{t('Subtotal', language)}</span>
                <span className="text-tabnum">{fmtINR(grossTotal)}</span>
              </div>
              {sale.item_discount ? (
                <div className="flex justify-between py-0.5">
                  <span className="text-pos-text-secondary">
                    {t('Item discount', language)}
                    <span className="ml-1 text-[9.5px] text-pos-text-muted">
                      ({pctLabel(sale.item_discount, grossTotal)})
                    </span>
                  </span>
                  <span className="text-tabnum">−{fmtINR(sale.item_discount)}</span>
                </div>
              ) : null}
              {sale.bill_discount ? (
                <div className="flex justify-between py-0.5">
                  <span className="text-pos-text-secondary">
                    {t('Bill discount', language)}
                    <span className="ml-1 text-[9.5px] text-pos-text-muted">({billDiscountPct}%)</span>
                  </span>
                  <span className="text-tabnum">−{fmtINR(sale.bill_discount)}</span>
                </div>
              ) : null}
              {sale.round_off ? (
                <div className="flex justify-between py-0.5">
                  <span className="text-pos-text-secondary">{t('Round off', language)}</span>
                  <span className="text-tabnum">
                    {sale.round_off > 0 ? '+' : '−'}
                    {fmtINR(Math.abs(sale.round_off))}
                  </span>
                </div>
              ) : null}
              <div className={cx('mt-1 flex items-baseline justify-between border-t pt-1.5', receipt ? 'border-pos-border' : 'border-slate-900')}>
                <span className="text-[12px] font-semibold">{t('Grand total', language)}</span>
                <span className={cx('font-semibold text-tabnum', receipt ? 'text-[13px]' : 'text-[15px]')}>{fmtINR(sale.total)}</span>
              </div>
              {show('payment') && sale.payment?.method === 'split' ? (
                <div className="mt-1 text-[9.5px] text-pos-text-secondary">
                  {sale.payment.splits.map((sp) => `${paymentLabel(sp.method)} ${fmtINR(sp.amount)}`).join(' + ')}
                </div>
              ) : null}
              {show('payment') && sale.payment?.method === 'cash' ? (
                <>
                  <div className="flex justify-between py-0.5 text-[10.5px]">
                    <span className="text-pos-text-secondary">{t('Cash received', language)}</span>
                    <span className="text-tabnum">{fmtINR(sale.payment.received)}</span>
                  </div>
                  <div className="flex justify-between py-0.5 text-[10.5px]">
                    <span className="text-pos-text-secondary">{t('Change due', language)}</span>
                    <span className="text-tabnum">{fmtINR(sale.payment.change)}</span>
                  </div>
                </>
              ) : null}
              {show('payment') && sale.payment?.method === 'debt' ? (
                <>
                  <div className="flex justify-between py-0.5 text-[10.5px]">
                    <span className="text-pos-text-secondary">{t('Paid now', language)}</span>
                    <span className="text-tabnum">{fmtINR(sale.amount_paid)}</span>
                  </div>
                  <div className="flex justify-between py-0.5 text-[10.5px] font-semibold text-pos-danger">
                    <span>{t('Balance due', language)}</span>
                    <span className="text-tabnum">{fmtINR(sale.balance_due)}</span>
                  </div>
                  {sale.due_date ? (
                    <div className="flex justify-between py-0.5 text-[10.5px]">
                      <span className="text-pos-text-secondary">{t('Due by', language)}</span>
                      <span className="text-tabnum">{formatDate(sale.due_date)}</span>
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>
          </div>
        ) : null}

        {show('footer') ? (
          <div className={cx('mt-4 border-t pt-2 text-center', receipt ? 'border-dashed text-[9px]' : 'border-pos-border text-[10.5px]')}>
            <p className="font-medium text-pos-text-main">{t(settings.thankYouMessage, language)}</p>
            {!receipt && settings.terms ? <p className="mt-1 text-pos-text-secondary">{t(settings.terms, language)}</p> : null}
            <p className="mt-1 text-pos-text-muted">{t('Invoice generated by', language)} {settings.storeName} POS</p>
          </div>
        ) : null}
      </div>
    </div>
  )
}
