/* companion-ui.js — the phone resume (companion) renderer. Content from companion.js (MT_COMPANION) and content.js.
   The interactions (forms built by phone.js) are the critical path: every aid renders inside its own
   try/catch, and phone.js falls back to its tab layout if mount() throws. No literal colour or text here. */
(function (root) {
  'use strict';
  var MT = root.MT = root.MT || {};
  var h = MT.h, s = MT.s;
  var RGBA = 'rgba';
  function K() { return root.MT_COMPANION; }
  function C() { return root.MT_CONTENT; }
  function zhOn() { return !!(C() && C().SHOW_ZH); }
  function safe(fn, fallback) { try { return fn(); } catch (e) { MT.companionErrors = (MT.companionErrors || 0) + 1; if (root.console) console.warn('companion aid failed', e); return fallback; } }

  /* ---------- small text helpers ---------- */
  function ja(txt, cls) { return MT.phr(h('span', { class: 'ja' + (cls ? ' ' + cls : ''), lang: 'ja' }), txt); }
  function zh(txt, cls) { return txt && zhOn() ? h('span', { class: 'zh' + (cls ? ' ' + cls : ''), lang: 'zh-Hans', text: txt }) : null; }
  function en(txt, cls) { return h('span', { class: 'en' + (cls ? ' ' + cls : ''), lang: 'en', text: txt }); }
  function pair(o, cls, tag) { return h(tag || 'p', { class: 'cp-pair' + (cls ? ' ' + cls : '') }, [ja(o.ja), zh(o.zh)]); }
  function kindLabel(k) { var u = K().ui.kinds[k]; return u ? h('div', { class: 'cp-kind', 'data-k': k }, [h('span', { class: 'cp-kind-ja', lang: 'ja', text: u.ja }), zh(u.zh, 'cp-kind-zh')]) : null; }
  function idxOf(beat) { return K().BEATS.indexOf(beat); }

  /* one row of toggles under a card: 'more' (detail) and 'source' (reference), side by side; bodies exist only after the tap */
  function tools(detail, refsFn) {
    var hasD = !!(detail && (detail.ja || typeof detail === 'function')), hasR = !!refsFn;
    if (!hasD && !hasR) return null;
    var wrap = h('div', { class: 'cp-tools' }), row = h('div', { class: 'cp-tools-row' }), bodies = h('div', { class: 'cp-tools-bodies' });
    function btn(label, make) {
      var b = h('button', { type: 'button', class: 'cp-more-btn', 'aria-expanded': 'false' }, [h('span', { class: 'cp-more-ja', text: label })]), body = null;
      b.addEventListener('click', function () {
        var open = b.getAttribute('aria-expanded') !== 'true';
        b.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (open) { body = h('div', { class: 'cp-more-body' }); make().forEach(function (n) { if (n) body.appendChild(n); }); bodies.appendChild(body); }
        else if (body) { body.remove(); body = null; }
      });
      row.appendChild(b);
    }
    if (hasD) btn(K().ui.more, function () { return typeof detail === 'function' ? detail() : [pair(detail, 'cp-detail')]; });
    if (hasR) btn(K().ui.src, function () { var r = refsFn(); return Array.isArray(r) ? r : [r]; });
    wrap.appendChild(row); wrap.appendChild(bodies);
    return wrap;
  }
  function refsOf(keys) { keys = [].concat.apply([], (keys || []).map(function (k) { return [].concat(k); })).filter(Boolean); return keys.length ? function () { return keys.map(refNode); } : null; }
  function more(detail, extraNodes) { return tools(detail || (extraNodes ? function () { return typeof extraNodes === 'function' ? extraNodes() : extraNodes; } : null), null); }
  function refByKey(k) { var r = K().refs; return r.talk.filter(function (x) { return x.key === k; })[0] || r.aids.filter(function (x) { return x.key === k; })[0]; }
  function refNode(k) { var r = refByKey(k); return r ? MT.italicText(h('p', { class: 'cp-ref', lang: /[\u3040-\u30ff\u4e00-\u9fff]/.test(r.t.slice(0, 4)) ? 'ja' : 'en' }), r.t) : null; }
  function cite(txt) { return h('div', { class: 'cp-cite' }, [h('span', { class: 'cp-cite-t', text: txt })]); }
  function linkTo(id, label) {
    var a = h('button', { type: 'button', class: 'cp-xref', 'data-to': id, text: '→ ' + label });
    a.addEventListener('click', function () { var t = document.getElementById('cp-' + id); if (t) { t.scrollIntoView({ behavior: MT.reducedMotion() ? 'auto' : 'smooth', block: 'start' }); t.classList.add('cp-flash'); setTimeout(function () { t.classList.remove('cp-flash'); }, 1600); } });
    return a;
  }
  MT.reducedMotion = function () { try { return root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

  /* ---------- the sky: star trails around a pole behind the header lights ---------- */
  /* the hour of each section (same values as the stage world: zenith/horizon/glow, trail length in radians) */
  var HOURS = {
    A: { len: 0.0524, z: [0.05, 0.05, 0.13], hz: [0.16, 0.09, 0.2], g: [1, 0.55, 0.35], ga: 0.42, gp: [1, 1.05] },
    B: { len: 0.1396, z: [0.045, 0.05, 0.12], hz: [0.17, 0.09, 0.18], g: [1, 0.55, 0.32], ga: 0.48, gp: [0, 1.05] },
    C: { len: 0.2618, z: [0.035, 0.035, 0.05], hz: [0.05, 0.045, 0.065], g: [0, 0, 0], ga: 0, gp: [0.5, 1] },
    D: { len: 0.4363, z: [0.04, 0.06, 0.15], hz: [0.06, 0.1, 0.22], g: [0.45, 0.6, 1], ga: 0.14, gp: [1, 0] },
    E: { len: 0.6109, z: [0.035, 0.07, 0.14], hz: [0.05, 0.11, 0.19], g: [0.45, 0.7, 1], ga: 0.12, gp: [1, 0] },
    F: { len: 0.8727, z: [0.02, 0.07, 0.09], hz: [0.04, 0.13, 0.15], g: [0.4, 0.85, 0.85], ga: 0.2, gp: [0, 0.4] },
    G: { len: 1.2217, z: [0.05, 0.035, 0.07], hz: [0.09, 0.05, 0.08], g: [1, 0.55, 0.3], ga: 0.48, gp: [0.8, 0.45] },
    H: { len: 1.6581, z: [0.06, 0.08, 0.14], hz: [0.12, 0.14, 0.2], g: [0.6, 0.7, 1], ga: 0.12, gp: [0.5, 1.06] },
    I: { len: 1.6581, z: [0.07, 0.08, 0.15], hz: [0.25, 0.18, 0.2], g: [1, 0.7, 0.5], ga: 0.5, gp: [0, 1.06] }
  };
  MT.SKY_HOURS = HOURS;
  /* star colours: from cool white to warm (as the stage's trails) */
  var STAR = [[0.78, 0.84, 1], [0.92, 0.94, 1], [1, 0.97, 0.92], [1, 0.86, 0.7], [0.7, 0.8, 1]];
  function skyCol(c, a) { return RGBA + '(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ',' + a.toFixed(3) + ')'; }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

  function Sky(canvas) {
    var self = this;
    this.cv = canvas; this.g = canvas.getContext('2d');
    this.hour = 'B'; this.cur = JSON.parse(JSON.stringify(HOURS.B)); this.from = null; this.tHour = 0;
    this.stars = [];
    var seed = 0x9e3779b9;
    function rnd() { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return ((seed >>> 0) % 100000) / 100000; }
    for (var i = 0; i < 340; i++) {
      var r = Math.pow(rnd(), 0.7);
      this.stars.push({ r: r, a: rnd() * Math.PI * 2, b: 0.25 + Math.pow(rnd(), 3) * 0.75, c: STAR[Math.floor(rnd() * STAR.length)], w: 0.5 + rnd() * 0.7, f: 0.4 + rnd() * 0.6 });
    }
    this.rot = 0; this.last = 0; this.running = false; this.pole = [0.5, 0];
    this.resize();
    root.addEventListener('resize', function () { self.resize(); self.draw(); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) self.stop(); else self.start(); });
  }
  Sky.prototype.resize = function () {
    var dpr = Math.min(2, root.devicePixelRatio || 1);
    this.W = root.innerWidth; this.H = root.innerHeight;
    this.cv.width = Math.round(this.W * dpr); this.cv.height = Math.round(this.H * dpr);
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  Sky.prototype.setHour = function (id) {
    if (!HOURS[id] || id === this.hour) return;
    this.from = JSON.parse(JSON.stringify(this.cur)); this.hour = id; this.tHour = performance.now();
    if (!this.running) { this.cur = JSON.parse(JSON.stringify(HOURS[id])); this.draw(); }
  };
  Sky.prototype.setPole = function (x, y) { this.pole = [x, y]; };
  Sky.prototype.blend = function (now) {
    var to = HOURS[this.hour];
    if (!this.from) { this.cur = to; return; }
    var t = Math.min(1, (now - this.tHour) / 6000); t = t * t * (3 - 2 * t);
    var f = this.from, o = {};
    ['z', 'hz', 'g'].forEach(function (k) { o[k] = mix(f[k], to[k], t); });
    o.len = f.len + (to.len - f.len) * t; o.ga = f.ga + (to.ga - f.ga) * t; o.gp = [f.gp[0] + (to.gp[0] - f.gp[0]) * t, f.gp[1] + (to.gp[1] - f.gp[1]) * t];
    this.cur = o; if (t >= 1) this.from = null;
  };
  Sky.prototype.draw = function () {
    var g = this.g, W = this.W, H = this.H, M = this.cur;
    var bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, skyCol(M.z, 1)); bg.addColorStop(1, skyCol(M.hz, 1));
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    if (M.ga > 0) {
      var gx = M.gp[0] * W, gy = M.gp[1] * H, gr = Math.max(W, H) * 0.9;
      var gg = g.createRadialGradient(gx, gy, 0, gx, gy, gr);
      gg.addColorStop(0, skyCol(M.g, M.ga * 0.55)); gg.addColorStop(1, skyCol(M.g, 0));
      g.fillStyle = gg; g.fillRect(0, 0, W, H);
    }
    var px = this.pole[0], py = this.pole[1], R = Math.hypot(Math.max(px, W - px), Math.max(py, H - py)) * 1.02;
    var len = Math.max(0.02, M.len), SEG = 5;
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (var i = 0; i < this.stars.length; i++) {
      var st = this.stars[i], r = 14 + st.r * R, head = st.a + this.rot;
      var segLen = len / SEG;
      for (var k = 0; k < SEG; k++) {
        var a1 = head - k * segLen, a0 = a1 - segLen;
        var al = st.b * st.f * Math.pow(1 - k / SEG, 1.6) * 0.55;
        g.strokeStyle = skyCol(st.c, al);
        g.lineWidth = st.w;
        g.beginPath(); g.arc(px, py, r, a0, a1); g.stroke();
      }
      if (st.b > 0.55) {
        var hx = px + Math.cos(head) * r, hy = py + Math.sin(head) * r;
        g.fillStyle = skyCol(st.c, Math.min(1, st.b));
        g.beginPath(); g.arc(hx, hy, 0.6 + st.b * 1.1, 0, Math.PI * 2); g.fill();
      }
    }
    this.drawGather(g);
    g.globalCompositeOperation = 'source-over';
  };
  /* words made of stars: particles fly from the sky into the glyphs of a DOM text, then fade (a few stay and settle) */
  Sky.prototype.gather = function (el) {
    if (!this.running || !el) return false;
    var pts = glyphPoints(el, 200);
    if (!pts.length) return false;
    var now = performance.now(), W = this.W, H = this.H;
    this.parts = pts.map(function (p, i) {
      var a = Math.random() * Math.PI * 2, d = 120 + Math.random() * Math.max(W, H) * 0.6;
      return { x0: p[0] + Math.cos(a) * d, y0: p[1] + Math.sin(a) * d, x: p[0], y: p[1], t0: now + Math.random() * 180, keep: i % 37 === 0, c: STAR[i % STAR.length] };
    });
    this.gT = now;
    return true;
  };
  Sky.prototype.drawGather = function (g) {
    if (!this.parts) return;
    var now = performance.now(), FLY = 900, HOLD = 700, FADE = 900, keepT = 6000, alive = false;
    for (var i = 0; i < this.parts.length; i++) {
      var p = this.parts[i], t = (now - p.t0) / FLY;
      if (t < 0) { alive = true; continue; }
      var e = t >= 1 ? 1 : 1 - Math.pow(1 - t, 3), x = p.x0 + (p.x - p.x0) * e, y = p.y0 + (p.y - p.y0) * e;
      var after = now - p.t0 - FLY, a;
      if (after < 0) a = 0.35 + 0.55 * e;
      else if (after < HOLD) a = 0.9;
      else if (p.keep && after < keepT) { a = 0.55 * (1 - (after - HOLD) / (keepT - HOLD)); y -= (after - HOLD) * 0.004; }
      else a = Math.max(0, 0.9 * (1 - (after - HOLD) / FADE));
      if (a <= 0.01) continue;
      alive = true;
      g.fillStyle = skyCol(p.c, a);
      g.beginPath(); g.arc(x, y, 1.1, 0, Math.PI * 2); g.fill();
    }
    if (!alive) this.parts = null;
  };
  function glyphPoints(el, max) {
    var out = [], walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n;
    var cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
    while ((n = walker.nextNode())) {
      var cs = getComputedStyle(n.parentNode), font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
      for (var i = 0; i < n.length; i++) {
        var ch = n.data.charAt(i); if (!ch.trim()) continue;
        var rg = document.createRange(); rg.setStart(n, i); rg.setEnd(n, i + 1);
        var r = rg.getBoundingClientRect(); if (r.width < 2 || r.bottom < 0 || r.top > innerHeight) continue;
        var w = Math.ceil(r.width), hh = Math.ceil(r.height);
        cv.width = w; cv.height = hh; g.clearRect(0, 0, w, hh); g.font = font; g.textBaseline = 'middle'; g.fillStyle = cs.color;   // only the alpha of this mask is read
        g.fillText(ch, 0, hh / 2);
        var d = g.getImageData(0, 0, w, hh).data;
        for (var y = 1; y < hh; y += 3) for (var x = 1; x < w; x += 3) if (d[(y * w + x) * 4 + 3] > 140) out.push([r.left + x, r.top + y]);
      }
    }
    if (out.length > max) { var step = out.length / max, o2 = []; for (var k = 0; k < max; k++) o2.push(out[Math.floor(k * step)]); out = o2; }
    return out;
  }
  Sky.prototype.tick = function (now) {
    if (!this.running) return;
    var self = this;
    if (now - this.last > 90) {
      var dt = this.last ? Math.min(200, now - this.last) : 0;
      this.last = now;
      this.rot += dt * 0.0000060;        // the sky turns visibly: about 0.35 degrees a second, one direction
      this.blend(now); this.draw();
    }
    this.raf = root.requestAnimationFrame(function (t) { self.tick(t); });
  };
  Sky.prototype.start = function () {
    if (this.running || document.hidden) return;
    if (MT.reducedMotion()) { this.cur = HOURS[this.hour]; this.from = null; this.draw(); return; }
    this.running = true; this.last = 0;
    var self = this; this.raf = root.requestAnimationFrame(function (t) { self.tick(t); });
  };
  Sky.prototype.stop = function () { this.running = false; if (this.raf) root.cancelAnimationFrame(this.raf); };
  MT.Sky = Sky;

  /* ---------- figures (thin strokes, dotted rings) ---------- */
  function svg(w, hgt, cls, label) { return s('svg', { viewBox: '0 0 ' + w + ' ' + hgt, class: 'cp-fig ' + (cls || ''), role: 'img', 'aria-label': label || null }); }
  function txt(x, y, t, cls, anchor) { var e = s('text', { x: x, y: y, class: cls || 'fig-t', 'text-anchor': anchor || 'middle' }); e.textContent = t; return e; }

  /* effect-size ruler 0 … 1 with the three values of the talk */
  function figES(m) {
    var W = 340, H = 150, L = 18, R = 322, y = 92;
    var X = function (v) { return L + (R - L) * v / 1.0; };
    var f = svg(W, H, 'fig-es', m.head.ja);
    f.appendChild(s('line', { x1: L, x2: R, y1: y, y2: y, class: 'fig-axis' }));
    [0, 0.2, 0.5, 0.8, 1.0].forEach(function (v) { f.appendChild(s('line', { x1: X(v), x2: X(v), y1: y - 4, y2: y + 4, class: 'fig-tick' })); f.appendChild(txt(X(v), y + 22, v === 0 ? '0' : String(v), 'fig-num')); });
    [['0.2', 0.2, K().ui.bench[0]], ['0.5', 0.5, K().ui.bench[1]], ['0.8', 0.8, K().ui.bench[2]]].forEach(function (b) { f.appendChild(txt(X(b[1]), y + 42, b[2], 'fig-t fig-quiet')); });
    m.values.forEach(function (v, i) {
      var x = X(v.v), yy = y - 16 - i * 22;
      f.appendChild(s('line', { x1: x, x2: x, y1: y, y2: yy + 4, class: 'fig-lead' }));
      f.appendChild(s('circle', { cx: x, cy: y, r: 3.2, class: 'fig-star' }));
      f.appendChild(txt(x + 6, yy, v.label.replace('ES = ', ''), 'fig-num fig-lit', 'start'));
    });
    return f;
  }
  function figCI(rows, maxI) {
    var W = 340, rowH = 64, H = rows.length * rowH + 12;
    var f = svg(W, H, 'fig-ci');
    rows.forEach(function (r, i) {
      var lo = Math.min(r.lo, 0), hi = Math.max(r.hi, 0), pad = (hi - lo) * 0.12; lo -= pad; hi += pad;
      var L = 14, Rr = 326, X = function (v) { return L + (Rr - L) * (v - lo) / (hi - lo); };
      var y = i * rowH + 42;
      f.appendChild(s('line', { x1: X(0), x2: X(0), y1: y - 14, y2: y + 12, class: 'fig-zero' }));
      f.appendChild(txt(X(0), y + 24, '0', 'fig-num fig-quiet'));
      f.appendChild(s('line', { x1: X(r.lo), x2: X(r.hi), y1: y, y2: y, class: 'fig-int' + (r.cross ? ' is-cross' : '') }));
      f.appendChild(s('line', { x1: X(r.lo), x2: X(r.lo), y1: y - 5, y2: y + 5, class: 'fig-int' }));
      f.appendChild(s('line', { x1: X(r.hi), x2: X(r.hi), y1: y - 5, y2: y + 5, class: 'fig-int' }));
      f.appendChild(s('circle', { cx: X(r.est), cy: y, r: 3.4, class: 'fig-star' }));
      f.appendChild(txt(r.est >= 0 ? 14 : 326, y - 18, r.label, 'fig-num fig-lit', r.est >= 0 ? 'start' : 'end'));
    });
    return f;
  }
  function figSign(m) {
    var W = 340, H = 128, L = 20, R = 320, y = 70, lo = -1, hi = 0.4;
    var X = function (v) { return L + (R - L) * (v - lo) / (hi - lo); };
    var f = svg(W, H, 'fig-sign');
    f.appendChild(s('line', { x1: L, x2: R, y1: y, y2: y, class: 'fig-axis' }));
    f.appendChild(s('line', { x1: X(0), x2: X(0), y1: y - 30, y2: y + 10, class: 'fig-zero' }));
    f.appendChild(txt(X(0), y + 26, '0', 'fig-num fig-quiet'));
    f.appendChild(s('path', { d: 'M' + (X(0) - 8) + ' ' + (y + 42) + ' L' + (L + 6) + ' ' + (y + 42), class: 'fig-arrow' }));
    f.appendChild(s('path', { d: 'M' + (L + 12) + ' ' + (y + 38) + ' L' + (L + 6) + ' ' + (y + 42) + ' L' + (L + 12) + ' ' + (y + 46), class: 'fig-arrow' }));
    var vals = m.rows.map(function (r) { return parseFloat(r.v.replace('SMD ', '').replace('−', '-')); });
    vals.forEach(function (v, i) {
      var x = X(v), yy = y - 12 - i * 18;
      f.appendChild(s('line', { x1: x, x2: x, y1: y, y2: yy + 4, class: 'fig-lead' }));
      f.appendChild(s('circle', { cx: x, cy: y, r: 3, class: 'fig-star' }));
      f.appendChild(txt(x + 6, yy, m.rows[i].t + ' ' + m.rows[i].v.replace('SMD ', ''), 'fig-t fig-lit fig-small', 'start'));
    });
    return f;
  }
  function figGrade(m) {
    var UI2 = K().ui.P;
    /* a ladder: four rungs, high at the top; the talk's rows hang on their rung */
    var W = 340, x0 = 96, lineH = 20, gap = 16, top = 14, y = top, rungs = [];
    function lines(row) { var t = row.t + UI2.sp + row.v, p = row.t.indexOf(UI2.open); if (t.length <= 16) return [t]; return p > 0 ? [row.t.slice(0, p), row.t.slice(p) + UI2.sp + row.v] : [row.t, row.v]; }   /* a long row takes two lines: never smaller type */
    m.levels.forEach(function (lv, i) { var rows = m.rows.filter(function (r) { return r.lvl === i; }), n = 0; rows.forEach(function (r) { n += lines(r).length; }); rungs.push({ y: y, rows: rows }); y += Math.max(1, n) * lineH + gap; });
    var H = y - gap + 10;
    var f = svg(W, H, 'fig-grade');
    f.appendChild(s('line', { x1: x0, x2: x0, y1: top, y2: rungs[3].y, class: 'fig-axis' }));
    rungs.forEach(function (r, i) {
      f.appendChild(s('line', { x1: x0 - 6, x2: W - 8, y1: r.y, y2: r.y, class: 'fig-rung' }));
      f.appendChild(txt(x0 - 14, r.y + 5, m.levels[i], 'fig-t', 'end'));
      var k = 0;
      r.rows.forEach(function (row) {
        var yy = r.y + k * lineH;
        f.appendChild(s('circle', { cx: x0 + 14, cy: yy, r: 3, class: 'fig-star' }));
        lines(row).forEach(function (ln, q) { f.appendChild(txt(x0 + 24 + (q ? 12 : 0), yy + 5 + q * lineH, ln, 'fig-t fig-lit fig-small', 'start')); k++; });
      });
    });
    return f;
  }

  /* the map: four large overlapping circles + a small Music Medicine circle that overlaps only Music Therapy */
  var MAPG = {
    edu: { cx: 160, cy: 92, r: 64, lx: 160, ly: 70 },
    daily: { cx: 104, cy: 156, r: 64, lx: 6, ly: 150, anchor: 'start' },
    mt: { cx: 216, cy: 156, r: 64, lx: 246, ly: 150 },
    cm: { cx: 160, cy: 214, r: 64, lx: 160, ly: 256 },
    mm: { cx: 268, cy: 110, r: 28, lx: 334, ly: 44 }
  };
  var MARKP = { mt: [236, 190], cm: [206, 226], mm: [276, 118], daily: [80, 202] };
  function figMap(m, upto, guess, answer) {
    var f = svg(340, 300, 'fig-map', m.title);
    m.fields.forEach(function (fd) {
      var g = MAPG[fd.id];
      f.appendChild(s('circle', { cx: g.cx, cy: g.cy, r: g.r, class: 'map-ring' + (fd.small ? ' is-small' : '') + (guess === fd.id ? ' is-guess' : '') + (answer && answer.on === fd.id ? ' is-answer' : '') , 'data-field': fd.id }));
    });
    m.fields.forEach(function (fd) {
      var g = MAPG[fd.id];
      var an = g.anchor || (fd.small ? 'end' : 'middle');
      f.appendChild(txt(g.lx, g.ly, fd.ja, 'map-t', an));
      (fd.id === 'daily' ? ['Everyday', 'uses of music'] : [fd.en]).forEach(function (ln, k) { f.appendChild(txt(g.lx, g.ly + 17 * (k + 1), ln, 'map-en', an)); });   // the stage also sets this one in two lines
    });
    m.marks.forEach(function (mk) {
      if (idxOf(mk.at) > upto) return;
      var p = MARKP[mk.on];
      if (mk.strong) { f.appendChild(s('circle', { cx: MAPG.mm.cx, cy: MAPG.mm.cy, r: MAPG.mm.r + 5, class: 'map-strong' })); return; }
      f.appendChild(s('circle', { cx: p[0], cy: p[1], r: 3.6, class: 'fig-star' }));
    });
    if (answer) { var p = [118, 232]; f.appendChild(s('circle', { cx: p[0], cy: p[1], r: 9, class: 'fig-ring-lit' })); f.appendChild(s('circle', { cx: p[0], cy: p[1], r: 3.6, class: 'fig-star' })); }
    return f;
  }

  /* chord drawings: horizontal, player's view, headstock left, A string on the top line */
  function figChord(name, chart) {
    var W = 150, H = 108, x0 = 22, fw = 30, y0 = 22, sg = 14;
    var f = svg(W, H, 'fig-chord', name);
    var strings = ['A', 'E', 'C', 'G'];      // top → bottom
    strings.forEach(function (st, i) { f.appendChild(s('line', { x1: x0, x2: x0 + fw * 4, y1: y0 + i * sg, y2: y0 + i * sg, class: 'ch-string' })); f.appendChild(txt(x0 - 10, y0 + i * sg + 4, st, 'fig-num fig-quiet fig-small')); });
    for (var k = 0; k <= 4; k++) f.appendChild(s('line', { x1: x0 + k * fw, x2: x0 + k * fw, y1: y0, y2: y0 + sg * 3, class: k === 0 ? 'ch-nut' : 'ch-fret' }));
    // content.conductor.charts: string numbers left→right G C E A (1–4) in the vertical chart; here A is on top
    var row = { 4: 0, 3: 1, 2: 2, 1: 3 }[chart.string];
    var cx = x0 + (chart.fret - 0.5) * fw, cy = y0 + row * sg;
    f.appendChild(s('circle', { cx: cx, cy: cy, r: 8, class: 'ch-dot' }));
    f.appendChild(txt(cx, cy + 5, chart.finger, 'fig-num ch-finger'));
    f.appendChild(txt(x0 + fw * 2, y0 + sg * 3 + 26, name, 'fig-num fig-lit ch-name'));
    return f;
  }
  function figForm() {
    var c = C().conductor, W = 340, H = 106, L = 8, cw = (W - 16) / 16, y = 42;
    var f = svg(W, H, 'fig-form');
    for (var b = 0; b < 16; b++) {
      var z = b < 8 ? 0 : b < 12 ? 1 : 2;
      f.appendChild(s('circle', { cx: L + cw * (b + 0.5), cy: y, r: z === 1 ? 4 : 2.6, class: 'form-beat z' + z }));
    }
    f.appendChild(txt(L + cw * 4, y - 14, c.chordC, 'fig-num fig-lit'));
    f.appendChild(txt(L + cw * 12, y - 14, c.chordAm, 'fig-num fig-lit'));
    f.appendChild(s('line', { x1: L + cw * 8, x2: L + cw * 8, y1: y - 22, y2: y + 10, class: 'fig-tick' }));
    [[0, 8], [8, 12], [12, 16]].forEach(function (r, i) { f.appendChild(txt(L + cw * (r[0] + r[1]) / 2, y + 30, MT.plain(c.zones[i]), 'fig-t fig-small')); });
    f.appendChild(txt(L + cw * 0.5, y + 52, '1', 'fig-num fig-quiet fig-small')); f.appendChild(txt(L + cw * 15.5, y + 52, '16', 'fig-num fig-quiet fig-small'));
    return f;
  }
  /* three-point lines: the class faint, the class mean teal, mine amber */
  function figLines(rows, mine, levels, mood) {
    var W = 340, H = 180, L = 30, Rr = 318, T = 16, B = 40;
    var f = svg(W, H, 'fig-lines');
    var xs = [L, (L + Rr) / 2, Rr], Y = function (v) { return T + (levels - v) * (H - T - B) / (levels - 1); };
    for (var lv = 1; lv <= levels; lv++) f.appendChild(s('line', { x1: L - 8, x2: Rr + 8, y1: Y(lv), y2: Y(lv), class: 'fig-rung fig-faint' }));
    if (mood) for (var ml = 1; ml <= levels; ml++) { var md = s('circle', { cx: L - 8, cy: Y(ml), r: 2.6, class: 'mood-tick' }); md.setAttribute('style', 'fill:' + MT.moodVar(ml) + ';filter:var(--mt-mood-glow-' + ml + ')'); f.appendChild(md); }   // each level's mark is its light
    f.appendChild(txt(L - (mood ? 16 : 14), Y(levels) + 4, String(levels), 'fig-num fig-quiet fig-small', 'end'));
    f.appendChild(txt(L - (mood ? 16 : 14), Y(1) + 4, '1', 'fig-num fig-quiet fig-small', 'end'));
    xs.forEach(function (x, i) { f.appendChild(txt(i === 0 ? x - 8 : i === 2 ? x + 8 : x, H - 12, K().ui.t[i], 'fig-t fig-small', ['start', 'middle', 'end'][i])); });
    function path(v) { var d = ''; v.forEach(function (q, i) { if (q == null) return; d += (d ? ' L' : 'M') + xs[i] + ' ' + Y(q); }); return d; }
    (rows || []).forEach(function (r) { var d = path(r); if (d && d.indexOf('L') > 0) f.appendChild(s('path', { d: d, class: 'ln-class' })); });
    var means = [0, 1, 2].map(function (i) { var vs = (rows || []).map(function (r) { return r[i]; }).filter(function (v) { return typeof v === 'number'; }); return vs.length ? vs.reduce(function (a, b) { return a + b; }, 0) / vs.length : null; });
    var md = path(means); if (md) f.appendChild(s('path', { d: md, class: 'ln-mean' }));
    if (mine) { var d2 = path(mine); if (d2) f.appendChild(s('path', { d: d2, class: 'ln-mine' })); mine.forEach(function (q, i) { if (q != null) f.appendChild(s('circle', { cx: xs[i], cy: Y(q), r: 3.4, class: 'fig-star mine-land' })); }); }
    return f;
  }
  MT.companionFigs = { es: figES, ci: figCI, sign: figSign, grade: figGrade, map: figMap, chord: figChord, form: figForm, lines: figLines };

  /* ================= the companion ================= */
  MT.Companion = function (api) {
    var KK = K(), UI = KK.ui, store = api.store || MT.store, room = api.room || 'archive';
    var ARCH = !!api.archive, WATCH = !!api.watch;
    var keyMax = 'mt.comp.max.' + room, keySeen = 'mt.comp.seenpos.' + room, keyAgg = 'mt.comp.agg.' + room, keyMemo = 'mt.comp.memo.' + room, keyGuess = 'mt.comp.guess.' + room, keyStar = 'mt.comp.star.' + room;
    var maxI = ARCH ? KK.BEATS.length - 1 : Math.max(-1, Number(store.get(keyMax, -1)) || -1);
    var seenPos = !!store.get(keySeen, false);
    var agg = ARCH ? {} : (store.get(keyAgg, {}) || {});
    var memos = store.get(keyMemo, {}) || {}, stars = store.get(keyStar, {}) || {};
    var guess = store.get(keyGuess, null);
    var st = {}, step = 'idle', aggRecv = 0;
    var app = api.app;
    var self = this;

    document.body.classList.add('companion');
    if (ARCH) document.body.classList.add('cp-archive');

    /* sky */
    var cv = h('canvas', { class: 'cp-sky', 'aria-hidden': 'true' });
    app.appendChild(cv);
    var sky = safe(function () { return new Sky(cv); }, null);

    /* header: course + date until the title lands; the five lights */
    var hdr = h('header', { class: 'cp-header', 'data-layer': 'fixed' });   /* fixed and veiled: content passes under it */
    var lights = h('div', { class: 'cp-lights', 'aria-hidden': 'true' });
    var lightEls = [0, 1, 2, 3, 4].map(function (i) {
      var l = h('span', { class: 'cp-light', 'data-i': i }, [h('span', { class: 'cp-light-dot' }), h('span', { class: 'cp-light-word', lang: 'ja' })]);
      lights.appendChild(l); return l;
    });
    var titleBox = h('div', { class: 'cp-title' });
    var watchMark = WATCH ? h('span', { class: 'cp-watch', text: UI.watch }) : null;
    hdr.appendChild(lights); hdr.appendChild(titleBox); if (watchMark) hdr.appendChild(watchMark);
    var ringLayer = h('div', { class: 'cp-rings', 'aria-hidden': 'true' });
    app.appendChild(hdr); app.appendChild(ringLayer);

    var flow = h('main', { class: 'cp-flow' });
    var scroller = h('div', { class: 'cp-scroll' }, [flow]);     /* the page scrolls here; it fades out before the header */
    function headH() { safe(function () { document.documentElement.style.setProperty('--cp-head-h', Math.ceil(hdr.getBoundingClientRect().height) + 'px'); }); }
    if (root.ResizeObserver) safe(function () { new root.ResizeObserver(headH).observe(hdr); });
    root.addEventListener('resize', headH);
    app.appendChild(scroller);
    var nowBar = h('button', { type: 'button', class: 'cp-now', hidden: true, 'data-layer': 'fixed' });
    app.appendChild(nowBar);
    var mapBtn = h('button', { type: 'button', class: 'cp-mapbtn', hidden: true, 'data-layer': 'fixed', 'aria-label': KK.ui.kinds.map.ja }, [h('span', { lang: 'ja', text: KK.ui.kinds.map.ja })]);
    hdr.appendChild(mapBtn);   /* in the header: it never covers a control in the page */
    mapBtn.addEventListener('click', function () { var t = document.getElementById('cp-map'); if (t) t.scrollIntoView({ behavior: MT.reducedMotion() ? 'auto' : 'smooth', block: 'center' }); });

    var parts = {}, mEls = {}, mRefresh = {};
    var lastTouch = 0;
    ['touchstart', 'wheel', 'keydown', 'pointerdown', 'touchmove'].forEach(function (ev) { root.addEventListener(ev, function () { lastTouch = Date.now(); }, { passive: true }); });
    function typing() { var a = document.activeElement; return MT.anyComposing() || !!(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') && app.contains(a)); }
    function atNow() { return (scroller.clientHeight + scroller.scrollTop) >= scroller.scrollHeight - Math.max(160, scroller.clientHeight * 0.35); }
    /* follow mode: on at the start and whenever the reader reaches the newest part; off when the reader scrolls back */
    var follow = true, autoScrolling = 0;
    scroller.addEventListener('scroll', function () {
      if (Date.now() - autoScrolling < 1200) return;
      if (atNow()) { follow = true; nowBar.hidden = true; document.body.classList.remove('cp-now-on'); }
      else if (Date.now() - lastTouch < 1500) follow = false;
    }, { passive: true });
    function quiet() { return !typing() && Date.now() - lastTouch > 3000; }
    function scrollToEl(el) { autoScrolling = Date.now(); el.scrollIntoView({ behavior: MT.reducedMotion() ? 'auto' : 'smooth', block: 'start' }); }

    function partEl(pid) {
      if (parts[pid]) return parts[pid];
      var pd = KK.parts.filter(function (p) { return p.id === pid; })[0];
      var el = h('section', { class: 'cp-part', 'data-part': pid, id: 'cp-part-' + pid });
      var phase = h('span', { class: 'cp-phase', lang: 'ja' });
      el.appendChild(h('div', { class: 'cp-stave', 'aria-hidden': 'true' }, [h('i'), h('i'), h('i'), h('i'), h('i')]));
      el.appendChild(h('h2', { class: 'cp-part-h' }, [h('span', { class: 'cp-part-ja', lang: 'ja', text: pd.ja }), zh(pd.zh, 'cp-part-zh'), phase]));
      var list = h('div', { class: 'cp-list' });
      el.appendChild(list);
      if (!ARCH) el.appendChild(memoBox(pid));
      // insert in part order
      var order = KK.parts.map(function (p) { return p.id; }), my = order.indexOf(pid), before = null;
      for (var i = my + 1; i < order.length; i++) if (parts[order[i]]) { before = parts[order[i]].el; break; }
      flow.insertBefore(el, before);
      parts[pid] = { el: el, list: list, phase: phase };
      return parts[pid];
    }
    function memoBox(pid) {
      var ta = h('textarea', { class: 'cp-memo-in', rows: '1', placeholder: UI.memoPh, 'aria-label': UI.memo, maxlength: '400', spellcheck: 'false' });
      ta.value = memos[pid] || '';
      function grow() { ta.style.height = 'auto'; ta.style.height = Math.min(240, ta.scrollHeight + 2) + 'px'; }
      ta.addEventListener('input', function () { memos[pid] = ta.value; store.set(keyMemo, memos); grow(); refreshMemos(); });
      setTimeout(grow, 0);
      var star = h('button', { type: 'button', class: 'cp-star', 'aria-pressed': stars[pid] ? 'true' : 'false', 'aria-label': UI.star });
      star.appendChild(starSvg());
      star.addEventListener('click', function () { stars[pid] = !stars[pid]; star.setAttribute('aria-pressed', stars[pid] ? 'true' : 'false'); store.set(keyStar, stars); refreshMemos(); });
      return h('div', { class: 'cp-memo' }, [h('span', { class: 'cp-memo-l', lang: 'ja', text: UI.memo }), ta, star]);
    }
    function starSvg() { var v = s('svg', { viewBox: '0 0 24 24', class: 'cp-star-svg', 'aria-hidden': 'true' }); v.appendChild(s('path', { d: 'M12 3.2l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6-4.5-4.2 6.1-.7z' })); return v; }

    /* ---------- moment builders: each returns {el, refresh?} ---------- */
    var B = {};
    function doc() { return api.getDoc ? api.getDoc() || {} : {}; }
    function subm() { return api.getSubm ? api.getSubm() || {} : {}; }
    function answered(sec) { var x = subm()[sec]; return x === 'sent' || x === 'skipped'; }
    function reached(beat) { return idxOf(beat) <= maxI; }

    B.orient = function (m) {
      var cnt = h('p', { class: 'cp-count fig-num' });
      var el = h('div', { class: 'cp-m cp-orient' }, [pair(m, 'cp-run'), MT.bi(C().privacy, 'cp-privacy'), ARCH ? null : cnt]);
      return { el: el, refresh: function () { if (typeof agg.j === 'number') MT.fmtEl(cnt, UI.joined, { n: agg.j }); } };
    };
    B.form = function (m) {
      var sec = api.forms && api.forms[m.form];
      if (ARCH || !sec) return { el: h('div', { class: 'cp-m cp-form-empty', 'data-form': m.form }) };
      sec.hidden = false;
      safe(function () {   /* the circle pairs: one legend above the grid, tiles without labels */
        Array.prototype.forEach.call(sec.querySelectorAll('.choices.ios'), function (g) {
          if (g.previousSibling && g.previousSibling.className === 'cp-ios-legend') return;
          g.parentNode.insertBefore(h('p', { class: 'cp-ios-legend', 'aria-hidden': 'true' }, [h('span', { lang: 'ja', text: C().ios.self }), (function () { var v = s('svg', { viewBox: '0 0 44 20', class: 'cp-ios-key' }); v.appendChild(s('circle', { cx: 14, cy: 10, r: 8 })); v.appendChild(s('circle', { cx: 30, cy: 10, r: 8 })); return v; })(), h('span', { lang: 'ja', text: C().ios.group })]), g);
        });
      });
      var phaseI = KK.lights.momentPhase[m.form];
      return { el: h('div', { class: 'cp-m cp-form', 'data-form': m.form, 'data-phase': phaseI === undefined ? '' : String(phaseI) }, [sec]), form: true };
    };
    B.songs = function () {
      var list = h('div', { class: 'cp-songs' });
      var note = h('p', { class: 'cp-note' }, [ja(UI.afterMine.ja), zh(UI.afterMine.zh)]);
      var el = h('div', { class: 'cp-m cp-songs-m' }, [kindLabel('class'), pair(UI.songsHead, 'cp-label'), note, list]);
      if (ARCH) return { el: h('div', { hidden: true }) };
      return { el: el, refresh: function () {
        var ok = answered('checkin'); note.hidden = ok; list.hidden = !ok;
        var mine = doc().checkin && doc().checkin.song;
        var songs = ok && Array.isArray(agg.songs) ? agg.songs : [];
        var key = JSON.stringify([songs, mine]); if (list.__k === key) return; list.__k = key;
        list.textContent = '';
        songs.forEach(function (t) { list.appendChild(h('span', { class: 'cp-song' + (t === mine ? ' is-mine' : ''), text: t })); });
      } };
    };
    B.title = function (m) {
      return { el: h('div', { class: 'cp-m cp-title-m' }, [h('p', { class: 'cp-hero', lang: 'ja', text: m.ja }), en(m.en, 'cp-tag'), pair(m.source, 'cp-src')]) };
    };
    B.q = function (m) {
      var kids = [kindLabel('q')];
      if (m.sides) kids.push(h('div', { class: 'cp-sides' }, m.sides.map(function (t, i) { return h('p', { class: 'cp-side' }, [ja(t), zh(m.sidesZh && m.sidesZh[i])]); })));
      kids.push(h('p', { class: 'cp-q' }, [ja(m.ja), zh(m.zh)]));
      if (m.survey) kids.push(tools(function () {
        var sv = m.survey, ol = h('ol', { class: 'cp-survey' });
        sv.items.forEach(function (t, i) { ol.appendChild(h('li', null, [h('span', { lang: 'ja', text: t }), zh(sv.itemsZh && sv.itemsZh[i])])); });
        return [h('p', { class: 'cp-label', lang: 'ja', text: sv.head }), ol, h('p', { class: 'cp-src-small', lang: 'ja', text: sv.source + UI.P.sp + sv.who })];
      }, refsOf([m.survey.ref])));
      var state = h('span', { class: 'cp-qstate', 'aria-hidden': 'true' });
      kids.push(state);
      var el = h('div', { class: 'cp-m cp-q-m' }, kids);
      var ans = KK.moments.filter(function (x) { return x.kind === 'answer' && x.link === m.id; })[0];
      return { el: el, refresh: function () { if (ans) el.classList.toggle('is-answered', reached(ans.at)); el.classList.toggle('is-open', !!ans && !reached(ans.at)); } };
    };
    B.answer = function (m) {
      return { el: h('div', { class: 'cp-m cp-answer-m' }, [kindLabel('q'), h('p', { class: 'cp-q-echo', lang: 'ja', text: m.q }), h('p', { class: 'cp-say cp-answer-t' }, [ja(m.ja), zh(m.zh)]), linkTo(m.link, KK.ui.kinds.q.ja)]) };
    };
    B.people = function (m) {
      var ul = h('ul', { class: 'cp-people' });
      m.people.forEach(function (p) {
        ul.appendChild(h('li', { class: 'cp-person' }, [en(p.name, 'cp-name'), p.kana ? h('span', { class: 'cp-kana', lang: 'ja', text: p.kana }) : null, p.ja ? h('span', { class: 'cp-role', lang: 'ja', text: p.ja }) : null, zh(p.zh, 'cp-role-zh')]));
      });
      return { el: h('div', { class: 'cp-m' }, [kindLabel('people'), ul, m.note ? h('p', { class: 'cp-note' }, [ja(m.note.ja), zh(m.note.zh)]) : null]) };
    };
    B.source = function (m) {
      return { el: h('div', { class: 'cp-m cp-source' }, [kindLabel('src'), pair(m, 'cp-run'), m.cite ? cite(m.cite) : null, tools(m.more, refsOf([m.ref]))]) };
    };
    B.word = function (m) {
      var head = h('p', { class: 'cp-term' }, [h('span', { class: 'cp-term-ja', lang: /[\u3040-\u9fff]/.test(m.term) ? 'ja' : 'en', text: m.term }), m.reading ? h('span', { class: 'cp-reading', lang: 'ja', text: m.reading }) : null, m.en ? en(m.en, 'cp-term-en') : null]);
      return { el: h('div', { class: 'cp-m cp-word' }, [kindLabel('word'), head, pair(m, 'cp-run'), tools(m.more, refsOf([m.ref]))]) };
    };
    B.defs = function (m) {
      var list = h('div', { class: 'cp-defs' });
      m.defs.forEach(function (d) { list.appendChild(h('div', { class: 'cp-def' }, [h('p', { class: 'cp-def-src', lang: 'ja', text: d.src }), h('p', { class: 'cp-def-t', lang: d.lang, text: d.text })])); });
      return { el: h('div', { class: 'cp-m cp-defs-m' }, [kindLabel('word'), pair(m, 'cp-label'), list, tools(null, refsOf(m.defs.map(function (d) { return d.ref; })))]) };
    };
    B.map = function (m) {
      var figBox = h('div', { class: 'cp-figbox' });
      function fieldLines() { var lines = h('ul', { class: 'cp-fields' });
      m.fields.forEach(function (fd) { if (!fd.lineAt || reached(fd.lineAt)) lines.appendChild(h('li', null, [h('span', { class: 'cp-field-n', lang: 'ja', text: fd.ja }), h('span', { class: 'cp-field-l', lang: 'ja', text: fd.line }), zh(fd.lineZh)])); }); return lines; }
      var marks = h('ul', { class: 'cp-marks' });
      var guessBox = h('div', { class: 'cp-guess', hidden: true });
      var g = h('div', { class: 'choices cp-guess-choices', role: 'radiogroup', 'aria-label': UI.guessHead.ja });
      var gbtn = {};
      m.fields.forEach(function (fd) {
        var b = h('button', { type: 'button', role: 'radio', class: 'choice cp-chip', 'aria-checked': guess === fd.id ? 'true' : 'false', 'data-field': fd.id, text: fd.ja });
        b.addEventListener('click', function () { if (reached(m.answerAt)) return; guess = guess === fd.id ? null : fd.id; store.set(keyGuess, guess); self.refreshOne('map'); });
        gbtn[fd.id] = b; g.appendChild(b);
      });
      var answerLine = h('div', { class: 'cp-answer', hidden: true });
      guessBox.appendChild(pair(UI.guessHead, 'cp-label')); guessBox.appendChild(g); guessBox.appendChild(answerLine);
      var el = h('div', { class: 'cp-m cp-map', id: 'cp-map' }, [kindLabel('map'), pair({ ja: m.title, zh: m.titleZh }, 'cp-label'), figBox, h('p', { class: 'cp-src-small', lang: 'ja', text: m.source }), marks, guessBox, tools(function () { return [fieldLines()]; }, refsOf([m.ref]))]);
      return { el: el, refresh: function () {
        var ans = reached(m.answerAt) ? m.answer : null;
        var key = JSON.stringify([maxI >= idxOf('F2.4') ? 1 : 0, m.marks.filter(function (k) { return reached(k.at); }).length, guess, !!ans]);
        if (figBox.__k !== key) { figBox.__k = key; figBox.textContent = ''; figBox.appendChild(figMap(m, maxI, ARCH ? null : guess, ans)); }
        marks.textContent = '';
        m.marks.forEach(function (k) { if (k.t && reached(k.at)) marks.appendChild(h('li', null, [h('span', { class: 'cp-mk-dot' }), h('span', { lang: 'ja', text: k.t }), zh(k.zh), h('span', { class: 'cp-mk-on', lang: 'ja', text: UI.P.open + m.fields.filter(function (f) { return f.id === k.on; })[0].ja + UI.P.close })])); });
        if (ans) marks.appendChild(h('li', { class: 'is-answer' }, [h('span', { class: 'cp-mk-dot' }), h('span', { lang: 'ja', text: ans.tag }), h('span', { class: 'cp-mk-on', lang: 'ja', text: UI.P.open + m.fields.filter(function (f) { return f.id === ans.on; })[0].ja + UI.P.close })]));
        guessBox.hidden = ARCH || !reached(m.guessAt);
        Object.keys(gbtn).forEach(function (id) { gbtn[id].setAttribute('aria-checked', guess === id ? 'true' : 'false'); gbtn[id].classList.toggle('is-selected', guess === id); gbtn[id].disabled = !!ans; });
        answerLine.hidden = !ans;
        if (ans) {
          answerLine.textContent = '';
          var gname = guess ? m.fields.filter(function (f) { return f.id === guess; })[0].ja : UI.guessNone.ja;
          answerLine.appendChild(h('p', null, [h('span', { class: 'cp-a-l', lang: 'ja', text: UI.guessMine.ja }), h('span', { class: 'cp-a-v is-mine', lang: 'ja', text: gname })]));
          answerLine.appendChild(h('p', null, [h('span', { class: 'cp-a-l', lang: 'ja', text: UI.guessAnswer.ja }), h('span', { class: 'cp-a-v is-class', lang: 'ja', text: m.fields.filter(function (f) { return f.id === ans.on; })[0].ja })]));
        }
        mapBtn.hidden = false;
      } };
    };
    B.mapAnswer = function (m) {
      var mm = KK.moments.filter(function (x) { return x.kind === 'map'; })[0];
      var box = h('div', { class: 'cp-figbox' }), line = h('div', { class: 'cp-answer' });
      var el = h('div', { class: 'cp-m cp-map-answer' }, [kindLabel('map'), box, line, linkTo(m.link, KK.ui.kinds.map.ja)]);
      return { el: el, refresh: function () {
        var key = String(guess); if (box.__k === key) return; box.__k = key;
        box.textContent = ''; box.appendChild(figMap(mm, maxI, ARCH ? null : guess, mm.answer));
        line.textContent = '';
        var fname = function (id) { return mm.fields.filter(function (f) { return f.id === id; })[0].ja; };
        if (!ARCH) line.appendChild(h('p', null, [h('span', { class: 'cp-a-l', lang: 'ja', text: UI.guessMine.ja }), h('span', { class: 'cp-a-v is-mine', lang: 'ja', text: guess ? fname(guess) : UI.guessNone.ja })]));
        line.appendChild(h('p', null, [h('span', { class: 'cp-a-l', lang: 'ja', text: UI.guessAnswer.ja }), h('span', { class: 'cp-a-v is-class', lang: 'ja', text: mm.answer.tag + ' → ' + fname(mm.answer.on) })]));
      } };
    };
    B.methods = function (m) {
      var ul = h('ol', { class: 'cp-methods' });
      var exEls = [];
      m.four.forEach(function (f, i) {
        var ex = h('span', { class: 'cp-ex', lang: f.ex === 'Donal' ? 'en' : 'ja' });
        exEls.push({ el: ex, f: f });
        ul.appendChild(h('li', { class: 'cp-method' + (i > 0 ? ' is-active' : '') }, [h('span', { class: 'cp-method-n', lang: 'ja', text: f.ja }), en(f.en, 'cp-method-en'), h('span', { class: 'cp-method-l', lang: 'ja', text: f.line }), zh(f.lineZh), ex]));
      });
      var el = h('div', { class: 'cp-m cp-methods-m' }, [kindLabel('word'), ul, h('p', { class: 'cp-src-small', lang: 'ja', text: MT.fmt(UI.methodsNote, { src: m.source, b: m.bracket, note: m.bracketNote }) }), tools(null, refsOf([m.ref]))]);
      return { el: el, refresh: function () { exEls.forEach(function (x) { x.el.textContent = reached(x.f.exAt) ? x.f.ex : ''; }); } };
    };
    B.num = function (m) {
      var fig = h('div', { class: 'cp-figbox' });
      var extra = h('div', { class: 'cp-num-extra' });
      var el = h('div', { class: 'cp-m cp-num', 'data-fig': m.fig, id: 'cp-' + m.id }, [kindLabel('num'), h('p', { class: 'cp-num-h' }, [h('span', { class: 'cp-no', text: m.no }), h('span', { lang: 'ja', text: m.head.ja }), zh(m.head.zh)]), pair(m, 'cp-run'), fig, extra,
        tools(m.more, refsOf([m.ref, m.citeRef])),
        m.link ? linkTo(m.link, '①') : null]);
      return { el: el, refresh: function () {
        var key = String(maxI); if (fig.__k === key) return; fig.__k = key;
        fig.textContent = ''; extra.textContent = '';
        if (m.fig === 'es') { fig.appendChild(figES(m)); m.values.forEach(function (v) { extra.appendChild(h('p', { class: 'cp-val' }, [h('span', { class: 'fig-num cp-v', text: v.label }), h('span', { lang: 'ja', text: v.ja + UI.P.open + v.when + UI.P.close }), zh(v.zh)])); }); extra.appendChild(h('p', { class: 'cp-src-small', text: m.cite })); }
        else if (m.fig === 'ci') fig.appendChild(figCI(m.rows.filter(function (r) { return !r.at || reached(r.at); })));
        else if (m.fig === 'sign') { fig.appendChild(figSign(m)); extra.appendChild(h('p', { class: 'cp-src-small', text: m.cite })); }
        else if (m.fig === 'grade') { fig.appendChild(figGrade(m)); m.rows.forEach(function (r) { if (r.quote) extra.appendChild(h('p', { class: 'cp-val' }, [h('span', { lang: 'ja', text: r.t }), en(r.quote, 'cp-quote-en')])); }); extra.appendChild(h('p', { class: 'cp-src-small', text: m.cite })); }
        else if (m.fig === 'family') m.examples.forEach(function (x) { if (!x.at || reached(x.at)) extra.appendChild(h('p', { class: 'cp-val' }, [h('span', { class: 'fig-num cp-v', text: x.t }), h('span', { class: 'cp-src-small', text: x.c })])); });
      } };
    };
    function claimById(id) { return C().claims.filter(function (c) { return c.id === id; })[0]; }
    function verdictMark(level) {
      var v = s('svg', { viewBox: '0 0 24 24', class: 'cp-vmark', 'data-level': String(level), 'aria-hidden': 'true' });
      v.appendChild(s('circle', { cx: 12, cy: 12, r: 8, class: 'vm-ring' }));
      if (level === 0) v.appendChild(s('circle', { cx: 12, cy: 12, r: 8, class: 'vm-full' }));
      if (level === 1) v.appendChild(s('path', { d: 'M12 4 A8 8 0 0 1 12 20 A4 8 0 0 0 12 4 Z', class: 'vm-half' }));
      return v;
    }
    function myPick(id) { var v = doc().vote || {}; return v.strong === id ? 'a' : v.weak === id ? 'b' : null; }
    function classCounts(id) { if (!agg.v || !answered('vote')) return null; return { a: (agg.v.a || [])[id - 1] || 0, b: (agg.v.b || [])[id - 1] || 0 }; }
    B.claim = function (m) {
      var box = h('div', { class: 'cp-claims' });
      var el = h('div', { class: 'cp-m cp-claim-m' }, [kindLabel('mine'), box]);
      return { el: el, refresh: function () {
        var key = JSON.stringify([maxI, doc().vote, agg.v, answered('vote')]); if (box.__k === key) return; box.__k = key;
        box.textContent = '';
        m.claims.forEach(function (id) {
          var cl = claimById(id), vAt = m.verdictAt[id], lv = KK.claims.verdict[id], det = KK.claims.detail[id];
          var pick = ARCH ? null : myPick(id), cc = ARCH ? null : classCounts(id);
          var row = h('div', { class: 'cp-claim', 'data-claim': id, id: 'cp-claim-' + id });
          row.appendChild(h('p', { class: 'cp-claim-t' }, [h('span', { class: 'cp-claim-no fig-num', text: String(id) }), ja(cl.ja), zh(cl.zh)]));
          var meta = h('div', { class: 'cp-claim-meta' });
          if (!ARCH) meta.appendChild(h('span', { class: 'cp-mypick' + (pick ? ' is-' + pick : ''), lang: 'ja' }, [h('span', { class: 'cp-pick-dot' }), h('span', { text: UI.mine.ja + UI.P.colon + (pick === 'a' ? UI.a.ja : pick === 'b' ? UI.b.ja : UI.noGuess.ja) })]));
          if (cc) meta.appendChild(h('span', { class: 'cp-class-c fig-num', lang: 'ja', text: UI.cls.ja + UI.P.colon + MT.fmt(UI.votedA, { n: cc.a }) + UI.P.sp + MT.fmt(UI.votedB, { n: cc.b }) }));
          row.appendChild(meta);
          if (reached(vAt)) {
            row.appendChild(h('p', { class: 'cp-verdict', 'data-level': String(lv) }, [verdictMark(lv), h('span', { class: 'cp-verdict-t' }, [ja(KK.claims.verdictLevels[lv]), zh(KK.claims.verdictLevelsZh[lv])])]));
            row.appendChild(tools(det.ja && (!det.at || reached(det.at)) ? det : null, refsOf(det.refs)));
            if (det.link) row.appendChild(linkTo(det.link, KK.ui.kinds[det.link.charAt(0) === 'n' ? 'num' : 'word'].ja));
          }
          box.appendChild(row);
        });
      } };
    };
    B.votes = function () {
      var box = h('div', { class: 'cp-votes' });
      var note = h('p', { class: 'cp-note' }, [ja(UI.afterMine.ja), zh(UI.afterMine.zh)]);
      var el = h('div', { class: 'cp-m cp-votes-m' }, [kindLabel('class'), note, box]);
      if (ARCH) return { el: h('div', { hidden: true }) };
      return { el: el, refresh: function () {
        var ok = answered('vote') && !!agg.v; note.hidden = answered('vote');
        var key = JSON.stringify([ok, agg.v]); if (box.__k === key) return; box.__k = key; box.textContent = '';
        if (!ok) return;
        var W = 340, rowH = 30, H = 7 * rowH + 6, f = svg(W, H, 'fig-votes');
        var max = 1; for (var i = 0; i < 7; i++) max = Math.max(max, agg.v.a[i] || 0, agg.v.b[i] || 0);
        for (var j = 0; j < 7; j++) {
          var y = j * rowH + 18;
          f.appendChild(txt(4, y + 5, String(j + 1) + '  ' + KK.claims.short[j], 'fig-t fig-small', 'start'));
          for (var a = 0; a < (agg.v.a[j] || 0); a++) f.appendChild(s('circle', { cx: 196 + a * 9, cy: y - 4, r: 3, class: 'vt-a' }));
          for (var b = 0; b < (agg.v.b[j] || 0); b++) f.appendChild(s('circle', { cx: 196 + b * 9, cy: y + 6, r: 3, class: 'vt-b' }));
        }
        box.appendChild(f);
        box.appendChild(h('p', { class: 'cp-legend' }, [h('span', { class: 'lg-item' }, [h('span', { class: 'lg-a' }), h('span', { lang: 'ja', text: UI.a.ja })]), h('span', { class: 'lg-item' }, [h('span', { class: 'lg-b' }), h('span', { lang: 'ja', text: UI.b.ja })])]));
      } };
    };
    B.seven = function () {
      var box = h('div', { class: 'cp-seven' });
      var el = h('div', { class: 'cp-m cp-seven-m' }, [kindLabel('mine'), pair(UI.seven, 'cp-label'), box]);
      return { el: el, refresh: function () {
        var key = JSON.stringify([doc().vote]); if (box.__k === key) return; box.__k = key; box.textContent = '';
        var ul = h('ol', { class: 'cp-seven-l' });
        ul.appendChild(h('li', { class: 'cp-seven-r cp-seven-h', 'aria-hidden': 'true' }, [h('span'), h('span'), ARCH ? null : h('span', { class: 'cp-seven-col', lang: 'ja', text: UI.mine.ja }), h('span', { class: 'cp-seven-col', lang: 'ja', text: UI.research.ja })]));
        [1, 2, 3, 4, 5, 6, 7].forEach(function (id) {
          var p = ARCH ? null : myPick(id), lv = KK.claims.verdict[id];
          var li = h('li', { class: 'cp-seven-r' }, [h('span', { class: 'fig-num cp-claim-no', text: String(id) }), h('span', { class: 'cp-seven-n', lang: 'ja', text: KK.claims.short[id - 1] }), ARCH ? null : h('span', { class: 'cp-mypick' + (p ? ' is-' + p : '') }, [h('span', { class: 'cp-pick-dot' })]), verdictMark(lv)]);
          li.addEventListener('click', function () { var t = document.getElementById('cp-claim-' + id); if (t) t.scrollIntoView({ behavior: MT.reducedMotion() ? 'auto' : 'smooth', block: 'center' }); });
          ul.appendChild(li);
        });
        box.appendChild(ul);
        var lg = h('p', { class: 'cp-legend' });
        [0, 1, 2].forEach(function (lv) { lg.appendChild(h('span', { class: 'lg-item' }, [verdictMark(lv), h('span', { lang: 'ja', text: KK.claims.verdictLevels[lv] })])); });
        box.appendChild(lg);
        if (!ARCH) box.appendChild(h('p', { class: 'cp-legend' }, [h('span', { class: 'cp-legend-h', lang: 'ja', text: UI.mineKey.ja + UI.P.colon }), h('span', { class: 'lg-item' }, [h('span', { class: 'cp-mypick is-a' }, [h('span', { class: 'cp-pick-dot' })]), h('span', { lang: 'ja', text: UI.a.ja })]), h('span', { class: 'lg-item' }, [h('span', { class: 'cp-mypick is-b' }, [h('span', { class: 'cp-pick-dot' })]), h('span', { lang: 'ja', text: UI.b.ja })])]));
      } };
    };
    B.live = function (m) {
      var big = h('p', { class: 'cp-live-line', lang: 'ja' }), who = h('p', { class: 'cp-live-who', lang: 'ja' }), aru = h('p', { class: 'cp-aru', lang: 'ja', text: UI.aru, hidden: true });
      var el = h('div', { class: 'cp-m cp-live' }, [h('p', { class: 'cp-q' }, [ja(m.ja), zh(m.zh)]), big, who, aru]);
      var timer = null;
      return { el: el, refresh: function () {
        var p = agg.play, playing = p && st.song && (st.song.status === 'started' || st.song.status === 'armed' || st.song.status === 'practice');
        el.classList.toggle('is-playing', !!playing);
        if (!p || !playing) { big.textContent = st.song && st.song.status === 'ended' ? UI.songEnded.ja : ''; who.textContent = ''; aru.hidden = true; return; }
        if (p.t === 'line') { MT.renderLine(big, { blank: p.b, verb: p.v }); who.textContent = p.s ? MT.fmt(UI.seatTurn, { n: p.s }) : UI.presenterTurn; }
        else { big.textContent = p.t === 'refrain' ? C().conductor.refrain : ''; who.textContent = p.t === 'refrain' ? UI.refrain : ''; }
        clearTimeout(timer);
        var beat = 60000 / (p.bpm || 72), since = Date.now() - aggRecv;
        function tick() {
          var b = Math.floor((Date.now() - aggRecv) / beat);
          aru.hidden = !(p.t === 'line' && b >= 8 && b < 12);
          if (b < 16) timer = setTimeout(tick, Math.max(60, beat - ((Date.now() - aggRecv) % beat)));
        }
        if (since < beat * 16) tick();
      } };
    };
    B.keepsake = function (m) {
      var ch = C().conductor.charts;
      var row = h('div', { class: 'cp-chords' }, [figChord(C().conductor.chordC, ch.C), figChord(C().conductor.chordAm, ch.Am)]);
      return { el: h('div', { class: 'cp-m cp-keep' }, [pair(m, 'cp-label'), row, figForm()]) };
    };
    B.class = function (m) {
      var box = h('div', { class: 'cp-figbox' });
      var note = h('p', { class: 'cp-note' }, [ja(UI.afterMine.ja), zh(UI.afterMine.zh)]);
      var lab = m.field === 'face' ? UI.mood : UI.ios;
      var el = h('div', { class: 'cp-m cp-class-m' }, [kindLabel('class'), pair(lab, 'cp-label'), note, box, h('p', { class: 'cp-legend' }, [h('span', { class: 'lg-item' }, [h('span', { class: 'lg-mine' }), h('span', { lang: 'ja', text: UI.myLine.ja })]), h('span', { class: 'lg-item' }, [h('span', { class: 'lg-mean' }), h('span', { lang: 'ja', text: UI.classMean.ja })])])]);
      if (ARCH) return { el: h('div', { hidden: true }) };
      return { el: el, refresh: function () {
        var rows = m.field === 'face' ? agg.mood : agg.ios, ok = answered('after');
        note.hidden = ok;
        var d = doc(), mine = [d.checkin && d.checkin[m.field], d.t2 && d.t2[m.field], d.t3 && d.t3[m.field]].map(function (v) { return typeof v === 'number' ? v : null; });
        var key = JSON.stringify([ok, rows, mine]); if (box.__k === key) return; box.__k = key; box.textContent = '';
        box.appendChild(figLines(ok ? rows || [] : [], mine, m.field === 'face' ? (C().MOOD_LEVELS || 6) : 7, m.field === 'face'));
      } };
    };
    B.moments = function () {
      var box = h('div', { class: 'cp-moments' });
      var note = h('p', { class: 'cp-note' }, [ja(UI.afterMine.ja), zh(UI.afterMine.zh)]);
      var el = h('div', { class: 'cp-m' }, [kindLabel('class'), pair(UI.moments, 'cp-label'), note, box]);
      if (ARCH) return { el: h('div', { hidden: true }) };
      return { el: el, refresh: function () {
        var ok = answered('after') && agg.mom; note.hidden = answered('after');
        var key = JSON.stringify([ok, agg.mom, doc().moment]); if (box.__k === key) return; box.__k = key; box.textContent = '';
        if (!ok) return;
        var ul = h('ul', { class: 'cp-mom-l' });
        C().moment.options.forEach(function (o) {
          var n = agg.mom[o.id] || 0, dots = h('span', { class: 'cp-mom-dots' });
          for (var i = 0; i < n; i++) dots.appendChild(h('span', { class: 'cp-mom-dot' }));
          ul.appendChild(h('li', { class: 'cp-mom-r' + (doc().moment === o.id ? ' is-mine' : '') }, [h('span', { class: 'fig-num cp-mom-n', text: String(n) }), MT.phr(h('span', { class: 'cp-mom-t', lang: 'ja' }), o.ja), dots]));
        });
        box.appendChild(ul);
      } };
    };
    B.ask = function (m) {
      var ol = h('ol', { class: 'cp-ask' });
      m.qs.forEach(function (q) { ol.appendChild(h('li', null, [h('p', { class: 'cp-q cp-q-s' }, [ja(q.ja), zh(q.zh)]), q.link ? linkTo(q.link, UI.rctLink) : null])); });
      return { el: h('div', { class: 'cp-m', id: 'cp-ask' }, [kindLabel('ask'), pair(m, 'cp-label'), ol]) };
    };
    B.lacks = function (m) {
      var ul = h('ul', { class: 'cp-lacks' });
      m.rows.forEach(function (r) { ul.appendChild(h('li', null, [en(r.en, 'cp-lack-en'), h('span', { class: 'cp-lack-ja', lang: 'ja', text: r.ja }), zh(r.zh)])); });
      return { el: h('div', { class: 'cp-m' }, [pair(m, 'cp-label'), ul]) };
    };
    B.statement = function (m) { return { el: h('div', { class: 'cp-m' }, [h('p', { class: m.q ? 'cp-q' : 'cp-say' }, [ja(m.ja), zh(m.zh)]), m.link ? linkTo(m.link, KK.ui.kinds.ask.ja) : null]) }; };
    B.quote = function (m) { return { el: h('div', { class: 'cp-m' }, [h('p', { class: 'cp-say' }, [ja(m.qo + m.ja + m.qc), zh(m.zh)]), cite(m.cite), tools(null, refsOf([m.ref]))]) }; };
    B.sheet = function () {
      if (ARCH || !api.sheetBox) return { el: h('div', { hidden: true }) };
      return { el: h('div', { class: 'cp-m cp-sheet', 'data-phase': '4' }, [api.sheetBox]) };
    };
    var memoList = null;
    function refreshMemos() {
      if (!memoList) return;
      memoList.textContent = '';
      var any = false;
      KK.parts.forEach(function (p) {
        var t = (memos[p.id] || '').trim();
        if (!t && !stars[p.id]) return; any = true;
        memoList.appendChild(h('li', { class: 'cp-memo-r' + (stars[p.id] ? ' is-star' : '') }, [h('span', { class: 'cp-memo-p', lang: 'ja', text: p.ja }), stars[p.id] ? starSvg() : null, h('span', { class: 'cp-memo-t', text: t })]));
      });
      if (!any) memoList.appendChild(h('li', { class: 'cp-note', lang: 'ja', text: UI.memosEmpty.ja }));
    }
    B.memos = function () {
      if (ARCH) return { el: h('div', { hidden: true }) };
      memoList = h('ul', { class: 'cp-memos' });
      refreshMemos();
      return { el: h('div', { class: 'cp-m' }, [pair(UI.memosHead, 'cp-label'), memoList]) };
    };
    B.refs = function () {
      var r = KK.refs;
      var ol = h('ul', { class: 'cp-refs' });
      r.talk.forEach(function (x) { ol.appendChild(MT.italicText(h('li', { class: 'cp-ref', lang: /^[A-Za-z]/.test(x.t) ? 'en' : 'ja' }), x.t)); });
      var ol2 = h('ul', { class: 'cp-refs' });
      r.aids.forEach(function (x) { ol2.appendChild(h('li', { class: 'cp-ref', lang: 'en', text: x.t })); });
      return { el: h('div', { class: 'cp-m cp-refs-m' }, [pair(UI.refsHead, 'cp-label'), ol, pair(UI.aidRefsHead, 'cp-label'), ol2, ARCH ? pair(UI.archiveNote, 'cp-note') : null]) };
    };

    /* ---------- placing moments ---------- */
    function ensure(m) {
      if (mEls[m.id]) return false;
      var b = B[m.kind]; if (!b) return false;
      var made = safe(function () { return b(m); }, null);
      if (!made) { mEls[m.id] = h('div', { class: 'cp-m cp-broken', hidden: true }); return false; }
      var el = made.el; el.setAttribute('data-moment', m.id); el.setAttribute('data-kind', m.kind); el.classList.add('cp-in');
      if (!el.id) el.id = 'cp-' + m.id;
      var pt = partEl(m.part);
      // insert before the first later moment of the same part that already exists
      var ms = KK.moments, my = ms.indexOf(m), before = null;
      for (var i = my + 1; i < ms.length; i++) if (ms[i].part === m.part && mEls[ms[i].id] && mEls[ms[i].id].parentNode === pt.list) { before = mEls[ms[i].id]; break; }
      pt.list.insertBefore(el, before);
      mEls[m.id] = el; if (made.refresh) mRefresh[m.id] = made.refresh;
      return true;
    }
    this.refreshOne = function (id) { if (mRefresh[id]) safe(mRefresh[id]); };

    var lastHour = null, firstRender = true;
    function render() {
      var newest = null;
      KK.moments.forEach(function (m) {
        var open = idxOf(m.at) <= maxI;
        if (!open && m.kind === 'form' && !ARCH) open = MT.stepIndex(step) >= MT.stepIndex(m.form === 'after' ? 'after' : m.form);   // a form is never unreachable
        if (open && ensure(m)) newest = m;
      });
      Object.keys(mRefresh).forEach(function (id) { safe(mRefresh[id]); });
      safe(renderHeader); headH();
      // the hour: the part of the furthest beat
      var cur = maxI >= 0 ? KK.BEATS[maxI].charAt(0) : 'B';
      if (sky && cur !== lastHour) { lastHour = cur; sky.setHour(cur); }
      document.body.setAttribute('data-hour', cur);
      if (newest && !firstRender) arrive(newest);
      firstRender = false;
    }
    function renderHeader() {
      var tAt = idxOf(KK.header.titleAt);
      var key = maxI >= tAt ? 'title' : 'pre';
      if (titleBox.__k !== key) {
        titleBox.__k = key; titleBox.textContent = '';
        if (key === 'title') { titleBox.appendChild(h('span', { class: 'cp-ht', lang: 'ja', text: KK.header.title })); titleBox.appendChild(en(KK.header.tag, 'cp-htag')); }
        else { titleBox.appendChild(h('span', { class: 'cp-hc', lang: 'ja', text: KK.header.course })); titleBox.appendChild(h('span', { class: 'cp-hd fig-num', text: KK.header.date })); }
        document.title = key === 'title' ? KK.header.title : KK.header.course;
      }
      lightEls.forEach(function (l, i) {
        var on = maxI >= idxOf(KK.lights.on[i]), word = maxI >= idxOf(KK.lights.wordsAt[i]);
        l.classList.toggle('is-on', on); l.classList.toggle('has-word', word);
        l.lastChild.textContent = word ? KK.lights.words[i] : '';
      });
      // phase words on the parts and interactions, once revealed
      Object.keys(KK.lights.partPhase).forEach(function (pid) {
        var i = KK.lights.partPhase[pid];
        if (parts[pid]) parts[pid].phase.textContent = maxI >= idxOf(KK.lights.wordsAt[i]) ? KK.lights.words[i] : '';
      });
      Array.prototype.forEach.call(flow.querySelectorAll('[data-phase]'), function (el) {
        var i = Number(el.getAttribute('data-phase'));
        if (el.getAttribute('data-phase') === '') return;
        el.classList.toggle('has-phase', maxI >= idxOf(KK.lights.wordsAt[i]));
        el.setAttribute('data-phase-word', maxI >= idxOf(KK.lights.wordsAt[i]) ? KK.lights.words[i] : '');
      });
    }
    /* one soft ring passes down from the lights; scroll only in follow mode */
    function arrive(m) {
      safe(function () {
        if (!MT.reducedMotion()) { var r = h('span', { class: 'cp-ring' }); ringLayer.appendChild(r); setTimeout(function () { r.remove(); }, 2600); }
        var pd = KK.parts.filter(function (p) { return p.id === m.part; })[0];
        var el = mEls[m.id];
        pendingArrival = m.id;
        if (follow && quiet()) {
          if (el) scrollToEl(el);
          nowBar.hidden = true; document.body.classList.remove('cp-now-on'); pendingArrival = null;
          starWords(m, el);
        } else {
          nowBar.textContent = '';
          nowBar.appendChild(h('span', { class: 'cp-now-l', lang: 'ja', text: UI.now + UI.P.colon }));
          nowBar.appendChild(h('span', { class: 'cp-now-t', lang: 'ja', text: pd ? pd.ja : '' }));
          nowBar.__target = m.id; nowBar.hidden = false; document.body.classList.add('cp-now-on');
        }
      });
    }
    /* the title and each question arrive as stars gathering into the glyphs, then the text comes into focus */
    function starWords(m, el) {
      if (!el || MT.reducedMotion()) return;
      if (m.kind === 'q') { glyphFocus(el.querySelector('.cp-q .ja')); return; }
      if (!sky || m.kind !== 'title') return;      // words made of stars: only the title, once
      var t = el.querySelector('.cp-hero');
      if (!t) return;
      t.classList.add('cp-await');
      setTimeout(function () {
        var okG = safe(function () { return sky.gather(t); }, false);
        t.classList.remove('cp-await');
        if (okG) { t.classList.add('cp-gathered'); setTimeout(function () { t.classList.remove('cp-gathered'); }, 2000); }
      }, 650);
    }
    /* a question comes into focus glyph by glyph */
    function glyphFocus(t) {
      if (!t) return;
      var i = 0, nodes = [], w = document.createTreeWalker(t, NodeFilter.SHOW_TEXT), n;
      while ((n = w.nextNode())) nodes.push(n);
      nodes.forEach(function (tn) {
        var frag = document.createDocumentFragment();
        MT.chars(tn.data).forEach(function (ch) { var sp = h('span', { class: 'cp-glyph', text: ch }); sp.style.setProperty('--i', String(i++)); frag.appendChild(sp); });
        tn.parentNode.replaceChild(frag, tn);
      });
    }
    /* the ring that leaves the send button */
    flow.addEventListener('click', function (e) {
      var b = e.target && e.target.closest && e.target.closest('[data-act=submit]');
      if (!b || MT.reducedMotion()) return;
      var r = b.getBoundingClientRect(), ring = h('span', { class: 'cp-send-ring', 'aria-hidden': 'true' });
      ring.style.left = (r.left + r.width / 2) + 'px'; ring.style.top = (r.top + r.height / 2) + 'px';
      ringLayer.appendChild(ring); setTimeout(function () { ring.remove(); }, 1400);
    });
    nowBar.addEventListener('click', function () { var el = mEls[nowBar.__target]; if (el) scrollToEl(el); nowBar.hidden = true; document.body.classList.remove('cp-now-on'); follow = true; pendingArrival = null; });
    /* an arrival that came while the reader was typing or touching: follow it once things are quiet again */
    var pendingArrival = null;
    setInterval(function () {
      if (!pendingArrival || !follow || !quiet()) return;
      var el = mEls[pendingArrival]; pendingArrival = null;
      if (el) scrollToEl(el); nowBar.hidden = true; document.body.classList.remove('cp-now-on');
    }, 1000);

    /* ---------- state from the room ---------- */
    this.update = function (state) {
      st = state || {};
      step = MT.STEPS.indexOf(st.step) >= 0 ? st.step : 'idle';
      if (ARCH) { render(); return; }
      var p = st.pos, i = -1;
      if (p && typeof p.beat === 'string' && idxOf(p.beat) >= 0) {
        seenPos = true; store.set(keySeen, true);
        i = Math.max(idxOf(p.beat), typeof p.max === 'string' ? idxOf(p.max) : -1);
      } else if (!seenPos) i = idxOf(KK.STEP_FALLBACK[step] || 'B1.1');
      if (i > maxI) { maxI = i; store.set(keyMax, maxI); }
      if (st.agg && typeof st.agg === 'object') {
        var a = st.agg, keep = {};
        ['j', 'c', 'songs', 'v', 'mood', 'ios', 'mom'].forEach(function (k) { if (a[k] !== undefined) keep[k] = a[k]; });
        if (JSON.stringify(a.play) !== JSON.stringify(agg.play)) aggRecv = Date.now();
        keep.play = a.play || null;
        // never forget a class result once seen (the room may be gone later)
        ['songs', 'v', 'mood', 'ios', 'mom'].forEach(function (k) { if (keep[k] === undefined && agg[k] !== undefined) keep[k] = agg[k]; });
        agg = keep;
        var save = {}; Object.keys(agg).forEach(function (k) { if (k !== 'play') save[k] = agg[k]; });
        store.set(keyAgg, save);
      }
      render();
    };
    this.refresh = function () { render(); };
    this.maxBeat = function () { return maxI >= 0 ? KK.BEATS[maxI] : null; };
    this.el = flow; this.scroller = scroller;
    this.destroy = function () { if (sky) sky.stop(); };
    if (sky) { sky.draw(); sky.start(); }
    render();
  };
})(window);
