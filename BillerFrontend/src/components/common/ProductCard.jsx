import { Plus } from 'lucide-react';
import { cx } from '../../utils/cx.js';
import { fmtINR, fmtQty } from '../../utils/currency.js';
import { t } from '../../utils/language.js';

/**
 * Catalogue tile used by the billing product grid.
 * Shows the product name, SKU/unit, selling price, brand and a live stock
 * badge (out / low / in-stock).
 */
export default function ProductCard({ product, language = 'en', inCartQty = 0, onAdd, lowStockThreshold = 5 }) {
  const out = (product.stock ?? 0) <= 0;
  const low = !out && (product.stock ?? 0) <= (product.min_stock ?? lowStockThreshold);
  const name = language === 'ta' && product.name_ta ? product.name_ta : product.name;

  return (
    <button
      type="button"
      disabled={out}
      onClick={() => onAdd?.(product)}
      className={cx(
        'group relative flex flex-col rounded-xl border p-3 text-left transition-all',
        out
          ? 'border-pos-border bg-pos-surface/50 text-pos-text-muted cursor-not-allowed opacity-60'
          : 'border-pos-border bg-pos-surface hover:-translate-y-1 hover:border-pos-primary/50 hover:shadow-pos-md',
        inCartQty > 0 && !out && 'border-pos-primary bg-pos-primary/10',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="line-clamp-2 min-h-[40px] text-[13px] font-semibold leading-snug text-pos-text-main">{name}</p>
        {inCartQty > 0 ? (
          <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-pos-primary px-1.5 text-[10px] font-bold text-white shadow-pos-sm">
            {inCartQty}
          </span>
        ) : (
          <span className="flex h-6 w-6 items-center justify-center rounded-full border border-pos-border text-pos-text-muted opacity-0 transition-opacity group-hover:opacity-100">
            <Plus className="h-3 w-3" />
          </span>
        )}
      </div>
      <p className="mt-1.5 truncate text-[10.5px] text-pos-text-muted">
        {product.product_id} · {t(product.unit, language)}
      </p>
      <div className="mt-3 flex items-end justify-between gap-1.5">
        <p className="num text-[15px] font-semibold text-pos-text-main">{fmtINR(product.selling_price)}</p>
        <span
          className={cx(
            'rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-tight',
            out
              ? 'border-pos-danger/20 bg-pos-danger-bg text-pos-danger'
              : low
                ? 'border-pos-warning/20 bg-pos-warning-bg text-pos-warning'
                : 'border-pos-success/20 bg-pos-success-bg text-pos-success',
          )}
        >
          {out ? t('Out', language) : `${fmtQty(product.stock)} ${t(product.unit, language)}`}
        </span>
      </div>
      <p className="mt-1 text-[9.5px] font-medium uppercase tracking-[0.05em] text-pos-text-muted">{product.brand}</p>
    </button>
  );
}
