import { cx } from '../../utils/cx.js';
import { t } from '../../utils/language.js';

/**
 * Horizontal category chips used above the billing catalogue.
 */
export default function CategoryFilter({ categories = [], value, onChange, language = 'en', className = '' }) {
  const all = ['All', ...categories];
  return (
    <div className={cx('flex gap-2 overflow-x-auto pb-0.5 scrollbar-none', className)} role="tablist" aria-label={t('Categories', language)}>
      {all.map((category) => {
        const active = category === value;
        return (
          <button
            key={category}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange?.(category)}
            className={cx(
              'shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors',
              active
                ? 'border-pos-primary bg-pos-primary text-white shadow-pos-sm'
                : 'border-pos-border bg-pos-surface text-pos-text-secondary hover:border-pos-primary/40 hover:bg-pos-primary-light hover:text-pos-primary',
            )}
          >
            {category === 'All' ? t('All', language) : t(category, language)}
          </button>
        );
      })}
    </div>
  );
}
