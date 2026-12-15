import { cx } from '../../utils/cx.js';

/**
 * Skeleton placeholders. `variant` picks the shape:
 * text | title | circle | card | stat | row
 */
const VARIANTS = {
  text: 'h-3 w-full rounded',
  title: 'h-4 w-2/5 rounded',
  circle: 'h-9 w-9 rounded-full',
  card: 'h-24 w-full rounded-xl',
  stat: 'h-20 w-full rounded-xl',
  row: 'h-10 w-full rounded-lg',
};

export function Skeleton({ variant = 'text', className = '' }) {
  return <div className={cx('skeleton', VARIANTS[variant] || VARIANTS.text, className)} aria-hidden="true" />;
}

export function SkeletonText({ lines = 3, className = '' }) {
  return (
    <div className={cx('space-y-2', className)} aria-hidden="true">
      {Array.from({ length: lines }).map((_, index) => (
        <Skeleton key={index} variant="text" className={index === lines - 1 ? 'w-2/3' : ''} />
      ))}
    </div>
  );
}

export function SkeletonTable({ rows = 6, columns = 5, className = '' }) {
  return (
    <div className={cx('space-y-2', className)} aria-hidden="true">
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div key={rowIndex} className="flex gap-3">
          {Array.from({ length: columns }).map((__, colIndex) => (
            <Skeleton key={colIndex} variant="text" className={colIndex === 0 ? 'w-1/4' : 'flex-1'} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function SkeletonCards({ count = 6, className = '' }) {
  return (
    <div className={cx('grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5', className)} aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <Skeleton key={index} variant="card" />
      ))}
    </div>
  );
}

export default Skeleton;
