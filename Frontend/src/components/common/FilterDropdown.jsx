import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, SlidersHorizontal } from 'lucide-react';
import { cx } from '../../utils/cx.js';

/**
 * Single/multi select filter dropdown used by list screens.
 *
 * `options` shape: `{ value, label, count? }`
 */
export default function FilterDropdown({
  label = 'Filter',
  options = [],
  value,
  onChange,
  multiple = false,
  values = [],
  className = '',
  buttonClassName = '',
  align = 'left',
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const selected = multiple ? values : [value];

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const summary = multiple
    ? selected.length
      ? `${selected.length} selected`
      : label
    : options.find((option) => option.value === value)?.label || label;

  const toggle = (optionValue) => {
    if (!multiple) {
      onChange?.(optionValue);
      setOpen(false);
      return;
    }
    const next = selected.includes(optionValue)
      ? selected.filter((v) => v !== optionValue)
      : [...selected, optionValue];
    onChange?.(next);
  };

  return (
    <div ref={rootRef} className={cx('relative', className)}>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={cx(
          'inline-flex items-center gap-1.5 rounded-lg border border-pos-border bg-pos-surface px-3 py-1.5 text-[12.5px] font-medium text-pos-text-secondary shadow-pos-sm transition-colors hover:bg-pos-surface-elevated hover:text-pos-text-main',
          open && 'border-pos-primary/40 text-pos-primary',
          buttonClassName,
        )}
      >
        <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
        <span className="max-w-[160px] truncate">{summary}</span>
        <ChevronDown className={cx('h-3.5 w-3.5 shrink-0 transition-transform', open && 'rotate-180')} />
      </button>
      {open ? (
        <div
          role="listbox"
          aria-multiselectable={multiple || undefined}
          className={cx(
            'absolute z-50 mt-1.5 max-h-72 w-56 animate-scale-in overflow-y-auto rounded-xl border border-pos-border bg-pos-surface p-1 shadow-float',
            align === 'left' ? 'left-0' : 'right-0',
          )}
        >
          {options.map((option) => {
            const isSelected = selected.includes(option.value);
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => toggle(option.value)}
                className={cx(
                  'flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] transition-colors',
                  isSelected
                    ? 'bg-pos-primary-light text-pos-primary'
                    : 'text-pos-text-secondary hover:bg-pos-surface-elevated hover:text-pos-text-main',
                )}
              >
                <span className="flex-1 truncate">{option.label}</span>
                {option.count !== undefined ? (
                  <span className="num text-[10.5px] text-pos-text-muted">{option.count}</span>
                ) : null}
                {isSelected ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
