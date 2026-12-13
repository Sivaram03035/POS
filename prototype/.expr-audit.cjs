const fs = require('fs')
const path = require('path')
const parser = require('@babel/parser')
const traverse = require('@babel/traverse').default

const ROOT = 'D:/Startup projects/POS/prototype/src'
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)],
  )
}
const rows = []
for (const file of walk(ROOT).filter((f) => f.endsWith('.jsx'))) {
  let ast
  try { ast = parser.parse(fs.readFileSync(file, 'utf8'), { sourceType: 'module', plugins: ['jsx'] }) } catch { continue }
  traverse(ast, {
    JSXExpressionContainer(p) {
      const e = p.node.expression
      const inspect = (node) => {
        if (!node) return
        if (node.type === 'TemplateLiteral') {
          const staticText = node.quasis.map((q) => q.value.cooked).join(' ')
          if (/[A-Za-z]{3,}/.test(staticText)) {
            rows.push([path.relative(ROOT, file), node.loc.start.line, '`' + staticText.replace(/\s+/g, ' ').trim() + '`'])
          }
        } else if (node.type === 'ConditionalExpression') {
          inspect(node.consequent); inspect(node.alternate)
        } else if (node.type === 'LogicalExpression') {
          inspect(node.left); inspect(node.right)
        }
      }
      inspect(e)
    },
  })
}
console.log(`raw template/ternary JSX text: ${rows.length}`)
for (const r of rows) console.log(`${r[0]}:${r[1]}  ${r[2].slice(0, 110)}`)
