// Minimal CDP checker: launch headless Chrome, open a URL, poll until a JS expression matches, print result.
// usage: node scripts/cdp-check.mjs <url> <expr> [timeoutMs]
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const url = process.argv[2];
const expr = process.argv[3] || 'document.title';
const timeout = Number(process.argv[4] || 20000);
const port = 9333;
const prof = '/tmp/cfx-chrome-prof-' + process.pid;
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--remote-debugging-port=' + port, '--user-data-dir=' + prof,
  '--window-size=1440,1000', 'about:blank',
], { stdio: 'ignore' });

function j(url) { return fetch(url).then((r) => r.json()); }
async function main() {
  let version = null;
  for (let i = 0; i < 60; i += 1) {
    try { version = await j('http://127.0.0.1:' + port + '/json/version'); break; } catch { await sleep(120); }
  }
  if (!version) throw new Error('chrome did not start');
  const targets = await j('http://127.0.0.1:' + port + '/json/list');
  let target = targets.find((t) => t.type === 'page');
  if (!target) throw new Error('no page target');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const msgId = ++id;
    pending.set(msgId, { resolve, reject });
    ws.send(JSON.stringify({ id: msgId, method, params }));
  });
  ws.onmessage = (evt) => {
    const msg = JSON.parse(evt.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id); pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error))); else resolve(msg.result);
    }
  };
  await new Promise((resolve) => { ws.onopen = resolve; });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.navigate', { url });
  const start = Date.now();
  let last = null;
  while (Date.now() - start < timeout) {
    await sleep(250);
    const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    last = res.result && res.result.value;
    if (last && last !== 'running' && !String(last).startsWith('PENDING')) { console.log(JSON.stringify({ ok: true, value: last })); ws.close(); chrome.kill(); return; }
  }
  console.log(JSON.stringify({ ok: false, last }));
  ws.close(); chrome.kill();
  process.exitCode = 1;
}
main().catch((e) => { console.error(e); chrome.kill(); process.exit(1); });
