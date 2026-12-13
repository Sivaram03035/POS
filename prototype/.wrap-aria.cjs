const fs = require('fs')
const path = require('path')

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

for (const file of files) {
  const src = fs.readFileSync(file, 'utf8')
  let changed = false
  const out = src.replace(/aria-label=\{`([^`]*)`\}/g, (match, inner) => {
    if (inner.includes('t(')) return match
    changed = true
    return 'aria-label={t(`' + inner + '`)}'
  })
  if (!changed) continue
  fs.writeFileSync(file, out, 'utf8')
  console.log('updated', path.relative(ROOT, file))
}
