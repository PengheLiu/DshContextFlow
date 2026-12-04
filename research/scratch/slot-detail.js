// Extract full detail for selected slot keys from slot-catalog.ts
const fs = require('node:fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const want = process.argv.slice(3);
// split entries by lines starting with "    key: '"
const blocks = [];
let cur = null;
for (const line of src.split('\n')) {
  if (/^    key: '/.test(line)) { if (cur) blocks.push(cur); cur = [line]; continue; }
  if (cur) cur.push(line);
}
if (cur) blocks.push(cur);
for (const b of blocks) {
  const keym = b[0].match(/key: '(.*)'/);
  const key = keym[1];
  if (want.length && !want.includes(key)) continue;
  const txt = b.join('\n');
  // find each of the known fields and print its block
  const fields = ['kind', 'scope', 'summary', 'registerOptions', 'ownerProps', 'standardProps', 'keyDomain', 'hookContext', 'slotInject', 'declaredBy', 'occupants', 'replaceRisk', 'example'];
  console.log('\n===========================================================');
  console.log('KEY: ' + key);
  for (const f of fields) {
    const re = new RegExp('^    ' + f + ': ', 'm');
    const m = re.exec(txt);
    if (!m) continue;
    // capture from match start to next top-level field at 4-space indent
    const start = m.index;
    const rest = txt.slice(start);
    const lines = rest.split('\n');
    const out = [lines[0]];
    for (let i = 1; i < lines.length; i++) {
      if (/^    [a-zA-Z]+: /.test(lines[i])) break;
      out.push(lines[i]);
    }
    console.log('--- ' + f + ' ---');
    console.log(out.join('\n'));
  }
}
