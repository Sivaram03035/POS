const fs = require('fs')
const path = require('path')
const parser = require('@babel/parser')
const traverse = require('@babel/traverse').default
const generate = require('@babel/generator').default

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

const ATTRS = new Set(['title', 'description', 'hint', 'placeholder', 'label', 'aria-label', 'emptyMessage', 'emptyText', 'confirmLabel', 'subtitle', 'caption', 'text', 'message', 'alt'])
const out = []
for (const file of walk(ROOT).filter((f) => /\.(jsx)$/.test(f))) {
  const src = fs.readFileSync(file, 'utf8')
  let ast
  try { ast = parser.parse(src, { sourceType: 'module', plugins: ['jsx'] }) } catch { continue }
  traverse(ast, {
    JSXAttribute(p) {
      const name = p.node.name?.name
      if (!ATTRS.has(name)) return
      const v = p.node.value
      const collect = (node) => {
        if (!node) return
        if (node.type === 'StringLiteral') {
          const s = node.value.trim()
          if (/[A-Za-z]{2,}/.test(s) && !known.has(s)) out.push([file, p.node.loc.start.line, s])
        } else if (node.type === 'TemplateLiteral') {
          const s = node.quasis.map((q) => q.value.cooked).join('…').trim()
          if (/[A-Za-z]{2,}/.test(s) && !known.has(s)) out.push([file, p.node.loc.start.line, '`' + s + '`'])
        } else if (node.type === 'ConditionalExpression') {
          collect(node.consequent); collect(node.alternate)
        }
      }
      if (v?.type === 'JSXExpressionContainer') collect(v.expression)
      else collect(v)
    },
  })
}
console.log(`attribute strings missing: ${out.length}`)
for (const [f, line, s] of out) console.log(`${path.relative(ROOT, f)}:${line}  ${JSON.stringify(s)}`)
