import { ChevronRight, Home } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cx } from '../../utils/cx.js';

/**
 * Breadcrumb trail. Items are `{ label, to }`; the last one is rendered as
 * the current page (not a link).
 */
export default function Breadcrumb({ items = [], className = '', showHome = true }) {
  if (!items.length) return null;
  return (
    <nav aria-label="Breadcrumb" className={cx('flex items-center gap-1 text-[12px] text-pos-text-muted', className)}>
      {showHome ? (
        <>
          <Link to="/" className="inline-flex items-center gap-1 rounded transition-colors hover:text-pos-text-main" aria-label="Home">
            <Home className="h-3.5 w-3.5" />
          </Link>
          <ChevronRight className="h-3 w-3 shrink-0 opacity-60" />
        </>
      ) : null}
      {items.map((item, index) => {
        const last = index === items.length - 1;
        return (
          <span key={`${item.label}-${index}`} className="flex min-w-0 items-center gap-1">
            {last || !item.to ? (
              <span className="truncate font-medium text-pos-text-main" aria-current={last ? 'page' : undefined}>
                {item.label}
              </span>
            ) : (
              <Link to={item.to} className="truncate rounded transition-colors hover:text-pos-text-main">
                {item.label}
              </Link>
            )}
            {last ? null : <ChevronRight className="h-3 w-3 shrink-0 opacity-60" />}
          </span>
        );
      })}
    </nav>
  );
}
