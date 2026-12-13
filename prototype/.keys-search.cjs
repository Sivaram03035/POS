const fs = require('fs')
const src = fs.readFileSync('src/utils/translations.ta.js', 'utf8')
const keys = [...src.matchAll(/^\s{2,4}(['"])(.+?)\1:/gm)].map((m) => m[2])
const want = process.argv.slice(2)
for (const w of want) {
  const hits = keys.filter((k) => k.toLowerCase().includes(w.toLowerCase()))
  console.log('## ' + w + ' -> ' + JSON.stringify(hits))
}
