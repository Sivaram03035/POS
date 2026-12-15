/**
 * Minimal, dependency-free Code 128 encoder for printable product labels.
 *
 * Code 128 symbols are runs of alternating bar/space widths. Every regular
 * symbol is 11 modules wide, the stop pattern is 13 modules, and a scannable
 * symbol needs a 10-module quiet zone on each side. We use Code C for digit
 * strings (shorter, easier to scan) and Code B for everything else.
 */

const CODE128_WIDTHS = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312',
  '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222',
  '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131',
  '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321',
  '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121',
  '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321',
  '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224',
  '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114',
  '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112',
  '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113',
  '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412',
  '211214', '211232', '2331112',
]

const QUIET_ZONE_MODULES = 10
const START_B = 104
const START_C = 105
const STOP = 106
const SWITCH_TO_C = 99
const FALLBACK = '0000000'

const sumWidths = (widths) => widths.split('').reduce((total, digit) => total + Number(digit), 0)

/** Code 128 B covers ASCII 32-126. Unsupported characters print as `?`. */
function printable(value) {
  const text = String(value ?? '')
    .split('')
    .map((char) => {
      const code = char.charCodeAt(0)
      return code >= 32 && code <= 126 ? char : '?'
    })
    .join('')
  return text || FALLBACK
}

function symbolValues(text) {
  if (/^\d+$/.test(text)) {
    if (text.length >= 2 && text.length % 2 === 0) {
      return {
        start: START_C,
        values: Array.from({ length: text.length / 2 }, (_, i) => Number(text.slice(i * 2, i * 2 + 2))),
      }
    }
    if (text.length >= 3) {
      // Odd digit count: encode the first digit in B, switch to C for pairs.
      return {
        start: START_B,
        values: [
          text.charCodeAt(0) - 32,
          SWITCH_TO_C,
          ...Array.from({ length: (text.length - 1) / 2 }, (_, i) =>
            Number(text.slice(1 + i * 2, 3 + i * 2))),
        ],
      }
    }
  }
  return {
    start: START_B,
    values: Array.from(text, (char) => char.charCodeAt(0) - 32),
  }
}

/** Return bar rectangles in module units, including both quiet zones. */
export function encodeCode128(input) {
  const value = printable(input)
  const { start, values } = symbolValues(value)
  const checksum = values.reduce(
    (total, code, index) => total + code * (index + 1),
    start,
  ) % 103

  const codes = [start, ...values, checksum, STOP]
  const bars = []
  let cursor = QUIET_ZONE_MODULES

  codes.forEach((code) => {
    const widths = CODE128_WIDTHS[code] || CODE128_WIDTHS[0]
    for (let i = 0; i < widths.length; i += 1) {
      const width = Number(widths[i])
      if (i % 2 === 0) bars.push({ x: cursor, width })
      cursor += width
    }
  })

  return {
    value,
    start,
    checksum,
    codes,
    bars,
    modules: cursor + QUIET_ZONE_MODULES,
    quietZoneModules: QUIET_ZONE_MODULES,
  }
}
