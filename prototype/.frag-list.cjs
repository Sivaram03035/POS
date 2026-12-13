const fs = require('fs')
const raw = fs.readFileSync('C:/Users/Admin/AppData/Local/Temp/opencode/langcheck6.txt', 'utf8')
const frags = new Map()
for (const l of raw.split(/\r?\n/)) {
  const m = /^\s{2}#\S*\s+(.*)$/.exec(l)
  if (!m) continue
  const f = m[1].trim()
  if (!frags.has(f)) frags.set(f, 0)
  frags.set(f, frags.get(f) + 1)
}
console.log('unique: ' + frags.size)
;[...frags.keys()].sort().forEach((f) => console.log('| ' + f))
