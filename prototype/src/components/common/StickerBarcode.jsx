import { encodeCode128 } from '../../utils/code128.js'
import { cx } from '../../utils/cx.js'

/** Scannable Code 128 barcode for a product sticker, drawn as SVG bars. */
export default function StickerBarcode({ value, className = '' }) {
  const barcode = encodeCode128(value)
  return (
    <div className={cx('sticker-barcode', className)} data-sticker-barcode={barcode.value}>
      <svg
        className="sticker-barcode-bars"
        viewBox={`0 0 ${barcode.modules} 10`}
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
        role="img"
        aria-label={`Barcode ${barcode.value}`}
      >
        {barcode.bars.map((bar, index) => (
          <rect key={index} x={bar.x} y="0" width={bar.width} height="10" fill="#111827" />
        ))}
      </svg>
      <span className="sticker-barcode-value">{barcode.value}</span>
    </div>
  )
}
