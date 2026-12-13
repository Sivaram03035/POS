const fs = require('fs')
const path = require('path')
const parser = require('@babel/parser')
const traverse = require('@babel/traverse').default
const generate = require('@babel/generator').default
const t = require('@babel/types')

const ROOT = 'D:/Startup projects/POS/prototype/src'
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)],
  )
}

function isEnglish(node) {
  if (!node) return false
  if (node.type === 'StringLiteral') return /[A-Za-z]{2,}/.test(node.value)
  if (node.type === 'TemplateLiteral') {
    return node.quasis.some((q) => /[A-Za-z]{2,}/.test(q.value.cooked))
  }
  if (node.type === 'ConditionalExpression') return isEnglish(node.consequent) && isEnglish(node.alternate)
  return false
}

const changed = []
for (const file of walk(ROOT).filter((f) => f.endsWith('.jsx'))) {
  let src = fs.readFileSync(file, 'utf8')
  let ast
  try { ast = parser.parse(src, { sourceType: 'module', plugins: ['jsx'] }) } catch (e) { console.log('parse fail', file); continue }
  let touched = false
  traverse(ast, {
    JSXExpressionContainer(p) {
      if (p.parentPath.isJSXAttribute()) return
      const expr = p.node.expression
      if (expr.type === 'CallExpression' && expr.callee.type === 'Identifier' && expr.callee.name === 't') return
      if (!isEnglish(expr)) return
      p.node.expression = t.callExpression(t.identifier('t'), [expr])
      touched = true
    },
  })
  if (!touched) continue
  const out = generate(ast, { retainLines: true, jsescOption: { minimal: true } }, src).code
  fs.writeFileSync(file, out, 'utf8')
  changed.push(path.relative(ROOT, file))
}
console.log(`wrapped: ${changed.length}`)
changed.forEach((f) => console.log('  ' + f))
