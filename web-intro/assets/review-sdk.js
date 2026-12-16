/* 回流 · Context Flow — Web 审阅 SDK（演示版，M3 预览）
   在介绍官网上直接体验网页审阅：标注、批注、逐页覆盖、按页分组的回传消息。
   完整版（M3）会把消息通过 Host bridge 直接送进当前 DSH 对话。 */
(function () {
  'use strict';
  if (window.__CFX_WEB__) return;

  var PAGE_HTML = (function () {
    try { return ('<!doctype html>\n' + document.documentElement.outerHTML).slice(0, 300000); } catch (e) { return ''; }
  })();
  var SITE_VERSION = (function () {
    var m = document.querySelector('meta[name="cfx-version"]');
    return (m && m.getAttribute('content')) || 'dev';
  })();

  var BASE_PATH = (function () {
    var p = location.pathname || '/';
    if (/\/index\.html$/.test(p)) p = p.replace(/\/index\.html$/, '/');
    else if (!/\/$/.test(p)) p = p.replace(/[^/]*$/, '');
    return p || '/';
  })();
  var PAGES = [
    { route: BASE_PATH, title: '首页' },
    { route: BASE_PATH + 'features.html', title: '功能' },
    { route: BASE_PATH + 'roadmap.html', title: '路线图' }
  ];
  var COLORS = { yellow: '#C9A227', red: '#C66A5C', blue: '#6F91BA', green: '#7E9F83' };
  var COLOR_NAMES = { yellow: '标注黄', red: '印章红', blue: '审阅蓝', green: '校对绿' };
  var TOOLS = [
    { id: 'select', label: '选择', key: 'V', icon: '<path d="M3 2l9 9-4 .6 1.8 3.4-1.7.9L6.3 12.5 3 15z"/>' },
    { id: 'highlight', label: '高亮', key: 'H', icon: '<rect x="2.5" y="9" width="9" height="3.4" rx="1" fill="currentColor"/><path d="M12 3.2l1.4 1.4-5.6 5.6-1.6.4.4-1.6z" fill="currentColor"/>' },
    { id: 'underline', label: '下划线', key: 'U', icon: '<path d="M4 2.5v5.2a4 4 0 008 0V2.5M3 13.5h10" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/>' },
    { id: 'strike', label: '删除线', key: 'S', icon: '<path d="M3 8h10M5 5.4a3 3 0 015.7 0M11 10.6a3 3 0 01-5.7 0" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/>' },
    { id: 'note', label: '批注', key: 'N', icon: '<path d="M2.5 3h11v7.4H7l-3 2.8v-2.8H2.5z" stroke="currentColor" stroke-width="1.4" fill="none" stroke-linejoin="round"/>' },
    { id: 'rect', label: '矩形', key: 'R', icon: '<rect x="2.6" y="3.6" width="10.8" height="8.8" rx="1.2" stroke="currentColor" stroke-width="1.5" fill="none"/>' },
    { id: 'ellipse', label: '椭圆', key: 'O', icon: '<ellipse cx="8" cy="8" rx="5.6" ry="4.6" stroke="currentColor" stroke-width="1.5" fill="none"/>' },
    { id: 'arrow', label: '箭头', key: 'A', icon: '<path d="M2.5 13.5L13 3M13 3h-4M13 3v4" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/>' },
    { id: 'line', label: '直线', key: 'L', icon: '<path d="M3 13L13 3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>' },
    { id: 'pen', label: '画笔', key: 'P', icon: '<path d="M3 12.2c2-4.5 3.4-1.6 4.6-3.6C9 6.4 10.2 9 13 3.4" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/>' },
    { id: 'number', label: '序号', key: '1', icon: '<circle cx="8" cy="8" r="5.4" stroke="currentColor" stroke-width="1.4" fill="none"/><text x="8" y="11" text-anchor="middle" font-size="8" fill="currentColor" font-family="sans-serif">1</text>' },
    { id: 'text', label: '文字', key: 'T', icon: '<path d="M3 3.5h10M8 3.5V13" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>' }
  ];
  var TEXT_TOOLS = ['highlight', 'underline', 'strike', 'note'];
  var SHAPE_TOOLS = ['rect', 'ellipse', 'arrow', 'line', 'pen'];
  var STORE_KEY = 'cfx-web-review.v1';
  var BRIDGE_URL = (window.CFX_BRIDGE_URL || 'http://127.0.0.1:50107/dsh-context-flow/web-feedback');

  function routeOf() {
    var p = location.pathname || '/';
    if (p === BASE_PATH + 'index.html' || p === BASE_PATH || p === '') return BASE_PATH;
    return p;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function loadStore() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      var parsed = raw ? JSON.parse(raw) : null;
      if (parsed && parsed.pages) return parsed;
    } catch (e) { /* ignore */ }
    return { pages: {} };
  }
  var store = loadStore();
  function pageRec(route) {
    if (!store.pages[route]) store.pages[route] = { version: SITE_VERSION, marks: [], history: [] };
    return store.pages[route];
  }
  function persist() {
    try {
      var rec = pageRec(routeOf());
      rec.version = SITE_VERSION;
      if (rec.marks.length) rec.snapshot = PAGE_HTML;
      localStorage.setItem(STORE_KEY, JSON.stringify(store));
    } catch (e) { /* ignore */ }
  }
  // 版本绑定：站点版本一变，上一版标注整体归档，当前从空白开始（与文件端同思路）
  function migrateVersions() {
    var archived = 0;
    Object.keys(store.pages).forEach(function (route) {
      var rec = store.pages[route];
      if (!rec || rec.version === SITE_VERSION) return;
      if ((rec.marks || []).length) {
        rec.history = rec.history || [];
        rec.history.unshift({ version: rec.version || '旧版', savedAt: Date.now(), marks: rec.marks, snapshot: rec.snapshot || '' });
        if (rec.history.length > 20) rec.history.length = 20;
        archived += rec.marks.length;
        rec.marks = [];
      }
      rec.version = SITE_VERSION;
    });
    if (archived) { try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) {} }
    return archived;
  }
  var archivedCount = migrateVersions();
  // 清掉历史遗留的空批注图钉（没有写内容就关闭的批注）
  (function dropEmptyNotes() {
    var changed = false;
    Object.keys(store.pages).forEach(function (route) {
      var rec = store.pages[route];
      if (!rec || !rec.marks) return;
      var next = rec.marks.filter(function (m) { return !(m && m.tool === 'note' && !String(m.body || '').trim()); });
      if (next.length !== rec.marks.length) { rec.marks = next; changed = true; }
    });
    if (changed) { try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) {} }
  })();
  function pageTitle(route) { var p = PAGES.filter(function (x) { return x.route === route; })[0]; return p ? p.title : route; }
  function pageRecord(route) {
    if (!store.pages[route]) store.pages[route] = { version: SITE_VERSION, marks: [], history: [] };
    return store.pages[route];
  }
  function marksByPage() {
    return PAGES.map(function (p) {
      var rec = store.pages[p.route];
      return { page: p, marks: (rec && rec.marks) || [] };
    }).filter(function (g) { return g.marks.length; });
  }
  function totalHistory() {
    var n = 0;
    PAGES.forEach(function (p) { var r = store.pages[p.route]; if (r && r.history) n += r.history.length; });
    return n;
  }
  function historyEntries() {
    var list = [];
    PAGES.forEach(function (p) {
      var r = store.pages[p.route];
      (r && r.history ? r.history : []).forEach(function (h) { list.push({ page: p, h: h }); });
    });
    list.sort(function (a, b) { return (b.h.savedAt || 0) - (a.h.savedAt || 0); });
    return list;
  }

  var state = {
    active: false, tool: 'select', color: 'yellow', pop: null, undos: [],
    drag: null, toastTimer: 0, seq: 0
  };

  /* ---------- DOM ---------- */
  var root = document.createElement('div');
  root.id = 'cfx-web-root';
  root.innerHTML =
    '<button class="cfxw-entry" data-act="entry" title="回流：审阅这个页面，意见回到对话"><span class="cfxw-mark">回</span>回流</button>' +
    '<div class="cfxw-layer"></div>' +
    '<div class="cfxw-hud"></div>' +
    '<aside class="cfxw-rail"><div class="cfxw-rail-head"><b>标注</b><span class="cfxw-count">0 条</span><button class="cfxw-history-btn" title="历史版本">历史 <b>0</b></button><button class="cfxw-rail-x" title="退出审阅">×</button></div>' +
    '<div class="cfxw-rail-list"></div>' +
    '<div class="cfxw-rail-foot"><button class="cfxw-paste-btn" type="button">＋ 粘贴截图</button><button class="cfxw-send">发送到对话</button></div></aside>' +
    '<div class="cfxw-selbar"></div>' +
    '<div class="cfxw-pop"></div><div class="cfxw-toast"></div><div class="cfxw-tip"></div>' +
    '<div class="cfxw-hmodal"><div class="cfxw-hmodal-box"><div class="cfxw-hmodal-head"><b class="cfxw-h-title">历史版本</b><button class="cfxw-hmodal-x">×</button></div><div class="cfxw-hmodal-body"><iframe class="cfxw-h-frame" sandbox="allow-same-origin" title="历史版本内容"></iframe><div class="cfxw-h-list"></div></div></div></div>';
  document.documentElement.appendChild(root);

  var layer = root.querySelector('.cfxw-layer');
  var svgLayer = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svgLayer.setAttribute('class', 'cfxw-svg');
  layer.appendChild(svgLayer);
  var hud = root.querySelector('.cfxw-hud');
  var rail = root.querySelector('.cfxw-rail');
  var railList = root.querySelector('.cfxw-rail-list');
  var railCount = root.querySelector('.cfxw-count');

  var pop = root.querySelector('.cfxw-pop');
  var selbar = root.querySelector('.cfxw-selbar');
  var toastEl = root.querySelector('.cfxw-toast');
  var historyBtn = root.querySelector('.cfxw-history-btn');
  var railMode = 'marks';

  var sendBtn = root.querySelector('.cfxw-send');
  var pasteBtn = root.querySelector('.cfxw-paste-btn');

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 1800);
  }
  var tipEl = root.querySelector('.cfxw-tip');
  function showTip(el) {
    if (!tipEl || !el || !el.dataset || !el.dataset.tip) return;
    tipEl.textContent = el.dataset.tip; tipEl.classList.add('show');
    var r = el.getBoundingClientRect();
    var tw = tipEl.offsetWidth || 60, th = tipEl.offsetHeight || 22;
    var x = Math.max(8, Math.min(innerWidth - tw - 8, r.left + r.width / 2 - tw / 2));
    var y = r.top - th - 8; if (y < 8) y = r.bottom + 8;
    tipEl.style.left = x + 'px'; tipEl.style.top = y + 'px';
  }
  function hideTip() { if (tipEl) tipEl.classList.remove('show'); }
  root.addEventListener('mouseover', function (e) { var t = e.target.closest && e.target.closest('[data-tip]'); if (t && root.contains(t)) showTip(t); });
  root.addEventListener('mouseout', function (e) { var t = e.target.closest && e.target.closest('[data-tip]'); if (t && (!e.relatedTarget || !t.contains(e.relatedTarget))) hideTip(); });
  root.addEventListener('focusin', function (e) { var t = e.target.closest && e.target.closest('[data-tip]'); if (t) showTip(t); });
  root.addEventListener('focusout', hideTip);
  root.addEventListener('mousedown', hideTip, true);
  function pageMarks() { return pageRec(routeOf()).marks; }
  function nextId() {
    var max = 0;
    Object.keys(store.pages).forEach(function (r) {
      (store.pages[r].marks || []).forEach(function (m) {
        var n = parseInt(String(m.id).replace(/\D/g, ''), 10) || 0;
        if (n > max) max = n;
      });
    });
    state.seq = Math.max(state.seq, max) + 1;
    return 'R' + state.seq;
  }
  var pasteEndpoint = BRIDGE_URL.replace(/\/web-feedback(?:\?.*)?$/, '/paste-image');
  function screenshotFromFile(file) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var max = 1400, w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          if (w > max) { h = Math.round(h * max / w); w = max; }
          var c = document.createElement('canvas'); c.width = w; c.height = h;
          var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(img, 0, 0, w, h);
          resolve(c.toDataURL('image/jpeg', .88));
        } catch (e) { resolve(''); }
        try { URL.revokeObjectURL(url); } catch (e) {}
      };
      img.onerror = function () { try { URL.revokeObjectURL(url); } catch (e) {} resolve(''); };
      img.src = url;
    });
  }
  function addScreenshot(file) {
    screenshotFromFile(file).then(function (dataUrl) {
      if (!dataUrl) { toast('截图读取失败，请重试'); return; }
      var m = { id: nextId(), page: routeOf(), type: 'image', tool: 'image', color: 'blue', screenshot: dataUrl, name: (file && file.name) || 'pasted-screenshot.jpg', body: '', status: 'draft' };
      pageRec(routeOf()).marks.push(m); persist(); renderRail();
      toast('截图已粘贴到右侧栏');
      fetch(pasteEndpoint, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ dataUrl: dataUrl, name: m.name })
      }).then(function (r) { return r.json(); }).then(function (d) {
        if (!d || !d.ok) throw new Error((d && d.error) || 'save failed');
        m.path = d.path;
        var origin = new URL(pasteEndpoint).origin;
        m.screenshot = origin + d.url;
        persist(); renderRail();
      }).catch(function () { toast('截图已保留在右栏，但未能写入本地文件'); });
    });
  }
  function onPaste(e) {
    if (!state.active) return;
    var items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    var file = null;
    for (var i = 0; i < items.length; i += 1) {
      if (items[i].kind === 'file' && /^image\//.test(items[i].type)) { file = items[i].getAsFile(); break; }
    }
    if (!file) return;
    e.preventDefault();
    addScreenshot(file);
  }
  document.addEventListener('paste', onPaste, true);
  async function pasteFromClipboard() {
    if (!navigator.clipboard || typeof navigator.clipboard.read !== 'function') { toast('当前环境不能直接读剪贴板，请按 ⌘/Ctrl+V 粘贴截图'); return; }
    try {
      var items = await navigator.clipboard.read();
      for (var i = 0; i < items.length; i += 1) {
        var type = (items[i].types || []).filter(function (t) { return /^image\//.test(t); })[0];
        if (!type) continue;
        var blob = await items[i].getType(type);
        addScreenshot(new File([blob], 'clipboard-screenshot.jpg', { type: type }));
        return;
      }
      toast('剪贴板里没有图片');
    } catch (e) { toast('无法读取剪贴板，请按 ⌘/Ctrl+V 粘贴截图'); }
  }
  if (pasteBtn) pasteBtn.addEventListener('click', pasteFromClipboard);

  function snapshot() {
    state.undos.push(JSON.stringify({ route: routeOf(), marks: pageMarks() }));
    if (state.undos.length > 40) state.undos.shift();
  }
  function undo() {
    if (!state.undos.length) { toast('没有可撤销的操作'); return; }
    var prev = JSON.parse(state.undos.pop());
    if (prev.route !== routeOf()) { toast('请在原页面撤销'); return; }
    pageRec(routeOf()).marks = prev.marks;
    persist(); closePop(); render();
    toast('已撤销');
  }

  /* ---------- 定位与绘制 ---------- */
  function docSize() {
    return {
      w: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
      h: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight)
    };
  }
  function toPage(clientX, clientY) { return { x: clientX + window.scrollX, y: clientY + window.scrollY }; }
  function contentBox() { var d = docSize(); return { w: d.w, h: d.h }; }

  function typeLabel(m) {
    var map = { highlight: '高亮', underline: '下划线', strike: '删除线', note: '批注', rect: '矩形', ellipse: '椭圆', arrow: '箭头', line: '直线', pen: '画笔', number: '序号', text: '文字' };
    return map[m.tool] || '标注';
  }
  function markHeadline(m) {
    var s = m.id + ' · ' + typeLabel(m);
    if (m.type === 'image') return s;
    s += ' · ' + pageTitle(m.page || routeOf());
    return s;
  }
  function headParts(m) {
    var h = markHeadline(m), i = h.indexOf(' · ');
    return i < 0 ? { id: h, rest: '' } : { id: h.slice(0, i), rest: h.slice(i) };
  }
  function markGlyph(m) {
    if (m.type === 'image') return '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2.2" y="3" width="11.6" height="10" rx="1.2" stroke="currentColor" stroke-width="1.4" fill="none"/><circle cx="5.8" cy="6.4" r="1.25" fill="currentColor"/><path d="M3.6 11.6l3-3 2 2 1.8-1.8 2 2.8" stroke="currentColor" stroke-width="1.3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    var t = TOOLS.filter(function (x) { return x.id === m.tool && x.id !== 'select'; })[0];
    if (!t) t = TOOLS.filter(function (x) { return x.id === 'note'; })[0];
    return '<svg viewBox="0 0 16 16" aria-hidden="true">' + (t ? t.icon : '') + '</svg>';
  }
  function cardHead(m) {
    var hp = headParts(m);
    return '<div class="cfxw-card-top"><span class="cfxw-card-glyph" style="color:' + (COLORS[m.color] || COLORS.yellow) + '">' + markGlyph(m) + '</span>' +
      '<span class="cfxw-card-head"><b>' + esc(hp.id) + '</b><span>' + esc(hp.rest) + '</span></span><span style="flex:1"></span>' +
      '<button class="cfxw-card-x" type="button" data-del="' + m.id + '" data-page="' + esc(m.page || '') + '" data-tip="删除 ' + m.id + '" aria-label="删除 ' + m.id + '">×</button></div>';
  }
  function cardFoot(m) {
    return '<div class="cfxw-card-foot"><span class="cfxw-card-color"><i style="background:' + (COLORS[m.color] || COLORS.yellow) + '"></i>' + (COLOR_NAMES[m.color] || '') + '</span>' +
      '<span class="cfxw-stt">' + (m.status === 'sent' ? '已发送' : '待发送') + '</span></div>';
  }

  function render() {
    var box = contentBox();
    layer.style.width = box.w + 'px';
    layer.style.height = box.h + 'px';
    svgLayer.setAttribute('viewBox', '0 0 ' + box.w + ' ' + box.h);
    svgLayer.setAttribute('width', box.w);
    svgLayer.setAttribute('height', box.h);
    layer.querySelectorAll('.cfxw-textmark,.cfxw-shape,.cfxw-pin').forEach(function (n) { n.remove(); });
    pageMarks().forEach(function (m) {
      if (m.type === 'image') return;
      if (m.type === 'text') {
        (m.rects || []).forEach(function (r) {
          var d = document.createElement('div');
          d.className = 'cfxw-textmark cfxw-t-' + m.tool;
          d.style.left = r.x + 'px'; d.style.top = r.y + 'px'; d.style.width = r.w + 'px'; d.style.height = r.h + 'px';
          var c = COLORS[m.color] || COLORS.yellow;
          if (m.tool === 'underline') d.style.borderBottom = '2px solid ' + c;
          else if (m.tool === 'strike') d.style.borderTop = '2px solid ' + c, d.style.background = 'rgba(255,255,255,.02)';
          else d.style.background = hexA(c, m.color === 'yellow' ? 0.34 : 0.16);
          d.addEventListener('click', function (ev) { ev.stopPropagation(); openPop(m); });
          layer.appendChild(d);
        });
      } else {
        var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', 'cfxw-shape');
        svg.setAttribute('viewBox', '0 0 ' + box.w + ' ' + box.h);
        svg.style.cssText = 'position:absolute;left:0;top:0;width:' + box.w + 'px;height:' + box.h + 'px;overflow:visible';
        var g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        svg.appendChild(g);
        drawShape(g, m, box);
        g.style.cursor = m.tool === 'note' ? 'pointer' : 'move';
        if (m.tool !== 'note') g.addEventListener('mousedown', function (ev) { startMove(ev, m); });
        g.addEventListener('click', function (ev) { ev.stopPropagation(); openPop(m); });
        layer.appendChild(svg);
        if (m.body) addBadge(m, g, box);
      }
    });
    renderRail();
  }

  function hexA(hex, a) {
    var h = hex.replace('#', '');
    var r = parseInt(h.substring(0, 2), 16), g = parseInt(h.substring(2, 4), 16), b = parseInt(h.substring(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }
  function drawShape(g, m, box) {
    var c = COLORS[m.color] || COLORS.yellow;
    var gm = m.geom || { x: 0, y: 0, w: 0, h: 0 };
    var NS = 'http://www.w3.org/2000/svg';
    function el(tag, attrs) { var e = document.createElementNS(NS, tag); Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); }); g.appendChild(e); return e; }
    if (m.tool === 'rect') {
      el('rect', { x: gm.x, y: gm.y, width: gm.w, height: gm.h, rx: 3, fill: 'none', stroke: c, 'stroke-width': 1.4, 'pointer-events': 'none' });
      el('rect', { x: gm.x, y: gm.y, width: gm.w, height: gm.h, rx: 3, fill: 'none', stroke: 'transparent', 'stroke-width': 16, 'pointer-events': 'stroke' });
    } else if (m.tool === 'ellipse') {
      el('ellipse', { cx: gm.x + gm.w / 2, cy: gm.y + gm.h / 2, rx: Math.abs(gm.w / 2), ry: Math.abs(gm.h / 2), fill: 'none', stroke: c, 'stroke-width': 1.4, 'pointer-events': 'none' });
      el('ellipse', { cx: gm.x + gm.w / 2, cy: gm.y + gm.h / 2, rx: Math.abs(gm.w / 2), ry: Math.abs(gm.h / 2), fill: 'none', stroke: 'transparent', 'stroke-width': 16, 'pointer-events': 'stroke' });
    }
    else if (m.tool === 'arrow' || m.tool === 'line') {
      var x1 = gm.x, y1 = gm.y, x2 = gm.x + gm.w, y2 = gm.y + gm.h;
      el('line', { x1: x1, y1: y1, x2: x2, y2: y2, stroke: c, 'stroke-width': 1.5, 'stroke-linecap': 'round' });
      if (m.tool === 'arrow') {
        var ang = Math.atan2(y2 - y1, x2 - x1), len = 12;
        el('polygon', { points: x2 + ',' + y2 + ' ' + (x2 + len * Math.cos(ang + Math.PI - .4)) + ',' + (y2 + len * Math.sin(ang + Math.PI - .4)) + ' ' + (x2 + len * Math.cos(ang + Math.PI + .4)) + ',' + (y2 + len * Math.sin(ang + Math.PI + .4)), fill: c });
      }
      var hit = el('line', { x1: x1, y1: y1, x2: x2, y2: y2, stroke: 'transparent', 'stroke-width': 16, 'pointer-events': 'stroke' });
      hit.parentNode.insertBefore(hit, g.firstChild);
    } else if (m.tool === 'pen') {
      var pts = (m.points || []).map(function (p) { return p.x + ',' + p.y; }).join(' ');
      el('polyline', { points: pts, fill: 'none', stroke: c, 'stroke-width': 1.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
      var hit2 = el('polyline', { points: pts, fill: 'none', stroke: 'transparent', 'stroke-width': 16, 'pointer-events': 'stroke' });
      hit2.parentNode.insertBefore(hit2, g.firstChild);
    } else if (m.tool === 'number') {
      el('circle', { cx: gm.x, cy: gm.y, r: 10, fill: '#FFFDF9', stroke: c, 'stroke-width': 1.2, 'vector-effect': 'non-scaling-stroke' });
      var t = el('text', { x: gm.x, y: gm.y + 3.6, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 600, fill: '#4A4338' });
      t.textContent = String(m.number || '');
    } else if (m.tool === 'text') {
      var tx = el('text', { x: gm.x, y: gm.y, 'font-size': 15, fill: c });
      tx.textContent = m.textValue || '文字';
    } else if (m.tool === 'note') {
      var cx = Math.max(11, Math.min(box.w - 11, gm.x + 10));
      var cy = Math.max(11, Math.min(box.h - 11, gm.y - 10));
      var NOTE_PATH = 'M2.5 3h11v7.4H7l-3 2.8v-2.8H2.5z';
      var s = 1.8;
      var cy2 = Math.max(20, Math.min(box.h - 2, gm.y));
      var cx2 = Math.max(3, Math.min(box.w - 20, gm.x));
      el('path', { d: NOTE_PATH, transform: 'translate(' + (cx2 - 4 * s) + ',' + (cy2 - 13.2 * s) + ') scale(' + s + ')', fill: '#FFFDF9', stroke: c, 'stroke-width': 1.2, 'vector-effect': 'non-scaling-stroke' });
      var nt = el('text', { x: cx2 + 7.2, y: cy2 - 8.2, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 600, fill: '#4A4338' });
      nt.textContent = String(m.id).replace('R', '');
    }
  }
  function addPin(m, pos) {
    var p = document.createElement('div');
    p.className = 'cfxw-pin';
    p.style.left = pos.x + 'px'; p.style.top = pos.y + 'px';
    p.style.background = COLORS[m.color] || COLORS.yellow;
    p.textContent = String(m.id).replace('R', '');
    p.title = m.id + ' 批注';
    p.addEventListener('click', function (ev) { ev.stopPropagation(); openPop(m); });
    layer.appendChild(p);
  }
  function addBadge(m, g, box) {
    var gm = m.geom || { x: 0, y: 0 };
    var b = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    b.setAttribute('cx', gm.x + (gm.w || 0) + 14); b.setAttribute('cy', gm.y - 4); b.setAttribute('r', 10);
    b.setAttribute('fill', COLORS[m.color] || COLORS.yellow);
    g.appendChild(b);
  }

  /* ---------- 气泡 ---------- */
  function openPop(m) {
    state.pop = m;
    var isText = m.type === 'text';
    pop.innerHTML =
      '<div class="cfxw-pop-head"><span class="cfxw-pop-title">' + esc(markHeadline(m)) + '</span><span style="flex:1"></span><button class="cfxw-del" data-tip="删除这条标注" aria-label="删除">×</button></div>' +
      (isText ? '<div class="cfxw-quote">「' + esc(String(m.quote || '').slice(0, 90)) + '」</div>' : '') +
      (m.tool === 'text' ? '<input class="cfxw-input" data-f="textValue" value="' + esc(m.textValue || '') + '" placeholder="原文上显示的文字"/>' : '') +
      '<textarea class="cfxw-ta" placeholder="' + (typeLabel(m) === '批注' && m.type === 'shape' ? '写批注内容，这条会随消息回到对话' : '写你的意见…（所有标注都会作为「需要修改」发送）') + '">' + esc(m.body || '') + '</textarea>' +
      '<div class="cfxw-pop-row"><div class="cfxw-colors">' + Object.keys(COLORS).map(function (k) { return '<button class="cfxw-color' + (m.color === k ? ' on' : '') + '" data-c="' + k + '" style="background:' + COLORS[k] + '"></button>'; }).join('') + '</div></div>' +
      '<div class="cfxw-pop-foot"><span>⌘/Ctrl + Enter 完成</span><button class="cfxw-done">完成</button></div>';
    pop.classList.add('show');
    var anchor = popAnchor(m);
    placePop(anchor);
    var ta = pop.querySelector('.cfxw-ta');
    ta.addEventListener('input', function () { m.body = ta.value; persist(); renderRail(); });
    var tv = pop.querySelector('[data-f="textValue"]');
    if (tv) {
      tv.addEventListener('input', function () { m.textValue = tv.value; persist(); render(); });
      tv.focus(); tv.select();
    } else ta.focus();
    pop.querySelector('.cfxw-done').addEventListener('click', closePop);
    pop.querySelector('.cfxw-del').addEventListener('click', function () {
      snapshot();
      var rec = pageRec(m.page || routeOf());
      rec.marks = rec.marks.filter(function (x) { return x.id !== m.id; });
      persist(); closePop(); render(); toast('已删除 ' + m.id);
    });
    pop.querySelectorAll('.cfxw-color').forEach(function (b) {
      b.addEventListener('click', function () {
        m.color = b.dataset.c; persist(); render();
        pop.querySelectorAll('.cfxw-color').forEach(function (x) { x.classList.toggle('on', x.dataset.c === m.color); });
      });
    });
    pop.addEventListener('keydown', function (e) { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); closePop(); } });
    var head = pop.querySelector('.cfxw-pop-head');
    head.addEventListener('mousedown', function (ev) {
      if (ev.target.closest('button')) return;
      ev.preventDefault();
      var st = { x: ev.clientX, y: ev.clientY, l: parseFloat(pop.style.left) || 0, t: parseFloat(pop.style.top) || 0 };
      function mv(e2) { pop.style.left = (st.l + e2.clientX - st.x) + 'px'; pop.style.top = (st.t + e2.clientY - st.y) + 'px'; }
      function up() { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); }
      document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
    });
  }
  function popAnchor(m) {
    if (m.type === 'text' && m.rects && m.rects[0]) {
      var r = m.rects[0];
      return { left: r.x - window.scrollX, top: r.y - window.scrollY, width: r.w, height: r.h };
    }
    var gm = m.geom || { x: 0, y: 0 };
    return { left: gm.x - window.scrollX, top: gm.y - window.scrollY, width: 0, height: 0 };
  }
  function placePop(a) {
    function place() {
      var w = pop.offsetWidth || 330, h = pop.offsetHeight || 320;
      var left, top;
      if (a.width > 0) {
        top = a.top - h - 12;
        if (top < 12) top = a.top + a.height + 12;
        left = a.left + a.width - w + 60;
      } else {
        left = a.left + 18;
        if (left + w > innerWidth - 12) left = a.left - w - 18;
        top = a.top - 30;
      }
      left = Math.max(12, Math.min(innerWidth - w - 12, left));
      top = Math.max(12, Math.min(innerHeight - h - 12, top));
      pop.style.left = left + 'px'; pop.style.top = top + 'px';
      var ax = a.left + (a.width || 0) / 2, ay = a.top + (a.height || 0) / 2;
      pop.style.transformOrigin = Math.max(0, Math.min(100, ((ax - left) / w) * 100)) + '% ' + Math.max(0, Math.min(100, ((ay - top) / h) * 100)) + '%';
    }
    place(); requestAnimationFrame(place);
  }
  function closePop() {
    var m = state.pop;
    if (m && m.tool === 'note' && !String(m.body || '').trim()) {
      // 空批注不保留：直接取消这个批注图标
      var rec = pageRec(m.page || routeOf());
      rec.marks = (rec.marks || []).filter(function (x) { return x.id !== m.id; });
      persist(); render();
      toast('已取消空批注');
    }
    pop.classList.remove('show'); state.pop = null;
  }

  /* ---------- 选择与绘制 ---------- */
  function selectorOf(node) {
    var el = node && node.nodeType === 1 ? node : (node && node.parentElement);
    if (!el) return '';
    var parts = [];
    while (el && el !== document.body && parts.length < 5) {
      var p = el.tagName.toLowerCase();
      if (el.id) { parts.unshift(p + '#' + el.id); break; }
      var cls = (el.className && typeof el.className === 'string') ? el.className.split(/\s+/).filter(Boolean)[0] : '';
      if (cls) p += '.' + cls;
      var parent = el.parentElement;
      if (parent) {
        var same = 0, idx = 0;
        Array.prototype.forEach.call(parent.children, function (c, i) { if (c.tagName === el.tagName) same++; if (c === el) idx = same; });
        if (same > 1) p += ':nth-of-type(' + idx + ')';
      }
      parts.unshift(p);
      el = el.parentElement;
    }
    return parts.join(' > ');
  }
  function rectsToPage(range) {
    return Array.prototype.slice.call(range.getClientRects()).filter(function (r) { return r.width > 2 && r.height > 2; }).map(function (r) {
      return { x: r.left + window.scrollX, y: r.top + window.scrollY, w: r.width, h: r.height };
    });
  }
  function applyPendingSelection(tool, color) {
    var p = state.selPending;
    if (!p) return;
    hideSelBar();
    snapshot();
    var m = {
      id: nextId(), page: routeOf(), type: 'text', tool: tool, color: color || state.color,
      quote: p.quote, selector: p.selector, rects: p.rects,
      body: '', status: 'draft'
    };
    pageRec(routeOf()).marks.push(m);
    persist(); render(); setTool('select');
    if (tool === 'note') openPop(m);
    else toast(m.id + ' 已标记');
    state.justAnnotatedText = Date.now();
    try { window.getSelection().removeAllRanges(); } catch (e) { /* ignore */ }
  }
  function hideSelBar() {
    state.selPending = null;
    selbar.classList.remove('show');
    selbar.innerHTML = '';
  }
  function showSelBar() {
    var sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return;
    var text = String(sel).trim();
    if (!text) return;
    var range = sel.getRangeAt(0);
    var rects = rectsToPage(range);
    var clientRects = range.getClientRects();
    if (!rects.length || !clientRects.length) return;
    state.selPending = { quote: text, selector: selectorOf(range.startContainer), rects: rects };
    var r = clientRects[0];
    selbar.innerHTML =
      '<span class="cfxw-sellab">高亮</span>' +
      '<div class="cfxw-selcolors">' + Object.keys(COLORS).map(function (k) { return '<button class="cfxw-color" data-selcolor="' + k + '" style="background:' + COLORS[k] + '" title="' + k + '"></button>'; }).join('') + '</div>' +
      '<span class="cfxw-sep"></span>' +
      '<button class="cfxw-pbtn" data-seltool="underline">U</button>' +
      '<button class="cfxw-pbtn" data-seltool="strike">S</button>' +
      '<button class="cfxw-pbtn" data-seltool="note">✎ 批注</button>' +
      '<button class="cfxw-pbtn" data-selcopy="1">复制</button>';
    selbar.querySelectorAll('[data-selcolor]').forEach(function (b) {
      b.addEventListener('mousedown', function (ev) { ev.preventDefault(); ev.stopPropagation(); });
      b.addEventListener('click', function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        applyPendingSelection('highlight', b.dataset.selcolor);
      });
    });
    selbar.querySelectorAll('[data-seltool]').forEach(function (b) {
      b.addEventListener('mousedown', function (ev) { ev.preventDefault(); ev.stopPropagation(); });
      b.addEventListener('click', function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        applyPendingSelection(b.dataset.seltool, state.color);
      });
    });
    var copyBtn = selbar.querySelector('[data-selcopy]');
    if (copyBtn) copyBtn.addEventListener('click', function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      var p = state.selPending;
      if (p && navigator.clipboard) navigator.clipboard.writeText(p.quote).then(function () { toast('已复制选中文字'); }, function () {});
      hideSelBar();
    });
    selbar.classList.add('show');
    requestAnimationFrame(function () {
      var w = selbar.offsetWidth || 260, h = selbar.offsetHeight || 34;
      var left = Math.max(8, Math.min(innerWidth - w - 10, r.left + r.width / 2 - w / 2));
      var top = r.top - h - 10;
      if (top < 12) top = r.bottom + 10;
      selbar.style.left = left + 'px';
      selbar.style.top = top + 'px';
    });
  }
  document.addEventListener('mousedown', function (ev) {
    if (selbar.classList.contains('show') && !(ev.target.closest && ev.target.closest('.cfxw-selbar'))) hideSelBar();
    if (pop.classList.contains('show') && !(ev.target.closest && ev.target.closest('.cfxw-pop,.cfxw-hud,.cfxw-rail,.cfxw-selbar,.cfxw-hmodal'))) closePop();
  });
  window.addEventListener('scroll', function () { if (selbar.classList.contains('show')) hideSelBar(); }, { passive: true });

  document.addEventListener('mouseup', function (e) {
    if (!state.active) return;
    if (SHAPE_TOOLS.indexOf(state.tool) >= 0) return;
    var sel = window.getSelection();
    if (!sel || sel.isCollapsed) { return; }
    if (TEXT_TOOLS.indexOf(state.tool) < 0) {
      // 选择工具下：选中文字先弹出快捷条（与文件端一致）
      if (state.tool === 'select' && !(e.target.closest && e.target.closest('.cfxw-selbar,.cfxw-rail,.cfxw-hud,.cfxw-pop'))) showSelBar();
      return;
    }
    var text = String(sel).trim();
    if (!text) return;
    var range = sel.getRangeAt(0);
    var rects = rectsToPage(range);
    if (!rects.length) return;
    snapshot();
    var m = {
      id: nextId(), page: routeOf(), type: 'text', tool: state.tool, color: state.color,
      quote: text, selector: selectorOf(range.startContainer), rects: rects,
      body: '', status: 'draft'
    };
    pageRec(routeOf()).marks.push(m);
    persist(); render(); setTool('select');
    if (m.tool === 'note') openPop(m);
    else toast(m.id + ' 已标记');
    state.justAnnotatedText = Date.now();
    sel.removeAllRanges();
  });

  document.addEventListener('click', function (ev) {
    if (!state.active || state.tool !== 'note') return;
    if (ev.target.closest && ev.target.closest('.cfxw-rail,.cfxw-hud,.cfxw-pop,.cfxw-modal,.cfxw-toast')) return;
    var sel = window.getSelection();
    if (sel && !sel.isCollapsed && String(sel).trim()) return;
    if (state.justAnnotatedText && Date.now() - state.justAnnotatedText < 400) return;
    ev.preventDefault(); ev.stopPropagation();
    var at = toPage(ev.clientX, ev.clientY);
    snapshot();
    var m = { id: nextId(), page: routeOf(), type: 'shape', tool: 'note', color: state.color, geom: { x: at.x, y: at.y, w: 0, h: 0 }, body: '', status: 'draft' };
    pageRec(routeOf()).marks.push(m);
    persist(); render(); openPop(m); setTool('select');
    toast(m.id + ' 已插入批注框');
  });

  function setTool(tool) {
    state.tool = tool;
    if (tool !== 'select') state.justAnnotatedText = 0;
    document.documentElement.classList.toggle('cfxw-shape-mode', SHAPE_TOOLS.indexOf(tool) >= 0 || tool === 'number' || tool === 'text');
    document.documentElement.classList.toggle('cfxw-text-mode', TEXT_TOOLS.indexOf(tool) >= 0);
    hud.querySelectorAll('[data-tool]').forEach(function (b) { b.classList.toggle('on', b.dataset.tool === tool); });
  }
  function setColor(color) {
    state.color = color;
    hud.querySelectorAll('.cfxw-color').forEach(function (b) { b.classList.toggle('on', b.dataset.color === color); });
    if (state.pop) {
      state.pop.color = color; persist(); render();
      pop.querySelectorAll('.cfxw-color').forEach(function (b) { b.classList.toggle('on', b.dataset.color === color); });
    }
  }
  function buildHud() {
    hud.innerHTML = '<div class="cfxw-tools">' + TOOLS.map(function (t) {
      return '<button data-tool="' + t.id + '" data-tip="' + t.label + ' · ' + t.key + '" aria-label="' + t.label + '"><svg viewBox="0 0 16 16">' + t.icon + '</svg><i>' + t.key + '</i></button>';
    }).join('') + '</div><span class="cfxw-sep"></span>' +
      Object.keys(COLORS).map(function (k) { return '<button class="cfxw-color" data-color="' + k + '" data-tip="' + (COLOR_NAMES[k] || k) + '" aria-label="' + (COLOR_NAMES[k] || k) + '" style="background:' + COLORS[k] + '"></button>'; }).join('') +
      '<span class="cfxw-sep"></span><button class="cfxw-undo" data-tip="撤销 · ⌘Z" aria-label="撤销">↺</button>';
    hud.querySelectorAll('[data-tool]').forEach(function (b) { b.addEventListener('click', function () { setTool(b.dataset.tool); }); });
    hud.querySelectorAll('.cfxw-color').forEach(function (b) { b.addEventListener('click', function () { setColor(b.dataset.color); }); });
    hud.querySelector('.cfxw-undo').addEventListener('click', undo);
    setTool('select'); setColor('yellow');
  }

  function startMove(ev, m) {
    if (m.tool === 'note') return; // 页面批注图钉固定在插入位置，只可点击展开
    ev.preventDefault(); ev.stopPropagation();
    closePop();
    var start = { x: ev.clientX, y: ev.clientY, geom: JSON.parse(JSON.stringify(m.geom || { x: 0, y: 0, w: 0, h: 0 })), points: m.points ? JSON.parse(JSON.stringify(m.points)) : null, pushed: false };
    function mv(e2) {
      var dx = e2.clientX - start.x, dy = e2.clientY - start.y;
      if (!start.pushed) { snapshot(); start.pushed = true; }
      m.geom = { x: Math.max(0, start.geom.x + dx), y: Math.max(0, start.geom.y + dy), w: start.geom.w, h: start.geom.h };
      render();
    }
    function up() { persist(); render(); document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); }
    document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
  }

  /* 图形绘制 */
  function constrainPoint(tool, sx, sy, x, y, shift) {
    if (!shift) return { x: x, y: y };
    var dx = x - sx, dy = y - sy;
    if (tool === 'rect' || tool === 'ellipse') {
      var size = Math.max(Math.abs(dx), Math.abs(dy));
      return { x: sx + (dx < 0 ? -size : size), y: sy + (dy < 0 ? -size : size) };
    }
    if (tool === 'line' || tool === 'arrow') {
      var len = Math.hypot(dx, dy);
      if (len < 1) return { x: x, y: y };
      var step = Math.PI / 4;
      var ang = Math.round(Math.atan2(dy, dx) / step) * step;
      return { x: sx + len * Math.cos(ang), y: sy + len * Math.sin(ang) };
    }
    return { x: x, y: y };
  }

  function createPreview(tool) {
    var NS = 'http://www.w3.org/2000/svg';
    var color = COLORS[state.color] || COLORS.yellow;
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'cfxw-preview');
    svg.setAttribute('viewBox', '0 0 ' + docSize().w + ' ' + docSize().h);
    function el(tag, attrs) { var e = document.createElementNS(NS, tag); Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); }); svg.appendChild(e); return e; }
    var pv = { svg: svg, tool: tool, els: {} };
    if (tool === 'rect') pv.els.main = el('rect', { rx: 3, fill: 'none', stroke: color, 'stroke-width': 1.3, 'stroke-dasharray': '4 3' });
    else if (tool === 'ellipse') pv.els.main = el('ellipse', { fill: 'none', stroke: color, 'stroke-width': 1.3, 'stroke-dasharray': '4 3' });
    else if (tool === 'line' || tool === 'arrow') {
      pv.els.main = el('line', { stroke: color, 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-dasharray': '4 3' });
      if (tool === 'arrow') pv.els.head = el('polygon', { fill: color });
    } else if (tool === 'pen') pv.els.main = el('polyline', { fill: 'none', stroke: color, 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    pv.els.start = el('circle', { r: 4, fill: '#fff', stroke: color, 'stroke-width': 1.3 });
    if (tool === 'line' || tool === 'arrow') pv.els.end = el('circle', { r: 3.5, fill: '#fff', stroke: color, 'stroke-width': 1.3 });
    pv.els.label = el('text', { fill: color, 'font-size': '11', 'font-family': 'ui-monospace,Menlo,monospace' });
    layer.appendChild(svg);
    return pv;
  }

  function updatePreview(d, pt) {
    var pv = d.preview; if (!pv || !pv.els.main) return;
    var sx = d.sx, sy = d.sy, x = pt.x, y = pt.y;
    var els = pv.els;
    if (pv.tool === 'rect') {
      els.main.setAttribute('x', Math.min(sx, x)); els.main.setAttribute('y', Math.min(sy, y));
      els.main.setAttribute('width', Math.abs(x - sx)); els.main.setAttribute('height', Math.abs(y - sy));
    } else if (pv.tool === 'ellipse') {
      els.main.setAttribute('cx', (sx + x) / 2); els.main.setAttribute('cy', (sy + y) / 2);
      els.main.setAttribute('rx', Math.abs(x - sx) / 2); els.main.setAttribute('ry', Math.abs(y - sy) / 2);
    } else if (pv.tool === 'line' || pv.tool === 'arrow') {
      els.main.setAttribute('x1', sx); els.main.setAttribute('y1', sy); els.main.setAttribute('x2', x); els.main.setAttribute('y2', y);
      if (els.head) {
        var ang = Math.atan2(y - sy, x - sx), len = 14;
        els.head.setAttribute('points', x + ',' + y + ' ' + (x + len * Math.cos(ang + Math.PI - .38)) + ',' + (y + len * Math.sin(ang + Math.PI - .38)) + ' ' + (x + len * Math.cos(ang + Math.PI + .38)) + ',' + (y + len * Math.sin(ang + Math.PI + .38)));
      }
    } else if (pv.tool === 'pen') {
      els.main.setAttribute('points', d.points.map(function (q) { return q.x + ',' + q.y; }).join(' '));
    }
    els.start.setAttribute('cx', sx); els.start.setAttribute('cy', sy);
    if (els.end) { els.end.setAttribute('cx', x); els.end.setAttribute('cy', y); }
    if (els.label) {
      var w = Math.abs(x - sx), h = Math.abs(y - sy);
      els.label.textContent = (pv.tool === 'rect' || pv.tool === 'ellipse') ? Math.round(w) + ' × ' + Math.round(h) : Math.round(Math.hypot(w, h)) + ' px';
      els.label.setAttribute('x', x + 12); els.label.setAttribute('y', Math.max(14, y - 12));
    }
  }

  function initDraw() {
    layer.addEventListener('mousedown', function (ev) {
      if (!state.active) return;
      var tool = state.tool;
      if (SHAPE_TOOLS.indexOf(tool) >= 0) {
        ev.preventDefault();
        var p = toPage(ev.clientX, ev.clientY);
        var d = { tool: tool, sx: p.x, sy: p.y, points: [p] };
        d.preview = createPreview(tool);
        updatePreview(d, p);
        state.drag = d;
        return;
      }
      if (tool === 'number' || tool === 'text') {
        var at = toPage(ev.clientX, ev.clientY);
        snapshot();
        var mm;
        if (tool === 'number') {
          var num = pageMarks().filter(function (x) { return x.tool === 'number'; }).length + 1;
          mm = { id: nextId(), page: routeOf(), type: 'shape', tool: 'number', color: state.color, number: num, geom: { x: at.x, y: at.y, w: 0, h: 0 }, body: '', status: 'draft' };
        } else {
          mm = { id: nextId(), page: routeOf(), type: 'shape', tool: 'text', color: state.color, textValue: '文字', geom: { x: at.x, y: at.y, w: 0, h: 0 }, body: '', status: 'draft' };
        }
        pageRec(routeOf()).marks.push(mm); persist(); render(); openPop(mm); setTool('select');
        return;
      }
    });
    document.addEventListener('mousemove', function (ev) {
      var d = state.drag;
      if (!d) return;
      var raw = toPage(ev.clientX, ev.clientY);
      if (d.tool === 'pen') d.points.push(raw);
      var pt = d.tool === 'pen' ? raw : constrainPoint(d.tool, d.sx, d.sy, raw.x, raw.y, ev.shiftKey);
      d.last = pt;
      if (!d.raf) {
        d.raf = requestAnimationFrame(function () { d.raf = 0; updatePreview(d, d.last); });
      }
    });
    document.addEventListener('mouseup', function (ev) {
      var d = state.drag;
      if (!d) return;
      state.drag = null;
      if (d.raf) { cancelAnimationFrame(d.raf); d.raf = 0; }
      d.preview.svg.remove();
      var raw = toPage(ev.clientX, ev.clientY);
      var pt = d.tool === 'pen' ? raw : constrainPoint(d.tool, d.sx, d.sy, raw.x, raw.y, ev.shiftKey);
      var x = Math.min(d.sx, pt.x), y = Math.min(d.sy, pt.y), w = Math.abs(pt.x - d.sx), h = Math.abs(pt.y - d.sy);
      if (d.tool === 'pen') { if (d.points.length < 3) return; }
      else if (d.tool === 'arrow' || d.tool === 'line') { if (Math.hypot(w, h) < 10) return; }
      else if (w < 6 || h < 6) return;
      snapshot();
      var geom;
      if (d.tool === 'arrow' || d.tool === 'line') geom = { x: d.sx, y: d.sy, w: pt.x - d.sx, h: pt.y - d.sy };
      else geom = { x: x, y: y, w: w, h: h };
      var m = { id: nextId(), page: routeOf(), type: 'shape', tool: d.tool, color: state.color, geom: geom, body: '', status: 'draft' };
      if (d.tool === 'pen') { m.points = d.points; m.geom = { x: x, y: y, w: w, h: h }; }
      pageRec(routeOf()).marks.push(m);
      persist(); render(); openPop(m); setTool('select');
    });
  }

  initDraw();

  /* ---------- 历史/页面清单/发送 ---------- */
  function renderRail() {
    if (!state.active) return;
    if (historyBtn) {
      var hb = historyBtn.querySelector('b');
      var hn = totalHistory();
      if (hb) hb.textContent = hn;
      historyBtn.style.display = hn ? '' : 'none';
    }
    if (railMode === 'history') { renderHistoryRail(); return; }
    var railTitle = rail.querySelector('.cfxw-rail-head b');
    if (railTitle) railTitle.textContent = '标注';
    var groups = marksByPage();
    var total = groups.reduce(function (n, g) { return n + g.marks.length; }, 0);
    railCount.textContent = total + ' 条';
    if (!total) {
      railList.innerHTML = '<div class="cfxw-empty">选中文字或画个图形，<br/>就能写审阅意见。<br/><span style="color:#7d8188;font-size:11px">也可以直接粘贴截图（⌘/Ctrl+V）<br/>所有页面的记录都会汇总在这里</span></div>';
      return;
    }
    railList.innerHTML = groups.map(function (g) {
      var cards = g.marks.map(function (m) {
        var spine = 'style="--cfxw-card-color:' + (COLORS[m.color] || COLORS.yellow) + '"';
        if (m.type === 'image') {
          return '<div class="cfxw-card cfxw-card-shot' + (m.page !== routeOf() ? ' other' : '') + '" data-id="' + m.id + '" data-page="' + esc(m.page || '') + '" ' + spine + '>' + cardHead(m) +
            '<img class="cfxw-shot" src="' + esc(m.screenshot || '') + '" alt="粘贴的截图" loading="lazy" />' +
            '<textarea class="cfxw-shot-note" rows="2" placeholder="给截图写一句说明（可选）">' + esc(m.body || '') + '</textarea>' +
            (m.path ? '<div class="cfxw-card-b muted" style="font-size:9px">已写入本地，可随消息交给 agent</div>' : '') +
            cardFoot(m) + '</div>';
        }
        var quote = m.type === 'text' && m.quote ? '<div class="cfxw-card-q"><span class="cfxw-card-q-tag">引用</span><span class="cfxw-card-q-text">' + esc(String(m.quote).slice(0, 90)) + '</span></div>' : '';
        return '<div class="cfxw-card' + (m.page !== routeOf() ? ' other' : '') + '" data-id="' + m.id + '" data-page="' + esc(m.page || '') + '" ' + spine + '>' + cardHead(m) + quote +
          (m.body ? '<div class="cfxw-card-b">' + esc(m.body) + '</div>' : '<div class="cfxw-card-b muted">（未写意见，仅标记）</div>') +
          (m.suggestion ? '<div class="cfxw-card-s"><b>建议改为</b>' + esc(m.suggestion) + '</div>' : '') + cardFoot(m) + '</div>';
      }).join('');
      return '<div class="cfxw-group"><div class="cfxw-group-head"><span>' + esc(g.page.title) + '</span><em>' + g.marks.length + ' 条</em></div>' + cards + '</div>';
    }).join('');
    railList.insertAdjacentHTML('beforeend', '<div class="cfxw-hint">拖动标注可移动 · ⌘Z 撤销 · ⌘/Ctrl+V 粘贴截图</div>');
    railList.querySelectorAll('.cfxw-card').forEach(function (c) {
      c.addEventListener('click', function () {
        var id = c.dataset.id, page = c.dataset.page || routeOf();
        if (page !== routeOf()) {
          try { sessionStorage.setItem('cfx-web-open', id); } catch (e) { /* ignore */ }
          location.href = page;
          return;
        }
        var m = pageMarks().filter(function (x) { return x.id === id; })[0];
        if (!m) return;
        if (m.type === 'image') { var ta = c.querySelector('.cfxw-shot-note'); if (ta) ta.focus(); return; }
        var y = m.rects && m.rects[0] ? m.rects[0].y : (m.geom ? m.geom.y : 0);
        window.scrollTo({ top: Math.max(0, y - innerHeight / 2), behavior: 'smooth' });
        railList.querySelectorAll('.cfxw-card').forEach(function (x) { x.classList.toggle('on', x === c); });
        openPop(m);
      });
    });
    railList.querySelectorAll('.cfxw-shot').forEach(function (img) {
      img.addEventListener('click', function (ev) { ev.stopPropagation(); try { window.open(img.src, '_blank'); } catch (e) {} });
    });
    railList.querySelectorAll('.cfxw-shot-note').forEach(function (ta) {
      ta.addEventListener('mousedown', function (ev) { ev.stopPropagation(); });
      ta.addEventListener('click', function (ev) { ev.stopPropagation(); });
      ta.addEventListener('input', function () {
        var card = ta.closest('.cfxw-card');
        var m = pageMarks().filter(function (x) { return x.id === card.dataset.id; })[0];
        if (m) m.body = ta.value;
      });
      ta.addEventListener('blur', function () { persist(); });
    });
    railList.querySelectorAll('.cfxw-card-x').forEach(function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var id = btn.dataset.del;
        var page = btn.dataset.page || routeOf();
        var rec = pageRecord(page);
        var had = (rec.marks || []).some(function (m) { return m.id === id; });
        if (!had) return;
        snapshot();
        rec.marks = rec.marks.filter(function (m) { return m.id !== id; });
        persist(); renderRail(); render();
        toast('已删除 ' + id);
      });
    });
  }
  function renderHistoryRail() {
    var railTitle = rail.querySelector('.cfxw-rail-head b');
    if (railTitle) railTitle.textContent = '历史版本';
    var entries = historyEntries();
    railCount.textContent = entries.length + ' 个版本';
    if (!entries.length) {
      railList.innerHTML = '<div class="cfxw-empty">还没有历史版本。<br/>站点更新后，上一版的标注会自动归档到这里。</div>';
      return;
    }
    railList.innerHTML = entries.map(function (e, i) {
      var d = e.h.savedAt ? new Date(e.h.savedAt) : null;
      var when = d ? (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') : '';
      return '<div class="cfxw-hver" data-h="' + i + '"><div class="cfxw-hver-head"><span class="cfxw-hver-ver">' + esc(e.page.title) + ' · 上一版</span><span>' + esc(when) + '</span><span class="cfxw-hver-n">' + (e.h.marks || []).length + ' 条</span></div><div class="cfxw-hver-open">查看 →</div></div>';
    }).join('');
    railList.querySelectorAll('.cfxw-hver').forEach(function (el) {
      el.addEventListener('click', function () { openHistoryVersion(entries[parseInt(el.dataset.h, 10)]); });
    });
  }
  function openHistoryVersion(e) {
    if (!e) return;
    var h = e.h;
    var box = root.querySelector('.cfxw-hmodal');
    var d = h.savedAt ? new Date(h.savedAt) : null;
    var when = d ? d.toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
    box.querySelector('.cfxw-h-title').textContent = esc(e.page.title) + ' · 上一版（' + when + '） · ' + (h.marks || []).length + ' 条标注';
    var frame = box.querySelector('.cfxw-h-frame');
    var snap = (h.snapshot || '').replace(/<script[\s\S]*?<\/script>/gi, '');
    frame.srcdoc = snap || '<body style="font:14px -apple-system;color:#888;padding:40px">该版本没有保存内容快照（旧数据），仅展示标注记录。</body>';
    var list = box.querySelector('.cfxw-h-list');
    list.innerHTML = (h.marks || []).map(function (m) {
      return '<div class="cfxw-hcard"><div class="cfxw-hcard-top"><b>' + m.id + '</b> · ' + typeLabel(m) + '</div>' +
        (m.quote ? '<div class="cfxw-hcard-q">「' + esc(String(m.quote).slice(0, 80)) + '」</div>' : '') +
        '<div class="cfxw-hcard-b">' + esc(m.body || '（只标记，未写意见）') + '</div></div>';
    }).join('') || '<div class="cfxw-empty">该版本没有标注。</div>';
    box.classList.add('show');
  }
  historyBtn.addEventListener('click', function () {
    railMode = railMode === 'history' ? 'marks' : 'history';
    historyBtn.classList.toggle('on', railMode === 'history');
    renderRail();
  });

  function buildMessage() {
    var total = 0;
    var blocks = [];
    PAGES.forEach(function (p) {
      var rec = store.pages[p.route] || { marks: [] };
      var marks = rec.marks || [];
      if (!marks.length) return;
      total += marks.length;
      var lines = ['## ' + p.title + '（' + p.route + '）'];
      marks.forEach(function (m) {
        var line = m.id + ' · ' + typeLabel(m);
        if (m.type === 'image') {
          line += ' · 粘贴的截图';
          if (m.path) line += '\n截图文件：' + m.path;
          if (m.body) line += '\n说明：' + m.body;
          lines.push(line);
          return;
        }
        if (m.type === 'text') {
          line += ' · 引用：「' + String(m.quote || '').slice(0, 60) + '」';
          if (m.selector) line += ' · ' + m.selector;
        } else {
          line += ' · 页面区域';
        }
        line += '\n意见：' + (m.body || '（只标记，未写意见）');
        lines.push(line);
      });
      blocks.push(lines.join('\n'));
    });
    return '我审阅了 dsh-context-flow 介绍官网（版本 ' + SITE_VERSION + '），共 ' + total + ' 条意见（回流），都需要修改。请逐条处理；不认同的请说明理由，改完重新交付。\n\n' + blocks.join('\n\n');
  }
  // 发送即直接回传，不做二次确认；失败时自动复制到剪贴板兜底
  sendBtn.addEventListener('click', function () {
    if (!pageMarks().length) { toast('还没有标注，先划词或画个框吧'); return; }
    var message = buildMessage();
    var prev = sendBtn.textContent || '发送到对话';
    sendBtn.disabled = true;
    sendBtn.textContent = '发送中…';
    fetch(BRIDGE_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: message, source: 'dsh-context-flow-web', page: location.pathname, version: SITE_VERSION })
    }).then(function (r) {
      return r.json().then(function (d) { if (!r.ok) throw new Error((d && d.error) || ('HTTP ' + r.status)); return d; });
    }).then(function () {
      sendBtn.textContent = '已发送 ✓';
      toast('已发送到当前 DSH 对话');
      setTimeout(function () { sendBtn.textContent = prev; sendBtn.disabled = false; }, 1600);
    }).catch(function (err) {
      sendBtn.textContent = prev;
      sendBtn.disabled = false;
      if (navigator.clipboard) {
        navigator.clipboard.writeText(message).then(function () {
          toast('DSH 未连接，消息已复制到剪贴板');
        }, function () {
          toast('发送失败：' + ((err && err.message) || err));
        });
      } else {
        toast('发送失败：' + ((err && err.message) || err));
      }
    });
  });

  var hmodal = root.querySelector('.cfxw-hmodal');
  root.querySelector('.cfxw-hmodal-x').addEventListener('click', function () { hmodal.classList.remove('show'); });

  /* ---------- 激活/退出 ---------- */
  function activate() {
    if (state.active) return;
    state.active = true;
    try { sessionStorage.setItem('cfx-web-review-active', '1'); } catch (e) { /* ignore */ }
    root.classList.add('active');
    buildHud(); render(); renderRail();
    if (archivedCount) { toast('站点已更新：上一版 ' + archivedCount + ' 条标注已归档到历史'); archivedCount = 0; }
    else toast('审阅模式：划词或选工具标注；Esc 退出');
  }
  function deactivate() {
    state.active = false;
    try { sessionStorage.removeItem('cfx-web-review-active'); } catch (e) { /* ignore */ }
    root.classList.remove('active');
    closePop();
    document.documentElement.classList.remove('cfxw-shape-mode', 'cfxw-text-mode');
    toast('已退出审阅模式');
  }
  root.querySelector('.cfxw-entry').addEventListener('click', activate);
  root.querySelector('.cfxw-rail-x').addEventListener('click', deactivate);
  document.addEventListener('keydown', function (e) {
    if (!state.active) return;
    var t = e.target;
    if (t && t.matches && t.matches('textarea,input')) { if (e.key === 'Escape') closePop(); return; }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
    if (e.key === 'Escape') {
      if (selbar.classList.contains('show')) { hideSelBar(); return; }
      if (pop.classList.contains('show')) closePop();
      else deactivate();
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var tool = TOOLS.filter(function (x) { return x.key.toLowerCase() === e.key.toLowerCase(); })[0];
    if (tool) { e.preventDefault(); setTool(tool.id); }
  });
  window.addEventListener('resize', function () { if (state.active) render(); });
  window.addEventListener('scroll', function () { /* marks are page-positioned */ }, { passive: true });

  /* URL 钩子：方便测试截图 / 快速进入 */
  if (location.hash === '#review') setTimeout(activate, 120);
  // 跨页面切换时保持审阅模式：上一页开着，新页面继续开；关着则保持关
  try {
    if (!/[?&]demo=1|[?&]selftest=1|[?&]migrate=1|[?&]selbar=1/.test(location.search) && sessionStorage.getItem('cfx-web-review-active') === '1') {
      setTimeout(activate, 150);
    }
  } catch (e) { /* ignore */ }
  if (/[?&]demo=1/.test(location.search)) {
    setTimeout(function () {
      activate();
      var rec = pageRec(routeOf());
      rec.marks = [
        { id: 'R1', page: routeOf(), type: 'text', tool: 'highlight', color: 'yellow', quote: '把审阅意见，变成上下文。', selector: 'h1', rects: [{ x: 120, y: 180, w: 420, h: 44 }], body: '这句可以再具体一点：说明回到对话后 agent 会立即开改。', status: 'draft' },
        { id: 'R2', page: routeOf(), type: 'shape', tool: 'rect', color: 'blue', geom: { x: 640, y: 420, w: 300, h: 150 }, body: '这个卡片配图建议换成真实标注截图。', status: 'draft' },
        { id: 'R3', page: routeOf(), type: 'shape', tool: 'note', color: 'green', geom: { x: 1020, y: 300, w: 0, h: 0 }, body: '页面级批注：建议把 CTA 文案换成「立即回流」。', status: 'draft' }
      ];
      persist(); render(); renderRail();
      state.seq = 3;
      try {
        var feat = pageRecord('/features.html');
        feat.marks = [{ id: 'R8', page: '/features.html', type: 'text', tool: 'highlight', color: 'blue', quote: '位置由插件产生，不依赖模型复述。', selector: 'h2', rects: [{ x: 160, y: 420, w: 560, h: 32 }], body: '这句是核心卖点，建议放到首页。', status: 'draft' }];
        feat.version = SITE_VERSION;
        persist();
      } catch (e) { /* ignore */ }
    }, 300);
  }

  window.__CFX_WEB__ = {
    activate: activate, deactivate: deactivate, setTool: setTool, setColor: setColor,
    buildMessage: buildMessage, store: store,
    pageMarks: function () { return pageMarks().slice(); },
    siteVersion: SITE_VERSION,
    historyCount: function () { return (pageRec(routeOf()).history || []).length; }
  };

  /* 开发自测钩子：?selftest=1 时在真实浏览器里跑关键交互，并把结果写进页面 */
  function selftest() {
    var results = [];
    function ok(name, cond) { results.push((cond ? 'PASS ' : 'FAIL ') + name); }
    try {
      activate();
      ok('activate', state.active === true);
      ok('version bound', window.__CFX_WEB__.siteVersion === SITE_VERSION);
      ok('history entry present', !!root.querySelector('.cfxw-history-btn'));
      var p = document.querySelector('p.lede') || document.querySelector('p');
      var range = document.createRange();
      range.setStart(p.firstChild, 0); range.setEnd(p.firstChild, Math.min(10, p.firstChild.textContent.length));
      var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
      setTool('select');
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      ok('selection bar shows', selbar.classList.contains('show'));
      var colorBtn = selbar.querySelector('[data-selcolor]');
      if (colorBtn) colorBtn.click();
      ok('text mark created', pageMarks().length === 1 && pageMarks()[0].type === 'text');
      ok('text mark has rects', pageMarks()[0].rects.length > 0);
      setTool('ellipse');
      layer.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 120, clientY: 160, button: 0 }));
      document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 300, clientY: 260 }));
      ok('ellipse preview shown', !!document.querySelector('.cfxw-preview ellipse'));
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: 300, clientY: 260 }));
      ok('ellipse mark created', pageMarks().length === 2 && pageMarks()[1].type === 'shape' && pageMarks()[1].tool === 'ellipse');
      ok('no pass button', !root.querySelector('.cfxw-pass'));
      ok('no page inventory', !root.querySelector('.cfxw-pages'));
      ok('no floating fab', !root.querySelector('.cfxw-fab'));
      setTool('note');
      document.body.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 500, clientY: 300, button: 0 }));
      ok('note pin created', pageMarks().length === 3 && pageMarks()[2].tool === 'note' && pageMarks()[2].type === 'shape');
      ok('note pin rendered', !!document.querySelector('.cfxw-shape path'));
      ok('note pin not draggable', !document.querySelector('.cfxw-shape path').closest('svg').querySelector('g').onmousedown);
      var closeBtn = root.querySelector('.cfxw-pop .cfxw-done');
      if (closeBtn) closeBtn.click();
      ok('empty note removed', pageMarks().length === 2);
      ok('rail rendered', railList.querySelectorAll('.cfxw-card').length === pageMarks().length);
      ok('hud uses svg icons', hud.querySelectorAll('[data-tool] svg').length === TOOLS.length);
      var msg = buildMessage();
      ok('message has page group', msg.indexOf('## 首页') >= 0);
      ok('message has R ids', msg.indexOf('R1') >= 0 && msg.indexOf('R2') >= 0);
      ok('message says need changes', msg.indexOf('都需要修改') >= 0);
      var pre = document.createElement('pre');
      pre.id = 'cfx-selftest';
      pre.textContent = results.join('\n');
      document.body.appendChild(pre);
      document.title = (results.filter(function (x) { return x.indexOf('FAIL') === 0; }).length ? 'CFX SELFTEST FAIL' : 'CFX SELFTEST PASS');
    } catch (err) {
      var e = document.createElement('pre'); e.id = 'cfx-selftest';
      e.textContent = 'ERROR ' + (err && err.message) + '\n' + results.join('\n');
      document.body.appendChild(e);
      document.title = 'CFX SELFTEST ERROR';
    }
  }
  if (/[?&]selftest=1/.test(location.search)) setTimeout(selftest, 300);

  /* 版本迁移自测钩子：模拟"上一版留存的标注"，验证归档到历史且当前清空 */
  function migrateTest() {
    var results = [];
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ pages: { '/': { marks: [
        { id: 'R9', page: '/', type: 'shape', tool: 'rect', color: 'red', geom: { x: 60, y: 60, w: 80, h: 40 }, body: '上一版留下的标注' }
      ], snapshot: '<html><body><h1>old version</h1></body></html>' } } }));
      store = loadStore();
      archivedCount = migrateVersions();
      results.push((archivedCount === 1 ? 'PASS' : 'FAIL') + ' archived old marks (' + archivedCount + ')');
      results.push(((store.pages['/'].marks || []).length === 0 ? 'PASS' : 'FAIL') + ' current version cleared');
      results.push((((store.pages['/'].history || []).length === 1 ? 'PASS' : 'FAIL') + ' history has old version'));
      results.push((store.pages['/'].version === SITE_VERSION ? 'PASS' : 'FAIL') + ' record bound to new version');
      activate();
      root.querySelector('.cfxw-history-btn').click();
      results.push((root.querySelectorAll('.cfxw-hver').length === 1 ? 'PASS' : 'FAIL') + ' history rail rendered');
      var hv = root.querySelector('.cfxw-hver');
      if (hv) hv.click();
      results.push((root.querySelector('.cfxw-hmodal').classList.contains('show') ? 'PASS' : 'FAIL') + ' read-only history view opened');
      var pre = document.createElement('pre');
      pre.id = 'cfx-migrate';
      pre.textContent = results.join('\n');
      document.body.appendChild(pre);
      document.title = results.filter(function (x) { return x.indexOf('FAIL') === 0; }).length ? 'CFX MIGRATE FAIL' : 'CFX MIGRATE PASS';
    } catch (err) {
      var e = document.createElement('pre'); e.id = 'cfx-migrate'; e.textContent = 'ERROR ' + (err && err.message);
      document.body.appendChild(e); document.title = 'CFX MIGRATE ERROR';
    }
  }
  if (/[?&]migrate=1/.test(location.search)) setTimeout(migrateTest, 300);
  if (/[?&]persisttest=1/.test(location.search) && location.pathname !== '/features.html') {
    try { sessionStorage.setItem('cfx-web-review-active', '1'); } catch (e) { /* ignore */ }
    setTimeout(function () { location.replace('/features.html?persisttest=1'); }, 80);
  }
  if (/[?&]selbar=1/.test(location.search)) {
    setTimeout(function () {
      activate();
      var p = document.querySelector('p.lede') || document.querySelector('p');
      if (!p || !p.firstChild) return;
      var r = document.createRange();
      r.setStart(p.firstChild, 0); r.setEnd(p.firstChild, Math.min(24, p.firstChild.textContent.length));
      var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
      showSelBar();
    }, 350);
  }

  // 跨页点记录：跳转后在目标页自动定位并打开对应标注
  (function resumePending() {
    var pending = '';
    try { pending = sessionStorage.getItem('cfx-web-open') || ''; } catch (e) { /* ignore */ }
    if (!pending) return;
    try { sessionStorage.removeItem('cfx-web-open'); } catch (e) { /* ignore */ }
    setTimeout(function () {
      var groups = marksByPage();
      for (var i = 0; i < groups.length; i++) {
        for (var j = 0; j < groups[i].marks.length; j++) {
          var m = groups[i].marks[j];
          if (m.id !== pending || m.page !== routeOf()) continue;
          activate();
          var y = m.rects && m.rects[0] ? m.rects[0].y : (m.geom ? m.geom.y : 0);
          window.scrollTo({ top: Math.max(0, y - innerHeight / 2), behavior: 'smooth' });
          openPop(m);
          return;
        }
      }
    }, 350);
  })();
})();
