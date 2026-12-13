const fs = require('fs')
const raw = JSON.parse(fs.readFileSync('C:/Users/Admin/AppData/Local/Temp/opencode/langreport.json', 'utf8'))
const seen = new Map()
for (const { k, where } of raw) {
  const route = where.split('  ')[0]
  if (!seen.has(k)) seen.set(k, new Set())
  seen.get(k).add(route)
}
const lines = [...seen.entries()]
  .sort((a, b) => a[0].localeCompare(b[0]))
  .map(([k, routes]) => `${[...routes].join(',')} :: ${k}`)
fs.writeFileSync('C:/Users/Admin/AppData/Local/Temp/opencode/frag9.txt', lines.join('\n'), 'utf8')
console.log('unique', lines.length)
