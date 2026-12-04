// Usage: ELECTRON_RUN_AS_NODE=1 "<electron>" asar.js <cmd> <args...>
// cmds: ls <dir> [depth] | cat <file> [maxBytes] | grep <dir> <literal> [maxFiles] [maxBytes]
const fs = require('node:fs');
const path = require('node:path');
const [, , cmd, ...rest] = process.argv;

function walk(d, depth, maxDepth, out, prefix = '') {
  let ents;
  try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { out.push(prefix + '<ERR ' + e.code + '>'); return; }
  ents.sort((a, b) => a.name.localeCompare(b.name));
  for (const f of ents) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) {
      out.push(prefix + f.name + '/');
      if (depth < maxDepth) walk(p, depth + 1, maxDepth, out, prefix + '  ');
    } else {
      let sz = 0;
      try { sz = fs.statSync(p).size; } catch {}
      out.push(prefix + f.name + ' (' + sz + 'B)');
    }
  }
}

if (cmd === 'ls') {
  const dir = rest[0];
  const depth = Number(rest[1] ?? 2);
  const out = [];
  walk(dir, 0, depth, out);
  console.log(out.slice(0, 400).join('\n'));
  if (out.length > 400) console.log('...[' + (out.length - 400) + ' more entries]');
} else if (cmd === 'cat') {
  const file = rest[0];
  const max = Number(rest[1] ?? 200000);
  const buf = fs.readFileSync(file);
  console.log(buf.subarray(0, max).toString('utf8'));
  if (buf.length > max) console.log('\n...[truncated at ' + max + ' of ' + buf.length + ' bytes]');
} else if (cmd === 'grep') {
  const dir = rest[0];
  const needle = rest[1];
  const maxFiles = Number(rest[2] ?? 300);
  const maxBytes = Number(rest[3] ?? 1048576);
  let files = 0;
  const hits = [];
  function scan(d) {
    let ents;
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const f of ents) {
      if (files >= maxFiles) return;
      const p = path.join(d, f.name);
      if (f.isDirectory()) { if (f.name !== 'node_modules' && f.name !== '.git') scan(p); continue; }
      if (!/\.(js|mjs|cjs|ts|tsx|jsx|json|md|yml|yaml|css)$/.test(f.name)) continue;
      let sz = 0;
      try { sz = fs.statSync(p).size; } catch { continue; }
      if (sz > maxBytes) continue;
      files++;
      let txt;
      try { txt = fs.readFileSync(p, 'utf8'); } catch { continue; }
      const lines = txt.split('\n');
      let printed = 0;
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].includes(needle)) {
          hits.push(p + ':' + (i + 1) + ': ' + lines[i].slice(0, 220));
          printed++;
          if (printed >= 20) { hits.push(p + ': ...[more matches in file]'); break; }
        }
      }
      if (hits.length > 600) return;
    }
  }
  scan(dir);
  console.log(hits.slice(0, 600).join('\n'));
  console.log('--- scanned files: ' + files + ', hits: ' + hits.length);
} else if (cmd === 'resolve') {
  console.log(path.dirname(require.resolve(rest[0] + '/package.json', { paths: [rest[1]] })));
} else {
  console.error('unknown cmd');
  process.exit(1);
}
