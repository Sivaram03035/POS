const fs = require('fs')
const parser = require('@babel/parser')
const traverse = require('@babel/traverse').default

function table(file, varName) {
  const ast = parser.parse(fs.readFileSync(file, 'utf8'), { sourceType: 'module' })
  const out = new Map()
  traverse(ast, {
    VariableDeclarator(p) {
      if (p.node.id.name !== varName) return
      p.get('init').traverse({
        ObjectProperty(prop) {
          const k = prop.node.key
          const key = k.type === 'StringLiteral' || k.type === 'Identifier' ? k.value ?? k.name : null
          const val = prop.node.value.type === 'StringLiteral' ? prop.node.value.value : null
          if (key !== null) out.set(key, val)
        },
      })
    },
  })
  return out
}

const base = table('src/utils/language.js', 'TA')
const extra = table('src/utils/translations.ta.js', 'EXTRA_TA')
const lines = fs.readFileSync(process.argv[2], 'utf8').split(/\r?\n/).filter(Boolean)
const missing = lines.filter((line) => !base.has(line) && !extra.has(line))
fs.writeFileSync(process.argv[3], missing.join('\n'), 'utf8')
console.log('total', lines.length, 'missing', missing.length)
