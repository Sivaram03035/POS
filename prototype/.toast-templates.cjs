const fs = require('fs')
const path = require('path')
const parser = require('@babel/parser')
const traverse = require('@babel/traverse').default

const ROOT = 'D:/Startup projects/POS/prototype/src'
const files = []
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full)
    else if (/\.jsx?$/.test(entry.name)) files.push(full)
  }
}
walk(ROOT)

const out = new Set()
for (const file of files) {
  const src = fs.readFileSync(file, 'utf8')
  let ast
  try {
    ast = parser.parse(src, { sourceType: 'module', plugins: ['jsx'] })
  } catch {
    continue
  }
  traverse(ast, {
    CallExpression(p) {
      const callee = p.node.callee
      if (callee.type !== 'MemberExpression') return
      if (callee.object.name !== 'toast') return
      const args = p.node.arguments
      const msgs = args.slice(1)
      for (const arg of msgs) {
        if (arg.type !== 'TemplateLiteral') continue
        const key = arg.quasis.map((q, i) => q.value.cooked + (i < arg.expressions.length ? '{}' : '')).join('')
        out.add(key)
      }
    },
  })
}
fs.writeFileSync('C:/Users/Admin/AppData/Local/Temp/opencode/toast-templates.txt', [...out].sort().join('\n'), 'utf8')
console.log('template messages:', out.size)
