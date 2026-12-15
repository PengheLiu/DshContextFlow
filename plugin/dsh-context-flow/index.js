/** Host half of dsh-context-flow:
 *  - PDF 页面栅格化（pdf.js + @napi-rs/canvas），供审阅工作台以图片方式展示 PDF；
 *  - 本机 loopback bridge：网页审阅把分组消息 POST 进来，Client 轮询后注入当前会话。
 */
import { readFile, writeFile, stat, mkdir, access, readdir } from 'node:fs/promises';
import { constants as FS } from 'node:fs';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir, homedir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const FEEDBACK_ROUTE = '/dsh-context-flow/web-feedback';
const PDF_INFO = '/dsh-context-flow/pdf-info';
const PDF_PAGE = '/dsh-context-flow/pdf-page';
const PDF_TEXT = '/dsh-context-flow/pdf-text';
const DOC_INFO = '/dsh-context-flow/document-info';
const DOC_PAGE = '/dsh-context-flow/document-page';
const DOC_TEXT = '/dsh-context-flow/document-text';
const IMAGE_ROUTE = '/dsh-context-flow/image';
const PASTE_IMAGE_ROUTE = '/dsh-context-flow/paste-image';

/* ---------- HTML / Office -> PDF 统一预览管线 ---------- */
const DOC_KINDS = {
  '.pdf': 'pdf', '.html': 'html', '.htm': 'html',
  '.docx': 'office', '.pptx': 'office', '.xlsx': 'office',
};
function docKindOf(absPath) { return DOC_KINDS[extname(absPath).toLowerCase()] || null; }

const convertCache = new Map();
let hostOfficeKit = null;
try { /* 由 apply(ctx) 注入 */ } catch { /* ignore */ }
let chromeCache;
let pythonCache;

async function existsExecutable(p) {
  try { await access(p, FS.X_OK); return true; } catch { return false; }
}
async function findChrome() {
  if (chromeCache !== undefined) return chromeCache;
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const c of candidates) { if (await existsExecutable(c)) { chromeCache = c; return c; } }
  chromeCache = null;
  return null;
}
async function findPython() {
  if (pythonCache !== undefined) return pythonCache;
  const candidates = [process.env.DSH_RUNTIME_PYTHON];
  const base = join(homedir(), '.dsh', 'dsh-runtimes');
  try {
    const dirs = await readdir(base);
    for (const d of dirs) candidates.push(join(base, d, 'dependencies', 'python', 'bin', 'python3'));
  } catch { /* ignore */ }
  for (const c of candidates) { if (c && await existsExecutable(c)) { pythonCache = c; return c; } }
  for (const c of ['/opt/homebrew/bin/python3', '/usr/local/bin/python3', '/usr/bin/python3']) {
    if (await existsExecutable(c)) { pythonCache = c; return c; }
  }
  pythonCache = null;
  return null;
}
function runProcess(cmd, args, timeoutMs = 120000) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) reject(new Error((stderr && String(stderr).trim().slice(-600)) || err.message));
      else resolve({ stdout, stderr });
    });
  });
}
async function ensurePrintable(absPath) {
  const kind = docKindOf(absPath);
  if (!kind) throw new Error('unsupported document type');
  const st = await stat(absPath);
  const version = String(st.mtimeMs);
  if (kind === 'pdf') return { pdfPath: absPath, kind, version };
  const cacheKey = absPath + ':' + version;
  const hit = convertCache.get(cacheKey);
  if (hit) return hit;
  const dir = join(tmpdir(), 'dsh-context-flow-convert');
  await mkdir(dir, { recursive: true });
  const hash = createHash('sha1').update(cacheKey).digest('hex').slice(0, 16);
  const pdfPath = join(dir, hash + '.pdf');
  try {
    const pdfStat = await stat(pdfPath);
    if (pdfStat.size > 100) {
      const result = { pdfPath, kind, version };
      convertCache.set(cacheKey, result);
      return result;
    }
  } catch { /* convert below */ }
  if (kind === 'office') {
    // 优先复用 DSH 自带的 officeKit（LibreOffice，与 DSH 原生 Office 预览同一渲染器）→ PDF
    if (hostOfficeKit && typeof hostOfficeKit.convert === 'function') {
      const kitKey = cacheKey + ':kit';
      const kitHash = createHash('sha1').update(kitKey).digest('hex').slice(0, 16);
      const kitPath = join(dir, kitHash + '.pdf');
      try {
        const pdfStat = await stat(kitPath);
        if (pdfStat.size > 100) {
          const result = { pdfPath: kitPath, kind, version, engine: 'officeKit' };
          convertCache.set(cacheKey, result);
          return result;
        }
      } catch { /* convert below */ }
      try {
        const bytes = await readFile(absPath);
        const output = await hostOfficeKit.convert({
          extension: extname(absPath).slice(1).toLowerCase(),
          priority: 'foreground',
          source: {
            key: absPath + ':' + version,
            version,
            bytes: bytes.byteLength,
            read: async () => ({ bytes: new Uint8Array(bytes), version }),
          },
        }, undefined);
        const pdfBytes = output && (output.pdf || output.data);
        if (!pdfBytes || pdfBytes.byteLength < 100) throw new Error('officeKit returned no PDF bytes');
        await writeFile(kitPath, pdfBytes);
        const result = { pdfPath: kitPath, kind, version, engine: 'officeKit' };
        convertCache.set(cacheKey, result);
        return result;
      } catch (kitErr) {
        // 记录原因并回退到 HTML 管线（例如 SDK 环境未带 officeKit）
        console.warn('[dsh-context-flow] officeKit conversion failed, falling back:', (kitErr && kitErr.message) || kitErr);
      }
    }
  }
  const chrome = await findChrome();
  if (!chrome) throw new Error('未找到 Chrome，无法渲染 HTML/Office 预览');
  let htmlPath = absPath;
  if (kind === 'office') {
    const python = await findPython();
    if (!python) throw new Error('未找到 Python 运行时，无法转换 Office 文档');
    htmlPath = join(dir, hash + '.html');
    const script = fileURLToPath(new URL('./convert/office2html.py', import.meta.url));
    await runProcess(python, [script, absPath, htmlPath]);
  }
  await runProcess(chrome, [
    '--headless=new', '--disable-gpu', '--no-pdf-header-footer',
    '--allow-file-access-from-files', '--virtual-time-budget=6000',
    '--print-to-pdf=' + pdfPath, pathToFileURL(htmlPath).href,
  ]);
  const result = { pdfPath, kind, version };
  convertCache.set(cacheKey, result);
  return result;
}
const MAX_BODY = 1_000_000;
const LOCAL_ORIGIN = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/;

