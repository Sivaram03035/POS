const fs = require('fs')
const parser = require('@babel/parser')
const traverse = require('@babel/traverse').default

function table(file, varName) {
  const ast = parser.parse(fs.readFileSync(file, 'utf8'), { sourceType: 'module' })
  const out = []
  traverse(ast, {
    VariableDeclarator(p) {
      if (p.node.id.name !== varName) return
      p.get('init').traverse({
        ObjectProperty(prop) {
          const k = prop.node.key
          const key = k.type === 'StringLiteral' || k.type === 'Identifier' ? k.value ?? k.name : null
          const val = prop.node.value.type === 'StringLiteral' ? prop.node.value.value : null
          if (key !== null) out.push([key, val])
        },
      })
    },
  })
  return out
}

const base = table('src/utils/language.js', 'TA')
const extra = table('src/utils/translations.ta.js', 'EXTRA_TA')
for (const key of process.argv.slice(2)) {
  const b = base.filter(([k]) => k === key).map(([, v]) => v)
  const e = extra.filter(([k]) => k === key).map(([, v]) => v)
  console.log(JSON.stringify(key), 'base=', JSON.stringify(b), 'extra=', JSON.stringify(e))
}
