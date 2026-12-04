// usage: node scripts/cdp-shot.mjs <url> <expr> <screenshotPath> [timeoutMs]
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import fs from 'node:fs';

const url = process.argv[2];
const expr = process.argv[3];
const shot = process.argv[4];
const timeout = Number(process.argv[5] || 25000);
const port = 9334;
const prof = '/tmp/cfx-shot-prof-' + process.pid;
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--remote-debugging-port=' + port, '--user-data-dir=' + prof,
  '--window-size=1440,1200', '--hide-scrollbars', 'about:blank',
], { stdio: 'ignore' });
const get = (u) => fetch(u).then((r) => r.json());
async function main() {
  let v = null;
  for (let i = 0; i < 80; i += 1) { try { v = await get('http://127.0.0.1:' + port + '/json/version'); break; } catch { await sleep(120); } }
  const targets = await get('http://127.0.0.1:' + port + '/json/list');
  const target = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  const send = (method, params = {}) => new Promise((resolve, reject) => { const mid = ++id; pending.set(mid, { resolve, reject }); ws.send(JSON.stringify({ id: mid, method, params })); });
  ws.onmessage = (evt) => { const m = JSON.parse(evt.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); if (m.error) p.reject(new Error(JSON.stringify(m.error))); else p.resolve(m.result); } };
  await new Promise((r) => { ws.onopen = r; });
  await send('Page.enable'); await send('Runtime.enable'); await send('Page.navigate', { url });
  const start = Date.now(); let last = null;
  while (Date.now() - start < timeout) {
    await sleep(300);
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: false });
    last = r.result && r.result.value;
    if (last && last !== 'PENDING') break;
  }
  console.log(JSON.stringify({ value: last }));
  if (shot) {
    const img = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    fs.writeFileSync(shot, Buffer.from(img.data, 'base64'));
    console.log('screenshot:', shot);
  }
  ws.close(); chrome.kill();
}
main().catch((e) => { console.error(e.message); chrome.kill(); process.exit(1); });
