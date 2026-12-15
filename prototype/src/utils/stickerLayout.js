/**
 * Pure layout maths for product stickers on physical label sheets.
 *
 * Labels are 58 mm or 80 mm wide (thermal bill-roll widths). The sheet can be
 * any size, so the grid is derived from the sheet dimensions instead of a
 * hard-coded A4 template. Only whole labels are placed; the unused strip on
 * the right/bottom of a sheet is reported so the operator can pick a better
 * sheet size.
 */

export const STICKER_WIDTH_MM = 58
const MM_EPSILON = 0.01

export const STICKER_WIDTH_PRESETS = [
  { widthMm: 58, label: '58 mm' },
  { widthMm: 80, label: '80 mm (bill roll)' },
]

export const SHEET_PRESETS = [
  { id: 'a4', label: 'A4', widthMm: 210, heightMm: 297 },
  { id: 'a5', label: 'A5', widthMm: 148, heightMm: 210 },
  { id: 'letter', label: 'Letter', widthMm: 215.9, heightMm: 279.4 },
  { id: 'half-letter', label: 'Half letter', widthMm: 139.7, heightMm: 215.9 },
  { id: 'label-100x150', label: '100 × 150 mm label sheet', widthMm: 100, heightMm: 150 },
  { id: 'roll-58x100', label: '58 × 100 mm roll segment', widthMm: 58, heightMm: 100 },
  { id: 'roll-80x100', label: '80 × 100 mm roll segment', widthMm: 80, heightMm: 100 },
  { id: 'roll-80x150', label: '80 × 150 mm roll segment', widthMm: 80, heightMm: 150 },
]

export const STICKER_HEIGHT_PRESETS = [
  { heightMm: 25, label: '25 mm high' },
  { heightMm: 30, label: '30 mm high' },
  { heightMm: 40, label: '40 mm high' },
]

const positive = (value, fallback = 0) => {
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? number : fallback
}

/**
 * Fit as many labels as possible into one sheet.
 * `pageCounts` lists the exact number of labels printed on each sheet, so the
 * final sheet never carries empty placeholder cells.
 */
export function computeStickerLayout({
  sheetWidthMm,
  sheetHeightMm,
  stickerWidthMm = STICKER_WIDTH_MM,
  stickerHeightMm = 30,
  count = 1,
} = {}) {
  const sheetWidth = positive(sheetWidthMm)
  const sheetHeight = positive(sheetHeightMm)
  const labelWidth = positive(stickerWidthMm, STICKER_WIDTH_MM)
  const labelHeight = positive(stickerHeightMm, 30)
  const total = Math.max(0, Math.floor(positive(count, 0)))

  const columns = Math.floor((sheetWidth + MM_EPSILON) / labelWidth)
  const rows = Math.floor((sheetHeight + MM_EPSILON) / labelHeight)
  const perSheet = columns * rows
  const sheets = perSheet > 0 && total > 0 ? Math.ceil(total / perSheet) : 0

  const pageCounts = Array.from({ length: sheets }, (_, index) =>
    index === sheets - 1 ? total - perSheet * index : perSheet,
  )

  const usedArea = total * labelWidth * labelHeight
  const printedArea = sheets * sheetWidth * sheetHeight
  const wasteArea = Math.max(0, printedArea - usedArea)
  const wastePct = printedArea > 0 ? Math.round((wasteArea / printedArea) * 1000) / 10 : 0

  return {
    sheetWidthMm: sheetWidth,
    sheetHeightMm: sheetHeight,
    stickerWidthMm: labelWidth,
    stickerHeightMm: labelHeight,
    columns,
    rows,
    perSheet,
    count: total,
    sheets,
    pageCounts,
    lastSheetCount: pageCounts.length ? pageCounts[pageCounts.length - 1] : 0,
    unusedWidthMm: Math.max(0, Math.round((sheetWidth - columns * labelWidth) * 100) / 100),
    unusedHeightMm: Math.max(0, Math.round((sheetHeight - rows * labelHeight) * 100) / 100),
    wasteArea,
    wastePct,
    fits: perSheet > 0,
  }
}

export function formatSheetSize(widthMm, heightMm) {
  const fmt = (value) => {
    const rounded = Math.round(Number(value) * 10) / 10
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
  }
  return `${fmt(widthMm)} × ${fmt(heightMm)} mm`
}
