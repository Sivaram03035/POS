const fs = require('fs')
const src = fs.readFileSync('src/utils/translations.ta.js', 'utf8') + fs.readFileSync('src/utils/language.js', 'utf8')
const keys = process.argv.slice(2)
for (const k of keys) {
  const needle = `'${k}'`
  console.log((src.includes(needle) ? 'YES  ' : 'NO   ') + k)
}
