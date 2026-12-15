/**
 * Regenerate the bundled product-import template.
 *
 *   npm run make:template
 *
 * The file in /sample-data is what the app links to, and the domain tests check
 * it against buildTemplateWorkbook() so the two can never drift.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as XLSX from 'xlsx'
import { buildTemplateWorkbook } from '../src/services/excelService.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const target = resolve(root, 'sample-data/products-template.xlsx')

const workbook = buildTemplateWorkbook()
const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })

mkdirSync(dirname(target), { recursive: true })
writeFileSync(target, buffer)

console.log(`Wrote ${target} (${buffer.length} bytes)`)
