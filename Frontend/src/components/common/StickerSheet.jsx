import { computeStickerLayout, STICKER_WIDTH_MM } from '../../utils/stickerLayout.js'
import { fmtINR } from '../../utils/currency.js'
import { productName } from '../../utils/language.js'
import { cx } from '../../utils/cx.js'
import StickerBarcode from './StickerBarcode.jsx'

const PX_PER_MM = 96 / 25.4

/** Brand mark shown when a store has not uploaded a logo. */
function StickerFallbackMark({ storeName }) {
  const initials = (storeName || 'ST')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase() || 'ST'
  return <div className="sticker-mark-fallback">{initials}</div>
}

/**
 * Printable label grid. Every label is exactly 58 mm wide; the page size and
 * number of labels per page come from `computeStickerLayout`.
 */
export default function StickerSheet({
  product,
  settings = {},
  sheet,
  stickerWidthMm = STICKER_WIDTH_MM,
  stickerHeightMm = 30,
  count = 1,
  pageIndex = null,
  className = '',
}) {
  if (!product) return null

  const layout = computeStickerLayout({
    sheetWidthMm: sheet?.widthMm,
    sheetHeightMm: sheet?.heightMm,
    stickerWidthMm,
    stickerHeightMm,
    count,
  })
  if (!layout.fits) return null

  const pages =
    pageIndex === null || pageIndex === undefined
      ? layout.pageCounts
      : [layout.pageCounts[Math.max(0, Math.min(pageIndex, layout.pageCounts.length - 1))] || 0]

  const language = settings.language || 'en'
  const name = productName(product, language)
  const storeName = settings.storeName || 'My Store'
  const logo = settings.storeLogo || ''
  const mrp = Number(product.mrp) > 0 ? Number(product.mrp) : Number(product.selling_price) || 0
  const selling = Number(product.selling_price) || 0
  const barcodeValue = product.barcode || product.product_id || ''
  const compact = stickerHeightMm <= 25
  const wide = layout.stickerWidthMm >= 80
  const pageStyle = {
    '--ss-sheet-width': `${layout.sheetWidthMm}mm`,
    '--ss-sheet-height': `${layout.sheetHeightMm}mm`,
    '--ss-label-width': `${layout.stickerWidthMm}mm`,
    '--ss-label-height': `${layout.stickerHeightMm}mm`,
  }

  return (
    <div className={cx('sticker-sheet', className)} data-sticker-sheet="" data-sticker-width={layout.stickerWidthMm}>
      {pages.map((labelsOnPage, page) => (
        <div className="sticker-page" style={pageStyle} key={`sticker-page-${page}`} data-sticker-page={page}>
          {Array.from({ length: labelsOnPage }, (_, index) => (
            <div
              className={cx('sticker-label', wide && 'sticker-label-wide', compact && 'sticker-label-compact')}
              key={`sticker-${page}-${index}`}
              data-sticker-label=""
              data-product-id={product.id}
            >
              <div className="sticker-brand">
                {logo ? (
                  <img src={logo} alt={`${storeName} logo`} className="sticker-mark" />
                ) : (
                  <StickerFallbackMark storeName={storeName} />
                )}
                <span className="sticker-store-name" title={storeName}>{storeName}</span>
              </div>
              <div className="sticker-product-name" title={name}>{name}</div>
              {barcodeValue ? <StickerBarcode value={barcodeValue} /> : null}
              <div className="sticker-prices">
                <div className="sticker-price">
                  <span className="sticker-price-label">MRP</span>
                  <span className="sticker-price-value">{fmtINR(mrp)}</span>
                </div>
                <div className="sticker-price sticker-price-selling">
                  <span className="sticker-price-label">Selling price</span>
                  <span className="sticker-price-value">{fmtINR(selling)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

/**
 * Screen preview only. The label grid keeps physical mm dimensions and is
 * uniformly scaled down so the operator sees the real arrangement.
 */
export function StickerSheetPreview({ maxWidthPx = 620, previewPage = 0, ...props }) {
  const sheetWidth = positiveNumber(props.sheet?.widthMm)
  const sheetHeight = positiveNumber(props.sheet?.heightMm)
  if (!sheetWidth || !sheetHeight) return null

  const naturalWidth = sheetWidth * PX_PER_MM
  const naturalHeight = sheetHeight * PX_PER_MM
  const scale = Math.min(1, maxWidthPx / naturalWidth)

  return (
    <div
      className="sticker-preview-frame"
      style={{ width: naturalWidth * scale, height: naturalHeight * scale, maxWidth: '100%' }}
      data-sticker-preview=""
    >
      <div
        style={{
          width: naturalWidth,
          height: naturalHeight,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
      >
        <StickerSheet {...props} pageIndex={previewPage} />
      </div>
    </div>
  )
}

function positiveNumber(value) {
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? number : 0
}