/* ---------- PDF 渲染（Host 侧） ---------- */
const pdfDocs = new Map(); // absPath -> { mtimeMs, doc }
const pdfPageCache = new Map(); // key -> Buffer
const pdfTextCache = new Map(); // key -> lines

async function loadPdfDoc(absPath) {
  const st = await stat(absPath);
  const hit = pdfDocs.get(absPath);
  if (hit && hit.mtimeMs === st.mtimeMs) return hit.doc;
  const pdfjs = await import('./vendor/pdf.min.mjs');
  const data = new Uint8Array(await readFile(absPath));
  const doc = await pdfjs.getDocument({ data, useSystemFonts: true, disableWorker: true }).promise;
  pdfDocs.set(absPath, { mtimeMs: st.mtimeMs, doc });
  return doc;
}

async function renderPdfPage(absPath, pageNumber) {
  const st = await stat(absPath);
  const cacheKey = absPath + ':' + st.mtimeMs + ':' + pageNumber;
  const cached = pdfPageCache.get(cacheKey);
  if (cached) return cached;
  const doc = await loadPdfDoc(absPath);
  if (!(pageNumber >= 1 && pageNumber <= doc.numPages)) throw new Error('page out of range');
  const { createCanvas } = await import('@napi-rs/canvas');
  const page = await doc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(2, 1400 / base.width);
  const viewport = page.getViewport({ scale });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
  const png = canvas.toBuffer('image/png');
  if (page.cleanup) page.cleanup();
  pdfPageCache.set(cacheKey, png);
  if (pdfPageCache.size > 60) pdfPageCache.delete(pdfPageCache.keys().next().value);
  return png;
}

