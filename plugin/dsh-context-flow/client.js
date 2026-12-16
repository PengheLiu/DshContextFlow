/* dsh-context-flow · Client half
 * 回流 Context Flow — 在交付物上批注，意见变成上下文回到当前对话。
 *
 * M1: markdown/text 审阅 + 12 工具统一标注 + 统一批注气泡 + 索引 + 发送到当前对话。
 * 宿主：shell overlay（portal 到 body）；入口：右侧栏文件预览工具栏。
 */
window.__ModuleLoader__.load({
  id: 'dsh-context-flow',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useRef } = React;

    /* ================= 共享 store（入口按钮 ↔ 工作台宿主） ================= */
    const store = (() => {
      let state = { open: false, sessionId: null, path: null };
      const subs = new Set();
      const notify = () => subs.forEach((fn) => { try { fn(); } catch { /* ignore */ } });
      return {
        get: () => state,
        subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
        set(patch) { state = Object.assign({}, state, patch); notify(); },
        open(sessionId, path) { this.set({ open: true, sessionId, path }); },
        close() { this.set({ open: false }); },
      };
    })();

    /* ================= 小工具 ================= */
    const COLORS = { yellow: '#C9A227', red: '#C66A5C', blue: '#6F91BA', green: '#7E9F83' };
    const COLOR_RGBA = { yellow: 'rgba(201,162,39,.34)', red: 'rgba(198,106,92,.15)', blue: 'rgba(111,145,186,.15)', green: 'rgba(126,159,131,.15)' };
    const TOOLS = [
      { id: 'select', key: 'V', label: '选择', icon: '<path d="M3 2l9 9-4 .6 1.8 3.4-1.7.9L6.3 12.5 3 15z" fill="currentColor"/>' },
      { id: 'highlight', key: 'H', label: '高亮', icon: '<rect x="2.5" y="9" width="9" height="3.4" rx="1" fill="currentColor"/><path d="M12 3.2l1.4 1.4-5.6 5.6-1.6.4.4-1.6z" fill="currentColor"/>' },
      { id: 'underline', key: 'U', label: '下划线', icon: '<path d="M4 2.5v5.2a4 4 0 008 0V2.5M3 13.5h10" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/>' },
      { id: 'strike', key: 'S', label: '删除线', icon: '<path d="M3 8h10M5 5.4a3 3 0 015.7 0M11 10.6a3 3 0 01-5.7 0" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/>' },
      { id: 'note', key: 'N', label: '批注', icon: '<path d="M2.5 3h11v7.4H7l-3 2.8v-2.8H2.5z" stroke="currentColor" stroke-width="1.4" fill="none" stroke-linejoin="round"/>' },
      { id: 'rect', key: 'R', label: '矩形', icon: '<rect x="2.6" y="3.6" width="10.8" height="8.8" rx="1.2" stroke="currentColor" stroke-width="1.5" fill="none"/>' },
      { id: 'ellipse', key: 'O', label: '椭圆', icon: '<ellipse cx="8" cy="8" rx="5.6" ry="4.6" stroke="currentColor" stroke-width="1.5" fill="none"/>' },
      { id: 'arrow', key: 'A', label: '箭头', icon: '<path d="M2.5 13.5L13 3M13 3h-4M13 3v4" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/>' },
      { id: 'line', key: 'L', label: '直线', icon: '<path d="M3 13L13 3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>' },
      { id: 'pen', key: 'P', label: '画笔', icon: '<path d="M3 12.2c2-4.5 3.4-1.6 4.6-3.6C9 6.4 10.2 9 13 3.4" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/>' },
      { id: 'number', key: '1', label: '序号', icon: '<circle cx="8" cy="8" r="5.4" stroke="currentColor" stroke-width="1.4" fill="none"/><text x="8" y="11" text-anchor="middle" font-size="8" fill="currentColor" font-family="sans-serif">1</text>' },
      { id: 'text', key: 'T', label: '文字', icon: '<path d="M3 3.5h10M8 3.5V13" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>' },
    ];

    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const nid = (list) => 'R' + (list.reduce((m, x) => Math.max(m, parseInt(String(x.id).slice(1), 10) || 0), 0) + 1);

    /* ================= 极简 Markdown 渲染（M1 不引第三方库） ================= */
    function splitTableRow(line) {
      return String(line).trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
    }
    function isTableStart(lines, i) {
      if (i + 1 >= lines.length) return false;
      if (!/\|/.test(lines[i])) return false;
      return /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(lines[i + 1]);
    }
    function renderMarkdown(src, baseDir) {
      const mdBase = baseDir || '';
      const lines = String(src || '').split(/\r?\n/);
      const out = [];
      let i = 0;
      let inCode = false, codeBuf = [], list = null;
      const flushList = () => { if (list) { out.push('<' + list + '>' + listItems.join('') + '</' + list + '>'); list = null; listItems = []; } };
      let listItems = [];
      while (i < lines.length) {
        const line = lines[i];
        if (inCode) {
          if (/^```/.test(line)) { out.push('<pre class="cfx-code"><code>' + esc(codeBuf.join('\n')) + '</code></pre>'); inCode = false; codeBuf = []; }
          else codeBuf.push(line);
          i++; continue;
        }
        if (/^```/.test(line)) { flushList(); inCode = true; i++; continue; }
        if (/^\s*$/.test(line)) { flushList(); i++; continue; }
        if (/^#{1,6}\s/.test(line)) {
          flushList();
          const m = /^(#{1,6})\s+(.*)$/.exec(line);
          const lv = m[1].length;
          out.push('<h' + lv + ' class="cfx-h">' + inlineMd(m[2], mdBase) + '</h' + lv + '>');
          i++; continue;
        }
        if (isTableStart(lines, i)) {
          flushList();
          const header = splitTableRow(line);
          const align = splitTableRow(lines[i + 1]).map((c) => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : c.startsWith(':') ? 'left' : ''));
          const rows = [];
          let j = i + 2;
          while (j < lines.length && /\|/.test(lines[j]) && !/^\s*$/.test(lines[j]) && !isTableStart(lines, j)) {
            rows.push(splitTableRow(lines[j])); j += 1;
          }
          const cell = (tag, text, idx) => '<' + tag + (align[idx] ? ' style="text-align:' + align[idx] + '"' : '') + '>' + inlineMd(text, mdBase) + '</' + tag + '>';
          out.push('<table class="cfx-table"><thead><tr>' + header.map((c, k) => cell('th', c, k)).join('') + '</tr></thead><tbody>' +
            rows.map((r) => '<tr>' + header.map((_, k) => cell('td', r[k] || '', k)).join('') + '</tr>').join('') +
            '</tbody></table>');
          i = j; continue;
        }
        if (/^\s*([-*+])\s+/.test(line)) {
          if (list !== 'ul') { flushList(); list = 'ul'; }
          let item = line.replace(/^\s*([-*+])\s+/, '');
          let box = '';
          const task = /^\[([ xX])\]\s+(.*)$/.exec(item);
          if (task) { box = '<span class="cfx-task">' + (task[1].trim() ? '☑' : '☐') + '</span> '; item = task[2]; }
          listItems.push('<li>' + box + inlineMd(item, mdBase) + '</li>');
          i++; continue;
        }
        if (/^\s*\d+[.)]\s+/.test(line)) {
          if (list !== 'ol') { flushList(); list = 'ol'; }
          listItems.push('<li>' + inlineMd(line.replace(/^\s*\d+[.)]\s+/, ''), mdBase) + '</li>');
          i++; continue;
        }
        if (/^\s*>\s?/.test(line)) {
          flushList();
          const buf = [];
          while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
            let q = lines[i].replace(/^\s*>\s?/, '');
            if (/^\s*>\s?/.test(q)) q = q.replace(/^\s*>\s?/, '');
            buf.push(q); i++;
          }
          out.push('<blockquote class="cfx-quote">' + buf.map((l) => inlineMd(l, mdBase)).join('<br/>') + '</blockquote>');
          continue;
        }
        if (/^\s*(---+|\*\*\*+)\s*$/.test(line)) { flushList(); out.push('<hr/>'); i++; continue; }
        flushList();
        const buf = [line];
        i++;
        while (i < lines.length && !/^\s*$/.test(lines[i]) && !/^(#{1,6}\s|```|\s*([-*+]|\d+[.)])\s+|^\s*>|\s*(---+|\*\*\*+)\s*$)/.test(lines[i]) && !isTableStart(lines, i)) { buf.push(lines[i]); i++; }
        out.push('<p class="cfx-p">' + inlineMd(buf.join(' '), mdBase) + '</p>');
      }
      if (inCode) out.push('<pre class="cfx-code"><code>' + esc(codeBuf.join('\n')) + '</code></pre>');
      flushList();
      return out.join('\n');
    }
    function mdBaseDir(baseDir) {
      const p = String(baseDir || '').replace(/\\/g, '/');
      const i = p.lastIndexOf('/');
      return i >= 0 ? p.slice(0, i + 1) : '';
    }
    function mdAssetUrl(raw, baseDir) {
      const u = String(raw || '').trim();
      if (!u) return '';
      if (/^(https?:|mailto:|tel:|#)/i.test(u)) return u;
      if (/^(data:image\/|blob:)/i.test(u)) return u;
      const base = mdBaseDir(baseDir);
      if (u.startsWith('/')) return '/dsh-context-flow/image?path=' + encodeURIComponent(u);
      const joined = base + u;
      const parts = joined.split('/');
      const norm = [];
      for (const part of parts) {
        if (part === '..') { if (norm.length > 1) norm.pop(); }
        else if (part !== '.' && part !== '') norm.push(part);
      }
      return '/dsh-context-flow/image?path=' + encodeURIComponent('/' + norm.join('/'));
    }
    function mdLinkUrl(raw, baseDir) {
      const u = String(raw || '').trim();
      if (!u) return '#';
      if (/^(https?:|mailto:|tel:|#)/i.test(u)) return u;
      if (u.startsWith('/')) return 'file://' + u;
      const base = mdBaseDir(baseDir);
      const joined = (base + u).split('/');
      const norm = [];
      for (const part of joined) {
        if (part === '..') { if (norm.length > 1) norm.pop(); }
        else if (part !== '.' && part !== '') norm.push(part);
      }
      return 'file:///' + norm.join('/');
    }
    function mdSafeUrl(u) {
      const raw = String(u || '').trim();
      if (/^\s*(javascript|vbscript)\s*:/i.test(raw)) return '';
      if (/^\s*data:text\/html/i.test(raw)) return '';
      return raw;
    }
    function inlineMd(s, baseDir) {
      const codes = [];
      let text = String(s == null ? '' : s);
      text = text.replace(/`([^`]+)`/g, (m, code) => {
        codes.push(esc(code));
        return '\u0000C' + (codes.length - 1) + '\u0000';
      });
      text = esc(text);
      const decode = (u) => String(u || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
      // 图片 ![alt](url "title")
      text = text.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, (m, alt, url, title) => {
        const decoded = decode(url);
        const safe = mdSafeUrl(decoded);
        if (!safe) return m;
        const src = mdAssetUrl(safe, baseDir);
        return '<img class="cfx-md-img" src="' + esc(src) + '" alt="' + alt + '"' + (title ? ' title="' + title + '"' : '') + '/>';
      });
      // 链接 [text](url "title")
      text = text.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, (m, label, url, title) => {
        const decoded = decode(url);
        const safe = mdSafeUrl(decoded);
        if (!safe) return m;
        const href = mdLinkUrl(safe, baseDir);
        return '<a class="cfx-link" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer"' + (title ? ' title="' + title + '"' : '') + '>' + label + '</a>';
      });
      // 自动链接 <https://...>（esc 后为 &lt;...&gt;）
      text = text.replace(/&lt;(https?:\/\/[^&\s]+)&gt;/g, (m, url) => '<a class="cfx-link" href="' + url + '" target="_blank" rel="noopener noreferrer">' + url + '</a>');
      // 删除线 / 粗体 / 斜体
      text = text.replace(/~~([^~]+)~~/g, '<del>$1</del>');
      text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      text = text.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
      text = text.replace(/\u0000C(\d+)\u0000/g, (m, i) => '<code class="cfx-inline-code">' + codes[Number(i)] + '</code>');
      return text;
    }

    /* ================= 文案 ================= */
    const BUILD = '0.6.17';
    const L = {
      brand: '回流 · Context Flow',
      subtitle: '把审阅意见变成上下文，回送到当前对话',
      send: '发送并回到对话',
      close: '关闭',
      empty: '划选文字开始标注，或用工具栏圈选页面区域。',
      loading: '正在读取文件…',
      error: '读取文件失败：',
      noDraft: '输入框已有内容，回流意见已复制到剪贴板，请清空后粘贴发送。',
    };

    /* ================= 文档类型 ================= */
    const PAGED_KINDS = ['pdf', 'html', 'docx', 'pptx', 'xlsx'];
    function kindOfPath(filePath) {
      if (/\.(md|markdown|mdx|txt)$/i.test(filePath)) return 'text';
      if (/\.pdf$/i.test(filePath)) return 'pdf';
      if (/\.(png|jpe?g|gif|webp|bmp)$/i.test(filePath)) return 'image';
      if (/\.html?$/i.test(filePath)) return 'html';
      if (/\.docx$/i.test(filePath)) return 'docx';
      if (/\.pptx$/i.test(filePath)) return 'pptx';
      if (/\.xlsx$/i.test(filePath)) return 'xlsx';
      return null;
    }
    function isPagedKind(k) { return PAGED_KINDS.includes(k); }
    function docKindLabel(k) {
      return ({ pdf: 'PDF', html: 'HTML', docx: 'Word', pptx: 'PPT', xlsx: 'Excel', image: '图片' })[k] || '文档';
    }
    function mimeOfPath(filePath) {
      if (/\.png$/i.test(filePath)) return 'image/png';
      if (/\.jpe?g$/i.test(filePath)) return 'image/jpeg';
      if (/\.gif$/i.test(filePath)) return 'image/gif';
      if (/\.webp$/i.test(filePath)) return 'image/webp';
      if (/\.bmp$/i.test(filePath)) return 'image/bmp';
      return 'application/octet-stream';
    }

    /* ================= 工作台（命令式挂载，React 只负责生命周期） ================= */
    function mountWorkspace(root, opts) {
      const { sessionId, path, readFile, loadBytes, sendText, getDraft } = opts;
      const pendingShots = new Set();
      const state = {
        text: '', docHtml: '', marks: [], nextId: 1, tool: 'select', color: 'yellow',
        popover: null, selection: null, undos: [], loading: true, error: '',
        version: '', history: [], railMode: 'marks', historyView: null,
        docKind: opts.kind || 'text', docPages: [], assetUrl: '', zoom: 1,
      };
      const paged = () => isPagedKind(state.docKind);
      const storageKey = 'dsh-context-flow.v1:' + sessionId + ':' + path;
      const $ = (sel) => root.querySelector(sel);

      root.innerHTML = TEMPLATE(L, esc(path).split('/').pop());
      root.setAttribute('data-cfx-build', BUILD);
      root.setAttribute('data-window-drag-exclude', '');
      const docEl = $('.cfx-doc');
      const docwrapEl = $('.cfx-docwrap');
      const zoomWrapEl = $('.cfx-zoomwrap');
      const contentEl = $('.cfx-doc-content');
      const layerEl = $('.cfx-layer');
      const railListEl = $('.cfx-rail-list');
      const railCountEl = $('.cfx-rail-count');
      const sendBtn = $('.cfx-send');
      const pasteBtn = $('.cfx-paste-btn');
      const hudEl = $('.cfx-hud');
      const toastEl = $('.cfx-toast');
      const popEl = $('.cfx-pop');
      const selPopEl = $('.cfx-selpop');
      const titleEl = $('.cfx-file-name');
      const verEl = $('.cfx-ver');
      const historyBtn = $('[data-act="history"]');
      const histBanner = $('.cfx-histbanner');
      const railHeadTitle = $('.cfx-rail-head b');

      /* ---- toast ---- */
      let toastTimer = 0;
      function toast(msg) {
        toastEl.textContent = msg; toastEl.classList.add('show');
        clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1800);
      }
      /* ---- 自定义中文提示：悬停 / 聚焦图标时立即显示 ---- */
      const tipEl = $('.cfx-tip');
      let tipFor = null;
      function showTip(el) {
        if (!tipEl || !el || !el.dataset || !el.dataset.tip) return;
        tipFor = el; tipEl.textContent = el.dataset.tip; tipEl.classList.add('show');
        const r = el.getBoundingClientRect();
        const tw = tipEl.offsetWidth || 60, th = tipEl.offsetHeight || 22;
        let x = Math.max(8, Math.min(window.innerWidth - tw - 8, r.left + r.width / 2 - tw / 2));
        let y = r.top - th - 8; if (y < 8) y = r.bottom + 8;
        tipEl.style.left = x + 'px'; tipEl.style.top = y + 'px';
      }
      function hideTip() { tipFor = null; if (tipEl) tipEl.classList.remove('show'); }
      root.addEventListener('mouseover', (e) => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t && root.contains(t)) showTip(t); });
      root.addEventListener('mouseout', (e) => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t && (!e.relatedTarget || !t.contains(e.relatedTarget))) hideTip(); });
      root.addEventListener('focusin', (e) => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t) showTip(t); });
      root.addEventListener('focusout', hideTip);
      root.addEventListener('mousedown', hideTip, true);

      /* ---- persistence（版本绑定：标注只属于它所审阅的那个文件版本） ---- */
      function shortVersion(v) { return v ? String(v).slice(0, 8) : '未知'; }
      // 空标注规则：批注框、图形（矩形/椭圆/箭头/直线/画笔）以及空文字框在未写内容时关闭即取消痕迹
      function isCancelableEmpty(m) {
        if (!m || !m.tool) return false;
        const body = String(m.body || '').trim();
        if (body) return false;
        if (m.tool === 'note') return true;
        if (['rect', 'ellipse', 'arrow', 'line', 'pen'].includes(m.tool)) return true;
        if (m.tool === 'text') return !String(m.textValue || '').trim();
        return false;
      }
      function normalizeMarks(list) {
        // 空批注 / 空图形不保留，与 web 端一致
        return (Array.isArray(list) ? list : []).filter((m) => !isCancelableEmpty(m));
      }
      function save() {
        try {
          localStorage.setItem(storageKey, JSON.stringify({
            schema: 2,
            version: state.version,
            docKind: state.docKind,
            text: (state.text || '').slice(0, 200000),
            marks: state.marks,
            nextId: state.nextId,
            updatedAt: Date.now(),
            history: state.history,
          }));
        } catch { /* ignore */ }
      }
      function archiveActive(reason) {
        if (!state.marks.length) return 0;
        const count = state.marks.length;
        state.history.unshift({
          version: state.version,
          savedAt: Date.now(),
          docKind: state.docKind,
          text: (state.text || '').slice(0, 200000),
          marks: state.marks,
        });
        if (state.history.length > 20) state.history.length = 20;
        state.marks = [];
        state.nextId = 1;
        save();
        toast('已归档上一版 ' + count + ' 条标注' + (reason ? '（' + reason + '）' : ''));
        return count;
      }
      function loadForVersion(version) {
        state.version = version || '';
        let parsed = null;
        try {
          const raw = localStorage.getItem(storageKey);
          if (raw) parsed = JSON.parse(raw);
        } catch { parsed = null; }
        if (!parsed) { save(); return; }
        state.history = Array.isArray(parsed.history) ? parsed.history : [];
        if (parsed.schema === 2) {
          if (parsed.version !== state.version) {
            const archived = Array.isArray(parsed.marks) ? parsed.marks : [];
            if (archived.length) {
              state.history.unshift({ version: parsed.version, savedAt: parsed.updatedAt || Date.now(), text: parsed.text || '', marks: archived });
              toast('文件已更新：上一版 ' + archived.length + ' 条标注已归档到历史版本');
            }
            state.marks = []; state.nextId = 1; save();
          } else {
            state.marks = normalizeMarks(parsed.marks);
            state.nextId = parsed.nextId || state.marks.length + 1;
          }
        } else {
          // 旧格式迁移：视为当前版本的标注
          state.marks = normalizeMarks(parsed.marks);
          state.nextId = parsed.nextId || state.marks.length + 1;
          save();
        }
      }

      /* ---- 读取文件 ---- */
      function showDocError(err) {
        state.loading = false; state.error = (err && err.message) || String(err);
        contentEl.innerHTML = '<div class="cfx-loaderr">' + esc(L.error) + esc(state.error) + '</div>';
      }
      function showDocLoading(msg) {
        contentEl.innerHTML = '<div class="cfx-doc-loading">' + esc(msg) + '</div>';
      }
      function bootText() {
        readFile().then((res) => {
          const text = typeof res === 'string' ? res : (res && res.text) || '';
          const version = (res && res.version) || '';
          state.text = text; state.loading = false;
          contentEl.innerHTML = renderMarkdown(text, path);
          loadForVersion(version);
          renderMarks(); refreshZoomLayout(); renderRail(); syncUi();
        }).catch(showDocError);
      }
      function bootImage() {
        showDocLoading('正在加载图片…');
        loadBytes().then((res) => {
          const version = (res && res.version) || '';
          state.version = version; state.loading = false;
          if (state.assetUrl) { try { URL.revokeObjectURL(state.assetUrl); } catch { /* ignore */ } }
          state.assetUrl = URL.createObjectURL(new Blob([res.data], { type: mimeOfPath(path) }));
          contentEl.innerHTML = '<img class="cfx-asset" alt=""/>';
          const img = contentEl.querySelector('img');
          img.onload = () => {
            loadForVersion(version);
            renderMarks(); refreshZoomLayout(); renderRail(); syncUi();
            toast('图片已加载');
          };
          img.onerror = () => showDocError(new Error('图片解码失败'));
          img.src = state.assetUrl;
        }).catch(showDocError);
      }
      async function bootPdf() {
        showDocLoading('正在渲染 PDF…');
        try {
          const infoRes = await fetch('/dsh-context-flow/document-info?path=' + encodeURIComponent(path));
          const info = await infoRes.json().catch(() => ({}));
          if (!infoRes.ok || !info || !info.ok) throw new Error((info && info.error) || ('HTTP ' + infoRes.status));
          const totalPages = Math.max(1, info.pages || 1);
          contentEl.innerHTML = '';
          const hostWrap = document.createElement('div');
          hostWrap.className = 'cfx-pdf';
          contentEl.appendChild(hostWrap);
          const pages = [];
          for (let i = 1; i <= totalPages; i += 1) {
            const wrap = document.createElement('div');
            wrap.className = 'cfx-pdf-page';
            const img = document.createElement('img');
            img.className = 'cfx-pdf-img';
            img.decoding = 'async';
            img.alt = '第 ' + i + ' 页';
            img.src = '/dsh-context-flow/document-page?path=' + encodeURIComponent(path) +
              '&page=' + i + '&v=' + encodeURIComponent(info.version || '');
            const tag = document.createElement('span');
            tag.className = 'cfx-pdf-tag';
            tag.textContent = '第 ' + i + ' 页';
            wrap.appendChild(img);
            wrap.appendChild(tag);
            hostWrap.appendChild(wrap);
            pages.push({ index: i, wrap });
          }
          await Promise.all(pages.map((pg) => new Promise((resolve) => {
            const img = pg.wrap.querySelector('img');
            if (img && img.complete) { resolve(); return; }
            if (img) {
              img.addEventListener('load', () => resolve(), { once: true });
              img.addEventListener('error', () => resolve(), { once: true });
            } else resolve();
          })));
          // 文本层：Host 侧抽取文字位置，页面侧叠加透明可选文本
          await Promise.all(pages.map(async (pg) => {
            try {
              const res = await fetch('/dsh-context-flow/document-text?path=' + encodeURIComponent(path) +
                '&page=' + pg.index + '&v=' + encodeURIComponent(info.version || ''));
              const data = await res.json();
              if (!data || !data.ok) return;
              const items = (Array.isArray(data.tokens) && data.tokens.length)
                ? data.tokens
                : (Array.isArray(data.lines) ? data.lines : []);
              if (!items.length) return;
              const layer = document.createElement('div');
              layer.className = 'cfx-pdf-text';
              for (const item of items) {
                const span = document.createElement('span');
                span.textContent = item.text;
                span.style.left = (item.x * 100) + '%';
                span.style.top = (item.y * 100) + '%';
                span.style.width = (item.w * 100) + '%';
                span.style.height = (item.h * 100) + '%';
                span._cfxText = item;
                layer.appendChild(span);
              }
              pg.wrap.appendChild(layer);
              pg._textLayer = layer;
            } catch { /* ignore text layer failure */ }
          }));
          await new Promise((resolve) => requestAnimationFrame(() => resolve()));
          syncPdfTextSize();
          if (!state._pdfResizeBound) {
            state._pdfResizeBound = true;
            document.addEventListener('resize', syncPdfTextSize);
          }
          state.docPages = pages.map((pg) => ({ index: pg.index, top: pg.wrap.offsetTop, height: pg.wrap.offsetHeight }));
          state.loading = false;
          loadForVersion(info.version ? String(info.version) : '');
          reanchorPdfTextMarks();
          refreshZoomLayout();
          requestAnimationFrame(refreshZoomLayout);
          renderMarks(); renderRail(); syncUi();
          toast(docKindLabel(state.docKind) + ' 已加载：' + totalPages + ' 页');
        } catch (err) {
          const message = (err && err.message) || String(err);
          state.loading = false;
          contentEl.innerHTML = '<div class="cfx-loaderr">' + esc(L.error) + esc(message) +
            '<div class="cfx-loaderr-hint">' + docKindLabel(state.docKind) + ' 由 Host 侧渲染；如果刚更新过插件，请重启一次 DSH 再刷新页面。</div>' +
            '<button class="cfx-retry">重新加载</button></div>';
          const retry = contentEl.querySelector('.cfx-retry');
          if (retry) retry.addEventListener('click', () => bootPdf());
        }
      }
      function reanchorPdfTextMarks() {
        if (!paged() || !state.marks.length) return 0;
        const spans = Array.from(contentEl.querySelectorAll('.cfx-pdf-text span'));
        if (!spans.length) return 0;
        const box = docEl.getBoundingClientRect();
        const metas = spans.map((sp) => {
          const r = sp.getBoundingClientRect();
          return {
            text: sp.textContent || '',
            x: (r.left - box.left) / box.w,
            y: (r.top - box.top) / box.h,
            w: r.width / box.w,
            h: r.height / box.h,
          };
        });
        const CJK_RADICALS = { '⻓': '长', '⻚': '页', '⻛': '风', '⻢': '马', '⻋': '车', '⻔': '门', '⻅': '见', '⻉': '贝', '⻓': '长', '⻐': '金', '⻥': '鱼', '⻦': '鸟' };
        const normOf = (t) => String(t).normalize('NFKC').replace(/[⻓⻚⻛⻢⻋⻔⻅⻉⻐⻥⻦]/g, (c) => CJK_RADICALS[c] || c).replace(/\s+/g, '');
        const full = metas.map((m) => m.text).join('');
        const norm = normOf(full);
        let changed = 0;
        const markRects = (from, to) => {
          const raw = [];
          for (let i = from; i <= to; i += 1) {
            const m = metas[i];
            if (!m || !m.text.trim()) continue;
            raw.push({ x: m.x, y: m.y, w: m.w, h: m.h });
          }
          const merged = [];
          for (const r of raw) {
            const cy = r.y + r.h / 2;
            const g = merged.find((g) => Math.abs((g.y + g.h / 2) - cy) <= Math.max(g.h, r.h) * 0.65 + 0.002);
            if (!g) { merged.push(Object.assign({}, r)); continue; }
            const x1 = Math.max(g.x + g.w, r.x + r.w);
            const y1 = Math.max(g.y + g.h, r.y + r.h);
            g.x = Math.min(g.x, r.x);
            g.y = Math.min(g.y, r.y);
            g.w = x1 - g.x;
            g.h = y1 - g.y;
          }
          return merged;
        };
        state.marks.forEach((m) => {
          if (m.type !== 'text' || !m.quote) return;
          const q = normOf(m.quote);
          if (!q) return;
          const at = norm.indexOf(q);
          if (at < 0) return;
          // 映射规范化文本位置到 token 区间
          let count = 0;
          let from = -1;
          let to = -1;
          for (let i = 0; i < metas.length; i += 1) {
            const chars = normOf(metas[i].text);
            if (!chars) continue;
            if (from < 0 && count + chars.length > at) from = i;
            count += chars.length;
            if (from >= 0 && count >= at + q.length) { to = i; break; }
          }
          if (from < 0 || to < 0) return;
          const rects = markRects(from, to);
          if (rects.length) { m.rects = rects; changed += 1; }
        });
        if (changed) { save(); }
        return changed;
      }
      function syncPdfTextSize() { /* 静态字号即可；缩放使用 transform，不再逐 span 重设 */ }
      if (state.docKind === 'image') bootImage();
      else if (paged()) bootPdf();
      else bootText();

      /* ---- PDF 页定位 ---- */
      function pageAtY(yNorm) {
        if (!paged() || !state.docPages.length) return 1;
        const y = yNorm * docEl.clientHeight;
        for (let i = 0; i < state.docPages.length; i += 1) {
          const pg = state.docPages[i];
          if (y >= pg.top - 2 && y <= pg.top + pg.height + 2) return pg.index;
        }
        return y < (state.docPages[0].top || 0) ? 1 : state.docPages[state.docPages.length - 1].index;
      }
      function pageOfMark(m) {
        if (!paged()) return 1;
        const y = m.geom ? m.geom.y : (m.rects && m.rects[0] ? m.rects[0].y : 0);
        return pageAtY(y);
      }
      function pageLabel(m) {
        if (!paged()) return '';
        const ys = (m.type === 'text' && m.rects && m.rects.length) ? m.rects.map((r) => r.y) : [(m.geom ? m.geom.y : 0)];
        const pages = Array.from(new Set(ys.map(pageAtY))).sort((a, b) => a - b);
        if (!pages.length) return '第 1 页';
        return pages.length === 1 ? '第 ' + pages[0] + ' 页' : '第 ' + pages[0] + '–' + pages[pages.length - 1] + ' 页';
      }
      function areaSuffix(m) {
        if (paged()) return pageLabel(m) + '区域';
        if (state.docKind === 'image') return '图片区域';
        return '页面区域';
      }

      /* ---- 缩放（transform，仅视觉缩放，不重排内容 → 即时响应） ---- */
      function updateZoomLabel() {
        const el = hudEl.querySelector('.cfx-zoom-label');
        if (el) el.textContent = Math.round(state.zoom * 100) + '%';
      }
      function refreshZoomLayout() {
        if (!zoomWrapEl) return;
        const z = state.zoom || 1;
        docEl.style.transform = z === 1 ? '' : 'scale(' + z + ')';
        zoomWrapEl.style.width = Math.round(docEl.offsetWidth * z) + 'px';
        zoomWrapEl.style.height = Math.round(docEl.offsetHeight * z) + 'px';
      }
      function applyZoom(next) {
        const z = Math.max(0.5, Math.min(2.5, Math.round(next * 10) / 10));
        if (z === state.zoom) return;
        const scroller = docwrapEl;
        const ratio = scroller ? (scroller.scrollTop + scroller.clientHeight / 2) / Math.max(1, scroller.scrollHeight) : 0.5;
        state.zoom = z;
        refreshZoomLayout();
        updateZoomLabel();
        if (scroller) requestAnimationFrame(() => { scroller.scrollTop = Math.max(0, ratio * scroller.scrollHeight - scroller.clientHeight / 2); });
      }
      function reanchorTextMarks() {
        if (!contentEl) return 0;
        const walker = document.createTreeWalker(contentEl, NodeFilter.SHOW_TEXT);
        const map = [];
        let norm = '';
        let node = walker.nextNode();
        while (node) {
          const text = node.nodeValue || '';
          for (let i = 0; i < text.length; i += 1) {
            const ch = text[i];
            if (/\s/.test(ch)) continue;
            norm += ch;
            map.push({ node, offset: i });
          }
          node = walker.nextNode();
        }
        if (!norm) return 0;
        let changed = 0;
        state.marks.forEach((m) => {
          if (m.type !== 'text' || !m.quote) return;
          const q = String(m.quote).replace(/\s+/g, '');
          if (!q) return;
          const at = norm.indexOf(q);
          if (at < 0) return;
          const a = map[at];
          const b = map[at + q.length - 1];
          if (!a || !b) return;
          const range = document.createRange();
          range.setStart(a.node, a.offset);
          range.setEnd(b.node, b.offset + 1);
          const rects = normalizedRects(range);
          if (rects.length) { m.rects = rects; changed += 1; }
        });
        if (changed) save();
        return changed;
      }
      /* ---- 工具条 ---- */
      function buildHud() {
        const tools = TOOLS.map((t) => {
          const sep = t.id === 'note' ? '<span class="cfx-sep"></span>' : '';
          return sep + '<button class="cfx-tool" data-tool="' + t.id + '" data-tip="' + t.label + ' · ' + t.key + '" aria-label="' + t.label + '">' +
            '<svg viewBox="0 0 16 16">' + t.icon + '</svg><i>' + t.key + '</i></button>';
        }).join('');
        const COLOR_NAMES = { yellow: '标注黄', red: '印章红', blue: '审阅蓝', green: '校对绿' };
        const colors = Object.keys(COLORS).map((k) => '<button class="cfx-color" data-color="' + k + '" data-tip="' + (COLOR_NAMES[k] || k) + '" aria-label="' + (COLOR_NAMES[k] || k) + '" style="background:' + COLORS[k] + '"></button>').join('');
        hudEl.innerHTML = '<div class="cfx-tools">' + tools + '</div><span class="cfx-sep"></span>' + colors +
          '<span class="cfx-sep"></span>' +
          '<button class="cfx-icobtn" data-act="zoom-out" data-tip="缩小 · ⌘−" aria-label="缩小">−</button>' +
          '<button class="cfx-zoom-label" data-act="zoom-reset" data-tip="恢复 100%" aria-label="恢复 100%">100%</button>' +
          '<button class="cfx-icobtn" data-act="zoom-in" data-tip="放大 · ⌘+" aria-label="放大">＋</button>' +
          '<span class="cfx-sep"></span><button class="cfx-icobtn" data-act="undo" data-tip="撤销 · ⌘Z" aria-label="撤销">↺</button>';
        hudEl.querySelectorAll('[data-tool]').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));
        hudEl.querySelectorAll('.cfx-color').forEach((b) => b.addEventListener('click', () => setColor(b.dataset.color)));
        hudEl.querySelector('[data-act="undo"]').addEventListener('click', undo);
        hudEl.querySelector('[data-act="zoom-in"]').addEventListener('click', () => applyZoom(state.zoom + 0.1));
        hudEl.querySelector('[data-act="zoom-out"]').addEventListener('click', () => applyZoom(state.zoom - 0.1));
        hudEl.querySelector('[data-act="zoom-reset"]').addEventListener('click', () => applyZoom(1));
        setTool('select');
      }
      let hintShown = false;
      let nonTextHint = false;
      function setTool(tool) {
        state.tool = tool;
        if (state.docKind === 'image' && ['highlight', 'underline', 'strike', 'note'].includes(tool) && !nonTextHint) {
          nonTextHint = true;
          toast('图片暂不支持文本选择，请用图形工具圈选图片区域');
        }
        if (['rect', 'ellipse', 'arrow', 'line', 'pen'].includes(tool) && !hintShown) {
          hintShown = true;
          toast('拖动绘制 · 按住 Shift 锁定' + ((tool === 'rect' || tool === 'ellipse') ? '正方形/圆' : ' 0°/45°/90°'));
        }
        if (tool === 'note') toast('选文字 = 段落批注；在空白处点一下 = 插入批注框');
        hudEl.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === tool));
        const shape = ['rect', 'ellipse', 'arrow', 'line', 'pen', 'number', 'text'].includes(tool);
        root.classList.toggle('cfx-mode-draw', shape);
        docEl.parentElement.style.cursor = shape ? 'crosshair' : tool === 'note' ? 'copy' : ['highlight', 'underline', 'strike'].includes(tool) ? 'text' : 'default';
      }
      function setColor(color) {
        state.color = color;
        hudEl.querySelectorAll('.cfx-color').forEach((b) => b.classList.toggle('on', b.dataset.color === color));
        if (state.popover) {
          state.popover.color = color; save(); renderMarks();
          popEl.querySelectorAll('.cfx-color').forEach((b) => b.classList.toggle('on', b.dataset.color === color));
        }
      }

      /* ---- 标注数据 ---- */
      function addMark(partial) {
        pushUndo();
        const mark = Object.assign({
          id: nid(state.marks), file: path, type: 'text', tool: state.tool, color: state.color,
          quote: '', rects: [], geom: null, points: null, textValue: '', number: 0,
          body: '', suggestion: '', severity: 'must', status: 'draft',
        }, partial);
        state.marks.push(mark); save(); return mark;
      }

      /* ---- 截图粘贴 ---- */
      function screenshotFromFile(file) {
        return new Promise((resolve) => {
          const url = URL.createObjectURL(file);
          const img = new Image();
          img.onload = () => {
            try {
              const max = 1400;
              let w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
              if (w > max) { h = Math.round(h * max / w); w = max; }
              const c = document.createElement('canvas'); c.width = w; c.height = h;
              const g = c.getContext('2d');
              g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
              resolve(c.toDataURL('image/jpeg', .88));
            } catch { resolve(''); }
            try { URL.revokeObjectURL(url); } catch { /* ignore */ }
          };
          img.onerror = () => { try { URL.revokeObjectURL(url); } catch { /* ignore */ } resolve(''); };
          img.src = url;
        });
      }
      async function persistScreenshot(mark) {
        try {
          const res = await fetch('/dsh-context-flow/paste-image', {
            method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ dataUrl: mark.screenshot, name: mark.name || 'screenshot.jpg' }),
          });
          const data = await res.json();
          if (!data || !data.ok) throw new Error((data && data.error) || 'save failed');
          mark.path = data.path;
          mark.screenshot = data.url;
          save(); renderRail();
        } catch (err) {
          toast('截图已保留在右栏，但未能写入本地文件');
        }
      }
      async function addScreenshot(file) {
        const dataUrl = await screenshotFromFile(file);
        if (!dataUrl) { toast('截图读取失败，请重试'); return; }
        const mark = addMark({
          type: 'image', tool: 'image', color: 'blue', screenshot: dataUrl,
          name: (file && file.name) || 'pasted-screenshot.jpg', body: '',
        });
        save(); renderRail(); syncUi();
        toast('截图已粘贴到右侧栏');
        const p = persistScreenshot(mark);
        pendingShots.add(p); p.finally(() => pendingShots.delete(p));
      }
      function onPaste(e) {
        if (!root.isConnected) return;
        const items = e.clipboardData && e.clipboardData.items;
        if (!items) return;
        let file = null;
        for (const item of items) {
          if (item.kind === 'file' && /^image\//.test(item.type)) { file = item.getAsFile(); break; }
        }
        if (!file) return;
        e.preventDefault();
        addScreenshot(file);
      }
      async function pasteFromClipboard() {
        if (!navigator.clipboard || typeof navigator.clipboard.read !== 'function') {
          toast('当前环境不能直接读剪贴板，请按 ⌘/Ctrl+V 粘贴截图');
          return;
        }
        try {
          const items = await navigator.clipboard.read();
          for (const item of items) {
            const type = (item.types || []).find((t) => /^image\//.test(t));
            if (!type) continue;
            const blob = await item.getType(type);
            const file = new File([blob], 'clipboard-screenshot.jpg', { type });
            addScreenshot(file);
            return;
          }
          toast('剪贴板里没有图片');
        } catch (err) {
          toast('无法读取剪贴板，请按 ⌘/Ctrl+V 粘贴截图');
        }
      }
      function pushUndo() {
        state.undos.push(JSON.stringify({ marks: state.marks, nextId: state.nextId }));
        if (state.undos.length > 40) state.undos.shift();
      }
      function undo() {
        if (!state.undos.length) { toast('没有可撤销的操作'); return; }
        const prev = JSON.parse(state.undos.pop());
        state.marks = prev.marks; state.nextId = prev.nextId;
        save(); closePopover(); renderMarks(); renderRail(); syncUi(); toast('已撤销');
      }
      function sendable() { return state.marks.filter((m) => m.status === 'draft'); }

      /* ---- 渲染标注（统一 overlay） ---- */
      function contentBox() {
        const r = docEl.getBoundingClientRect();
        return { left: r.left, top: r.top, w: docEl.clientWidth, h: docEl.clientHeight };
      }
      function viewMarks() { return state.historyView ? (state.historyView.marks || []) : state.marks; }
      function renderMarks() {
        const box = contentBox();
        const readonly = !!state.historyView;
        if (readonly && state.historyView.docKind && state.historyView.docKind !== 'text' && !state.historyView.text) {
          layerEl.innerHTML = '';
          renderRail(); syncUi();
          return;
        }
        layerEl.innerHTML = '';
        viewMarks().forEach((m) => {
          if (m.type === 'text') {
            (m.rects || []).forEach((r) => {
              const d = document.createElement('div');
              d.className = 'cfx-mark cfx-mark-' + m.tool;
              d.dataset.id = m.id;
              const rx = Math.max(0, Math.min(1, r.x));
              const ry = Math.max(0, Math.min(1, r.y));
              const rw = Math.max(0, Math.min(1 - rx, r.w));
              const rh = Math.max(0, Math.min(1 - ry, r.h));
              d.style.left = rx * box.w + 'px'; d.style.top = ry * box.h + 'px';
              d.style.width = rw * box.w + 'px'; d.style.height = rh * box.h + 'px';
              if (m.tool === 'underline') {
                // 下划线画在行盒内部底边（border 会外扩导致偏移）
                d.style.background = 'transparent';
                d.style.boxShadow = 'inset 0 -2px 0 ' + COLORS[m.color];
              } else if (m.tool === 'strike') {
                // 删除线正好落在行盒中线
                const c = COLORS[m.color];
                d.style.background = 'linear-gradient(to bottom, transparent calc(50% - 1px), ' + c + ' calc(50% - 1px), ' + c + ' calc(50% + 1px), transparent calc(50% + 1px))';
              } else d.style.background = COLOR_RGBA[m.color];
              if (m.status === 'sent') d.style.opacity = '.55';
              if (!readonly) d.addEventListener('click', (ev) => { ev.stopPropagation(); openPopover(m); });
              layerEl.appendChild(d);
            });
            if (m.body) {
              const last = (m.rects || [])[m.rects.length - 1];
              if (last) {
                const b = document.createElement('div');
                b.className = 'cfx-badge'; b.textContent = m.id.slice(1);
                b.style.left = (last.x + last.w) * box.w + 2 + 'px';
                b.style.top = last.y * box.h - 7 + 'px';
                b.style.background = COLORS[m.color];
                if (!readonly) b.addEventListener('click', (ev) => { ev.stopPropagation(); openPopover(m); });
                layerEl.appendChild(b);
              }
            }
          } else {
            const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.setAttribute('class', 'cfx-shape');
            svg.setAttribute('viewBox', '0 0 ' + box.w + ' ' + box.h);
            svg.style.cssText = 'position:absolute;left:0;top:0;width:' + box.w + 'px;height:' + box.h + 'px';
            const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
            const color = COLORS[m.color] || COLORS.yellow;
            const gm = m.geom || { x: 0, y: 0, w: 0, h: 0 };
            let shape = null;
            if (m.tool === 'rect') {
              shape = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
              shape.setAttribute('x', gm.x * box.w); shape.setAttribute('y', gm.y * box.h);
              shape.setAttribute('width', gm.w * box.w); shape.setAttribute('height', gm.h * box.h);
              shape.setAttribute('rx', 3); shape.setAttribute('fill', 'none');
              shape.setAttribute('stroke', color); shape.setAttribute('stroke-width', 1.4);
            } else if (m.tool === 'ellipse') {
              shape = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
              shape.setAttribute('cx', (gm.x + gm.w / 2) * box.w); shape.setAttribute('cy', (gm.y + gm.h / 2) * box.h);
              shape.setAttribute('rx', (gm.w / 2) * box.w); shape.setAttribute('ry', (gm.h / 2) * box.h);
              shape.setAttribute('fill', 'none');
              shape.setAttribute('stroke', color); shape.setAttribute('stroke-width', 1.4);
            } else if (m.tool === 'arrow' || m.tool === 'line') {
              const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
              const x1 = gm.x * box.w, y1 = gm.y * box.h, x2 = (gm.x + gm.w) * box.w, y2 = (gm.y + gm.h) * box.h;
              line.setAttribute('x1', x1); line.setAttribute('y1', y1); line.setAttribute('x2', x2); line.setAttribute('y2', y2);
              line.setAttribute('stroke', color); line.setAttribute('stroke-width', 1.5); line.setAttribute('stroke-linecap', 'round');
              g.appendChild(line);
              if (m.tool === 'arrow') {
                const ang = Math.atan2(y2 - y1, x2 - x1), len = 12;
                const head = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
                head.setAttribute('points', x2 + ',' + y2 + ' ' + (x2 + len * Math.cos(ang + Math.PI - .4)) + ',' + (y2 + len * Math.sin(ang + Math.PI - .4)) + ' ' + (x2 + len * Math.cos(ang + Math.PI + .4)) + ',' + (y2 + len * Math.sin(ang + Math.PI + .4)));
                head.setAttribute('fill', color); g.appendChild(head);
              }
              shape = null;
            } else if (m.tool === 'pen') {
              shape = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
              shape.setAttribute('points', (m.points || []).map((p) => (p.x * box.w) + ',' + (p.y * box.h)).join(' '));
              shape.setAttribute('fill', 'none'); shape.setAttribute('stroke', color); shape.setAttribute('stroke-width', 1.5);
              shape.setAttribute('stroke-linecap', 'round'); shape.setAttribute('stroke-linejoin', 'round');
            } else if (m.tool === 'number') {
              shape = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
              shape.setAttribute('cx', gm.x * box.w); shape.setAttribute('cy', gm.y * box.h); shape.setAttribute('r', 10);
              shape.setAttribute('fill', '#FFFDF9'); shape.setAttribute('stroke', color); shape.setAttribute('stroke-width', 1.2); shape.setAttribute('vector-effect', 'non-scaling-stroke');
              const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
              t.setAttribute('x', gm.x * box.w); t.setAttribute('y', gm.y * box.h + 3.6); t.setAttribute('text-anchor', 'middle');
              t.setAttribute('font-size', 10); t.setAttribute('font-weight', 600); t.setAttribute('fill', '#4A4338'); t.textContent = String(m.number || '');
              g.appendChild(shape);
              g.appendChild(t);
              shape = null;
            } else if (m.tool === 'text') {
              shape = document.createElementNS('http://www.w3.org/2000/svg', 'text');
              shape.setAttribute('x', gm.x * box.w); shape.setAttribute('y', gm.y * box.h);
              shape.setAttribute('font-size', 14); shape.setAttribute('fill', color); shape.textContent = m.textValue || '文字标注';
            } else if (m.tool === 'note') {
              // 页面批注：小号圆角编号标签，偏移到点击点右上，尽量不遮挡原文
              const cx = Math.max(11, Math.min(box.w - 11, gm.x * box.w + 10));
              const cy = Math.max(11, Math.min(box.h - 11, gm.y * box.h - 10));
              // 与工具栏「批注」图标使用同一条 SVG path，按 1.8x 放大；尾尖锚定点击点
              const NOTE_PATH = 'M2.5 3h11v7.4H7l-3 2.8v-2.8H2.5z';
              const s = 1.8;
              const ay = gm.y * box.h;
              const cy2 = Math.max(20, Math.min(box.h - 2, ay));
              const cx2 = Math.max(3, Math.min(box.w - 20, gm.x * box.w));
              shape = document.createElementNS('http://www.w3.org/2000/svg', 'path');
              shape.setAttribute('d', NOTE_PATH);
              shape.setAttribute('transform', 'translate(' + (cx2 - 4 * s) + ',' + (cy2 - 13.2 * s) + ') scale(' + s + ')');
              shape.setAttribute('fill', '#FFFDF9');
              shape.setAttribute('stroke', color); shape.setAttribute('stroke-width', 1.2); shape.setAttribute('vector-effect', 'non-scaling-stroke');
              const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
              t.setAttribute('x', cx2 + 7.2); t.setAttribute('y', cy2 - 8.2);
              t.setAttribute('text-anchor', 'middle'); t.setAttribute('font-size', '10');
              t.setAttribute('font-weight', '600'); t.setAttribute('fill', '#4A4338'); t.textContent = m.id.slice(1);
              const tip = document.createElementNS('http://www.w3.org/2000/svg', 'title');
              tip.textContent = m.body || '批注（点击查看）';
              // 先画气泡，再画数字，避免数字被路径盖住
              g.appendChild(tip);
              g.appendChild(shape);
              g.appendChild(t);
              shape = null;
            }
            if (shape) { shape.style.cursor = 'move'; g.appendChild(shape); }
            // 线/箭头/画笔加一条透明粗命中线，否则只有 2px 描边能拖
            if (m.tool === 'arrow' || m.tool === 'line') {
              const hitLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
              hitLine.setAttribute('x1', gm.x * box.w); hitLine.setAttribute('y1', gm.y * box.h);
              hitLine.setAttribute('x2', (gm.x + gm.w) * box.w); hitLine.setAttribute('y2', (gm.y + gm.h) * box.h);
              hitLine.setAttribute('stroke', 'transparent'); hitLine.setAttribute('stroke-width', 16);
              hitLine.setAttribute('pointer-events', 'stroke'); hitLine.style.cursor = 'move';
              g.appendChild(hitLine);
            } else if (m.tool === 'pen') {
              const hitPen = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
              hitPen.setAttribute('points', (m.points || []).map((p) => (p.x * box.w) + ',' + (p.y * box.h)).join(' '));
              hitPen.setAttribute('fill', 'none'); hitPen.setAttribute('stroke', 'transparent');
              hitPen.setAttribute('stroke-width', 16); hitPen.setAttribute('pointer-events', 'stroke'); hitPen.style.cursor = 'move';
              g.appendChild(hitPen);
            }
            if (!readonly) {
              // 页面批注图钉固定在该位置（不可拖动），只可点击展开批注面板；与 web 端一致
              const pinned = m.tool === 'note';
              g.style.cursor = pinned ? 'pointer' : 'move';
              if (!pinned) g.addEventListener('mousedown', (ev) => startMove(ev, m));
              g.addEventListener('click', (ev) => { ev.stopPropagation(); openPopover(m); });
            }
            if (m.status === 'sent') g.style.opacity = '.55';
            svg.appendChild(g); layerEl.appendChild(svg);
          }
        });
        renderRail(); syncUi();
      }

      /* ---- 文本选区 ---- */
      function visualBox() {
        const r = docEl.getBoundingClientRect();
        return { left: r.left, top: r.top, w: r.width || docEl.clientWidth, h: r.height || docEl.clientHeight };
      }
      function normalizedRects(range) {
        const b = visualBox();
        return Array.from(range.getClientRects()).filter((r) => r.width > 1 && r.height > 1).map((r) => ({
          x: (r.left - b.left) / b.w,
          y: (r.top - b.top) / b.h,
          w: r.width / b.w,
          h: r.height / b.h,
        }));
      }
      function pdfTextRects(range) {
        if (!paged()) return normalizedRects(range);
        const spans = contentEl.querySelectorAll('.cfx-pdf-text span');
        if (!spans.length) return normalizedRects(range);
        const box = visualBox();
        const raw = [];
        for (const sp of spans) {
          let hit = false;
          try { hit = range.intersectsNode(sp); } catch { hit = false; }
          if (!hit) continue;
          const r = sp.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) continue;
          raw.push({
            x: (r.left - box.left) / box.w,
            y: (r.top - box.top) / box.h,
            w: r.width / box.w,
            h: r.height / box.h,
          });
        }
        if (!raw.length) return normalizedRects(range);
        const merged = [];
        for (const r of raw) {
          const cy = r.y + r.h / 2;
          const g = merged.find((m) => Math.abs((m.y + m.h / 2) - cy) <= Math.max(m.h, r.h) * 0.65 + 0.002);
          if (!g) { merged.push(Object.assign({}, r)); continue; }
          const x1 = Math.max(g.x + g.w, r.x + r.w);
          const y1 = Math.max(g.y + g.h, r.y + r.h);
          g.x = Math.min(g.x, r.x);
          g.y = Math.min(g.y, r.y);
          g.w = x1 - g.x;
          g.h = y1 - g.y;
        }
        return merged;
      }
      document.addEventListener('mouseup', onDocMouseUp);
      function onOutsideDown(e) {
        if (!root.isConnected) return;
        if (!popEl.classList.contains('show') || !state.popover) return;
        if (e.target.closest && e.target.closest('.cfx-pop,.cfx-hud,.cfx-rail,.cfx-selpop')) return;
        closePopover();
      }
      document.addEventListener('mousedown', onOutsideDown);
      function onDocMouseUp(e) {
        if (!root.isConnected || state.historyView) return;
        if (e.target.closest && e.target.closest('.cfx-pop,.cfx-selpop,.cfx-hud')) return;
        const sel = window.getSelection();
        const text = sel ? sel.toString().trim() : '';
        if (!text || !sel.rangeCount) { hideSelPop(); return; }
        const range = sel.getRangeAt(0);
        if (!docEl.contains(range.commonAncestorContainer)) { hideSelPop(); return; }
        const rects = pdfTextRects(range);
        if (!rects.length) return;
        if (state.tool === 'select') {
          state.selection = { text, rects };
          showSelPop(range.getBoundingClientRect());
        } else if (['highlight', 'underline', 'strike', 'note'].includes(state.tool)) {
          const tool = state.tool;
          const mark = addMark({ type: 'text', tool, quote: text, rects });
          sel.removeAllRanges();
          renderMarks();
          setTool('select');
          if (tool === 'note') openPopover(mark);
        }
      }
      function showSelPop(rect) {
        selPopEl.innerHTML = '<span class="cfx-sellab">高亮</span>' + Object.keys(COLORS).map((k) => '<button class="cfx-color" data-color="' + k + '" style="background:' + COLORS[k] + '"></button>').join('') +
          '<span class="cfx-sep"></span><button class="cfx-pbtn" data-tool="underline">U</button><button class="cfx-pbtn" data-tool="strike">S</button><button class="cfx-pbtn" data-tool="note">✎ 批注</button><button class="cfx-pbtn" data-tool="copy">复制</button>';
        selPopEl.classList.add('show');
        const w = 320;
        selPopEl.style.left = Math.max(8, Math.min(window.innerWidth - w - 10, rect.left + rect.width / 2 - w / 2)) + 'px';
        // 靠近顶部时放到选区下方，避免盖住正文；否则放在选区上方
        const below = rect.top < 110;
        selPopEl.style.top = (below ? rect.bottom + 10 : rect.top - 50) + 'px';
        selPopEl.querySelectorAll('.cfx-color').forEach((b) => b.addEventListener('click', () => applySelection('highlight', b.dataset.color)));
        selPopEl.querySelectorAll('[data-tool]').forEach((b) => b.addEventListener('click', () => {
          if (b.dataset.tool === 'copy') {
            if (navigator.clipboard) navigator.clipboard.writeText(state.selection.text).then(() => toast('已复制选中文字'), () => {});
            hideSelPop();
            return;
          }
          applySelection(b.dataset.tool, state.color);
        }));
      }
      function hideSelPop() { selPopEl.classList.remove('show'); state.selection = null; }
      selPopEl.addEventListener('mousedown', (e) => e.preventDefault());
      function applySelection(tool, color) {
        if (!state.selection) return;
        const sel = state.selection;
        const mark = addMark({ type: 'text', tool, color: color || state.color, quote: sel.text, rects: sel.rects });
        hideSelPop(); window.getSelection() && window.getSelection().removeAllRanges();
        renderMarks(); setTool('select');
        if (tool === 'note') openPopover(mark);
      }

      /* ---- 图形标注 ---- */
      let drag = null;
      let moving = null;
      function startMove(ev, mark) {
        if (state.tool !== 'select' || state.historyView) return;
        if (mark && mark.tool === 'note') return; // 批注图钉不可移动
        closePopover();
        ev.preventDefault();
        ev.stopPropagation();
        const b = docEl.getBoundingClientRect();
        moving = {
          mark, b,
          sx: ev.clientX, sy: ev.clientY,
          geom0: Object.assign({}, mark.geom),
          points0: mark.points ? mark.points.map((p) => ({ x: p.x, y: p.y })) : null,
        };
      }
      function createPreview(b) {
        const NS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('class', 'cfx-preview');
        svg.setAttribute('viewBox', '0 0 ' + b.width + ' ' + b.height);
        const color = COLORS[state.color] || '#7aa2ff';
        const make = (tag, attrs) => {
          const el = document.createElementNS(NS, tag);
          Object.keys(attrs).forEach((k) => el.setAttribute(k, attrs[k]));
          svg.appendChild(el);
          return el;
        };
        const preview = { svg, color, tool: state.tool, points: [], els: {} };
        if (state.tool === 'rect') preview.els.main = make('rect', { fill: 'none', stroke: color, 'stroke-width': '1.3', 'stroke-dasharray': '4 3' });
        else if (state.tool === 'ellipse') preview.els.main = make('ellipse', { fill: 'none', stroke: color, 'stroke-width': '1.3', 'stroke-dasharray': '4 3' });
        else if (state.tool === 'line' || state.tool === 'arrow') {
          preview.els.main = make('line', { stroke: color, 'stroke-width': '1.5', 'stroke-linecap': 'round' });
          if (state.tool === 'arrow') preview.els.head = make('polygon', { fill: color });
        } else if (state.tool === 'pen') preview.els.main = make('polyline', { fill: 'none', stroke: color, 'stroke-width': '1.5', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
        preview.els.start = make('circle', { r: 3.5, fill: '#fff', stroke: color, 'stroke-width': '1.3' });
        if (state.tool === 'line' || state.tool === 'arrow') preview.els.end = make('circle', { r: 3, fill: '#fff', stroke: color, 'stroke-width': '1.3' });
        preview.els.label = make('text', { fill: color, 'font-size': '10.5', 'font-family': 'ui-monospace, Menlo, monospace' });
        layerEl.appendChild(svg);
        return preview;
      }
      function constrainPoint(tool, sx, sy, x, y, shift) {
        if (!shift) return { x, y };
        const dx = x - sx, dy = y - sy;
        if (tool === 'rect' || tool === 'ellipse') {
          const size = Math.max(Math.abs(dx), Math.abs(dy));
          return { x: sx + (dx < 0 ? -size : size), y: sy + (dy < 0 ? -size : size) };
        }
        if (tool === 'line' || tool === 'arrow') {
          const len = Math.hypot(dx, dy);
          if (len < 1) return { x, y };
          const step = Math.PI / 4;
          const ang = Math.round(Math.atan2(dy, dx) / step) * step;
          return { x: sx + len * Math.cos(ang), y: sy + len * Math.sin(ang) };
        }
        return { x, y };
      }
      function updatePreview(p, sx, sy, x, y) {
        const els = p.els;
        if (!els.main) return;
        const tool = p.tool;
        if (tool === 'rect') {
          els.main.setAttribute('x', Math.min(sx, x)); els.main.setAttribute('y', Math.min(sy, y));
          els.main.setAttribute('width', Math.abs(x - sx)); els.main.setAttribute('height', Math.abs(y - sy));
        } else if (tool === 'ellipse') {
          els.main.setAttribute('cx', (sx + x) / 2); els.main.setAttribute('cy', (sy + y) / 2);
          els.main.setAttribute('rx', Math.abs(x - sx) / 2); els.main.setAttribute('ry', Math.abs(y - sy) / 2);
        } else if (tool === 'line' || tool === 'arrow') {
          els.main.setAttribute('x1', sx); els.main.setAttribute('y1', sy);
          els.main.setAttribute('x2', x); els.main.setAttribute('y2', y);
          if (els.head) {
            const ang = Math.atan2(y - sy, x - sx), len = 14;
            els.head.setAttribute('points', x + ',' + y + ' ' + (x + len * Math.cos(ang + Math.PI - .38)) + ',' + (y + len * Math.sin(ang + Math.PI - .38)) + ' ' + (x + len * Math.cos(ang + Math.PI + .38)) + ',' + (y + len * Math.sin(ang + Math.PI + .38)));
          }
        } else if (tool === 'pen') {
          els.main.setAttribute('points', p.points ? p.points.map((pt) => pt.px + ',' + pt.py).join(' ') : '');
        }
        if (els.start) { els.start.setAttribute('cx', sx); els.start.setAttribute('cy', sy); }
        if (els.end) { els.end.setAttribute('cx', x); els.end.setAttribute('cy', y); }
        if (els.label) {
          const dx = Math.abs(x - sx), dy = Math.abs(y - sy);
          const text = (tool === 'rect' || tool === 'ellipse')
            ? Math.round(dx) + ' × ' + Math.round(dy)
            : Math.round(Math.hypot(dx, dy)) + ' px';
          els.label.textContent = text;
          els.label.setAttribute('x', x + 10);
          els.label.setAttribute('y', Math.max(12, y - 10));
        }
      }
      docEl.addEventListener('mousedown', (e) => {
        if (state.historyView) return;
        if (!['rect', 'ellipse', 'arrow', 'line', 'pen'].includes(state.tool)) return;
        if (e.target.closest && e.target.closest('.cfx-pop,.cfx-selpop,.cfx-hud')) return;
        e.preventDefault();
        const b = docEl.getBoundingClientRect();
        drag = { tool: state.tool, b, sx: e.clientX - b.left, sy: e.clientY - b.top, points: [] };
        drag.points.push({ px: drag.sx, py: drag.sy, x: drag.sx / b.width, y: drag.sy / b.height });
        drag.preview = createPreview(b);
        drag.preview.points = drag.points;
        updatePreview(drag.preview, drag.sx, drag.sy, drag.sx, drag.sy);
      });
      const onDragMove = (e) => {
        if (moving) {
          if (!moving.pushed) { pushUndo(); moving.pushed = true; }
          const dx = (e.clientX - moving.sx) / moving.b.width;
          const dy = (e.clientY - moving.sy) / moving.b.height;
          const g = moving.mark.geom;
          const g0 = moving.geom0;
          const clampAxis = (v, size) => (size >= 0 ? Math.max(0, Math.min(1 - size, v)) : Math.max(-size, Math.min(1, v)));
          g.x = clampAxis(g0.x + dx, g0.w || 0);
          g.y = clampAxis(g0.y + dy, g0.h || 0);
          if (moving.points0) {
            moving.mark.points = moving.points0.map((pt) => ({
              x: Math.max(0, Math.min(1, pt.x + dx)),
              y: Math.max(0, Math.min(1, pt.y + dy)),
            }));
          }
          renderMarks();
          return;
        }
        if (!drag) return;
        const b = drag.b;
        const rawX = e.clientX - b.left, rawY = e.clientY - b.top;
        if (drag.tool === 'pen') {
          drag.points.push({ px: rawX, py: rawY, x: rawX / b.width, y: rawY / b.height });
          updatePreview(drag.preview, drag.sx, drag.sy, rawX, rawY);
          return;
        }
        const pt = constrainPoint(drag.tool, drag.sx, drag.sy, rawX, rawY, e.shiftKey);
        drag.last = pt;
        drag.preview.points = drag.points;
        updatePreview(drag.preview, drag.sx, drag.sy, pt.x, pt.y);
      };
      document.addEventListener('mousemove', onDragMove);
      const onDragUp = (e) => {
        if (moving) { save(); moving = null; renderRail(); return; }
        if (!drag) return;
        const d = drag; drag = null;
        if (d.preview && d.preview.svg) d.preview.svg.remove();
        const b = d.b;
        const rawX = e.clientX - b.left, rawY = e.clientY - b.top;
        const pt = constrainPoint(d.tool, d.sx, d.sy, rawX, rawY, e.shiftKey);
        const x = pt.x, y = pt.y;
        const pxW = Math.abs(x - d.sx), pxH = Math.abs(y - d.sy);
        const x0 = Math.min(d.sx / b.width, x / b.width), y0 = Math.min(d.sy / b.height, y / b.height);
        const w = pxW / b.width, hh = pxH / b.height;
        if (d.tool === 'pen') {
          if (d.points.length < 3) return;
          const mark = addMark({ type: 'shape', tool: 'pen', geom: { x: x0, y: y0, w, h: hh }, points: d.points.map((p) => ({ x: p.x, y: p.y })) });
          renderMarks(); setTool('select'); openPopover(mark); toast(mark.id + ' 已添加（画笔）'); return;
        }
        if (d.tool === 'arrow' || d.tool === 'line') {
          if (Math.hypot(pxW, pxH) < 10) return;
          // 保留方向：从起点到终点
          const mark = addMark({ type: 'shape', tool: d.tool, geom: { x: d.sx / b.width, y: d.sy / b.height, w: (x - d.sx) / b.width, h: (y - d.sy) / b.height } });
          renderMarks(); setTool('select'); openPopover(mark); toast(mark.id + ' 已添加（' + typeLabel(mark) + '）'); return;
        }
        if (pxW < 6 || pxH < 6) return;
        const mark = addMark({ type: 'shape', tool: d.tool, geom: { x: x0, y: y0, w, h: hh } });
        renderMarks(); setTool('select'); openPopover(mark); toast(mark.id + ' 已添加（' + typeLabel(mark) + '）');
      };
      document.addEventListener('mouseup', onDragUp);
      docEl.addEventListener('click', (e) => {
        if (state.historyView) return;
        if (state.tool === 'number') {
          const b = docEl.getBoundingClientRect();
          pushUndo();
          const number = state.marks.filter((m) => m.type === 'shape' && m.tool === 'number').length + 1;
          const mark = addMark({ type: 'shape', tool: 'number', number, geom: { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height, w: 0, h: 0 } });
          renderMarks(); setTool('select'); openPopover(mark); toast(mark.id + ' 已添加（序号 ' + number + '）');
        } else if (state.tool === 'text') {
          const b = docEl.getBoundingClientRect();
          const mark = addMark({ type: 'shape', tool: 'text', textValue: '文字标注', geom: { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height, w: 0, h: 0 } });
          renderMarks(); setTool('select'); openPopover(mark); toast(mark.id + ' 已添加（文字）');
        } else if (state.tool === 'note') {
          const selText = window.getSelection ? String(window.getSelection() || '').trim() : '';
          if (selText) return; // 选中文字走 mouseup 的段落批注
          const b = docEl.getBoundingClientRect();
          const mark = addMark({ type: 'shape', tool: 'note', geom: { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height, w: 0, h: 0 } });
          renderMarks(); setTool('select'); openPopover(mark); toast(mark.id + ' 已插入批注框');
        }
      });

      /* ---- 统一批注气泡 ---- */
      function openPopover(mark) {
        state.popover = mark;
        const isText = mark.type === 'text';
        const status = mark.status === 'sent' ? '<span class="cfx-stt">已发送</span>' : '';
        popEl.innerHTML =
          '<div class="cfx-pop-head"><span class="cfx-pop-title">' + esc(markHeadline(mark)) + '</span>' + status +
          '<span style="flex:1"></span><button class="cfx-del" data-act="del" data-tip="删除这条标注" aria-label="删除">×</button></div>' +
          (isText ? '<div class="cfx-quote">「' + esc(mark.quote.slice(0, 90)) + '」</div>' : '') +
          (isText ? '<div class="cfx-seg" data-style><button data-style="highlight" class="' + (mark.tool === 'highlight' || mark.tool === 'note' ? 'on' : '') + '">高亮</button><button data-style="underline" class="' + (mark.tool === 'underline' ? 'on' : '') + '">下划线</button><button data-style="strike" class="' + (mark.tool === 'strike' ? 'on' : '') + '">删除线</button></div>' : '') +
          (!isText && mark.tool === 'text' ? '<div class="cfx-field-label">原文上显示的文字</div><input class="cfx-input" data-field="textValue" value="' + esc(mark.textValue || '') + '" placeholder="输入后原文上会实时显示"/>' : '') +
          '<textarea class="cfx-textarea" data-field="body" placeholder="' + (isText ? '写你的意见…（⌘/Ctrl + Enter 完成）' : (mark.tool === 'note' ? '写批注内容，这条会随消息回到对话' : '写你的意见…（⌘/Ctrl + Enter 完成）')) + '">' + esc(mark.body || '') + '</textarea>' +
          (isText ? '<input class="cfx-input" data-field="suggestion" value="' + esc(mark.suggestion || '') + '" placeholder="建议改为（可选）"/>' : '') +
          '<div class="cfx-pop-row"><div class="cfx-colors">' + Object.keys(COLORS).map((k) => '<button class="cfx-color' + (mark.color === k ? ' on' : '') + '" data-color="' + k + '" style="background:' + COLORS[k] + '"></button>').join('') + '</div></div>' +
          '<div class="cfx-pop-foot"><span class="cfx-hint">⌘/Ctrl + Enter 完成</span><button class="cfx-done" data-act="done">完成</button></div>';
        popEl.classList.add('show');
        const vb = visualBox();
        const anchor = isText && mark.rects && mark.rects[0]
          ? (function () { const r = mark.rects[0]; return { left: vb.left + r.x * vb.w, top: vb.top + r.y * vb.h, width: r.w * vb.w, height: r.h * vb.h }; })()
          : (mark.geom ? { left: vb.left + mark.geom.x * vb.w, top: vb.top + mark.geom.y * vb.h, width: 0, height: 0 } : { left: window.innerWidth / 2, top: 200, width: 0, height: 0 });
        // 关键：气泡不能盖住被标注对象，否则用户无法拖动 pin / 点击标注
        const margin = 14;
        const place = () => {
          const popW = popEl.offsetWidth || 320, popH = popEl.offsetHeight || 340;
          let left, top;
          if (isText) {
            top = anchor.top - popH - 10;
            if (top < 56) top = anchor.top + anchor.height + 10;
            left = anchor.left + anchor.width - popW + 60;
          } else {
            left = anchor.left + margin;
            if (left + popW > window.innerWidth - 12) left = anchor.left - popW - margin;
            top = anchor.top - 30;
          }
          left = Math.max(12, Math.min(window.innerWidth - popW - 12, left));
          top = Math.max(56, Math.min(window.innerHeight - popH - 12, top));
          popEl.style.left = left + 'px';
          popEl.style.top = top + 'px';
        };
        place();
        requestAnimationFrame(place);
        const body = popEl.querySelector('[data-field="body"]');
        const sugg = popEl.querySelector('[data-field="suggestion"]');
        const tv = popEl.querySelector('[data-field="textValue"]');
        let commitTimer = 0;
        const flushCommit = (needMarks) => {
          if (commitTimer) clearTimeout(commitTimer);
          commitTimer = setTimeout(() => {
            commitTimer = 0;
            save();
            if (needMarks) renderMarks();
            renderRail(); syncUi();
          }, 140);
        };
        body.addEventListener('input', () => { mark.body = body.value; flushCommit(false); });
        if (sugg) sugg.addEventListener('input', () => { mark.suggestion = sugg.value; flushCommit(false); });
        if (tv) tv.addEventListener('input', () => { mark.textValue = tv.value; flushCommit(true); });
        const popCloseBtn = popEl.querySelector('[data-act="close"]');
        if (popCloseBtn) popCloseBtn.addEventListener('click', closePopover);
        popEl.querySelector('[data-act="done"]').addEventListener('click', closePopover);
        popEl.querySelector('[data-act="del"]').addEventListener('click', () => {
          pushUndo(); state.marks = state.marks.filter((m) => m.id !== mark.id); save(); closePopover(); renderMarks(); renderRail();
        });
        popEl.querySelectorAll('[data-style] button').forEach((b) => b.addEventListener('click', () => {
          mark.tool = b.dataset.style; save(); renderMarks(); renderRail();
          const styleOf = (m) => (m.tool === 'note' ? 'highlight' : m.tool);
          popEl.querySelectorAll('[data-style] button').forEach((x) => x.classList.toggle('on', x.dataset.style === styleOf(mark)));
        }));
        popEl.querySelectorAll('.cfx-color').forEach((b) => b.addEventListener('click', () => {
          mark.color = b.dataset.color; save(); renderMarks();
          popEl.querySelectorAll('.cfx-color').forEach((x) => x.classList.toggle('on', x.dataset.color === mark.color));
          hudEl.querySelectorAll('.cfx-color').forEach((x) => x.classList.toggle('on', x.dataset.color === mark.color));
        }));
        popEl.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); closePopover(); } });
        const head = popEl.querySelector('.cfx-pop-head');
        if (head) {
          head.style.cursor = 'move';
          head.addEventListener('mousedown', (ev) => {
            if (ev.target.closest('button')) return;
            ev.preventDefault();
            const start = { x: ev.clientX, y: ev.clientY, left: parseFloat(popEl.style.left) || 0, top: parseFloat(popEl.style.top) || 0 };
            const move = (e2) => { popEl.style.left = (start.left + e2.clientX - start.x) + 'px'; popEl.style.top = (start.top + e2.clientY - start.y) + 'px'; };
            const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); };
            document.addEventListener('mousemove', move);
            document.addEventListener('mouseup', up);
          });
        }
        if (tv) { tv.focus(); tv.select(); } else body.focus();
      }
      function closePopover() {
        const m = state.popover;
        if (m && isCancelableEmpty(m)) {
          // 空批注 / 空图形（矩形、椭圆、箭头、直线、画笔）未写内容即关闭 → 取消痕迹
          state.marks = state.marks.filter((x) => x.id !== m.id);
          save(); renderMarks(); renderRail(); syncUi();
          toast(m.tool === 'note' ? '已取消空批注' : '已取消空标注');
        } else {
          save();
        }
        popEl.classList.remove('show'); state.popover = null;
      }
      function typeLabel(m) {
        if (m.type === 'image') return '截图';
        if (m.type === 'text') return { highlight: '高亮', underline: '下划线', strike: '删除线', note: '批注' }[m.tool] || '文本';
        return { rect: '矩形', ellipse: '椭圆', arrow: '箭头', line: '直线', pen: '画笔', number: '序号', text: '文字', note: '批注' }[m.tool] || '图形';
      }
      function markHeadline(m) {
        let s = m.id + ' · ' + typeLabel(m);
        if (m.type === 'image') return s;
        if (m.type === 'text') {
          s += paged() ? ' · ' + pageLabel(m) : ' · 约第 ' + lineOfQuote(m.quote) + ' 行';
        } else {
          s += ' · ' + areaSuffix(m);
        }
        return s;
      }

      /* ---- 索引栏 ---- */
      function renderRail() {
        if (state.railMode === 'history') { renderHistoryRail(); return; }
        if (railHeadTitle) railHeadTitle.textContent = '标注';
        const list = viewMarks();
        railCountEl.textContent = list.length + ' 条';
        if (!list.length) {
          railListEl.innerHTML = state.docKind === 'text'
            ? '<div class="cfx-empty">划选文字高亮/批注，<br/>或用工具圈选页面区域。<br/><br/>也可以直接粘贴截图（⌘/Ctrl + V），<br/>截图会自动进入这个右栏。</div>'
            : '<div class="cfx-empty">用工具栏圈选' + (paged() ? '页面' : '图片') + '区域，<br/>或点一下插入批注框。<br/><br/>也可以直接粘贴截图（⌘/Ctrl + V），<br/>截图会自动进入这个右栏。</div>';
          return;
        }
        railListEl.innerHTML = list.map((m) => {
          if (m.type === 'image') {
            return '<div class="cfx-card cfx-card-shot' + (m.status === 'sent' ? ' dim' : '') + '" data-id="' + m.id + '">' +
              '<div class="cfx-card-top"><span class="cfx-card-head">' + esc(markHeadline(m)) + '</span><span style="flex:1"></span>' +
              '<span class="cfx-stt">' + (m.status === 'sent' ? '已发送' : '待发送') + '</span>' +
              (state.historyView ? '' : '<button class="cfx-card-x" type="button" data-del="' + m.id + '" data-tip="删除 ' + m.id + '" aria-label="删除 ' + m.id + '">×</button>') + '</div>' +
              '<img class="cfx-shot" src="' + esc(m.screenshot || '') + '" alt="粘贴的截图" loading="lazy" />' +
              '<textarea class="cfx-shot-note" rows="2" placeholder="给截图写一句说明（可选）"' + (state.historyView ? ' readonly' : '') + '>' + esc(m.body || '') + '</textarea>' +
              (m.path ? '<div class="cfx-card-s cfx-shot-path" title="' + esc(m.path) + '">已写入本地，可随消息交给 agent</div>' : '') +
              '</div>';
          }
          return '<div class="cfx-card' + (m.status === 'sent' ? ' dim' : '') + '" data-id="' + m.id + '">' +
            '<div class="cfx-card-top"><span class="cfx-card-head">' + esc(markHeadline(m)) + '</span><span style="flex:1"></span>' + (m.status === 'sent' ? '<span class="cfx-stt">已发送</span>' : '') +
            (state.historyView ? '' : '<button class="cfx-card-x" type="button" data-del="' + m.id + '" data-tip="删除 ' + m.id + '" aria-label="删除 ' + m.id + '">×</button>') + '</div>' +
            (m.body ? '<div class="cfx-card-b">' + esc(m.body) + '</div>' : '<div class="cfx-card-b muted">（未写意见，仅标记）</div>') +
            (m.suggestion ? '<div class="cfx-card-s">建议改为：' + esc(m.suggestion) + '</div>' : '') +
            '</div>';
        }).join('');
        railListEl.insertAdjacentHTML('beforeend', '<div class="cfx-rail-hint">拖动标注可移动 · Delete 删除 · ⌘/Ctrl+V 粘贴截图</div>');
        railListEl.querySelectorAll('.cfx-card').forEach((c) => c.addEventListener('click', () => {
          const m = viewMarks().find((x) => x.id === c.dataset.id);
          if (!m) return;
          if (m.type === 'image') { const ta = c.querySelector('.cfx-shot-note'); if (ta) ta.focus(); return; }
          if (state.historyView) return;
          const y = m.rects && m.rects[0] ? m.rects[0].y : (m.geom ? m.geom.y : 0);
          if (docwrapEl) {
            const docRect = docEl.getBoundingClientRect();
            const wrapRect = docwrapEl.getBoundingClientRect();
            const delta = docRect.top - wrapRect.top;
            const target = docwrapEl.scrollTop + delta + y * docRect.height - docwrapEl.clientHeight / 2;
            try { docwrapEl.scrollTo({ top: Math.max(0, target), behavior: 'smooth' }); } catch { docwrapEl.scrollTop = Math.max(0, target); }
          }
          railListEl.querySelectorAll('.cfx-card').forEach((x) => x.classList.toggle('on', x === c));
          openPopover(m);
        }));
        railListEl.querySelectorAll('.cfx-shot').forEach((img) => {
          img.addEventListener('click', (ev) => { ev.stopPropagation(); try { window.open(img.src, '_blank'); } catch { /* ignore */ } });
        });
        railListEl.querySelectorAll('.cfx-shot-note').forEach((ta) => {
          ta.addEventListener('mousedown', (ev) => ev.stopPropagation());
          ta.addEventListener('click', (ev) => ev.stopPropagation());
          ta.addEventListener('input', () => {
            const card = ta.closest('.cfx-card'); const m = viewMarks().find((x) => x.id === card.dataset.id);
            if (m && !state.historyView) m.body = ta.value;
          });
          ta.addEventListener('blur', () => { if (!state.historyView) { save(); syncUi(); } });
        });
        railListEl.querySelectorAll('.cfx-card-x').forEach((btn) => {
          btn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            const id = btn.dataset.del;
            const m = viewMarks().find((x) => x.id === id);
            if (!m) return;
            if (state.popover && state.popover.id === id) closePopover();
            pushUndo();
            state.marks = state.marks.filter((x) => x.id !== id);
            save(); renderMarks(); renderRail(); syncUi();
            toast('已删除 ' + id);
          });
        });
      }

      /* ---- 历史版本（右侧栏内切换，不再用浮动面板） ---- */
      function renderHistoryRail() {
        if (railHeadTitle) railHeadTitle.textContent = '历史版本';
        railCountEl.textContent = state.history.length + ' 个版本';
        if (!state.history.length) {
          railListEl.innerHTML = '<div class="cfx-empty">还没有历史版本。<br/>产物更新后，上一版的标注会自动归档到这里，新版本从空白开始。</div>';
          return;
        }
        railListEl.innerHTML = '<button class="cfx-rail-back" data-act="rail-back">← 返回标注列表</button>' +
          '<div class="cfx-hver-hint">点击版本可只读查看该版内容与标注</div>' + state.history.map((h) => {
          const date = h.savedAt ? new Date(h.savedAt).toLocaleString() : '';
          const cards = (h.marks || []).slice(0, 4).map((m) =>
            '<div class="cfx-hcard"><div class="cfx-hcard-top"><span class="cfx-rid">' + m.id + '</span><span class="cfx-type">' + typeLabel(m) + '</span></div>' +
            (m.quote ? '<div class="cfx-hcard-q">' + esc(String(m.quote).slice(0, 70)) + '</div>' : '') +
            (m.body ? '<div class="cfx-hcard-b">' + esc(m.body) + '</div>' : '') +
            '</div>').join('');
          const more = (h.marks || []).length > 4 ? '<div class="cfx-hver-hint">…等 ' + (h.marks || []).length + ' 条</div>' : '';
          return '<div class="cfx-hver" role="button" tabindex="0" data-history-version="' + esc(String(h.version || '')) + '"><div class="cfx-hver-head"><span class="cfx-hver-label">v' + shortVersion(h.version) + '</span><span>' + esc(date) + '</span><span class="cfx-hver-open">查看 →</span></div>' +
            '<div class="cfx-hver-count">' + (h.marks || []).length + ' 条标注</div>' + cards + more + '</div>';
        }).join('');
        const backBtn = railListEl.querySelector('[data-act="rail-back"]');
        if (backBtn) backBtn.addEventListener('click', closeHistory);
        railListEl.querySelectorAll('.cfx-hver').forEach((el, i) => {
          el.addEventListener('click', () => enterHistoryVersion(state.history[i]));
          el.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); enterHistoryVersion(state.history[i]); } });
        });
      }
      function openHistory() {
        state.railMode = 'history';
        if (historyBtn) historyBtn.classList.add('on');
        try { renderRail(); toast('历史版本已显示在右侧'); }
        catch (err) { railListEl.innerHTML = '<div class="cfx-hver-err">历史渲染失败：' + esc((err && err.message) || String(err)) + '</div>'; }
      }
      function closeHistory() {
        state.railMode = 'marks';
        if (historyBtn) historyBtn.classList.remove('on');
        renderRail();
      }
      function toggleHistory() {
        if (state.historyView) { exitHistoryVersion(); return; }
        if (state.railMode === 'history') closeHistory(); else openHistory();
      }
      function updateHistoryBanner() {
        if (!histBanner) return;
        if (state.historyView) {
          histBanner.querySelector('b').textContent = shortVersion(state.historyView.version);
          root.classList.add('cfx-readonly');
        } else {
          root.classList.remove('cfx-readonly');
        }
      }
      function enterHistoryVersion(entry) {
        if (!entry) { toast('历史版本数据为空'); return; }
        try {
          state.historyView = {
            version: entry.version,
            marks: Array.isArray(entry.marks) ? entry.marks : [],
            text: entry.text || '',
            docKind: entry.docKind || 'text',
          };
          state.railMode = 'history';
          closePopover();
          contentEl.innerHTML = entry.text
            ? renderMarkdown(entry.text)
            : (state.historyView.docKind !== 'text'
              ? '<div class="cfx-loaderr">该版本为 ' + (docKindLabel(state.historyView.docKind)) + '：仅展示标注记录，不保存画面快照。</div>'
              : '<div class="cfx-loaderr">该版本没有保存内容快照（旧数据），仅展示标注列表。</div>');
          updateHistoryBanner();
          renderMarks(); renderRail(); syncUi();
          toast('正在查看历史版本 ' + shortVersion(entry.version) + '（只读）');
        } catch (err) {
          state.historyView = null;
          updateHistoryBanner();
          toast('打开历史版本失败：' + ((err && err.message) || String(err)));
        }
      }
      function exitHistoryVersion() {
        if (!state.historyView) return;
        state.historyView = null;
        updateHistoryBanner();
        contentEl.innerHTML = renderMarkdown(state.text);
        closePopover();
        state.railMode = 'marks';
        if (historyBtn) historyBtn.classList.remove('on');
        renderMarks(); renderRail(); syncUi();
        toast('已返回当前版本');
      }
      // 事件委托：即使按钮上直接绑定失效，点它也能进历史
      root.addEventListener('click', (e) => {
        if (e.target && e.target.closest && e.target.closest('[data-act="history"]')) {
          e.preventDefault();
          e.stopPropagation();
          toggleHistory();
        }
      });
      root.querySelector('[data-act="back-current"]').addEventListener('click', exitHistoryVersion);
      root.querySelector('[data-act="back-current2"]').addEventListener('click', exitHistoryVersion);
      async function refreshNonText() {
        try {
          if (paged()) {
            const infoRes = await fetch('/dsh-context-flow/document-info?path=' + encodeURIComponent(path));
            const info = await infoRes.json();
            if (!infoRes.ok || !info.ok) throw new Error((info && info.error) || ('HTTP ' + infoRes.status));
            const nextVersion = String(info.version || '');
            if (nextVersion === String(state.version)) { toast('文件没有变化'); return; }
            const count = state.marks.length;
            if (count) {
              state.history.unshift({ version: state.version, savedAt: Date.now(), docKind: state.docKind, text: '', marks: state.marks });
            }
            state.marks = []; state.nextId = 1; state.version = nextVersion;
            save(); closePopover();
            await bootPdf();
            toast(count ? '文件已更新：上一版 ' + count + ' 条标注已归档' : '文件已更新');
            return;
          }
          const res = await loadBytes();
          const nextVersion = (res && res.version) || '';
          if (nextVersion === String(state.version)) { toast('文件没有变化'); return; }
          const count = state.marks.length;
          if (count) {
            state.history.unshift({ version: state.version, savedAt: Date.now(), docKind: state.docKind, text: '', marks: state.marks });
          }
          state.marks = []; state.nextId = 1; state.version = nextVersion;
          save(); closePopover();
          await bootImage();
          toast(count ? '文件已更新：上一版 ' + count + ' 条标注已归档' : '文件已更新');
        } catch (err) {
          toast('读取失败：' + ((err && err.message) || err));
        }
      }
      root.querySelector('[data-act="refresh"]').addEventListener('click', () => {
        if (state.docKind !== 'text') { refreshNonText(); return; }
        readFile().then((res) => {
          const text = typeof res === 'string' ? res : (res && res.text) || '';
          const version = (res && res.version) || '';
          if (!version || version === state.version) {
            state.text = text;
            contentEl.innerHTML = renderMarkdown(text, path);
            renderMarks();
            toast('文件没有变化');
            return;
          }
          const count = state.marks.length;
          if (count) {
            state.history.unshift({ version: state.version, savedAt: Date.now(), text: state.text.slice(0, 200000), marks: state.marks });
            if (state.history.length > 20) state.history.length = 20;
          }
          state.marks = []; state.nextId = 1;
          state.text = text; state.version = version;
          save(); closePopover();
          contentEl.innerHTML = renderMarkdown(text, path);
          renderMarks(); renderRail(); syncUi();
          toast(count ? '文件已更新：上一版 ' + count + ' 条标注已归档，新版本从空白开始' : '文件已更新，开始审阅新版本');
        }).catch((err) => toast('读取失败：' + ((err && err.message) || err)));
      });

      /* ---- 发送 ---- */
      function syncUi() {
        if (verEl) verEl.textContent = state.version ? '版本 ' + shortVersion(state.version) : '';
        if (historyBtn) {
          const b = historyBtn.querySelector('b');
          if (b) b.textContent = state.history.length;
          historyBtn.title = '历史版本（' + state.history.length + ' 个）';
          historyBtn.style.display = state.history.length ? '' : 'none';
        }
        if (state.historyView) {
          verEl.textContent = shortVersion(state.historyView.version);
          sendBtn.disabled = true;
          sendBtn.textContent = '历史版本 · 只读';
          return;
        }
        const pending = sendable().length;
        sendBtn.disabled = pending === 0;
        sendBtn.textContent = pending ? '发送 ' + pending + ' 条并回到对话' : (state.marks.length ? '已发送' : '发送');
      }
      function buildMessage() {
        const list = sendable();
        const lines = list.map((m) => {
          let s = m.id + ' · ' + typeLabel(m);
          if (m.type === 'image') {
            s += ' · 粘贴的截图';
            if (m.path) s += '\n截图文件：' + m.path;
            if (m.body) s += '\n说明：' + m.body;
            return s;
          }
          if (m.type === 'text') {
            if (paged()) {
              s += ' · ' + pageLabel(m);
            } else {
              const line = lineOfQuote(m.quote);
              s += ' · 约第 ' + line + ' 行';
            }
            if (m.quote) s += '\n引用：\n> ' + m.quote;
          } else if (m.tool === 'note') {
            s += ' · ' + areaSuffix(m) + '（批注框）';
          } else {
            s += ' · ' + areaSuffix(m);
          }
          if (m.body) s += '\n意见：' + m.body;
          if (m.suggestion) s += '\n建议改为：' + m.suggestion;
          return s;
        }).join('\n\n');
        const name = path.split('/').pop();
        const ver = state.version ? '（版本 ' + shortVersion(state.version) + '）' : '';
        return '我审阅了 ' + name + ver + '，共 ' + list.length + ' 条意见（回流），都需要修改。请逐条处理；不认同的请说明理由，改完重新交付。\n\n' + lines;
      }
      function lineOfQuote(quote) {
        if (!quote) return 1;
        const idx = state.text.indexOf(quote);
        if (idx < 0) return 1;
        return state.text.slice(0, idx).split(/\r?\n/).length;
      }
      sendBtn.addEventListener('click', async () => {
        closePopover();
        if (pendingShots.size) { try { await Promise.all(Array.from(pendingShots)); } catch { /* ignore */ } }
        const list = sendable();
        if (!list.length) return;
        const text = buildMessage();
        const draft = (getDraft && getDraft()) || '';
        if (draft.trim() !== '') {
          try { await navigator.clipboard.writeText(text); } catch { /* ignore */ }
          toast(L.noDraft);
          return;
        }
        sendText(text);
        list.forEach((m) => { m.status = 'sent'; });
        save(); closePopover(); renderMarks(); renderRail(); syncUi();
        toast('已发送到当前对话');
        // 发送成功即自动退出审阅，回到对话
        sendBtn.disabled = true;
        setTimeout(() => { try { opts.onClose(); } catch (err) { /* ignore */ } }, 260);
      });

      /* ---- 关闭 / 快捷键 ---- */
      root.querySelector('.cfx-close').addEventListener('click', () => opts.onClose());
      document.addEventListener('keydown', onKeyDown);
      document.addEventListener('paste', onPaste, true);
      function onKeyDown(e) {
        if (!root.isConnected) return;
        const typing = e.target && e.target.matches && e.target.matches('textarea, input');
        if (typing) { if (e.key === 'Escape') closePopover(); return; }
        if ((e.metaKey || e.ctrlKey) && (e.key === '=' || e.key === '+')) { e.preventDefault(); applyZoom(state.zoom + 0.1); return; }
        if ((e.metaKey || e.ctrlKey) && (e.key === '-' || e.key === '_')) { e.preventDefault(); applyZoom(state.zoom - 0.1); return; }
        if ((e.metaKey || e.ctrlKey) && e.key === '0') { e.preventDefault(); applyZoom(1); return; }
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
        if ((e.key === 'Delete' || e.key === 'Backspace') && state.popover) {
          e.preventDefault();
          const m = state.popover;
          pushUndo(); state.marks = state.marks.filter((x) => x.id !== m.id); save();
          closePopover(); renderMarks(); renderRail(); toast('已删除 ' + m.id); return;
        }
        if (e.key === 'Escape') {
          if (state.historyView) { exitHistoryVersion(); return; }
          if (popEl.classList.contains('show')) closePopover();
          else if (selPopEl.classList.contains('show')) hideSelPop();
          else if (state.tool !== 'select') setTool('select');
          else opts.onClose();
          return;
        }
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        const t = TOOLS.find((x) => x.key.toLowerCase() === e.key.toLowerCase());
        if (t) { e.preventDefault(); setTool(t.id); }
      }

      if (pasteBtn) pasteBtn.addEventListener('click', pasteFromClipboard);
      buildHud();
      updateZoomLabel();
      return function destroy() {
        document.removeEventListener('mouseup', onDocMouseUp);
        document.removeEventListener('mousemove', onDragMove);
        document.removeEventListener('paste', onPaste, true);
        document.removeEventListener('mouseup', onDragUp);
        document.removeEventListener('keydown', onKeyDown);
        document.removeEventListener('mousedown', onOutsideDown);
        document.removeEventListener('resize', syncPdfTextSize);
      };
    }

    /* ================= 模板 ================= */
    const CSS = `
.cfx-root{position:fixed;inset:0;z-index:2147483000;font:13px/1.55 -apple-system,BlinkMacSystemFont,"PingFang SC","Segoe UI",sans-serif;color:#f2f3f5;background:#151517;display:flex;flex-direction:column;-webkit-app-region:no-drag;app-region:no-drag}
.cfx-head{height:46px;flex:none;display:flex;align-items:center;gap:8px;padding:0 14px;padding-inline-start:max(14px,calc(var(--dsh-frame-leading-clearance,0px) + 8px));border-bottom:1px solid rgba(255,255,255,.08);background:#1b1b1c;overflow:hidden;-webkit-app-region:no-drag;app-region:no-drag}
.cfx-head .cfx-brand,.cfx-head .cfx-hbtn,.cfx-head .cfx-close,.cfx-head .cfx-ver,.cfx-head .cfx-histbanner{flex:none}
.cfx-head .cfx-sub{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:220px}
.cfx-head .cfx-file{flex:1 1 auto;min-width:0;justify-content:flex-end}
.cfx-head .cfx-file-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:260px}
@media (max-width:1100px){.cfx-head .cfx-sub{display:none}}
.cfx-brand{font-weight:700;letter-spacing:.2px;display:flex;align-items:center;gap:8px}
.cfx-brand i{width:16px;height:16px;border-radius:5px;background:linear-gradient(135deg,#7aa2ff,#a78bfa);display:block}
.cfx-sub{color:#7d8188;font-size:11px;margin-left:4px}
.cfx-file{margin-left:auto;color:#a9adb6;font-size:12px;display:flex;gap:8px;align-items:center}
.cfx-close{width:28px;height:28px;border-radius:7px;border:1px solid rgba(255,255,255,.14);background:none;color:#a9adb6;cursor:pointer;font-size:15px}
.cfx-close:hover{color:#fff;background:#2c2c2e}
.cfx-body{flex:1;display:flex;min-height:0;position:relative}
.cfx-docwrap{flex:1;overflow:auto;background:#1a1a1b;padding:26px 24px 120px;position:relative}
.cfx-zoomwrap{position:relative;margin:0 auto;width:640px;min-height:100%}
.cfx-doc{position:absolute;left:0;top:0;width:640px;max-width:none;margin:0;background:#fff;color:#1d1f23;border-radius:6px;padding:40px 44px;box-shadow:0 8px 40px rgba(0,0,0,.45);min-height:300px;transform-origin:top left;will-change:transform}
.cfx-loaderr-hint{font-size:11.5px;color:#7d8188;margin:10px 0 14px;line-height:1.7}
.cfx-retry{background:rgba(122,162,255,.16);border:1px solid rgba(122,162,255,.45);color:#eef0f4;border-radius:7px;padding:6px 14px;font-size:12px;cursor:pointer}
.cfx-doc-loading{padding:90px 20px;text-align:center;color:#7d8188;font-size:13px}
.cfx-asset{display:block;width:100%;height:auto;margin:0 auto;border-radius:4px}
.cfx-pdf{display:flex;flex-direction:column;gap:18px;padding:6px 0}
.cfx-pdf-page{position:relative;align-self:center;width:100%;background:#fff;border-radius:4px;box-shadow:0 2px 12px rgba(0,0,0,.16)}
.cfx-pdf-page canvas{display:block;border-radius:3px}
.cfx-pdf-img{display:block;width:100%;height:auto;border-radius:3px;background:#fff}
.cfx-pdf-text{position:absolute;inset:0;z-index:2;overflow:hidden}
.cfx-pdf-text span{position:absolute;color:transparent;white-space:pre;overflow:hidden;line-height:1;font-size:12px;cursor:text;pointer-events:auto;user-select:text;-webkit-user-select:text}
.cfx-mode-draw .cfx-pdf-text,.cfx-mode-draw .cfx-pdf-text *{pointer-events:none !important}
.cfx-pdf-tag{position:absolute;right:8px;top:8px;background:rgba(0,0,0,.45);color:#fff;font-size:10px;border-radius:5px;padding:2px 6px}
.cfx-doc-content{position:relative;z-index:1}
.cfx-doc h1.cfx-h{font-size:21px;margin:0 0 6px}
.cfx-doc h2.cfx-h{font-size:15px;margin:22px 0 8px}
.cfx-doc h3.cfx-h{font-size:14px;margin:18px 0 6px}
.cfx-doc .cfx-p{margin:0 0 10px;font-size:12.8px;line-height:1.75}
.cfx-doc .cfx-quote{margin:10px 0;padding:6px 12px;border-left:3px solid #d5d9e0;color:#5d636d;background:#f7f8fa;font-size:12.4px;line-height:1.75}
.cfx-doc .cfx-link{color:#2F6BFF;text-decoration:underline;text-underline-offset:2px;cursor:pointer;word-break:break-all}
.cfx-doc .cfx-link:hover{color:#1B4FD1}
.cfx-doc .cfx-md-img{display:block;max-width:100%;height:auto;margin:14px auto;border-radius:6px;border:1px solid #E3E8EF}
.cfx-doc .cfx-task{display:inline-block;margin-right:2px;color:#2F6BFF}
.cfx-doc del{color:#8B95A3}
.cfx-doc ul,.cfx-doc ol{margin:4px 0 12px;padding-left:20px;font-size:12.8px;line-height:1.7}
.cfx-doc .cfx-table{width:100%;border-collapse:collapse;margin:14px 0;font-size:13px;line-height:1.65}
.cfx-table th,.cfx-table td{border:1px solid #E3E8EF;padding:7px 10px;vertical-align:top;text-align:left}
.cfx-table th{background:#F5F7FA;color:#0F1520;font-weight:700}
.cfx-table tbody tr:nth-child(even) td{background:#FAFBFC}
.cfx-code{background:#f5f6f8;border:1px solid #e3e6eb;border-radius:6px;padding:10px 12px;font-size:11.5px;overflow:auto;white-space:pre-wrap}
.cfx-doc .cfx-inline-code{background:#f1f3f7;border-radius:4px;padding:1px 5px;font-size:11.5px}
.cfx-layer{position:absolute;inset:0;pointer-events:none;z-index:2}
.cfx-mark{position:absolute;pointer-events:auto;cursor:pointer;border-radius:2px}
.cfx-mark-underline{background:transparent!important}
.cfx-badge{position:absolute;pointer-events:auto;cursor:pointer;min-width:13px;height:13px;padding:0 4px;border-radius:999px;font:700 9px/13px ui-monospace,Menlo,monospace;color:#201503;text-align:center;z-index:2}
.cfx-shape{position:absolute;left:0;top:0;pointer-events:none}
.cfx-shape *{pointer-events:auto}
.cfx-shape g{cursor:move}
.cfx-dragpreview{position:absolute;border:2px dashed var(--cfx-ink-3);background:transparent;border-radius:2px;pointer-events:none;z-index:3}
.cfx-preview{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:4;overflow:visible}
.cfx-field-label{font-size:10px;color:#7d8188;margin-bottom:2px}
.cfx-rail{width:320px;flex:none;border-left:1px solid rgba(255,255,255,.08);background:#1b1b1c;display:flex;flex-direction:column;min-height:0}
.cfx-rail-head{padding:12px 12px 8px;border-bottom:1px solid rgba(255,255,255,.08);display:flex;align-items:center;gap:8px}
.cfx-rail-head b{font-size:13px}
.cfx-rail-count{color:#7d8188;font-size:11.5px}
.cfx-rail-list{flex:1;overflow:auto;padding:10px 10px 16px;display:flex;flex-direction:column;gap:7px}
.cfx-empty{color:#7d8188;font-size:12px;text-align:center;padding:32px 16px;line-height:1.9}
.cfx-card{border:1px solid rgba(255,255,255,.14);background:#232324;border-radius:10px;padding:9px 10px;display:flex;flex-direction:column;gap:5px;cursor:pointer}
.cfx-card:hover{border-color:rgba(255,255,255,.26)}
.cfx-card.on{border-color:rgba(122,162,255,.55);background:#25262a}
.cfx-rail-hint{color:#7d8188;font-size:10.5px;line-height:1.6;text-align:center;padding:6px 4px 0}
.cfx-rail-back{background:#2c2c2e;border:1px solid rgba(255,255,255,.14);color:#a9adb6;border-radius:8px;padding:6px 10px;font-size:11.5px;cursor:pointer;text-align:left}
.cfx-rail-back:hover{color:#fff;border-color:rgba(122,162,255,.45)}
.cfx-card.dim{opacity:.62}
.cfx-card-top{display:flex;align-items:center;gap:6px;font-size:10.5px}
.cfx-rid{font-family:ui-monospace,Menlo,monospace;color:#7d8188}
.cfx-type{background:#2c2c2e;color:#a9adb6;border-radius:999px;padding:1px 7px}
.cfx-dot{width:8px;height:8px;border-radius:50%}
.cfx-stt{font-size:10px;color:#7d8188;border:1px solid rgba(255,255,255,.14);border-radius:999px;padding:1px 6px}
.cfx-card-q{border-left:2px solid rgba(255,255,255,.14);padding:1px 7px;color:#7d8188;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cfx-card-b{font-size:12px;white-space:pre-wrap}
.cfx-card-b.muted{color:#7d8188}
.cfx-card-s{font-size:11px;color:#55c98a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cfx-rail-foot{border-top:1px solid rgba(255,255,255,.08);padding:10px 12px;display:flex;flex-direction:column;gap:7px}
.cfx-send{background:#7aa2ff;color:#0d1220;font-weight:700;border:none;border-radius:9px;padding:9px 10px;font-size:12.5px;cursor:pointer}
.cfx-send:disabled{opacity:.35;cursor:default}
.cfx-hintfoot{text-align:center;color:#7d8188;font-size:10.5px}
.cfx-hud{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);display:flex;align-items:center;gap:2px;background:#26272a;border:1px solid rgba(255,255,255,.14);border-radius:12px;padding:4px;box-shadow:0 12px 34px rgba(0,0,0,.55);z-index:4100}
.cfx-hud .cfx-tools{display:flex;gap:2px}
.cfx-tool{position:relative;width:30px;height:30px;border-radius:8px;border:1px solid transparent;background:none;color:#a9adb6;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}
.cfx-zoom-label{background:none;border:1px solid rgba(255,255,255,.14);color:#a9adb6;border-radius:7px;padding:3px 6px;font-size:11px;cursor:pointer;min-width:46px;text-align:center;height:30px}
.cfx-zoom-label:hover{color:#fff;background:#2c2c2e}
.cfx-icobtn{width:30px;height:30px;border-radius:8px;display:grid;place-items:center;color:#a9adb6;background:none;border:none;cursor:pointer;position:relative}
.cfx-tool:hover,.cfx-icobtn:hover{background:#353536;color:#fff}
.cfx-tool.on{background:#7aa2ff;color:#0d1220}
.cfx-tool svg{width:16px;height:16px;display:block;opacity:1}
.cfx-tool i{position:absolute;right:2px;bottom:0;font-size:9px;font-style:normal;color:#b6bac2}
.cfx-tool.on i{color:rgba(13,18,32,.6)}
.cfx-sep{width:1px;height:18px;background:rgba(255,255,255,.14);margin:0 4px}
.cfx-color{width:16px;height:16px;border-radius:50%;border:2px solid transparent;cursor:pointer;margin:0 1px}
.cfx-color.on,.cfx-color:hover{border-color:#fff}
.cfx-selpop{position:fixed;z-index:4200;background:#2b2c30;border:1px solid rgba(255,255,255,.16);border-radius:10px;padding:5px;display:none;gap:3px;align-items:center;box-shadow:0 14px 38px rgba(0,0,0,.55)}
.cfx-selpop.show{display:flex}
.cfx-pbtn{color:#cbd3e2;font-size:11.5px;padding:4px 8px;border-radius:7px;background:none;border:none;cursor:pointer}
.cfx-pbtn:hover{background:#232324}
.cfx-pop{position:fixed;z-index:4300;width:320px;background:#26272a;border:1px solid rgba(255,255,255,.16);border-radius:12px;box-shadow:0 18px 48px rgba(0,0,0,.6);display:none;flex-direction:column;gap:8px;padding:11px}
.cfx-pop.show{display:flex}
.cfx-pop-head{display:flex;align-items:center;gap:6px}
.cfx-x{margin-left:2px;background:none;border:none;color:#7d8188;font-size:15px;cursor:pointer}
.cfx-del{background:none;border:none;color:#ff6b6b;font-size:11px;cursor:pointer}
.cfx-pop-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.cfx-colors{display:flex;gap:4px}
.cfx-seg{display:flex;gap:2px;background:#1b1b1c;border-radius:7px;padding:2px}
.cfx-seg button{background:none;border:none;color:#7d8188;font-size:10.5px;padding:3px 7px;border-radius:5px;cursor:pointer}
.cfx-seg button.on{background:#353536;color:#f2f3f5}
.cfx-textarea,.cfx-input{width:100%;background:#1b1b1c;color:#f2f3f5;border:1px solid rgba(255,255,255,.14);border-radius:8px;padding:7px 8px;font:inherit;font-size:12px;box-sizing:border-box}
.cfx-textarea{min-height:60px;resize:vertical}
.cfx-textarea:focus,.cfx-input:focus{outline:none;border-color:#7aa2ff}
.cfx-quote{border-left:2px solid rgba(255,255,255,.14);padding:2px 8px;color:#a9adb6;font-size:11px;max-height:52px;overflow:auto}
.cfx-pop-foot{display:flex;align-items:center;gap:8px}
.cfx-hint{color:#7d8188;font-size:10px}
.cfx-done{margin-left:auto;background:#7aa2ff;color:#0d1220;border:none;border-radius:8px;padding:5px 12px;font-size:11.5px;font-weight:600;cursor:pointer}
.cfx-histbanner{display:none;align-items:center;gap:8px;font-size:11.5px;color:#f0b45c;background:rgba(240,180,92,.1);border:1px solid rgba(240,180,92,.3);border-radius:7px;padding:3px 9px;margin-left:8px}
.cfx-histbanner button{background:#f0b45c;color:#201503;border:none;border-radius:6px;padding:2px 8px;font-size:11px;font-weight:600;cursor:pointer}
.cfx-readonly .cfx-histbanner{display:flex}
.cfx-readonly .cfx-hud{display:none}
.cfx-readonly .cfx-rail-foot{opacity:.4;pointer-events:none}
.cfx-readonly-exit{display:none;position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:4260;background:#f0b45c;color:#201503;border:none;border-radius:999px;padding:9px 18px;font-size:12.5px;font-weight:700;cursor:pointer;box-shadow:0 10px 30px rgba(0,0,0,.45)}
.cfx-readonly .cfx-readonly-exit{display:block}
.cfx-readonly .cfx-ver{color:#f0b45c;border-color:rgba(240,180,92,.4)}
.cfx-hver{cursor:pointer;gap:4px}
.cfx-hver:hover{border-color:rgba(122,162,255,.5)}
.cfx-hver-hint{color:#7d8188;font-size:10px;text-align:center;padding:2px 0 4px}
.cfx-hver-open{margin-left:auto;color:#7aa2ff;font-size:10.5px}
.cfx-hver-err{color:#ff9b9b;font-size:11px;padding:8px;white-space:pre-wrap}
.cfx-ver{font:600 10.5px ui-monospace,Menlo,monospace;color:#7d8188;border:1px solid rgba(255,255,255,.14);border-radius:999px;padding:2px 8px;margin-left:8px}
.cfx-hbtn{background:none;border:1px solid rgba(255,255,255,.14);color:#a9adb6;border-radius:7px;padding:3px 8px;font-size:11px;cursor:pointer;margin-left:6px}
.cfx-hbtn:hover{color:#fff;background:#2c2c2e}
.cfx-hbtn b{color:#7aa2ff;font-weight:700}
.cfx-hbtn.on{background:rgba(122,162,255,.16);border-color:rgba(122,162,255,.5);color:#fff}
.cfx-hver{border:1px solid rgba(255,255,255,.14);border-radius:10px;padding:9px 10px;background:#1b1b1c;display:flex;flex-direction:column;gap:6px}
.cfx-hver-head{display:flex;align-items:center;gap:8px;font-size:11px;color:#a9adb6}
.cfx-hver-label{font-family:ui-monospace,Menlo,monospace;color:#7aa2ff}
.cfx-hver-count{margin-left:auto;color:#7d8188}
.cfx-hcard{border-left:2px solid rgba(255,255,255,.14);padding-left:8px;display:flex;flex-direction:column;gap:3px}
.cfx-hcard-top{display:flex;align-items:center;gap:6px;font-size:10.5px;color:#7d8188}
.cfx-hcard-q{font-size:11px;color:#7d8188;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cfx-hcard-b{font-size:12px;color:#f2f3f5;white-space:pre-wrap}
.cfx-hcard-s{font-size:10.5px;color:#55c98a}
.cfx-toast{position:fixed;left:50%;bottom:80px;transform:translateX(-50%) translateY(12px);background:#353536;border:1px solid rgba(255,255,255,.14);color:#f2f3f5;padding:8px 14px;border-radius:9px;font-size:12px;opacity:0;transition:all .2s;pointer-events:none;z-index:4400}
.cfx-toast.show{opacity:1;transform:translateX(-50%)}
.cfx-loading,.cfx-loaderr{padding:40px;text-align:center;color:#7d8188;font-size:13px}
@media (max-width: 900px){.cfx-rail{width:280px}}

/* ============================================================
   纸面审阅 · light editorial skin (append-only)
   ============================================================ */
.cfx-root{color-scheme:light;--cfx-paper:#FFFFFF;--cfx-paper-2:#FFFDF9;--cfx-chrome:#FBF9F4;--cfx-rail:#F7F4EC;--cfx-canvas:#F2EFE8;--cfx-sand:#F3ECDE;--cfx-sand-2:#EDE4D2;--cfx-ink:#211D18;--cfx-body:#37322A;--cfx-ink-2:#4A4338;--cfx-ink-3:#6C6353;--cfx-ink-4:#8A8172;--cfx-line:#E3DACA;--cfx-line-2:#D4C8B2;--cfx-line-3:#BFB199;--cfx-ochre:#8A6A1E;--cfx-ochre-bg:#FBF3DF;--cfx-ochre-line:#E4D2A4;--cfx-font-mono:ui-monospace,SFMono-Regular,Menlo,"Roboto Mono",monospace;--cfx-shadow-page:0 0 0 1px var(--cfx-line),0 1px 2px rgba(43,35,24,.05),0 16px 36px -20px rgba(43,35,24,.25);--cfx-shadow-float:0 1px 2px rgba(43,35,24,.07),0 10px 24px -12px rgba(43,35,24,.22);--cfx-shadow-pop:0 2px 6px rgba(43,35,24,.07),0 18px 40px -16px rgba(43,35,24,.28);background:var(--cfx-canvas);color:var(--cfx-ink)}
.cfx-root ::selection{background:rgba(47,100,145,.22);color:inherit}
.cfx-head{background:var(--cfx-chrome);border-bottom:1px solid var(--cfx-line);height:48px}
.cfx-brand{color:var(--cfx-ink);font-weight:650}
.cfx-brand i{width:18px;height:18px;background:#C1442E;border-radius:3px;background-image:none;display:inline-flex;align-items:center;justify-content:center;color:#FFF8EE;font-family:'Songti SC','Source Han Serif SC',Georgia,serif;font-size:11.5px;font-weight:600;font-style:normal;line-height:1;letter-spacing:0}
.cfx-sub{color:var(--cfx-ink-3)}
.cfx-file{color:var(--cfx-ink-3)}
.cfx-file-name{color:var(--cfx-ink);font-weight:500}
.cfx-ver{background:transparent;border:1px solid var(--cfx-line-2);border-radius:3px;color:var(--cfx-ink-3);font-family:var(--cfx-font-mono);font-size:10px}
.cfx-hbtn{background:transparent;border:1px solid var(--cfx-line-2);border-radius:4px;color:var(--cfx-ink-2)}
.cfx-hbtn:hover{background:var(--cfx-sand);border-color:var(--cfx-line-3);color:var(--cfx-ink)}
.cfx-hbtn b{color:var(--cfx-ink)}
.cfx-hbtn.on{background:var(--cfx-sand-2);border-color:var(--cfx-line-3);color:var(--cfx-ink)}
.cfx-close{background:transparent;border:1px solid transparent;border-radius:4px;color:var(--cfx-ink-3)}
.cfx-close:hover{background:var(--cfx-sand-2);border-color:var(--cfx-line-2);color:var(--cfx-ink)}
.cfx-histbanner{background:var(--cfx-ochre-bg);border:1px solid var(--cfx-ochre-line);border-radius:4px;color:var(--cfx-ochre)}
.cfx-histbanner button{background:var(--cfx-ink);color:var(--cfx-paper-2);border-radius:3px}
.cfx-readonly .cfx-ver{color:var(--cfx-ochre);border-color:var(--cfx-ochre-line)}
.cfx-readonly-exit{background:var(--cfx-paper-2);border:1px solid var(--cfx-ink);border-radius:4px;color:var(--cfx-ink)}
.cfx-docwrap{background:var(--cfx-canvas)}
.cfx-doc{background:var(--cfx-paper);color:var(--cfx-body);border-radius:2px;box-shadow:var(--cfx-shadow-page)}
.cfx-doc h1.cfx-h,.cfx-doc h2.cfx-h,.cfx-doc h3.cfx-h{color:var(--cfx-ink)}
.cfx-doc .cfx-p{color:var(--cfx-body)}
.cfx-doc .cfx-quote{background:#F8F4EC;border-left-color:var(--cfx-line-2);color:#5A5245;border-radius:0 2px 2px 0}
.cfx-doc .cfx-link{color:#2F5A75;text-decoration-color:rgba(47,90,117,.35)}
.cfx-doc .cfx-md-img{border-color:var(--cfx-line);border-radius:2px}
.cfx-doc .cfx-task{color:#3F6B45}
.cfx-doc .cfx-inline-code{background:#F4EFE5;border-radius:2px;color:#3A342B}
.cfx-code{background:#F7F3EA;border-color:var(--cfx-line);color:#3A342B}
.cfx-doc .cfx-table th,.cfx-doc .cfx-table td{border-color:var(--cfx-line);color:var(--cfx-body)}
.cfx-doc .cfx-table th{background:#F6F1E7;color:var(--cfx-ink)}
.cfx-doc .cfx-table tbody tr:nth-child(even) td{background:#FCFAF5}
.cfx-doc-loading,.cfx-loading,.cfx-loaderr{color:var(--cfx-ink-3)}
.cfx-loaderr-hint{color:var(--cfx-ink-3)}
.cfx-retry{background:var(--cfx-paper-2);border:1px solid var(--cfx-line-2);border-radius:4px;color:var(--cfx-ink)}
.cfx-pdf-page{background:var(--cfx-paper);border-radius:2px;box-shadow:0 0 0 1px var(--cfx-line),0 1px 2px rgba(43,35,24,.05),0 12px 28px -18px rgba(43,35,24,.22)}
.cfx-pdf-tag{background:var(--cfx-sand);border:1px solid var(--cfx-line-2);border-radius:2px;color:var(--cfx-ink-3);font-family:var(--cfx-font-mono);font-size:9px}
.cfx-mark{border-radius:1px}
.cfx-badge{border-radius:2px;color:var(--cfx-paper-2);font-family:var(--cfx-font-mono);font-size:9px;box-shadow:0 0 0 1px var(--cfx-paper-2)}
.cfx-shape,.cfx-preview{overflow:visible;filter:drop-shadow(0 0 .6px rgba(255,253,249,.95)) drop-shadow(0 0 1.2px rgba(255,253,249,.55))}
.cfx-dragpreview{border:1.2px dashed var(--cfx-ink-3);background:transparent;border-radius:2px}
.cfx-rail{background:var(--cfx-rail);border-left:1px solid var(--cfx-line)}
.cfx-rail-head{border-bottom:1px solid var(--cfx-line)}
.cfx-rail-head b{color:var(--cfx-ink);font-weight:600}
.cfx-rail-count{color:var(--cfx-ink-3);font-family:var(--cfx-font-mono);font-size:10px}
.cfx-empty{color:var(--cfx-ink-3);font-size:11.5px;line-height:1.9}
.cfx-card{border:0;border-bottom:1px solid var(--cfx-line);border-radius:0;background:transparent}
.cfx-card:hover{background:var(--cfx-sand);border-bottom-color:var(--cfx-line-2)}
.cfx-card.on{background:var(--cfx-sand-2);border-bottom-color:var(--cfx-line-2);box-shadow:inset 2px 0 0 var(--cfx-ink)}
.cfx-card.dim{opacity:1}
.cfx-rid{color:var(--cfx-ink-3);font-size:10px;font-family:var(--cfx-font-mono)}
.cfx-type{background:none;border:0;border-radius:0;padding:0;color:var(--cfx-ink-3);font-size:10px}
.cfx-stt{border:0;border-radius:0;padding:0;color:var(--cfx-ink-3);font-family:var(--cfx-font-mono);font-size:9.5px}
.cfx-dot{box-shadow:0 0 0 1px rgba(33,29,24,.1)}
.cfx-card-q{border-left:2px solid var(--cfx-line-2);color:#5A5245;font-size:11px}
.cfx-card-b{color:var(--cfx-ink);font-size:12.2px;line-height:1.65}
.cfx-card-b.muted{color:var(--cfx-ink-3)}
.cfx-card-s{color:#3F6B45;font-size:11px}
.cfx-rail-hint{color:var(--cfx-ink-3);font-size:10px}
.cfx-rail-back{background:var(--cfx-paper-2);border:1px solid var(--cfx-line-2);border-radius:4px;color:var(--cfx-ink-2)}
.cfx-rail-foot{border-top:1px solid var(--cfx-line)}
.cfx-send{background:var(--cfx-ink);border-radius:4px;color:var(--cfx-paper-2);font-weight:600}
.cfx-send:disabled{background:var(--cfx-sand-2);color:var(--cfx-ink-3);opacity:1}
.cfx-hintfoot{color:var(--cfx-ink-3);font-size:10px}
.cfx-hver{background:var(--cfx-paper-2);border:1px solid var(--cfx-line);border-radius:4px}
.cfx-hver:hover{background:#FFFEFA;border-color:var(--cfx-line-3)}
.cfx-hver-head{color:var(--cfx-ink-3);font-family:var(--cfx-font-mono);font-size:10px}
.cfx-hver-label{color:var(--cfx-ink);font-family:var(--cfx-font-mono)}
.cfx-hver-count{color:var(--cfx-ink-3);font-family:var(--cfx-font-mono)}
.cfx-hver-open{color:var(--cfx-ink-2);text-decoration:underline;text-underline-offset:2px}
.cfx-hver-hint{color:var(--cfx-ink-3);font-size:10px}
.cfx-hver-err{color:#A84236}
.cfx-hcard{border-left:2px solid var(--cfx-line-2)}
.cfx-hcard-top,.cfx-hcard-q{color:var(--cfx-ink-3)}
.cfx-hcard-b{color:var(--cfx-ink)}
.cfx-hcard-s{color:#3F6B45}
.cfx-hud{background:var(--cfx-paper-2);border:1px solid var(--cfx-line-2);border-radius:8px;box-shadow:var(--cfx-shadow-float);padding:6px 8px;gap:3px}
.cfx-hud .cfx-tools{gap:3px}
.cfx-tool{color:var(--cfx-ink-3);border-radius:5px;width:32px;height:32px}
.cfx-icobtn{color:var(--cfx-ink-3);border-radius:5px}
.cfx-tool:hover,.cfx-icobtn:hover{background:var(--cfx-sand);color:var(--cfx-ink)}
.cfx-tool.on{background:var(--cfx-sand-2);color:var(--cfx-ink);box-shadow:inset 0 0 0 1px var(--cfx-line-3)}
.cfx-tool.on svg{color:var(--cfx-ink)}
.cfx-tool.on i{color:var(--cfx-ink-3)}
.cfx-tool i{color:var(--cfx-ink-3);font-family:var(--cfx-font-mono);font-size:8px;right:3px;bottom:1px;opacity:0;transition:opacity .12s}
.cfx-tool:hover i,.cfx-tool:focus-visible i{opacity:1}
.cfx-sep{background:var(--cfx-line)}
.cfx-color.on,.cfx-color:hover{border-color:var(--cfx-paper-2);box-shadow:0 0 0 1px var(--cfx-ink)}
.cfx-zoom-label{background:transparent;border:1px solid var(--cfx-line-2);border-radius:4px;color:var(--cfx-ink-2);font-family:var(--cfx-font-mono);font-size:10.5px}
.cfx-zoom-label:hover{background:var(--cfx-sand);border-color:var(--cfx-line-3);color:var(--cfx-ink)}
.cfx-selpop{background:var(--cfx-paper-2);border:1px solid var(--cfx-line-2);border-radius:6px;box-shadow:var(--cfx-shadow-pop)}
.cfx-pbtn{color:var(--cfx-ink-2);border-radius:4px}
.cfx-pbtn:hover{background:var(--cfx-sand);color:var(--cfx-ink)}
.cfx-pop{background:var(--cfx-paper-2);border:1px solid var(--cfx-line-2);border-radius:8px;box-shadow:var(--cfx-shadow-pop)}
.cfx-x{color:var(--cfx-ink-3)}.cfx-x:hover{color:var(--cfx-ink)}
.cfx-del{color:#A84236}
.cfx-seg{background:var(--cfx-sand-2);border-radius:4px}
.cfx-seg button{color:var(--cfx-ink-3);border-radius:3px}
.cfx-seg button.on{background:var(--cfx-paper-2);color:var(--cfx-ink);box-shadow:0 0 0 1px var(--cfx-line-2)}
.cfx-textarea,.cfx-input{background:var(--cfx-paper);border:1px solid var(--cfx-line-2);border-radius:4px;color:var(--cfx-ink)}
.cfx-textarea::placeholder,.cfx-input::placeholder{color:var(--cfx-ink-4)}
.cfx-textarea:focus,.cfx-input:focus{outline:none;border-color:var(--cfx-ink);box-shadow:0 0 0 3px rgba(33,29,24,.07)}
.cfx-pop .cfx-quote{background:#F8F4EC;border-left:2px solid var(--cfx-line-2);color:#5A5245}
.cfx-field-label{color:var(--cfx-ink-3);font-size:10px}
.cfx-hint{color:var(--cfx-ink-3);font-family:var(--cfx-font-mono);font-size:9.5px}
.cfx-done{background:var(--cfx-ink);border-radius:4px;color:var(--cfx-paper-2);font-weight:600}
.cfx-toast{background:var(--cfx-ink);border:0;border-radius:4px;color:var(--cfx-paper-2);box-shadow:0 6px 20px -8px rgba(33,29,24,.45);font-size:11.5px}
.cfx-docwrap,.cfx-rail-list{scrollbar-width:thin;scrollbar-color:var(--cfx-line-3) transparent}
.cfx-docwrap::-webkit-scrollbar,.cfx-rail-list::-webkit-scrollbar{width:10px;height:10px}
.cfx-docwrap::-webkit-scrollbar-thumb,.cfx-rail-list::-webkit-scrollbar-thumb{background:var(--cfx-line-3);border:3px solid transparent;background-clip:padding-box;border-radius:8px}
.cfx-tool:focus-visible,.cfx-icobtn:focus-visible,.cfx-color:focus-visible,.cfx-hbtn:focus-visible,.cfx-close:focus-visible,.cfx-send:focus-visible,.cfx-done:focus-visible,.cfx-pbtn:focus-visible,.cfx-zoom-label:focus-visible,.cfx-rail-back:focus-visible,.cfx-retry:focus-visible,.cfx-readonly-exit:focus-visible{outline:2px solid var(--cfx-ink);outline-offset:2px}



/* ---- physical spring motion (motion recipe 520/17) ---- */
.cfx-root{color-scheme:light;--cfx-spring:cubic-bezier(.34,1.56,.64,1)}
.cfx-tool,.cfx-icobtn,.cfx-hbtn,.cfx-close,.cfx-send,.cfx-done,.cfx-pbtn,.cfx-color,.cfx-card,.cfx-rail-back{transition:background .16s ease,color .16s ease,border-color .16s ease,transform .34s var(--cfx-spring),box-shadow .24s ease}
.cfx-tool:active,.cfx-icobtn:active,.cfx-color:active{transform:scale(.86)}
.cfx-send:active,.cfx-done:active,.cfx-hbtn:active,.cfx-rail-back:active{transform:scale(.97) translateY(1px)}
.cfx-tool.on{animation:cfxToolIn .34s var(--cfx-spring)}
.cfx-card{transition:background .16s ease,border-color .16s ease,transform .34s var(--cfx-spring),box-shadow .2s ease}
.cfx-card:hover{transform:translateX(2px)}
.cfx-pop.show{animation:cfxPopIn .3s var(--cfx-spring)}
.cfx-selpop.show{animation:cfxPopIn .24s var(--cfx-spring)}
.cfx-toast.show{animation:cfxToastIn .36s var(--cfx-spring)}
.cfx-badge{animation:cfxBadgeIn .32s var(--cfx-spring)}
@keyframes cfxToolIn{0%{transform:scale(.86)}62%{transform:scale(1.05)}100%{transform:scale(1)}}
@keyframes cfxPopIn{0%{opacity:0;transform:translateY(6px) scale(.96)}70%{opacity:1;transform:translateY(-1px) scale(1.01)}100%{opacity:1;transform:translateY(0) scale(1)}}
@keyframes cfxToastIn{0%{opacity:0;transform:translateX(-50%) translateY(10px)}70%{opacity:1;transform:translateX(-50%) translateY(-1px)}100%{opacity:1;transform:translateX(-50%) translateY(0)}}
@keyframes cfxBadgeIn{0%{transform:scale(.4)}68%{transform:scale(1.18)}100%{transform:scale(1)}}
@media (prefers-reduced-motion:reduce){.cfx-tool,.cfx-icobtn,.cfx-hbtn,.cfx-close,.cfx-send,.cfx-done,.cfx-pbtn,.cfx-color,.cfx-card,.cfx-rail-back{transition:none}.cfx-tool.on,.cfx-pop.show,.cfx-selpop.show,.cfx-toast.show,.cfx-badge{animation:none}}


/* ---- pasted screenshots in rail ---- */
.cfx-card-shot{position:relative}
.cfx-shot{width:100%;max-height:150px;object-fit:contain;background:#fff;border:1px solid var(--cfx-line-2);border-radius:2px;margin:2px 0 7px;cursor:zoom-in;display:block}
.cfx-shot-note{width:100%;box-sizing:border-box;min-height:42px;resize:vertical;background:var(--cfx-paper);border:1px solid var(--cfx-line-2);border-radius:3px;color:var(--cfx-ink);font:11px/1.6 var(--cfx-font-ui);padding:6px 7px}
.cfx-shot-note:focus{outline:none;border-color:var(--cfx-ink);box-shadow:0 0 0 2px rgba(33,29,24,.06)}
.cfx-shot-x{border:0;background:transparent;color:var(--cfx-ink-3);font:14px/1 var(--cfx-font-ui);cursor:pointer;padding:0 3px;line-height:1}
.cfx-shot-x:hover{color:#A84236}
.cfx-shot-path{font-size:9px!important;font-family:var(--cfx-font-mono)}

.cfx-paste-btn{border:1px dashed var(--cfx-line-3);background:transparent;border-radius:4px;color:var(--cfx-ink-2);font:11.5px/1.4 var(--cfx-font-ui);padding:7px 8px;cursor:pointer;transition:background .16s ease,border-color .16s ease,transform .34s var(--cfx-spring)}
.cfx-paste-btn:hover{background:var(--cfx-sand);border-color:var(--cfx-ink-3);color:var(--cfx-ink)}
.cfx-paste-btn:active{transform:scale(.97)}
.cfx-sellab{font-family:var(--cfx-font-mono);font-size:9px;letter-spacing:.06em;color:var(--cfx-ink-3);padding:0 3px 0 1px;white-space:nowrap}

.cfx-card-x{border:0;background:transparent;color:var(--cfx-ink-3);font:14px/1 var(--cfx-font-ui);cursor:pointer;padding:0 2px 1px;line-height:1;border-radius:2px;margin-left:2px}
.cfx-card-x:hover{color:#A84236;background:var(--cfx-sand-2)}

.cfx-card-x{color:#C1442E;font-size:15px}
.cfx-card-x:hover{color:#8F2F20;background:#F5E0D8}
.cfx-del{color:#C1442E;font-size:16px;line-height:1;width:22px;height:22px;padding:0 2px;border-radius:3px;display:inline-flex;align-items:center;justify-content:center}
.cfx-del:hover{background:#F5E0D8;color:#8F2F20}
.cfx-tip{position:fixed;z-index:4500;background:#1B1915;color:#FFFDF9;font:11px/1.4 var(--cfx-font-ui);padding:5px 8px;border-radius:4px;pointer-events:none;opacity:0;transform:translateY(3px);transition:opacity .12s ease,transform .12s ease;white-space:nowrap;box-shadow:0 6px 18px -8px rgba(27,25,21,.55)}
.cfx-tip.show{opacity:1;transform:none}

.cfx-card{border:1px solid #DCD3BF;border-radius:2px;background:#FFFFFF;padding:10px 12px;margin-bottom:8px;gap:6px}
.cfx-card:hover{background:var(--cfx-sand);border-color:var(--cfx-line-3)}
.cfx-card.on{background:var(--cfx-sand-2);border-color:var(--cfx-line-3);box-shadow:inset 2px 0 0 var(--cfx-ink)}
.cfx-card-head{font-family:var(--cfx-font-mono);font-size:10px;font-weight:500;color:#C1442E;letter-spacing:.04em;line-height:1.5}
.cfx-card-top{gap:6px}
.cfx-card-x{color:#C1442E}
.cfx-pop-title{font-family:var(--cfx-font-mono);font-size:10px;font-weight:500;color:#C1442E;letter-spacing:.04em}
`;
    function TEMPLATE(L2, name) {
      return '<style>' + CSS + '</style>' +
        '<div class="cfx-root">' +
        '<div class="cfx-head"><span class="cfx-brand"><i>回</i>回流 · Context Flow</span><span class="cfx-sub">' + L2.subtitle + '</span>' +
        '<div class="cfx-histbanner"><span>历史版本 <b></b> · 只读</span><button data-act="back-current">返回当前版本</button></div>' +
        '<button class="cfx-readonly-exit" data-act="back-current2">← 返回当前版本（Esc）</button>' +
        '<span class="cfx-file"><span class="cfx-file-name">' + name + '</span></span>' +
        '<span class="cfx-ver" title="文件版本"></span>' +
        '<button class="cfx-hbtn" data-act="history" title="历史版本">历史 <b>0</b></button>' +
        '<button class="cfx-hbtn" data-act="refresh" title="重新读取文件并检查版本">⟳</button>' +
        '<button class="cfx-close" title="关闭">×</button></div>' +
        '<div class="cfx-body"><div class="cfx-docwrap"><div class="cfx-zoomwrap"><div class="cfx-doc"><div class="cfx-doc-content"></div><div class="cfx-layer"></div></div></div></div>' +
        '<aside class="cfx-rail"><div class="cfx-rail-head"><b>标注</b><span class="cfx-rail-count">0 条</span></div>' +
        '<div class="cfx-rail-list"></div>' +
        '<div class="cfx-rail-foot"><button class="cfx-paste-btn" type="button">＋ 粘贴截图</button><button class="cfx-send" disabled>发送</button><div class="cfx-hintfoot">发送后回到当前对话 · 也可按 ⌘/Ctrl+V</div></div></aside></div>' +
        '<div class="cfx-hud"></div>' +
        '<div class="cfx-selpop"></div><div class="cfx-pop"></div><div class="cfx-toast"></div><div class="cfx-tip"></div>' +
        '</div>';
    }

    /* ================= 入口按钮 ================= */
    function OpenButton(props) {
      const path = props.absolutePath || '';
      if (!kindOfPath(path)) return null;
      return h('button', {
        type: 'button',
        title: '回流：在交付物上批注，意见回到当前对话',
        style: {
          display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '4px 9px',
          borderRadius: '3px', background: '#FFFDF9', color: '#4A4338',
          border: '1px solid #C9BCA6', fontSize: '11.5px', fontWeight: 600, cursor: 'pointer',
          transition: 'transform .34s cubic-bezier(.34,1.56,.64,1), background .18s ease',
        },
        onMouseMove: (e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const dx = Math.max(-3, Math.min(3, (e.clientX - (r.left + r.width / 2)) * .18));
          const dy = Math.max(-2, Math.min(2, (e.clientY - (r.top + r.height / 2)) * .18));
          e.currentTarget.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
        },
        onMouseLeave: (e) => { e.currentTarget.style.transform = ''; },
        onClick: (e) => { e.preventDefault(); e.stopPropagation(); if (props.sessionId) store.open(props.sessionId, path); },
      }, '✎ 回流');
    }

    /* ================= 工作台宿主（portal 到 body） ================= */
    function WorkspaceHost(props) {
      const [s, setS] = useState(store.get());
      useEffect(() => store.subscribe(() => setS(store.get())), []);
      const draft = props.useInput((v) => v.draft);
      const cwd = props.useSessions((state) => {
        const row = state.byId ? state.byId[props.sessionId] : undefined;
        return row && row.cwd;
      });
      const inputActionsRef = useRef(props.inputActions);
      inputActionsRef.current = props.inputActions;
      const draftRef = useRef(draft);
      draftRef.current = draft;
      const hostRef = useRef(null);

      // 网页审阅 → 当前对话：把「可见会话的输入框」注册成 pump，供 Client 轮询到的网页消息注入
      useEffect(() => {
        const pump = {
          sessionId: props.sessionId,
          send(text) {
            const actions = inputActionsRef.current;
            if (!actions || !text) return false;
            const current = String(draftRef.current || '').trim();
            actions.setDraft(current ? current + '\n\n' + text : text);
            actions.submit();
            return true;
          },
        };
        window.__DSH_CONTEXT_FLOW_PUMP__ = pump;
        return () => {
          if (window.__DSH_CONTEXT_FLOW_PUMP__ === pump) {
            try { delete window.__DSH_CONTEXT_FLOW_PUMP__; } catch { /* ignore */ }
          }
        };
      }, [props.sessionId]);

      useEffect(() => {
        if (!s.open || s.sessionId !== props.sessionId) return undefined;
        const mount = document.createElement('div');
        document.body.appendChild(mount);
        let destroy = null;
        try {
          destroy = mountWorkspace(mount, {
            sessionId: s.sessionId,
            path: s.path,
            kind: kindOfPath(s.path) || 'text',
            onClose: () => store.close(),
            getDraft: () => draftRef.current || '',
            readFile: () => readWholeFile(s.sessionId, s.path, cwd),
            loadBytes: () => readWholeBytes(s.sessionId, s.path, cwd),
            sendText: (text) => {
              const actions = inputActionsRef.current;
              if (actions) { actions.setDraft(text); actions.submit(); }
            },
          });
        } catch (err) {
          mount.textContent = '回流加载失败：' + (err && err.message ? err.message : String(err));
        }
        return () => {
          try { if (destroy) destroy(); } catch { /* ignore */ }
          mount.remove();
        };
      }, [s.open, s.sessionId, s.path, props.sessionId]);

      return null;
    }

    /* ================= 文件读取 ================= */
    async function readWholeFile(sessionId, absolutePath, cwd) {
      const remote = ctxRef && ctxRef.remote;
      if (!remote || !remote.workspaceFiles) throw new Error('workspaceFiles 不可用');
      const root = String(cwd || '').replace(/\/+$/, '');
      const relative = root && absolutePath.indexOf(root + '/') === 0
        ? absolutePath.slice(root.length + 1)
        : null;
      const readPages = async (target) => {
        let offset = 1, out = '', guard = 0, version = '';
        for (;;) {
          guard += 1;
          if (guard > 400) break;
          const result = await remote.workspaceFiles.read(sessionId, target, { offset });
          if (!result || result.ok !== true) {
            throw new Error((result && result.error && (result.error.message || result.error)) || '读取失败');
          }
          const value = result.value || {};
          if (!version && value.version) version = String(value.version);
          out += value.text || '';
          const lines = typeof value.lines === 'number' ? value.lines : 0;
          if (value.eof || lines === 0) break;
          offset += lines;
        }
        return { text: out, version };
      };
      if (relative !== null) {
        try { return await readPages(relative); }
        catch (err) { if (relative === absolutePath) throw err; }
      }
      return readPages(absolutePath);
    }

    async function readWholeBytes(sessionId, absolutePath, cwd) {
      const remote = ctxRef && ctxRef.remote;
      if (!remote || !remote.workspaceFiles) throw new Error('workspaceFiles 不可用');
      const root = String(cwd || '').replace(/\/+$/, '');
      const relative = root && absolutePath.indexOf(root + '/') === 0
        ? absolutePath.slice(root.length + 1)
        : null;
      const read = async (target) => {
        const result = await remote.workspaceFiles.readBytes(sessionId, target, {});
        if (!result || result.ok !== true) {
          throw new Error((result && result.error && (result.error.message || result.error)) || '读取文件失败');
        }
        const value = result.value || {};
        let data = value.data;
        if (!(data instanceof Uint8Array)) {
          if (data && data.buffer) data = new Uint8Array(data.buffer);
          else if (Array.isArray(data)) data = new Uint8Array(data);
          else data = new Uint8Array(0);
        }
        return { data, version: value.version ? String(value.version) : '' };
      };
      if (relative !== null) {
        try { return await read(relative); }
        catch (err) { if (relative === absolutePath) throw err; }
      }
      return read(absolutePath);
    }

    let ctxRef = null;

    // 网页审阅反馈轮询：网页 SDK -> Host 路由 -> 这里取出 -> 注入当前会话
    function startWebFeedbackPoller() {
      if (window.__DSH_CONTEXT_FLOW_POLLER__) return;
      window.__DSH_CONTEXT_FLOW_POLLER__ = true;
      const tick = async () => {
        const pump = window.__DSH_CONTEXT_FLOW_PUMP__;
        if (!pump) return; // 没有可见会话时先不取，避免消息被丢
        try {
          const res = await fetch('/dsh-context-flow/web-feedback', { headers: { accept: 'application/json' } });
          if (!res.ok) return;
          const data = await res.json();
          const items = Array.isArray(data && data.items) ? data.items : [];
          for (const item of items) {
            try { pump.send(String(item.message || '')); } catch { /* ignore */ }
          }
        } catch { /* bridge not available yet */ }
      };
      window.__DSH_CONTEXT_FLOW_TIMER__ = setInterval(tick, 1500);
    }

    return {
      inject: ['slots', 'remote', 'remote.workspaceFiles'],
      apply(ctx) {
        ctxRef = ctx;
        startWebFeedbackPoller();
        // 入口：右侧栏文件预览工具栏
        ctx.slots.inject('sidebar.right.tab.document.actions', () => ctx.slots.register({
          name: 'sidebar.right.tab.document.actions', id: 'context-flow-open', order: 40,
        }, OpenButton));
        // 工作台：composer dock（会话作用域）里挂一个 portal 宿主
        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock', id: 'context-flow-workspace', order: 90,
        }, WorkspaceHost));
      },
    };
  },
});
