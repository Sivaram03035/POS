import { useMemo, useState } from 'react';
import { Check, Search, UserRound } from 'lucide-react';
import { cx } from '../../utils/cx.js';
import { t } from '../../utils/language.js';

/**
 * Search-first customer selector for screens outside the billing cart.
 * Shows a compact list of matches and the currently linked customer.
 */
export default function CustomerSelector({
  customers = [],
  value,
  onChange,
  language = 'en',
  label = 'Customer',
  placeholder = 'Search by name or phone',
  allowClear = true,
  className = '',
}) {
  const [query, setQuery] = useState('');
  const selected = customers.find((customer) => customer.id === value);

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return customers.slice(0, 8);
    return customers
      .filter((customer) => {
        const name = String(customer.name || '').toLowerCase();
        const phone = String(customer.phone || '').replace(/\D/g, '');
        const digits = needle.replace(/\D/g, '');
        return name.includes(needle) || (digits && phone.includes(digits));
      })
      .slice(0, 8);
  }, [customers, query]);

  return (
    <div className={cx('space-y-2', className)}>
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-pos-text-muted" />
        <input
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-label={label}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t(placeholder, language)}
          className="input input-sm pl-8"
        />
      </div>

      {selected ? (
        <div className="flex items-center gap-2 rounded-lg border border-pos-primary/20 bg-pos-primary-light/60 px-2.5 py-1.5">
          <UserRound className="h-3.5 w-3.5 shrink-0 text-pos-primary" />
          <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-pos-text-main">{selected.name}</span>
          {allowClear ? (
            <button
              type="button"
              onClick={() => onChange?.(null)}
              className="text-[10.5px] font-semibold text-pos-text-secondary hover:text-pos-text-main"
            >
              {t('Clear', language)}
            </button>
          ) : null}
        </div>
      ) : null}

      <ul className="max-h-56 overflow-y-auto rounded-lg border border-pos-border">
        {matches.length === 0 ? (
          <li className="px-3 py-3 text-center text-[11.5px] text-pos-text-muted">{t('No matching customers', language)}</li>
        ) : (
          matches.map((customer) => (
            <li key={customer.id}>
              <button
                type="button"
                onClick={() => onChange?.(customer.id)}
                className={cx(
                  'flex w-full items-center justify-between gap-2 border-b border-pos-border px-3 py-2 text-left transition-colors last:border-b-0 hover:bg-pos-primary-light',
                  selected?.id === customer.id && 'bg-pos-primary-light',
                )}
              >
                <span className="min-w-0">
                  <span className="block truncate text-[12px] font-semibold text-pos-text-main">{customer.name}</span>
                  <span className="block truncate text-[10.5px] text-pos-text-muted">
                    {customer.phone} · {customer.area || customer.address || t('Area not set', language)}
                  </span>
                </span>
                {selected?.id === customer.id ? <Check className="h-3.5 w-3.5 shrink-0 text-pos-primary" /> : null}
              </button>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
