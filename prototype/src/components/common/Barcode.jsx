import { cx } from '../../utils/cx.js'

/** Decorative, deterministic Code-128-ish barcode drawn from a string. */
export default function Barcode({ value, height = 34, className = '', showValue = true, color = '#0d1917' }) {
  const text = String(value || '0000000')
  const bars = []
  let seed = 0
  for (let i = 0; i < text.length; i += 1) seed = (seed * 31 + text.charCodeAt(i)) % 9973
  for (let i = 0; i < 42; i += 1) {
    seed = (seed * 1103515245 + 12345) % 2147483648
    const w = 1 + (seed % 3)
    const filled = seed % 7 !== 0
    bars.push({ w, filled })
  }
  return (
    <div className={cx('inline-flex flex-col items-center', className)}>
      <div className="flex items-stretch" style={{ height }} aria-hidden="true">
        <span style={{ width: 2, background: color }} />
        {bars.map((b, i) => (
          <span
            key={i}
            style={{
              width: b.w,
              marginRight: 1,
              background: b.filled ? color : 'transparent',
            }}
          />
        ))}
        <span style={{ width: 2, background: color }} />
      </div>
      {showValue ? (
        <span className="mt-1 font-mono text-[10px] tracking-[0.14em] text-pos-text-secondary">{text}</span>
      ) : null}
    </div>
  )
}
