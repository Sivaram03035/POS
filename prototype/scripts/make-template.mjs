/**
 * Build the import template that ships with the prototype.
 *
 *   npm run make:template
 *
 * Writes sample-data/products-template.xlsx using the exact same workbook
 * builder the in-app "Download template" button uses, so the bundled file can
 * never drift away from the importer.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as XLSX from 'xlsx'
import { buildTemplateWorkbook, ACCEPTED_EXT } from '../src/services/excelService.js'
import { IMPORT_COLUMNS } from '../src/utils/validation.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const outDir = path.resolve(here, '..', 'sample-data')
const outFile = path.join(outDir, 'products-template.xlsx')

mkdirSync(outDir, { recursive: true })
const wb = buildTemplateWorkbook()
const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx', compression: true })
writeFileSync(outFile, buffer)

console.log(`Template written to ${outFile}`)
console.log(`Sheets: ${wb.SheetNames.join(', ')}`)
console.log(`Import columns (${IMPORT_COLUMNS.length}): ${IMPORT_COLUMNS.join(', ')}`)
console.log(`Accepted import formats: ${ACCEPTED_EXT.join(', ')}`)
