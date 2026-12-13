/* Find UI strings that reach t(variable) — config objects with label/header/… keys. */
const fs = require('fs')
const path = require('path')
const parser = require('@babel/parser')
const traverse = require('@babel/traverse').default

const ROOT = 'D:/Startup projects/POS/prototype/src'
const known = new Set()
for (const f of ['utils/language.js', 'utils/translations.ta.js']) {
  const ast = parser.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'), { sourceType: 'module' })
  traverse(ast, {
    ObjectProperty(p) {
      const k = p.node.key
      if (k.type === 'StringLiteral' || k.type === 'Identifier') known.add(k.value ?? k.name)
    },
  })
}

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)],
  )
}

const UI_KEYS = new Set(['label', 'header', 'title', 'description', 'hint', 'placeholder', 'emptyMessage', 'emptyText', 'confirmLabel', 'short', 'subtitle', 'caption', 'text', 'message'])
const found = new Map()
for (const file of walk(ROOT).filter((f) => /\.(jsx|js)$/.test(f))) {
  if (file.endsWith('language.js') || file.endsWith('translations.ta.js')) continue
  let ast
  try {
    ast = parser.parse(fs.readFileSync(file, 'utf8'), { sourceType: 'module', plugins: ['jsx'] })
  } catch {
    continue
  }
  traverse(ast, {
    ObjectProperty(p) {
      const key = p.node.key
      const name = key?.name ?? key?.value
      if (!UI_KEYS.has(name)) return
      const val = p.node.value
      if (val.type !== 'StringLiteral') return
      const s = val.value.trim()
      if (!/[A-Za-z]{2,}/.test(s) || known.has(s)) return
      found.set(s, `${path.relative(ROOT, file)}:${val.loc.start.line}`)
    },
  })
}
console.log(`ui strings missing from dictionary: ${found.size}`)
for (const [s, where] of [...found].sort()) console.log(`  ${where}  ${JSON.stringify(s)}`)