async function pdfTextLines(absPath, pageNumber) {
  const st = await stat(absPath);
  const cacheKey = absPath + ':' + st.mtimeMs + ':' + pageNumber;
  const cached = pdfTextCache.get(cacheKey);
  if (cached) return cached;
  const doc = await loadPdfDoc(absPath);
  if (!(pageNumber >= 1 && pageNumber <= doc.numPages)) throw new Error('page out of range');
  const pdfjs = await import('./vendor/pdf.min.mjs');
  const page = await doc.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const items = [];
  const tokens = [];
  for (const item of content.items || []) {
    const str = String(item.str || '');
    if (!str) continue;
    const tx = pdfjs.Util.transform(viewport.transform, item.transform);
    const h = Math.hypot(tx[1], tx[3]) || Number(item.height) || 10;
    const w = Number(item.width) || 0;
    const yTop = tx[5] - h * 0.78;
    const isSpace = !str.trim();
    if (!isSpace) {
      items.push({ str, x: tx[4], y: yTop, w, h });
      // 逐字符拆 token：部分选中时高亮只覆盖选中的字符（Office/Excel 导出的 PDF 文本常按整行/整格输出）
      const chars = Array.from(str);
      const n = chars.length || 1;
      const cw = w / n;
      for (let ci = 0; ci < chars.length; ci += 1) {
        tokens.push({
          text: chars[ci],
          x: (tx[4] + cw * ci) / viewport.width,
          y: yTop / viewport.height,
          w: cw / viewport.width,
          h: (h * 1.02) / viewport.height,
        });
      }
    } else if (w > 0) {
      tokens.push({
        text: ' ',
        x: tx[4] / viewport.width,
        y: (tx[5] - h * 0.35) / viewport.height,
        w: w / viewport.width,
        h: Math.max(0.004, (h * 0.5) / viewport.height),
      });
    }
  }
  tokens.sort((a, b) => (a.y - b.y) || (a.x - b.x));
  items.sort((a, b) => (a.y - b.y) || (a.x - b.x));
  const lines = [];
  for (const item of items) {
    const cy = item.y + item.h / 2;
    const last = lines[lines.length - 1];
    const tolerance = Math.max(4, item.h * 0.6);
    if (!last || Math.abs(cy - last.cy) > tolerance) {
      lines.push({ cy, x0: item.x, x1: item.x + item.w, y0: item.y, y1: item.y + item.h * 1.02, text: item.str });
    } else {
      last.x0 = Math.min(last.x0, item.x);
      last.x1 = Math.max(last.x1, item.x + item.w);
      last.y0 = Math.min(last.y0, item.y);
      last.y1 = Math.max(last.y1, item.y + item.h * 1.02);
      last.cy = (last.y0 + last.y1) / 2;
      last.text += (needsSpace(last.text, item.str) ? ' ' : '') + item.str;
    }
  }
  if (page.cleanup) page.cleanup();
  const result = {
    lines: lines.map((l) => ({
      text: l.text,
      x: l.x0 / viewport.width,
      y: l.y0 / viewport.height,
      w: (l.x1 - l.x0) / viewport.width,
      h: (l.y1 - l.y0) / viewport.height,
    })),
    tokens,
  };
  pdfTextCache.set(cacheKey, result);
  if (pdfTextCache.size > 60) pdfTextCache.delete(pdfTextCache.keys().next().value);
  return result;
}

function needsSpace(prev, next) {
  if (!prev || !next) return false;
  if (/\s$/.test(prev) || /^\s/.test(next)) return false;
  // CJK 不需要空格
  if (/[\u3000-\u9fff\uff00-\uffef]$/.test(prev) || /^[\u3000-\u9fff\uff00-\uffef]/.test(next)) return false;
  return true;
}

