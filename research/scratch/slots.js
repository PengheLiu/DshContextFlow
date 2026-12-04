// Extract a compact slot table from slot-catalog.ts
const fs = require('node:fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const lines = src.split('\n');
const entries = [];
let cur = null;
for (const line of lines) {
  const m = line.match(/^    key: '(.*)',$/);
  if (m) { if (cur) entries.push(cur); cur = { key: m[1] }; continue; }
  if (!cur) continue;
  const f = (name) => {
    const mm = line.match(new RegExp('^    ' + name + ": (.*),$"));
    return mm ? mm[1] : undefined;
  };
  let v;
  if ((v = f('kind')) !== undefined) cur.kind = v.replace(/'/g, '');
  else if ((v = f('scope')) !== undefined) cur.scope = v.replace(/'/g, '');
  else if ((v = f('declaredBy')) !== undefined) cur.declaredBy = v.replace(/'/g, '');
  else if ((v = f('replaceRisk')) !== undefined) cur.replaceRisk = v.replace(/'/g, '');
}
if (cur) entries.push(cur);
const wantKeys = process.argv[3];
let list = entries;
if (wantKeys) {
  const pat = new RegExp(wantKeys, 'i');
  list = entries.filter(e => pat.test(e.key) || pat.test(e.declaredBy || ''));
}
console.log('TOTAL slots: ' + entries.length + '  shown: ' + list.length);
for (const e of list) {
  console.log([e.key, e.kind, e.scope, 'declaredBy=' + e.declaredBy, 'risk=' + e.replaceRisk].join(' | '));
}
