import { cx } from '../../utils/cx.js';
import { fmtINR } from '../../utils/currency.js';
import { t } from '../../utils/language.js';
import DiscountInput from './DiscountInput.jsx';

/**
 * Order summary block for the billing cart: subtotal, item discount, bill
 * discount, round off and the prominent amount payable.
 */
export default function CartSummary({ totals, language = 'en', billDiscount, onBillDiscountChange, className = '' }) {
  return (
    <div className={cx('space-y-1.5 text-[12px]', className)}>
      <div className="flex justify-between text-pos-text-secondary">
        <span>{t('Subtotal', language)}</span>
        <span className="num">{fmtINR(totals.gross)}</span>
      </div>

      {totals.itemDiscount ? (
        <div className="flex justify-between text-pos-text-secondary">
          <span>
            {t('Item discount', language)}
            <span className="ml-1 text-[10px] text-pos-text-muted">
              {totals.gross ? Math.round((totals.itemDiscount / totals.gross) * 1000) / 10 : 0}%
            </span>
          </span>
          <span className="num">−{fmtINR(totals.itemDiscount)}</span>
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-2 text-pos-text-secondary">
        <span>
          {t('Overall discount', language)}
          {totals.billDiscount ? <span className="ml-1 text-[10px] text-pos-text-muted">{totals.billDiscountPct}%</span> : null}
        </span>
        <div className="flex items-center gap-2">
          {totals.billDiscount ? <span className="num text-[11px] text-pos-text-muted">−{fmtINR(totals.billDiscount)}</span> : null}
          <DiscountInput
            mode={billDiscount?.mode || 'pct'}
            value={billDiscount?.value || 0}
            basis={totals.subtotal}
            label={t('Bill discount', language)}
            onChange={onBillDiscountChange}
          />
        </div>
      </div>

      {totals.roundOff ? (
        <div className="flex justify-between text-pos-text-secondary">
          <span>{t('Round off', language)}</span>
          <span className="num">{totals.roundOff > 0 ? '+' : '−'}{fmtINR(Math.abs(totals.roundOff))}</span>
        </div>
      ) : null}

      <div className="mt-2 flex items-baseline justify-between border-t border-pos-border pt-2">
        <span className="text-[13px] font-semibold text-pos-text-main">{t('Amount payable', language)}</span>
        <span className="num text-[22px] font-bold text-pos-primary">{fmtINR(totals.total)}</span>
      </div>
    </div>
  );
}