export function apply(ctx) {
  try {
    if (typeof ctx.get === 'function') hostOfficeKit = ctx.get('officeKit') || null;
  } catch { hostOfficeKit = null; }
  try {
    if (typeof ctx.inject === 'function') ctx.inject(['officeKit'], (kitScope) => { hostOfficeKit = kitScope.officeKit || null; });
  } catch { /* officeKit unavailable in this composition */ }
  const queue = [];
  let seq = 0;

  ctx.inject(['webServer'], (webCtx) => {
    /* ---------- PDF: 页数与版本 ---------- */
    webCtx.effect(() => webCtx.webServer.register({
      kind: 'exact',
      path: PDF_INFO,
      handler: async (req, res) => {
        const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,HEAD,OPTIONS', 'cache-control': 'no-store' };
        if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
        try {
          const url = new URL(req.url || '/', 'http://local.invalid');
          const absPath = String(url.searchParams.get('path') || '');
          if (!/^\//.test(absPath) || !/\.pdf$/i.test(absPath)) throw new Error('invalid pdf path');
          const st = await stat(absPath);
          const doc = await loadPdfDoc(absPath);
          res.writeHead(200, Object.assign({ 'content-type': 'application/json; charset=utf-8' }, cors));
          res.end(JSON.stringify({ ok: true, pages: doc.numPages, version: String(st.mtimeMs) }));
        } catch (err) {
          res.writeHead(400, Object.assign({ 'content-type': 'application/json; charset=utf-8' }, cors));
          res.end(JSON.stringify({ ok: false, error: (err && err.message) || String(err) }));
        }
      },
    }), 'dsh-context-flow: pdf info');

    /* ---------- PDF: 单页 PNG ---------- */
    webCtx.effect(() => webCtx.webServer.register({
      kind: 'exact',
      path: PDF_PAGE,
      handler: async (req, res) => {
        const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,HEAD,OPTIONS', 'cache-control': 'no-store' };
        if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
        try {
          const url = new URL(req.url || '/', 'http://local.invalid');
          const absPath = String(url.searchParams.get('path') || '');
          if (!/^\//.test(absPath) || !/\.pdf$/i.test(absPath)) throw new Error('invalid pdf path');
          const pageNumber = Math.max(1, Math.min(500, parseInt(url.searchParams.get('page') || '1', 10) || 1));
          const png = await renderPdfPage(absPath, pageNumber);
          res.writeHead(200, Object.assign({ 'content-type': 'image/png', 'content-length': png.length }, cors));
          res.end(png);
        } catch (err) {
          res.writeHead(400, Object.assign({ 'content-type': 'application/json; charset=utf-8' }, cors));
          res.end(JSON.stringify({ ok: false, error: (err && err.message) || String(err) }));
        }
      },
    }), 'dsh-context-flow: pdf page');

    /* ---------- PDF: 文本层（用于文字选择） ---------- */
    webCtx.effect(() => webCtx.webServer.register({
      kind: 'exact',
      path: PDF_TEXT,
      handler: async (req, res) => {
        const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,HEAD,OPTIONS', 'cache-control': 'no-store' };
        if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
        try {
          const url = new URL(req.url || '/', 'http://local.invalid');
          const absPath = String(url.searchParams.get('path') || '');
          if (!/^\//.test(absPath) || !/\.pdf$/i.test(absPath)) throw new Error('invalid pdf path');
          const pageNumber = Math.max(1, Math.min(500, parseInt(url.searchParams.get('page') || '1', 10) || 1));
          const text = await pdfTextLines(absPath, pageNumber);
          res.writeHead(200, Object.assign({ 'content-type': 'application/json; charset=utf-8' }, cors));
          res.end(JSON.stringify({ ok: true, page: pageNumber, lines: text.lines, tokens: text.tokens }));
        } catch (err) {
          res.writeHead(400, Object.assign({ 'content-type': 'application/json; charset=utf-8' }, cors));
          res.end(JSON.stringify({ ok: false, error: (err && err.message) || String(err) }));
        }
      },
    }), 'dsh-context-flow: pdf text layer');

    /* ---------- 诊断 ---------- */
    webCtx.effect(() => webCtx.webServer.register({
      kind: 'exact',
      path: '/dsh-context-flow/status',
      handler: (req, res) => {
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, build: '0.6.10', pdf: 'host-canvas', text: true, html: true, office: true }));
      },
    }), 'dsh-context-flow: status');

    /* ---------- Markdown 本地图片（相对路径解析后经 Host 读取） ---------- */
    const IMAGE_TYPES = {
      '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
      '.webp': 'image/webp', '.bmp': 'image/bmp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
      '.avif': 'image/avif',
    };
    webCtx.effect(() => webCtx.webServer.register({
      kind: 'exact',
      path: IMAGE_ROUTE,
      handler: async (req, res) => {
        try {
          const url = new URL(req.url || '/', 'http://local.invalid');
          const absPath = String(url.searchParams.get('path') || '');
          const type = IMAGE_TYPES[extname(absPath).toLowerCase()];
          if (!type || !/^\//.test(absPath)) throw new Error('invalid image path');
          const bytes = await readFile(absPath);
          res.writeHead(200, { 'content-type': type, 'content-length': bytes.length, 'cache-control': 'private, max-age=60', 'access-control-allow-origin': '*' });
          res.end(bytes);
        } catch (err) {
          res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
          res.end((err && err.message) || 'image not found');
        }
      },
    }), 'dsh-context-flow: markdown image');

    /* ---------- 截图粘贴：落盘后交给当前对话的 agent 读取 ---------- */
    const PASTE_DIR = join(tmpdir(), 'dsh-context-flow-paste');
    webCtx.effect(() => webCtx.webServer.register({
      kind: 'exact',
      path: PASTE_IMAGE_ROUTE,
      handler: async (req, res) => {
        const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST,OPTIONS', 'cache-control': 'no-store' };
        if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
        if (req.method !== 'POST') { res.writeHead(405, Object.assign({ 'content-type': 'application/json; charset=utf-8' }, cors)); res.end(JSON.stringify({ ok: false, error: 'method not allowed' })); return; }
        let body = '';
        let tooLarge = false;
        req.on('data', (chunk) => { if (tooLarge) return; body += chunk; if (body.length > 9_000_000) { tooLarge = true; body = ''; } });
        try { await new Promise((resolve, reject) => { req.on('end', resolve); req.on('error', reject); }); }
        catch { res.writeHead(400, Object.assign({ 'content-type': 'application/json; charset=utf-8' }, cors)); res.end(JSON.stringify({ ok: false, error: 'bad request' })); return; }
        try {
          if (tooLarge) throw new Error('screenshot too large');
          const data = JSON.parse(body || '{}');
          const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(data.dataUrl || ''));
          if (!m) throw new Error('invalid image data');
          const bytes = Buffer.from(m[2], 'base64');
          if (bytes.length > 6_500_000) throw new Error('screenshot too large');
          await mkdir(PASTE_DIR, { recursive: true });
          const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
          const name = 'pasted-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7) + '.' + ext;
          const abs = join(PASTE_DIR, name);
          await writeFile(abs, bytes);
          res.writeHead(200, Object.assign({ 'content-type': 'application/json; charset=utf-8' }, cors));
          res.end(JSON.stringify({ ok: true, path: abs, name, url: IMAGE_ROUTE + '?path=' + encodeURIComponent(abs) }));
        } catch (err) {
          res.writeHead(400, Object.assign({ 'content-type': 'application/json; charset=utf-8' }, cors));
          res.end(JSON.stringify({ ok: false, error: (err && err.message) || String(err) }));
        }
      },
    }), 'dsh-context-flow: paste screenshot');

    /* ---------- 统一文档（PDF / HTML / Office）预览 ---------- */
    const docCors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,HEAD,OPTIONS', 'cache-control': 'no-store' };
    const readDocPath = (req) => {
      const url = new URL(req.url || '/', 'http://local.invalid');
      const raw = String(url.searchParams.get('path') || '');
      if (!/^\//.test(raw) || !docKindOf(raw)) throw new Error('invalid document path');
      return raw;
    };

    webCtx.effect(() => webCtx.webServer.register({
      kind: 'exact',
      path: DOC_INFO,
      handler: async (req, res) => {
        if (req.method === 'OPTIONS') { res.writeHead(204, docCors); res.end(); return; }
        try {
          const absPath = readDocPath(req);
          const info = await ensurePrintable(absPath);
          const doc = await loadPdfDoc(info.pdfPath);
          res.writeHead(200, Object.assign({ 'content-type': 'application/json; charset=utf-8' }, docCors));
          res.end(JSON.stringify({ ok: true, kind: info.kind, pages: doc.numPages, version: info.version, engine: info.engine || null }));
        } catch (err) {
          res.writeHead(400, Object.assign({ 'content-type': 'application/json; charset=utf-8' }, docCors));
          res.end(JSON.stringify({ ok: false, error: (err && err.message) || String(err) }));
        }
      },
    }), 'dsh-context-flow: document info');

    webCtx.effect(() => webCtx.webServer.register({
      kind: 'exact',
      path: DOC_PAGE,
      handler: async (req, res) => {
        if (req.method === 'OPTIONS') { res.writeHead(204, docCors); res.end(); return; }
        try {
          const absPath = readDocPath(req);
          const url = new URL(req.url || '/', 'http://local.invalid');
          const pageNumber = Math.max(1, Math.min(500, parseInt(url.searchParams.get('page') || '1', 10) || 1));
          const info = await ensurePrintable(absPath);
          const png = await renderPdfPage(info.pdfPath, pageNumber);
          res.writeHead(200, Object.assign({ 'content-type': 'image/png', 'content-length': png.length }, docCors));
          res.end(png);
        } catch (err) {
          res.writeHead(400, Object.assign({ 'content-type': 'application/json; charset=utf-8' }, docCors));
          res.end(JSON.stringify({ ok: false, error: (err && err.message) || String(err) }));
        }
      },
    }), 'dsh-context-flow: document page');

    webCtx.effect(() => webCtx.webServer.register({
      kind: 'exact',
      path: DOC_TEXT,
      handler: async (req, res) => {
        if (req.method === 'OPTIONS') { res.writeHead(204, docCors); res.end(); return; }
        try {
          const absPath = readDocPath(req);
          const url = new URL(req.url || '/', 'http://local.invalid');
          const pageNumber = Math.max(1, Math.min(500, parseInt(url.searchParams.get('page') || '1', 10) || 1));
          const info = await ensurePrintable(absPath);
          const text = await pdfTextLines(info.pdfPath, pageNumber);
          res.writeHead(200, Object.assign({ 'content-type': 'application/json; charset=utf-8' }, docCors));
          res.end(JSON.stringify({ ok: true, page: pageNumber, lines: text.lines, tokens: text.tokens }));
        } catch (err) {
          res.writeHead(400, Object.assign({ 'content-type': 'application/json; charset=utf-8' }, docCors));
          res.end(JSON.stringify({ ok: false, error: (err && err.message) || String(err) }));
        }
      },
    }), 'dsh-context-flow: document text');

    /* ---------- 网页审阅回传 bridge ---------- */
    webCtx.effect(() => webCtx.webServer.register({
      kind: 'exact',
      path: FEEDBACK_ROUTE,
      handler: async (req, res) => {
        const origin = String(req.headers.origin || '');
        const cors = origin && LOCAL_ORIGIN.test(origin)
          ? {
              'access-control-allow-origin': origin,
              'access-control-allow-methods': 'GET,POST,OPTIONS',
              'access-control-allow-headers': 'content-type',
              'access-control-max-age': '600',
              vary: 'Origin',
            }
          : {};
        const reply = (code, obj) => {
          res.writeHead(code, Object.assign({ 'content-type': 'application/json; charset=utf-8' }, cors));
          res.end(JSON.stringify(obj));
        };
        if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
        if (origin && !LOCAL_ORIGIN.test(origin)) { reply(403, { ok: false, error: 'origin not allowed' }); return; }
        if (req.method === 'GET') { reply(200, { ok: true, items: queue.splice(0, queue.length) }); return; }
        if (req.method !== 'POST') { reply(405, { ok: false, error: 'method not allowed' }); return; }

        let body = '';
        let tooLarge = false;
        req.on('data', (chunk) => {
          if (tooLarge) return;
          body += chunk;
          if (body.length > MAX_BODY) { tooLarge = true; body = ''; }
        });
        try {
          await new Promise((resolve, reject) => { req.on('end', resolve); req.on('error', reject); });
        } catch {
          reply(400, { ok: false, error: 'bad request' });
          return;
        }
        if (tooLarge) { reply(413, { ok: false, error: 'too large' }); return; }
        let data;
        try { data = JSON.parse(body || '{}'); } catch { reply(400, { ok: false, error: 'invalid json' }); return; }
        const message = typeof data.message === 'string' ? data.message : '';
        if (!message.trim()) { reply(400, { ok: false, error: 'empty message' }); return; }
        seq += 1;
        queue.push({
          id: seq,
          message: message.slice(0, 200_000),
          source: String(data.source || 'web').slice(0, 120),
          page: String(data.page || '').slice(0, 300),
          version: String(data.version || '').slice(0, 60),
          receivedAt: Date.now(),
        });
        if (queue.length > 50) queue.splice(0, queue.length - 50);
        reply(200, { ok: true, id: seq });
      },
    }), 'dsh-context-flow: web feedback bridge');
  });
}
