/* ui.js — DOM helpers and drawings shared by phone and screen (faces, circle pairs, dots,
   QR, lyric sheet + PNG export, line rendering). Colours/fonts come from theme tokens. No literal text. */
(function (root) {
  'use strict';
  var MT = root.MT = root.MT || {};
  var SVGNS = 'http://www.w3.org/2000/svg';
  function C() { return root.MT_CONTENT; }

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    (kids || []).forEach(function (c) { if (c !== null && c !== undefined && c !== false) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  function s(tag, attrs, kids) {
    var el = document.createElementNS(SVGNS, tag);
    if (attrs) for (var k in attrs) if (attrs[k] !== null && attrs[k] !== undefined) el.setAttribute(k, attrs[k]);
    (kids || []).forEach(function (c) { if (c) el.appendChild(c); });
    return el;
  }
  MT.h = h; MT.s = s;

  MT.fmt = function (str, vars) {
    return String(str).replace(/\{(\w+)\}/g, function (_, k) { return vars && vars[k] !== undefined ? vars[k] : ''; });
  };
  /* like MT.fmt, but into el: literal parts as <span class=lbl>, values as <span class="fig" data-k=key>
     (so a count can be drawn as a figure with a small label; textContent equals MT.fmt's result) */
  MT.fmtEl = function (el, str, vars) {
    var parts = String(str).split(/(\{\w+\})/), key = JSON.stringify([str, vars]);
    if (el.__fmtKey === key) return el;
    el.__fmtKey = key;
    el.textContent = '';
    parts.forEach(function (p) {
      if (!p) return;
      var m = /^\{(\w+)\}$/.exec(p);
      if (m) el.appendChild(h('span', { class: 'fig', 'data-k': m[1], text: vars && vars[m[1]] !== undefined ? String(vars[m[1]]) : '' }));
      else el.appendChild(h('span', { class: 'lbl', text: p }));
    });
    return el;
  };
  MT.plain = function (str) { return String(str == null ? '' : str).replace(/\|/g, ''); };

  /* Japanese text with "|" break hints: each phrase becomes a no-wrap span (.ph). textContent only. */
  MT.phr = function (el, str) {
    el.textContent = '';
    str = String(str == null ? '' : str);
    if (str.indexOf('|') < 0) { el.textContent = str; return el; }   // no hints: normal wrapping
    str.split('|').forEach(function (part) {
      if (!part) return;
      var sp = document.createElement('span');
      sp.className = 'ph';
      sp.textContent = part;
      el.appendChild(sp);
      el.appendChild(document.createElement('wbr'));
    });
    return el;
  };
  /* bilingual label: {ja, zh} → <span class=ja> + optional <span class=zh lang=zh-Hans> */
  MT.bi = function (obj, cls) {
    var wrap = h('span', { class: 'bi' + (cls ? ' ' + cls : '') });
    if (typeof obj === 'string') obj = { ja: obj };
    wrap.appendChild(MT.phr(h('span', { class: 'ja', lang: 'ja' }), obj.ja));
    if (obj.zh && C().SHOW_ZH) wrap.appendChild(h('span', { class: 'zh', lang: 'zh-Hans', text: obj.zh }));
    return wrap;
  };

  /* ---------- faces: six levels, i = face - 1 (0 = unhappiest, 5 = happiest) ----------
     Our own line drawings (no published face scale). Each face is drawn in its mood light (--mt-mood-<face>): one light
     that changes temperature and brightness, warm and bright at the top, cool and dim at the bottom. The low end is sad
     and heavy (drooping lids, deep frown), never angry (no brows); 3 and 4 sit just below / above neutral; 6 is an open smile. */
  MT.MOOD_LEVELS = 6;
  MT.moodVar = function (face) { return 'var(--mt-mood-' + face + ')'; };
  MT.face = function (level) {
    level = Math.max(0, Math.min(5, Math.floor(level)));
    var face = level + 1;
    var svg = s('svg', { viewBox: '0 0 40 40', class: 'face-svg mood-face', 'data-mood': String(face), 'aria-hidden': 'true', focusable: 'false' });
    svg.setAttribute('style', 'color:' + MT.moodVar(face) + ';--face-glow:var(--mt-mood-glow-' + face + ')');
    function st(el) { el.setAttribute('class', 'stroke-draw mood-stroke'); el.setAttribute('style', 'stroke:currentColor;fill:none'); return el; }
    function dot(cx) { var c = s('circle', { cx: cx, cy: 16.5, r: 1.9, class: 'fill-draw mood-fill' }); c.setAttribute('style', 'fill:currentColor;stroke:none'); return c; }
    svg.appendChild(st(s('circle', { cx: 20, cy: 20, r: 17 })));
    // eyes
    if (level === 0) {          // heavy, drooping lids (outer ends lower): sad, not angry
      svg.appendChild(st(s('path', { d: 'M11.5 18 Q14 15.6 16.5 16.4' })));
      svg.appendChild(st(s('path', { d: 'M28.5 18 Q26 15.6 23.5 16.4' })));
    } else if (level === 5) {   // smiling eyes
      svg.appendChild(st(s('path', { d: 'M11.5 17.5 Q14 14 16.5 17.5' })));
      svg.appendChild(st(s('path', { d: 'M23.5 17.5 Q26 14 28.5 17.5' })));
    } else { svg.appendChild(dot(14)); svg.appendChild(dot(26)); }
    // mouth: curvature from a deep frown to a wide smile; 6 is an open smile (outline only)
    var M = [
      { w: 7, y: 29.5, c: -6.5 },   // 1
      { w: 7, y: 28.5, c: -3.6 },   // 2
      { w: 6, y: 27.5, c: -1.3 },   // 3 just below neutral
      { w: 6.5, y: 26.5, c: 1.8 },  // 4 just above neutral
      { w: 8, y: 25.5, c: 5 }       // 5
    ];
    if (level === 5) svg.appendChild(st(s('path', { d: 'M11.5 24.5 L28.5 24.5 Q28 32.5 20 32.5 Q12 32.5 11.5 24.5 Z' })));
    else { var m = M[level]; svg.appendChild(st(s('path', { d: 'M' + (20 - m.w) + ' ' + m.y + ' Q20 ' + (m.y + m.c * 1.6) + ' ' + (20 + m.w) + ' ' + m.y }))); }
    return svg;
  };

  /* ---------- IOS circle pair (index 0..6) ---------- */
  MT.iosPair = function (i, withLabels) {
    // one common scale for all seven pairs (circles grow as they overlap, as in the original figure)
    var pairs = C().IOS_PAIRS, U = 100, pad = 4, lab = withLabels ? 40 : 0;
    var maxW = 0, maxD = 0;
    pairs.forEach(function (q) { maxW = Math.max(maxW, (q.dist + q.d) * U); maxD = Math.max(maxD, q.d * U); });
    var p = pairs[i], r = p.d / 2 * U, dist = p.dist * U;
    var W = maxW + pad * 2, H = maxD + pad * 2 + lab * 2;
    var svg = s('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'ios-svg', 'aria-hidden': 'true', focusable: 'false' });
    var cx = W / 2, cy = H / 2;
    svg.appendChild(s('circle', { cx: cx - dist / 2, cy: cy, r: r, class: 'stroke-draw ios-circle' }));
    svg.appendChild(s('circle', { cx: cx + dist / 2, cy: cy, r: r, class: 'stroke-draw ios-circle' }));
    if (withLabels) {
      // self label above the left circle (left-aligned), group label below the right circle (right-aligned): never in the overlap
      var t1 = s('text', { x: Math.max(1, cx - dist / 2 - r), y: cy - r - 10, 'text-anchor': 'start', class: 'ios-label' });
      t1.textContent = C().ios.self;
      var t2 = s('text', { x: Math.min(W - 1, cx + dist / 2 + r), y: cy + r + 36, 'text-anchor': 'end', class: 'ios-label' });
      t2.textContent = C().ios.group;
      svg.appendChild(t1); svg.appendChild(t2);
    }
    return svg;
  };

  /* ---------- counter dots ---------- */
  MT.dots = function (el, n, m) {
    var total = Math.max(m, n);
    if (el.children.length !== total) {
      el.textContent = '';
      for (var i = 0; i < total; i++) el.appendChild(h('span', { class: 'dot' }));
    }
    for (var j = 0; j < total; j++) el.children[j].classList.toggle('dot-on', j < n);
  };

  /* ---------- line rendering ---------- */
  /* line = three no-wrap segments: prefix / blank + particle / verb; breaks only between them */
  MT.lineParts = function (line) {
    var c = C().line;
    return { pre: c.pre, blank: line.blank, ga: c.ga, post: line.verb === c.verbs[1] ? c.verbs[1] : c.verbs[0] };
  };
  MT.lineText = function (line) { var p = MT.lineParts(line); return p.pre + ' ' + p.blank + p.ga + ' ' + p.post; };
  MT.renderLine = function (el, line) {
    el.textContent = '';
    var p = MT.lineParts(line);
    el.appendChild(h('span', { class: 'seg seg-pre', text: p.pre }));
    el.appendChild(document.createTextNode(' '));
    el.appendChild(h('span', { class: 'seg seg-blank', text: p.blank + p.ga }));
    el.appendChild(document.createTextNode(' '));
    el.appendChild(h('span', { class: 'seg seg-post', text: p.post }));
    return el;
  };

  /* fit font-size of el (binary search) so its content fits its own box */
  MT.fit = function (el, maxPx, minPx, box) {
    box = box || el;
    var lo = minPx || 8, hi = maxPx, best = lo;
    for (var i = 0; i < 14; i++) {
      var mid = (lo + hi) / 2;
      el.style.fontSize = mid + 'px';
      if (box.scrollWidth <= box.clientWidth + 1 && box.scrollHeight <= box.clientHeight + 1) { best = mid; lo = mid; } else hi = mid;
    }
    el.style.fontSize = best + 'px';
    return best;
  };

  /* ---------- QR (vendored qrcode-generator, EC level M, quiet zone 4) ---------- */
  MT.qrSvg = function (text) {
    var qr = root.qrcode(0, 'M');
    qr.addData(text, 'Byte');
    qr.make();
    var n = qr.getModuleCount(), q = 4, N = n + q * 2;
    var d = '';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (qr.isDark(r, c)) d += 'M' + (c + q) + ' ' + (r + q) + 'h1v1h-1z';
    var svg = s('svg', { viewBox: '0 0 ' + N + ' ' + N, class: 'qr-svg', 'shape-rendering': 'crispEdges', role: 'img' });
    svg.appendChild(s('rect', { x: 0, y: 0, width: N, height: N, class: 'qr-bg' }));
    svg.appendChild(s('path', { d: d, class: 'qr-fg' }));
    return svg;
  };

  /* ---------- lyric sheet ---------- */
  MT.sheetCard = function (lines) {
    var c = C().sheet;
    var card = h('div', { class: 'sheet-card' });
    card.appendChild(h('div', { class: 'sheet-label', text: c.label }));
    card.appendChild(h('div', { class: 'sheet-title', text: c.title }));
    var list = h('ol', { class: 'sheet-lines' });
    if (!lines.length) list.appendChild(h('li', { class: 'sheet-empty', text: c.empty }));
    lines.forEach(function (l) { list.appendChild(MT.renderLine(h('li', { class: 'sheet-line' }), l)); });
    list.style.setProperty('--rows', String(lines.length > 5 ? Math.ceil(lines.length / 2) : Math.max(1, lines.length)));   // the stage lays long sheets in two columns
    card.appendChild(list);
    card.appendChild(h('div', { class: 'sheet-credit' }, [h('span', { text: c.credit }), h('span', { class: 'num', text: C().date })]));
    return card;
  };
  /* PNG export: canvas, colours and fonts from tokens */
  MT.sheetCanvas = function (lines) {
    var c = C().sheet, scale = 2, W = 900, pad = 60, lh = 56;
    var paper = MT.token('--mt-paper'), ink = MT.token('--mt-ink'), font = MT.token('--mt-font-ja');
    var num = MT.token('--mt-font-num'), bw = MT.tokenNum('--mt-sheet-stroke', 2);
    var H = pad * 2 + 90 + Math.max(1, lines.length) * lh + 90;
    var cv = document.createElement('canvas');
    cv.width = W * scale; cv.height = H * scale;
    var g = cv.getContext('2d');
    g.scale(scale, scale);
    g.fillStyle = paper; g.fillRect(0, 0, W, H);
    g.strokeStyle = ink; g.lineWidth = bw; g.strokeRect(pad / 2, pad / 2, W - pad, H - pad);
    g.fillStyle = ink; g.textBaseline = 'alphabetic';
    g.font = '22px ' + font; g.textAlign = 'center';
    g.fillText(c.label, W / 2, pad + 14);
    g.font = '700 40px ' + font;
    g.fillText(c.title, W / 2, pad + 58);
    g.textAlign = 'left';
    var y = pad + 90 + lh * 0.7;
    if (!lines.length) { g.font = '28px ' + font; g.fillText(c.empty, pad, y); }
    lines.forEach(function (l) {
      var size = 30;
      var t = MT.lineText(l);
      g.font = size + 'px ' + font;
      while (g.measureText(t).width > W - pad * 2 && size > 12) { size -= 1; g.font = size + 'px ' + font; }
      g.fillText(t, pad, y); y += lh;
    });
    g.textAlign = 'right';
    g.font = '24px ' + font;
    g.fillText(c.credit, W - pad, H - pad - 34);
    g.font = '24px ' + num;
    g.fillText(C().date, W - pad, H - pad);
    return cv;
  };
  MT.saveSheetPng = function (lines) {
    var cv = MT.sheetCanvas(lines);
    cv.toBlob(function (b) {
      var a = h('a', { href: URL.createObjectURL(b), download: C().sheet.fileName });
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    }, 'image/png');
  };

  /* ---------- IME-safe text field: limit applied only outside composition ---------- */
  var composingCount = 0;
  MT.textField = function (opts) {
    // IME-safe text input: limit applied only outside composition (after compositionend)
    var input = h('input', { type: 'text', class: 'text-input', autocomplete: 'off', enterkeyhint: 'done', 'aria-label': opts.label || null, spellcheck: 'false' });
    input.value = opts.value || '';
    var counter = h('span', { class: 'counter num', 'aria-live': 'off' });
    var composing = false;
    function update() { counter.textContent = MT.fmt(C().charCount, { n: MT.charLen(input.value), max: opts.max }); counter.classList.toggle('counter-full', MT.charLen(input.value) >= opts.max); }
    function enforce() {
      if (composing) return;
      if (MT.charLen(input.value) > opts.max) input.value = MT.clip(input.value, opts.max);
      update();
      if (opts.onInput) opts.onInput(input.value);
    }
    input.addEventListener('compositionstart', function () { if (!composing) { composing = true; composingCount++; } });
    input.addEventListener('compositionend', function () { if (composing) { composing = false; composingCount--; } enforce(); });
    input.addEventListener('input', function (e) { if (composing || e.isComposing) { update(); return; } enforce(); });
    input.addEventListener('blur', function () { if (composing) { composing = false; composingCount--; } enforce(); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { if (composing || e.isComposing || e.keyCode === 229) return; e.preventDefault(); input.blur(); }
    });
    update();
    return { input: input, counter: counter, isComposing: function () { return composing; }, value: function () { return MT.cleanText(input.value, opts.max); } };
  };
  MT.anyComposing = function () { return composingCount > 0; };

  /* ---------- handout: {heading, paragraphs[], list[], table?:{head[], rows[][]}} — textContent only ---------- */
  /* reference strings mark italics with *…* (APA): render those spans as <i>, everything as text (never markup) */
  MT.italicText = function (el, str) {
    el.textContent = '';
    String(str == null ? '' : str).split(/(\*[^*]+\*)/).forEach(function (part) {
      if (!part) return;
      if (/^\*[^*]+\*$/.test(part)) el.appendChild(h('i', { text: part.slice(1, -1) }));
      else el.appendChild(document.createTextNode(part));
    });
    return el;
  };
  MT.renderHandout = function (el) {
    el.textContent = '';
    C().HANDOUT.forEach(function (sec) {
      var b = h('article', { class: 'block handout-sec' }, [h('h2', { class: 'q', text: sec.heading })]);
      (sec.paragraphs || []).forEach(function (p) { b.appendChild(MT.phr(h('p', { class: 'handout-p' }), p)); });
      var isClaims = sec.list === '@claims';
      var items = isClaims ? C().claims : (sec.list || []);
      items = items.map(function (it) { return it === '@ios_source' ? C().ios.source : it; });
      if (items.length) {
        var ul = h(isClaims ? 'ol' : 'ul', { class: 'handout-list' });
        items.forEach(function (it) { ul.appendChild(h('li', null, [typeof it === 'string' ? (sec.refs ? MT.italicText(h('span'), it) : MT.phr(h('span'), it)) : MT.bi(it)])); });
        b.appendChild(ul);
      }
      if (sec.table && sec.table.head) {
        var tbl = h('table', { class: 'handout-table' });
        var thead = h('thead'), tr = h('tr');
        sec.table.head.forEach(function (c) { tr.appendChild(h('th', { scope: 'col', text: String(c) })); });
        thead.appendChild(tr); tbl.appendChild(thead);
        var tb = h('tbody');
        (sec.table.rows || []).forEach(function (row) { var r = h('tr'); row.forEach(function (c) { r.appendChild(h('td', { text: String(c) })); }); tb.appendChild(r); });
        tbl.appendChild(tb);
        b.appendChild(h('div', { class: 'table-scroll', tabindex: '0' }, [tbl]));
      }
      el.appendChild(b);
    });
    return el;
  };

  /* apply SHOW_ZH globally + document language */
  MT.applyLang = function () {
    document.documentElement.classList.toggle('no-zh', !C().SHOW_ZH);
  };
})(window);
