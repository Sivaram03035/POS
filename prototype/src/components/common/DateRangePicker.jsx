import { useState } from 'react';
import { CalendarRange } from 'lucide-react';
import { cx } from '../../utils/cx.js';

const PRESETS = [
  { key: 'today', label: 'Today', days: 0 },
  { key: 'week', label: 'Last 7 days', days: 6 },
  { key: 'month', label: 'Last 30 days', days: 29 },
  { key: 'quarter', label: 'Last 90 days', days: 89 },
  { key: 'year', label: 'Last 12 months', days: 364 },
];

function isoDaysAgo(days) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString().slice(0, 10);
}

function isoToday() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Date range control with quick presets. Falls back to plain date inputs when
 * the browser has no native `showPicker` support.
 */
export default function DateRangePicker({ from, to, onChange, label = 'Date range', className = '' }) {
  const [preset, setPreset] = useState(null);

  const applyPreset = (option) => {
    setPreset(option.key);
    onChange?.({ from: isoDaysAgo(option.days), to: isoToday() });
  };

  return (
    <div className={cx('flex flex-wrap items-center gap-2', className)}>
      <div className="inline-flex items-center gap-1.5 rounded-lg border border-pos-border bg-pos-surface px-2.5 py-1.5 shadow-pos-sm">
        <CalendarRange className="h-3.5 w-3.5 shrink-0 text-pos-text-muted" />
        <input
          type="date"
          aria-label={`${label} start`}
          value={from || ''}
          max={to || undefined}
          onChange={(event) => {
            setPreset(null);
            onChange?.({ from: event.target.value, to });
          }}
          className="num bg-transparent text-[12.5px] text-pos-text-main outline-none"
        />
        <span className="text-pos-text-muted">–</span>
        <input
          type="date"
          aria-label={`${label} end`}
          value={to || ''}
          min={from || undefined}
          onChange={(event) => {
            setPreset(null);
            onChange?.({ from, to: event.target.value });
          }}
          className="num bg-transparent text-[12.5px] text-pos-text-main outline-none"
        />
      </div>
      <div className="flex items-center gap-1">
        {PRESETS.map((option) => (
          <button
            key={option.key}
            type="button"
            onClick={() => applyPreset(option)}
            aria-pressed={preset === option.key}
            className={cx(
              'rounded-md border px-2 py-1 text-[11.5px] font-medium transition-colors',
              preset === option.key
                ? 'border-pos-primary bg-pos-primary/10 text-pos-primary'
                : 'border-pos-border bg-pos-surface text-pos-text-secondary hover:bg-pos-surface-elevated hover:text-pos-text-main',
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
