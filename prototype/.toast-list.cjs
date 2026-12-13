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

const found = new Set()
for (const file of files) {
  const src = fs.readFileSync(file, 'utf8')
  const re = /toast\.(?:success|error|info|warning|toast)\(\s*(['"])((?:(?!\1).)+)\1/g
  let m
  while ((m = re.exec(src))) found.add(m[2])
}
fs.writeFileSync(
  'C:/Users/Admin/AppData/Local/Temp/opencode/toasts.txt',
  [...found].sort().join('\n'),
  'utf8',
)
console.log('toast titles:', found.size)
