import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cx } from '../../utils/cx.js';

/**
 * Lightweight dropdown menu. Closes on outside click, Escape or item select.
 *
 * `items` shape:
 *   { key, label, icon?, onSelect?, disabled?, checked?, danger? }
 */
export default function DropdownMenu({
  trigger,
  items = [],
  align = 'right',
  width = 'w-56',
  className = '',
  buttonClassName = '',
  ariaLabel = 'Open menu',
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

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

  return (
    <div ref={rootRef} className={cx('relative', className)}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={cx(
          'inline-flex items-center gap-1.5 rounded-lg border border-pos-border bg-pos-surface px-3 py-1.5 text-[12.5px] font-medium text-pos-text-secondary shadow-pos-sm transition-colors hover:bg-pos-surface-elevated hover:text-pos-text-main',
          buttonClassName,
        )}
      >
        {trigger}
        <ChevronDown className={cx('h-3.5 w-3.5 transition-transform', open && 'rotate-180')} />
      </button>
      {open ? (
        <div
          role="menu"
          className={cx(
            'absolute z-50 mt-1.5 animate-scale-in overflow-hidden rounded-xl border border-pos-border bg-pos-surface p-1 shadow-float',
            width,
            align === 'left' ? 'left-0' : 'right-0',
          )}
        >
          {items.map((item) => (
            <button
              key={item.key}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                setOpen(false);
                item.onSelect?.();
              }}
              className={cx(
                'flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] transition-colors',
                'text-pos-text-secondary hover:bg-pos-primary-light hover:text-pos-text-main disabled:cursor-not-allowed disabled:opacity-50',
                item.danger && 'text-pos-danger hover:bg-pos-danger-bg hover:text-pos-danger',
              )}
            >
              {item.icon ? <item.icon className="h-3.5 w-3.5 shrink-0" /> : null}
              <span className="flex-1 truncate">{item.label}</span>
              {item.checked ? <Check className="h-3.5 w-3.5 shrink-0 text-pos-primary" /> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
