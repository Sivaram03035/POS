import { cx } from '../../utils/cx.js';

/**
 * Semantic status pill. `status` maps to one of the design-system tones:
 * success / warning / danger / info / neutral.
 */
const TONES = {
  success: 'bg-pos-success-bg text-pos-success',
  warning: 'bg-pos-warning-bg text-pos-warning',
  danger: 'bg-pos-danger-bg text-pos-danger',
  info: 'bg-pos-primary-light text-pos-primary',
  neutral: 'bg-pos-surface-elevated text-pos-text-secondary',
};

const STATUS_ALIASES = {
  paid: 'success',
  completed: 'success',
  active: 'success',
  settled: 'success',
  delivered: 'success',
  pending: 'warning',
  partial: 'warning',
  low: 'warning',
  overdue: 'danger',
  unpaid: 'danger',
  cancelled: 'danger',
  returned: 'danger',
  out: 'danger',
  ok: 'success',
  in: 'info',
  parked: 'info',
  draft: 'neutral',
  inactive: 'neutral',
};

export default function StatusBadge({ status, tone, label, className = '', dot = false }) {
  const resolved = tone || STATUS_ALIASES[String(status || '').toLowerCase()] || 'neutral';
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11.5px] font-semibold leading-5',
        TONES[resolved] || TONES.neutral,
        className,
      )}
    >
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" /> : null}
      {label ?? status ?? '—'}
    </span>
  );
}
