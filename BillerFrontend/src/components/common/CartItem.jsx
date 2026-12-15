import { Minus, Plus, X } from 'lucide-react';
import { cx } from '../../utils/cx.js';
import { fmtINR, fmtQty } from '../../utils/currency.js';
import { t } from '../../utils/language.js';
import DiscountInput from './DiscountInput.jsx';

/**
 * A single line in the billing cart.
 * Exposes `data-cart-line` so keyboard shortcuts and tests can address it.
 */
export default function CartItem({
  line,
  index,
  language = 'en',
  error,
  lineTotal,
  quantityDraft,
  onQtyChange,
  onQtyCommit,
  onRemove,
  onDiscountChange,
}) {
  const product = line.product;
  const name = language === 'ta' && product.name_ta ? product.name_ta : product.name;
  const maxDiscounted = line.qty >= product.stock;

  return (
    <li className="px-4 py-3" data-cart-line={line.productId}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[12.5px] font-semibold text-pos-text-main">{name}</p>
          <p className="text-[10px] text-pos-text-muted">
            {product.barcode} · {t(product.unit, language)}
          </p>
        </div>
        <button
          type="button"
          onClick={onRemove}
          className="rounded p-1.5 text-pos-text-muted transition-colors hover:bg-pos-danger-bg hover:text-pos-danger"
          aria-label={t(`Remove ${name}`, language)}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center rounded-md border border-pos-border bg-pos-surface">
          <button
            type="button"
            className="flex h-8 w-8 items-center justify-center text-pos-text-muted transition-colors hover:bg-pos-primary-light hover:text-pos-primary disabled:cursor-not-allowed disabled:opacity-30"
            disabled={line.qty <= 1}
            onClick={() => onQtyChange(line.qty - 1)}
            aria-label={t('Decrease quantity', language)}
          >
            <Minus className="h-3 w-3" />
          </button>
          <input
            className="h-8 w-10 border-x border-pos-border bg-transparent text-center text-[12px] font-semibold text-pos-text-main focus:outline-none"
            value={quantityDraft ?? String(line.qty)}
            inputMode="decimal"
            onFocus={(event) => event.currentTarget.select()}
            onClick={(event) => event.currentTarget.select()}
            onChange={(event) => onQtyChange(event.target.value)}
            onBlur={onQtyCommit}
            onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
            aria-label={t('Quantity', language)}
          />
          <button
            type="button"
            className="flex h-8 w-8 items-center justify-center text-pos-text-muted transition-colors hover:bg-pos-primary-light hover:text-pos-primary disabled:cursor-not-allowed disabled:opacity-30"
            disabled={line.qty >= product.stock}
            onClick={() => onQtyChange(line.qty + 1)}
            aria-label={t('Increase quantity', language)}
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <DiscountInput
            mode={line.discountMode}
            value={line.discountValue}
            basis={(Number(product.selling_price) || 0) * (Number(line.qty) || 0)}
            label={t('Line discount', language)}
            toggleLabel={t('Switch discount between rupees and percent', language)}
            onChange={onDiscountChange}
            inputClassName="w-14 text-[11px]"
          />
          <p className="num w-20 text-right text-[12.5px] font-semibold text-pos-text-main">
            {fmtINR(lineTotal || 0)}
          </p>
        </div>
      </div>

      <div className="mt-1.5 flex items-center justify-between text-[10px]">
        <span className={cx(error ? 'font-medium text-pos-danger' : 'text-pos-text-muted')}>
          {error || t(maxDiscounted ? 'Maximum available quantity in bill' : `${fmtQty(product.stock)} in stock`, language)}
        </span>
        <span className="text-pos-text-muted">
          {fmtINR(product.selling_price)} × {fmtQty(line.qty) + (product.unit ? ` ${t(product.unit, language)}` : '')}
        </span>
      </div>
    </li>
  );
}
