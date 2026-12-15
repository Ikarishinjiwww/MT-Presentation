/* screen.js — projector / embeddable screen. Views: setup, join, checkin, vote, write, conductor, results, sheet.
   postMessage interface for the deck. All wording from content.js. */
(function () {
  'use strict';
  var C = window.MT_CONTENT, h = MT.h, store = MT.store;
  MT.applyLang();
  document.title = C.session;
  var P = MT.parseHash(location.hash);
  var EMBED = P.embed;
  /* LINK GUARD constant: the site's own public address, used whenever this page does not run from an http(s) origin */
  var MT_PUBLIC_BASE = 'https://ikarishinjiwww.github.io/MT-Presentation/';
  var LOCAL_PAGE = !/^https?:$/i.test(location.protocol);
  var HAS_PARENT = window.parent && window.parent !== window;
  document.body.classList.toggle('embed', EMBED);
  var VIEWS = ['setup', 'join', 'checkin', 'songs', 'vote', 'write', 'conductor', 'results', 'moments', 'sheet'];
  var app = document.getElementById('app');

  function post(msg) { if (HAS_PARENT) { msg.mt = 1; try { window.parent.postMessage(msg, '*'); } catch (e) { /* ignore */ } } }

  var hasRoom = !!(P.r && P.k && MT.keyValid(P.k));
  var cryptoOk = MT.cryptoAvailable();
  var room = hasRoom ? P.r : null;
  var mode = P.demo ? 'demo' : P.fb ? 'firebase' : 'ntfy';
  var R = null, data = { state: null, p: {}, manual: {} }, maxSeq = 0;
  var view = VIEWS.indexOf(P.view) >= 0 ? P.view : (EMBED ? 'join' : 'setup');
  if (!hasRoom && !EMBED) view = 'setup';

  /* ---------------- shell ---------------- */
  var header = null, statusEl = null, navBtns = {};
  if (!EMBED) {
    statusEl = h('span', { class: 'conn-status', role: 'status' });
    var nav = h('nav', { class: 'screen-nav' });
    VIEWS.forEach(function (v) {
      var b = h('button', { type: 'button', class: 'nav-btn', 'data-view': v, text: C.screen.views[v], onclick: function (e) { setView(v); e.currentTarget.blur(); } });
      navBtns[v] = b; nav.appendChild(b);
    });
    header = h('header', { class: 'screen-header' }, [h('span', { class: 'session-name', text: C.session }), statusEl, nav]);
    document.body.appendChild(header);   // outside the stage box: the chrome lives in the stage's top margin
    document.documentElement.classList.add('mt-standalone');
  }
  /* ---------------- standalone: the deck's sky behind the views, and a chrome that steps back ---------------- */
  var Sky = (function () {
    if (EMBED) return null;   // inside the deck the deck draws its own world; phones never load this file
    var host = null, ok = false, W = null, lastKey = '', stopped = false;
    // deck section per view (the tool follows the deck's hours) and the deck's default mood per section (runtime.js SECTION_MOOD)
    var SECTION = { setup: 'B', join: 'B', checkin: 'B', songs: 'B', vote: 'F', write: 'G', conductor: 'G', results: 'H', moments: 'H', sheet: 'I' };
    var MOOD = { B: 'light', F: 'calm', G: 'bright', H: 'low', I: 'low' };
    function unit() { return Math.min(window.innerWidth / 1920, window.innerHeight / 1080); }   // 1 stage px (contain)
    function off() { var k = unit(); return [(window.innerWidth - 1920 * k) / 2, (window.innerHeight - 1080 * k) / 2]; }
    function place() { if (!host) return; var k = unit(), o = off(); host.style.transform = 'translate(' + o[0] + 'px,' + o[1] + 'px) scale(' + k + ')'; }
    function fail() { ok = false; stopped = true; if (host) host.classList.add('is-off'); }
    /* THE CONDUCTOR COMES FIRST. The world draws from requestAnimationFrame callbacks named frame / frame2 (world.js).
       'slow' (watchdog): those callbacks run once a second only — a nearly still sky that still takes the views' colours;
       'stopped' (any failure): never again. Every other callback (the conductor's) is untouched. */
    var rafNative = window.requestAnimationFrame.bind(window);
    var slow = false;   // slow: the world keeps one frame a second (so it still follows the views' colours), nothing more
    window.requestAnimationFrame = function (cb) {
      if (cb && (cb.name === 'frame' || cb.name === 'frame2')) {
        if (stopped) return 0;
        if (slow) { setTimeout(function () { rafNative(cb); }, 1000); return 0; }
      }
      return rafNative(cb);
    };
    function still() { if (slow) return; slow = true; document.body.setAttribute('data-sky', 'slow'); }
    /* watchdog: frames measured from our own rAF; slower than ~22 fps on average over 1.5 s (after a 2 s warm-up) →
       still frame, for good (software renderer, a loaded laptop, a long song) */
    function watch() {
      var t0 = performance.now(), last = t0, n = 0, sum = 0;
      (function tick(t) {
        if (stopped || slow) return;
        var dt = t - last; last = t;
        if (t - t0 > 2000) { n++; sum += dt; if (sum > 1500) { if (sum / n > 45) { still(); return; } n = 0; sum = 0; } }
        rafNative(tick);
      })(t0);
    }
    /* a software renderer never gets the WebGL sky: the world's own Canvas-2D picture instead (WebGL2 hidden while it mounts) */
    function softwareGL() {
      try {
        var c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl'); if (!gl) return true;
        var ext = gl.getExtension('WEBGL_debug_renderer_info'), r = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
        var lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
        return /swiftshader|llvmpipe|software|basic render|mesa offscreen/i.test(r);
      } catch (e) { return true; }
    }
    function call(fn) { if (!ok) return; try { fn(W); } catch (e) { fail(); } }
    function load() {
      try {
        host = h('div', { class: 'mt-sky', 'aria-hidden': 'true' });
        document.body.insertBefore(host, document.body.firstChild);
        place();
        var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'assets/world/world-theme.css'; document.head.appendChild(css);
        var sc = document.createElement('script'); sc.src = 'assets/world/world.js' + (/[?&]tier=/.test(location.search) ? '' : '');
        sc.onerror = fail;
        sc.onload = function () {
          try {
            W = window.World; if (!W || !W.mount) { fail(); return; }
            var gc = HTMLCanvasElement.prototype.getContext, soft = softwareGL() && !/[?&]skygl=1/.test(location.search);
            if (soft) HTMLCanvasElement.prototype.getContext = function (t) { return /webgl/i.test(t) ? null : gc.apply(this, arguments); };
            try { W.mount(host, { still: /[?&]still=1/.test(location.search) }); } finally { HTMLCanvasElement.prototype.getContext = gc; }
            document.body.setAttribute('data-sky', soft ? '2d' : 'gl');
            watch();
            ok = true;
            host.addEventListener('webglcontextlost', function () { fail(); }, true);
            lastKey = ''; Sky.update();
          } catch (e) { fail(); }
        };
        document.head.appendChild(sc);
      } catch (e) { fail(); }
    }
    var api = {
      update: function () {
        if (!ok) return;
        var v = view, sec = SECTION[v] || 'B', key = v + '|' + window.innerWidth + 'x' + window.innerHeight;
        if (key !== lastKey) {
          lastKey = key;
          call(function (w) { w.mood(MOOD[sec] || 'calm', { section: sec }); });
          call(function (w) {
            if (v === 'sheet') w.screen({ x: 160, y: 300, w: 1600, h: 700 }, { kind: 'tool' });
            else if (v === 'setup') w.screen(null);
            else w.screen({ x: 120, y: 64, w: 1680, h: 920 }, { kind: 'tool' });
          });
          call(function (w) { w.form(sec === 'G' ? 'seats' : 'none', sec === 'G' ? { cx: 1501.9, cy: 457.7, r: 184.6 } : {}, { slot: 'seats' }); });
        }
        api.zones();
      },
      /* where text is, in stage px (window px / u + the deck's tool offset), so nothing bright runs behind it */
      zones: function () {
        if (!ok) return;
        var u = unit(), o = off(), sec = sections[view], out = [];
        if (!sec || sec.hidden) return;
        var sel = '.count, .join-instr, .chip, .claim-text, .claim-bars, .verdict, .write-prompt, .line-current, .cue-response, .line-next, .cycle-bar, .chord-box, .panel-title, .chart, .moment-row, .moment-group, .ssheet-title, .ssheet-line, .ssheet-credit, .desk-sec, .vote-legend';
        Array.prototype.forEach.call(sec.querySelectorAll(sel), function (e) {
          var r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return;
          out.push({ x: (r.left - o[0]) / u, y: (r.top - o[1]) / u, w: r.width / u, h: r.height / u });
        });
        var zk = JSON.stringify(out.map(function (z) { return [z.x | 0, z.y | 0, z.w | 0, z.h | 0]; }));
        if (zk === api.zk) return; api.zk = zk;
        call(function (w) { w.zones(out.slice(0, 24)); });
      },
      people: function (c) { call(function (w) { if (w.people) w.people({ joined: c.joined, checkedIn: c.checkin, seats: expected() }, {}); }); },
      place: place
    };
    window.addEventListener('resize', function () { place(); });
    // off: ?nosky=1, and under automation (navigator.webdriver: the test harness) unless ?sky=1 asks for it (proof shots)
    if (!/[?&]nosky=1/.test(location.search) && (!navigator.webdriver || /[?&]sky=1/.test(location.search))) load();
    return api;
  })();
  /* the chrome dims away in fullscreen while the mouse rests (the window can then be projected as it is) */
  if (!EMBED) (function () {
    var t = null;
    function wake() {
      document.body.classList.remove('chrome-idle'); clearTimeout(t);
      t = setTimeout(function () { if (document.fullscreenElement || (window.innerHeight >= screen.height - 2 && window.innerWidth >= screen.width - 2)) document.body.classList.add('chrome-idle'); }, 2500);
    }
    ['mousemove', 'mousedown', 'keydown', 'touchstart'].forEach(function (ev) { window.addEventListener(ev, wake, { passive: true }); });
    document.addEventListener('fullscreenchange', wake);
    wake();
  })();
  var main = h('main', { class: 'screen-main' });
  app.appendChild(main);
  var sections = {};
  VIEWS.forEach(function (v) { sections[v] = h('section', { class: 'sview sview-' + v, 'data-view': v, hidden: true }); main.appendChild(sections[v]); });

  function diag(msg) {
    var d = h('div', { class: 'diag', role: 'alert' });
    MT.phr(d, msg);
    main.insertBefore(d, main.firstChild);
  }
  if (!cryptoOk) diag(C.screen.nocrypto);

  /* ---------------- derived data ---------------- */
  function st() { return data.state || { step: 'idle', seq: 0 }; }
  function expected() { var e = Number(st().expected); return e > 0 ? e : C.expectedDefault; }
  function pdocs() { return Object.keys(data.p).sort().map(function (k) { return { pid: k, d: data.p[k] || {} }; }); }
  function has(o) { return o && Object.keys(o).some(function (k) { return o[k] !== null && o[k] !== undefined && o[k] !== ''; }); }
  function allLines() {
    var out = [];
    pdocs().forEach(function (x) { var l = x.d.line; if (l && l.blank) out.push({ id: 'p:' + x.pid, blank: l.blank, verb: l.verb, src: 'phone' }); });
    Object.keys(data.manual).sort().forEach(function (id) { var m = data.manual[id]; if (m && !m.selftest && m.blank) out.push({ id: 'm:' + id, blank: m.blank, verb: m.verb, src: 'manual' }); });
    var pl = presenterLine(); if (pl) out.push({ id: 'presenter', blank: pl.blank, verb: pl.verb, src: 'presenter' });
    return out;
  }
  function hiddenSet() { var o = {}; (st().hidden || []).forEach(function (id) { o[id] = 1; }); return o; }
  function counts() {
    var c = { joined: 0, checkin: 0, vote: 0, line: 0, t3: 0 };
    pdocs().forEach(function (x) {
      c.joined++;
      if (has(x.d.checkin)) c.checkin++;
      if (x.d.vote && (x.d.vote.strong || x.d.vote.weak)) c.vote++;
      if (has(x.d.t3) || x.d.moment) c.t3++;
    });
    var hid = hiddenSet();
    c.line = allLines().filter(function (l) { return !hid[l.id] && l.src !== 'presenter'; }).length;   // the presenter's line is never counted
    return c;
  }
  function orderKey() { return 'mt.order.' + room; }
  /* ordered visible lines; the order is shuffled once and then kept (state.song.order + local copy) */
  function orderedLines(persist) {
    var lines = allLines(), hid = hiddenSet(), byId = {};
    lines.forEach(function (l) { byId[l.id] = l; });
    var order = (st().song && Array.isArray(st().song.order) ? st().song.order : null) || store.get(orderKey(), []) || [];
    var known = {}; order.forEach(function (id) { known[id] = 1; });
    var missing = lines.filter(function (l) { return !known[l.id]; }).map(function (l) { return l.id; });
    if (persist && R) {
      if (missing.length) { order = order.concat(MT.shuffle(missing)); store.set(orderKey(), order); }
      var so = st().song && st().song.order;
      if (!Array.isArray(so) || so.join() !== order.join()) {
        var song = Object.assign({}, st().song || {}); song.order = order;
        setState({ song: song });
      }
    } else if (missing.length) order = order.concat(missing);
    return order.filter(function (id) { return byId[id] && !hid[id]; }).map(function (id) { return byId[id]; });
  }
  function sheetLines() { return orderedLines(false).map(function (l) { return { blank: l.blank, verb: l.verb }; }); }

  /* the presenter's own line: typed in setup, kept in the room state and on this machine only */
  var PL_KEY = 'mt.presenterLine';
  function presenterLine() {
    var p = st().presenter;
    if (!(p && p.blank)) p = store.get(PL_KEY, null);
    return p && typeof p.blank === 'string' && p.blank ? { blank: MT.cleanText(p.blank, C.line.max), verb: p.verb === C.line.verbs[1] ? C.line.verbs[1] : C.line.verbs[0] } : null;
  }
  /* A setup page (never the deck's embed: that one has its own storage and reads the line from the room) puts the
     presenter's line back whenever the room has none while this machine has one: right after the clear-all-data button, and
     if another screen wrote its state from before the line arrived (two screens write whole states; last one wins). */
  var roomReady = false, keepTimer = null;
  function keepPresenter() {
    if (EMBED || !R || !roomReady || !R.status.lastEventAt) return;   // only once the room itself has been heard from: never on the local mirror alone
    var stored = store.get(PL_KEY, null), rs = R.remote && R.remote.state;   // the room as last heard (our own not-yet-confirmed writes do not count)
    if (stored && typeof stored.blank === 'string' && stored.blank && !(rs && rs.presenter && rs.presenter.blank) && !R.isPending('/state')) setState({ presenter: stored });
  }
  /* encrypted state must stay under the database rule (c < 6000 characters) */
  var encU = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
  function stateChars(o) { var n = encU ? encU.encode(JSON.stringify(o)).length : JSON.stringify(o).length * 3; return Math.ceil((n + 28) / 3) * 4; }
  var STATE_MAX = 5600;
  function fitState(nx) {
    if (stateChars(nx) <= STATE_MAX || !nx.agg) return nx;
    var a = Object.assign({}, nx.agg);
    nx = Object.assign({}, nx, { agg: a });
    while (stateChars(nx) > STATE_MAX && a.songs && a.songs.length) a.songs = a.songs.slice(0, -1);
    ['mood', 'ios', 'mom', 'play', 'v'].forEach(function (k) { if (stateChars(nx) > STATE_MAX) delete a[k]; });
    if (stateChars(nx) > STATE_MAX) delete nx.agg;
    return nx;
  }
  /* ---------------- state writes ---------------- */
  var queuedPatches = [];
  function setState(patch) {
    if (!R) { queuedPatches.push(patch); return; }   // commands that arrive before the relay is ready
    var cur = st();
    var nx = fitState(Object.assign({}, cur, patch));
    nx.seq = Math.max(maxSeq, cur.seq || 0) + 1;
    maxSeq = nx.seq;
    nx.ts = Date.now();
    R.put('/state', nx);
  }
  function setStep(step) {
    if (MT.STEPS.indexOf(step) < 0) return;
    var patch = { step: step };
    if (step === 'song' || step === 'sheet' || step === 'end') orderedLines(true);
    if (MT.stepIndex(step) >= MT.stepIndex('sheet')) patch.sheet = sheetLines();
    setState(patch);
  }

  /* ---------------- counter component ---------------- */
  function counter(label) {
    var txt = h('div', { class: 'count num' });
    var dots = h('div', { class: 'dots', 'aria-hidden': 'true' });
    return { el: h('div', { class: 'counter-row' }, [txt, dots]), set: function (n, m) { MT.fmtEl(txt, label, { n: n, m: m }); MT.dots(dots, n, m); } };
  }

  /* ---------------- views ---------------- */
  var V = {};
  /* one-shot entrance (no bounce); the end state is the element's own style, so nothing is left behind */
  var EASE_IN = 'cubic-bezier(0.2, 0.7, 0.2, 1)';
  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function anim(elm, kf, o) { if (REDUCED || !elm.animate) return null; try { return elm.animate(kf, { duration: o.duration, delay: o.delay || 0, easing: o.easing || EASE_IN, fill: 'backwards' }); } catch (e) { return null; } }

  // join
  V.join = (function () {
    var el = sections.join;
    var qrBox = h('div', { class: 'qr-box' });
    var instr = MT.phr(h('div', { class: 'join-instr' }), C.screen.joinInstr);
    var cnt = h('div', { class: 'count join-count num' });
    el.appendChild(h('div', { class: 'join-layout' }, [qrBox, h('div', { class: 'join-side' }, [instr, cnt])]));
    var lastUrl = null;
    return { render: function (c) {
      var u = audienceUrl();
      if (u && u !== lastUrl) { lastUrl = u; qrBox.textContent = ''; qrBox.appendChild(MT.qrSvg(u)); qrBox.setAttribute('data-url', u); }
      MT.fmtEl(cnt, C.screen.joined, { n: c.joined });
    } };
  })();

  // checkin
  V.checkin = (function () {
    var el = sections.checkin;
    var ctr = counter(C.screen.answered);
    var wall = h('div', { class: 'song-wall' });
    var inner = h('div', { class: 'song-wall-inner' });
    wall.appendChild(inner);
    el.appendChild(ctr.el); el.appendChild(wall);
    var chips = {};
    function arrival() { return store.get('mt.arrive.' + room, {}) || {}; }
    return { render: function (c) {
      ctr.set(c.checkin, expected());
      var arr = arrival(), changed = false, n = Object.keys(arr).length;
      var songs = pdocs().filter(function (x) { return x.d.checkin && x.d.checkin.song; });
      songs.forEach(function (x) { if (arr[x.pid] === undefined) { arr[x.pid] = n++; changed = true; } });
      if (changed) store.set('mt.arrive.' + room, arr);
      var seen = {};
      songs.sort(function (a, b) { return arr[a.pid] - arr[b.pid]; }).forEach(function (x) {
        seen[x.pid] = 1;
        var t = x.d.checkin.song;
        if (!chips[x.pid]) { chips[x.pid] = h('span', { class: 'chip chip-new' }); inner.appendChild(chips[x.pid]); changed = true; }
        if (chips[x.pid].textContent !== t) { chips[x.pid].textContent = t; changed = true; }
      });
      Object.keys(chips).forEach(function (pid) { if (!seen[pid]) { chips[pid].remove(); delete chips[pid]; changed = true; } });
      if (changed || this.dirty) { this.dirty = false; fitWall(); }
    }, resize: function () { fitWall(); } };
    function fitWall() { if (!sections.checkin.hidden) MT.fit(inner, parseFloat(getComputedStyle(wall).fontSize) || 32, 6, wall); }
  })();

  // songs: only the collected titles, large, no counts
  function songTitles() {
    var arr = store.get('mt.arrive.' + room, {}) || {}, n = Object.keys(arr).length, changed = false;
    var withSong = pdocs().filter(function (x) { return x.d.checkin && x.d.checkin.song; });
    withSong.forEach(function (x) { if (arr[x.pid] === undefined) { arr[x.pid] = n++; changed = true; } });
    if (changed) store.set('mt.arrive.' + room, arr);
    return withSong.sort(function (a, b) { return arr[a.pid] - arr[b.pid]; }).map(function (x) { return x.d.checkin.song; });
  }
  V.songs = (function () {
    var el = sections.songs;
    var wall = h('div', { class: 'song-wall song-wall-big' });
    var inner = h('div', { class: 'song-wall-inner' });
    wall.appendChild(inner); el.appendChild(wall);
    function fitWall() { if (!sections.songs.hidden) MT.fit(inner, parseFloat(getComputedStyle(wall).fontSize) || 48, 6, wall); }
    return { render: function () {
      var t = songTitles(), key = JSON.stringify(t);
      if (key !== this.key) { this.key = key; inner.textContent = ''; t.forEach(function (x) { inner.appendChild(h('span', { class: 'chip' }, [x])); }); }
      fitWall();
    }, resize: function () { fitWall(); } };
  })();

  // vote
  var verdictShown = false;   // local to this screen; never written to the relay
  /* the rail marker: one drawing with three physical states chosen by CSS from the row's data-level
     (2 full / 1 partial / 0 hollow), as the study's left rail */
  function verdictMark() {
    var svg = MT.s('svg', { viewBox: '0 0 40 40', class: 'vmark', 'aria-hidden': 'true' });
    svg.appendChild(MT.s('circle', { cx: 20, cy: 20, r: 13, class: 'vmark-ring' }));
    svg.appendChild(MT.s('path', { d: 'M20 7 A13 13 0 0 1 20 33 A7 13 0 0 0 20 7 Z', class: 'vmark-half' }));
    svg.appendChild(MT.s('circle', { cx: 20, cy: 20, r: 13, class: 'vmark-full' }));
    svg.appendChild(MT.s('circle', { cx: 20, cy: 20, r: 3, class: 'vmark-seed' }));
    return h('span', { class: 'vmark-box' }, [svg]);
  }
  V.vote = (function () {
    var el = sections.vote;
    var ctr = counter(C.screen.voted);
    var legend = h('div', { class: 'vote-legend' }, [
      h('span', { class: 'legend-item' }, [h('span', { class: 'cat-mark cat-mark-a' }), MT.phr(h('span'), C.screen.legendA)]),
      h('span', { class: 'legend-item' }, [h('span', { class: 'cat-mark cat-mark-b' }), MT.phr(h('span'), C.screen.legendB)])
    ]);
    var list = h('ol', { class: 'vote-list' });
    var rows = {};
    C.claims.forEach(function (cl) {
      var barA = h('span', { class: 'bar bar-a' }), barB = h('span', { class: 'bar bar-b' });
      var nA = h('span', { class: 'bar-n num' }), nB = h('span', { class: 'bar-n num' });
      var vd = h('span', { class: 'verdict', 'data-verdict': '' });
      var lvl = (C.VERDICT_LEVEL || {})[cl.id];
      var li = h('li', { class: 'claim-row', 'data-claim': cl.id, 'data-level': lvl === undefined ? '' : String(lvl) }, [
        verdictMark(),
        h('div', { class: 'claim-text' }, [h('span', { class: 'claim-no num', text: String(cl.id) }), MT.bi(cl)]),
        h('div', { class: 'claim-bars' }, [h('div', { class: 'bar-row bar-row-a' }, [nA, h('span', { class: 'bar-track' }, [barA])]), h('div', { class: 'bar-row bar-row-b' }, [nB, h('span', { class: 'bar-track' }, [barB])])]),
        vd
      ]);
      rows[cl.id] = { barA: barA, barB: barB, nA: nA, nB: nB, vd: vd };
      list.appendChild(li);
    });
    el.appendChild(h('div', { class: 'vote-head' }, [ctr.el, legend]));
    el.appendChild(list);
    /* arrival of the counts: only when the reveal happens while this view is on the stage (a re-show stays still) */
    var seenHidden = false, arrived = false;
    function arrive() {
      arrived = true;
      C.claims.forEach(function (cl, i) {
        var r = rows[cl.id], d = 120 + i * 100;
        [r.barA, r.barB].forEach(function (b) { anim(b, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 520, delay: d }); });
        [r.nA, r.nB].forEach(function (n) { anim(n, [{ opacity: 0, transform: 'translateY(0.18em)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: d }); });
      });
    }
    return { render: function (c) {
      ctr.set(c.vote, expected());
      var rev = !!(st().reveal && st().reveal.vote);
      if (!rev && R && data.state && !el.hidden) seenHidden = true;
      if (rev && seenHidden && !arrived && !el.hidden) arrive();
      el.classList.toggle('is-revealed', rev);
      el.classList.toggle('has-verdicts', verdictShown);
      var A = {}, B = {}, max = 1;
      pdocs().forEach(function (x) { var v = x.d.vote; if (!v) return; if (v.strong) A[v.strong] = (A[v.strong] || 0) + 1; if (v.weak) B[v.weak] = (B[v.weak] || 0) + 1; });
      C.claims.forEach(function (cl) { max = Math.max(max, A[cl.id] || 0, B[cl.id] || 0); });
      C.claims.forEach(function (cl) {
        var r = rows[cl.id], a = rev ? (A[cl.id] || 0) : 0, b = rev ? (B[cl.id] || 0) : 0;
        r.barA.style.width = (a / max * 100) + '%'; r.barB.style.width = (b / max * 100) + '%';
        r.nA.textContent = rev ? String(a) : ''; r.nB.textContent = rev ? String(b) : '';
        var vt = verdictShown ? (C.VERDICTS[cl.id] || '') : '';
        if (r.vd.textContent !== vt) MT.phr(r.vd, vt.split(/(?<=\u3001)/).join('|'));   // phrases break only after the ideographic comma
      });
    } };
  })();

  // write (+ manual add form, also used in setup)
  function addLineForm() {
    var tf = MT.textField({ max: C.line.max, label: C.screen.addLineLabel });
    var verb = C.line.verbs[0];
    var vb = C.line.verbs.map(function (v) { var b = h('button', { type: 'button', class: 'btn verb-btn', 'aria-pressed': v === verb ? 'true' : 'false', text: v }); b.addEventListener('click', function () { verb = v; vb.forEach(function (x) { x.setAttribute('aria-pressed', x.textContent === v ? 'true' : 'false'); }); }); return b; });
    var add = h('button', { type: 'button', class: 'btn btn-primary', 'data-act': 'add-line', text: C.screen.add });
    var form = h('div', { class: 'add-form' }, [h('span', { class: 'line-pre', text: C.line.pre }), h('div', { class: 'field' }, [tf.input, tf.counter]), h('span', { class: 'line-ga', text: C.line.ga })].concat(vb).concat([add]));
    add.addEventListener('click', function () {
      if (MT.anyComposing()) return;
      var blank = tf.value();
      if (!blank || !R) return;
      R.put('/manual/' + MT.randomId(16), { blank: blank, verb: verb, ts: Date.now() });
      tf.input.value = ''; tf.input.dispatchEvent(new Event('input'));
      if (form.onadded) form.onadded();
    });
    form.focusInput = function () { tf.input.focus(); };
    return form;
  }
  V.write = (function () {
    var el = sections.write;
    var ctr = counter(C.screen.lines);
    var plus = h('button', { type: 'button', class: 'btn plus-btn', 'data-act': 'plus', 'aria-label': C.screen.addLineLabel, text: C.screen.addLine });
    var form = addLineForm();
    var cancel = h('button', { type: 'button', class: 'btn', text: C.screen.cancel });
    var box = h('div', { class: 'add-box', hidden: true, 'data-layer': 'overlay' }, [form, cancel]);
    plus.addEventListener('click', function () { box.hidden = !box.hidden; if (!box.hidden) form.focusInput(); });
    cancel.addEventListener('click', function () { box.hidden = true; });
    form.onadded = function () { box.hidden = true; };
    /* the prompt "watashi ni wa ___ ga aru (iru)" from the line parts: the blank is a drawn stroke, the two verbs stacked */
    var prompt = h('div', { class: 'write-prompt', lang: 'ja' }, [
      h('span', { class: 'seg seg-pre', text: C.line.pre }), ' ',
      h('span', { class: 'seg seg-blank' }, [h('span', { class: 'write-blank', 'aria-hidden': 'true' }), h('span', { text: C.line.ga })]), ' ',
      h('span', { class: 'seg seg-post write-verbs' }, [h('span', { class: 'write-verb', text: C.line.verbs[0] }), h('span', { class: 'write-verb write-verb-alt', text: C.line.verbs[1] })])
    ]);
    el.appendChild(h('div', { class: 'write-stage' }, [prompt, ctr.el]));
    el.appendChild(h('div', { class: 'write-tools' }, [plus])); el.appendChild(box);
    if (header) header.insertBefore(plus, header.querySelector('.screen-nav'));   // operator only: in the chrome, never in the picture
    return { render: function (c) { ctr.set(c.line, expected()); } };
  })();

  // conductor
  var cond = new MT.Conductor(sections.conductor, {
    tempo: C.TEMPO_DEFAULT,
    roomKey: room || '',
    getDefaultSeats: function () { return expected(); },
    getLines: function () { return orderedLines(true).map(function (l) { return { blank: l.blank, verb: l.verb, id: l.id }; }); },
    onEvent: function (ev) {
      post({ type: 'song', event: ev });
      var song = Object.assign({}, st().song || {}); song.status = ev; setState({ song: song });
    },
    onTempo: function (bpm) { if (st().tempo !== bpm) setState({ tempo: bpm }); },
    onCycle: function (c) { play = c.type === 'line' && c.line ? { t: 'line', b: c.line.blank, v: c.line.verb, s: c.seat, bpm: c.bpm } : { t: c.type, bpm: c.bpm }; scheduleAgg(true); }
  });
  var play = null;
  window.__mtc = cond;
  if (header) { var cctl = sections.conductor.querySelector('.cond-controls'); if (cctl) header.insertBefore(cctl, header.querySelector('.screen-nav')); }
  V.conductor = { render: function () { if (cond.phase !== 'song') cond.render(true); }, resize: function () { cond.resize(); } };

  // results: sub-views stepped by advance (1 mood lines, 2 closeness lines, 3 moment bars + caption)
  V.results = (function () {
    var el = sections.results;
    var ctr = counter(C.results.answered);
    var panels = h('div', { class: 'result-panels' });
    var pMood = h('figure', { class: 'result-panel', 'data-panel': '1' }), pIos = h('figure', { class: 'result-panel', 'data-panel': '2' }), pMom = h('figure', { class: 'result-panel', 'data-panel': '3' });
    panels.appendChild(pMood); panels.appendChild(pIos); panels.appendChild(pMom);
    el.appendChild(ctr.el); el.appendChild(panels);
    el.addEventListener('click', function () { advance(); });
    var played = {}, busy = 0;
    return { render: function (c) {
      var n = (st().reveal && st().reveal.results) || 0;
      if (n >= 1 && !played[n] && !el.hidden) this.key = '';   // redraw so the arrival starts from a fresh drawing
      ctr.set(c.t3, expected());
      el.setAttribute('data-shown', String(n));
      [pMood, pIos, pMom].forEach(function (p, i) { p.classList.toggle('is-shown', i === n - 1); });
      var key = JSON.stringify([data.p, n, C.SHOW_ZH]);
      if (key === this.key) return;
      if (Date.now() < busy) { setTimeout(scheduleRender, busy - Date.now() + 30); return; }   // let an arrival finish before redrawing
      this.key = key;
      drawTrajectories(pMood, 'face', C.MOOD_LEVELS || MT.MOOD_LEVELS || 6, C.results.mood);
      drawTrajectories(pIos, 'circle', 7, C.results.ios);
      drawMoments(pMom, C.results.caption);   // the bar chart names only what it shows (no line legend)
      // each chart arrives once, the first time it is on the stage
      if (n >= 1 && !played[n] && !el.hidden) { played[n] = 1; busy = Date.now() + 1400; (n === 3 ? growBars : drawLines)([pMood, pIos, pMom][n - 1]); }
    } };
  })();
  // moments: the moment bars alone
  V.moments = (function () {
    var el = sections.moments, fig = h('figure', { class: 'result-panel is-shown moments-panel' });
    el.appendChild(fig);
    var played = false, busy = 0;
    return { render: function () {
      var key = JSON.stringify(data.p);
      if (key === this.key && (played || el.hidden)) return;
      if (Date.now() < busy) { setTimeout(scheduleRender, busy - Date.now() + 30); return; }
      this.key = key; drawMoments(fig);
      if (!played && !el.hidden && pdocs().length) { played = true; busy = Date.now() + 1400; growBars(fig); }
    } };
  })();
  function advance() { var n = (st().reveal && st().reveal.results) || 0; if (n < 3) setState({ reveal: Object.assign({}, st().reveal || {}, { results: n + 1 }) }); }

  /* arrivals of the result charts (≈1.2 s, once): the lines draw from left to right, the bars grow */
  function drawLines(fig) {
    var paths = fig.querySelectorAll('.traj, .mean-line');
    Array.prototype.forEach.call(paths, function (p) {
      p.setAttribute('pathLength', '1'); p.style.strokeDasharray = '1 1';
      anim(p, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 1200, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' });
    });
    Array.prototype.forEach.call(fig.querySelectorAll('.traj-dot'), function (d) { anim(d, [{ opacity: 0 }, { opacity: 0.9 }], { duration: 500, delay: 300 }); });
    Array.prototype.forEach.call(fig.querySelectorAll('.mean-dot, .mean-val'), function (d) { anim(d, [{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: 1050 }); });
  }
  function growBars(fig) {
    var rowsM = fig.querySelectorAll('.moment-row'), k = rowsM.length || 1;
    Array.prototype.forEach.call(rowsM, function (r, i) {
      var d = 100 + i * Math.round(600 / k);
      var b = r.querySelector('.bar'), nn = r.querySelector('.bar-n');
      if (b) anim(b, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 520, delay: d });
      if (nn) anim(nn, [{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: d });
    });
  }

  /* smooth path through points [[x,y],…] (Catmull–Rom → cubic Bézier) */
  function smooth(pts) {
    var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      var c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += ' C' + [c1[0], c1[1], c2[0], c2[1], p2[0], p2[1]].map(function (v) { return v.toFixed(1); }).join(' ');
    }
    return d;
  }
  /* one thin warm line per person across the three points, the mean as a teal line with its value.
     viewBox units ≈ stage px in the 1680×920 iframe (text sizes in user units are set in app.css). */
  function drawTrajectories(fig, field, levels, title) {
    fig.textContent = '';
    fig.appendChild(h('figcaption', { class: 'panel-title', text: title }));
    var W = 1600, H = 640, L = field === 'face' ? 170 : 250, Rr = 170, T = 40, B = 78;
    var svg = MT.s('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'chart chart-' + field, role: 'img', 'aria-label': title, preserveAspectRatio: 'xMidYMid meet' });
    var xs = [0, 1, 2].map(function (i) { return L + i * (W - L - Rr) / 2; });
    function y(v) { return T + (levels - v) * (H - T - B) / (levels - 1); }
    for (var lv = 1; lv <= levels; lv++) {
      var mark = field === 'face' ? MT.face(lv - 1) : MT.iosPair(lv - 1, false);
      var mw = field === 'face' ? 66 : 150, mh = field === 'face' ? 66 : 66;   // ≥ 40 px on the stage
      if (field !== 'face' && levels > 5) mh = 62;
      mark.setAttribute('x', L - 44 - mw); mark.setAttribute('y', y(lv) - mh / 2); mark.setAttribute('width', mw); mark.setAttribute('height', mh);
      mark.setAttribute('class', (mark.getAttribute('class') || '') + ' axis-mark');
      svg.appendChild(mark);
      svg.appendChild(MT.s('line', { x1: L - 24, x2: W - Rr + 24, y1: y(lv), y2: y(lv), class: 'grid' }));
    }
    xs.forEach(function (x, i) {
      svg.appendChild(MT.s('line', { x1: x, x2: x, y1: T - 10, y2: H - B + 6, class: 'axis' }));
      var t = MT.s('text', { x: x, y: H - 14, 'text-anchor': 'middle', class: 'axis-label' }); t.textContent = C.results.t[i]; svg.appendChild(t);
    });
    var people = pdocs().map(function (x) {
      var d = x.d;
      return { pid: x.pid, v: [d.checkin && d.checkin[field], d.t2 && d.t2[field], d.t3 && d.t3[field]].map(function (v) { return typeof v === 'number' && v >= 1 && v <= levels ? v : null; }) };
    }).filter(function (p) { return p.v.some(function (v) { return v !== null; }); });
    var n = people.length, step = (H - T - B) / (levels - 1);
    var spread = Math.min(0.42, 0.05 * n) * step;
    var lines = MT.s('g', { class: 'people' });
    people.forEach(function (p, rank) {
      var off = n > 1 ? (rank / (n - 1) - 0.5) * spread : 0;
      var g = MT.s('g', { class: 'person', 'data-pid': p.pid });
      var run = [];
      function flush() { if (run.length > 1) g.appendChild(MT.s('path', { d: smooth(run), class: 'traj' })); run = []; }
      p.v.forEach(function (v, i) { if (v === null) flush(); else run.push([xs[i], y(v) + off]); });
      flush();
      if (!g.querySelector('.traj')) p.v.forEach(function (v, i) { if (v !== null) g.appendChild(MT.s('circle', { cx: xs[i], cy: y(v) + off, class: 'traj-dot' })); });
      lines.appendChild(g);
    });
    svg.appendChild(lines);
    // the mean of those who answered at each point
    var means = [0, 1, 2].map(function (i) {
      var vs = people.map(function (p) { return p.v[i]; }).filter(function (v) { return v !== null; });
      return vs.length ? vs.reduce(function (a, b) { return a + b; }, 0) / vs.length : null;
    });
    var mp = [];
    means.forEach(function (m, i) { if (m !== null) mp.push([xs[i], y(m)]); });
    if (mp.length > 1) svg.appendChild(MT.s('path', { d: smooth(mp), class: 'mean-line' }));
    if (mp.length) {
      var last = mp[mp.length - 1], lastM = means.filter(function (m) { return m !== null; }).pop();
      svg.appendChild(MT.s('circle', { cx: last[0], cy: last[1], class: 'mean-dot' }));
      var mv = MT.s('text', { x: last[0] + 30, y: last[1] + 15, 'text-anchor': 'start', class: 'mean-val' });
      mv.textContent = lastM.toFixed(1);
      svg.appendChild(mv);
    }
    fig.appendChild(svg);
  }
  /* moments: each option as a count (figure) with a thin proportional stroke */
  function drawMoments(fig, caption) {
    fig.textContent = '';
    fig.appendChild(h('figcaption', { class: 'panel-title', text: C.results.moment }));
    var cnt = {}, max = 1;
    pdocs().forEach(function (x) { if (x.d.moment) cnt[x.d.moment] = (cnt[x.d.moment] || 0) + 1; });
    C.moment.options.forEach(function (o) { max = Math.max(max, cnt[o.id] || 0); });
    var list = h('ul', { class: 'moment-bars' });
    var prevGroup;
    C.moment.options.forEach(function (o) {
      var n = cnt[o.id] || 0;
      if (o.group !== prevGroup) {
        var gd = C.moment.groups.filter(function (x) { return x.id === o.group; })[0];
        list.appendChild(h('li', { class: 'moment-group' + (gd ? '' : ' moment-sep') }, gd ? [h('span', { text: gd.ja })] : []));
      }
      prevGroup = o.group;
      list.appendChild(h('li', { class: 'moment-row' + (n ? '' : ' is-zero'), 'data-moment': o.id }, [
        h('span', { class: 'bar-n num', text: String(n) }),
        MT.phr(h('span', { class: 'moment-label' }), o.ja),
        h('span', { class: 'bar-track' }, [h('span', { class: 'bar bar-a', style: 'width:' + (n / max * 100) + '%' })])
      ]));
    });
    fig.appendChild(list);
    if (caption) fig.appendChild(h('div', { class: 'panel-caption', text: caption }));
  }

  // sheet
  V.sheet = (function () {
    var el = sections.sheet;
    var box = h('div', { class: 'sheet-wrap' });
    var save = h('button', { type: 'button', class: 'btn sheet-save', 'data-act': 'save-png', text: C.sheet.save });
    save.addEventListener('click', function () { saveStageSheet(sheetLines()); });
    window.__mtSheetCanvas = function () { return stageSheetCanvas(sheetLines()); };   // tests / proof: the saved picture
    el.appendChild(box);
    if (!EMBED) { if (header) header.insertBefore(save, header.querySelector('.screen-nav')); else el.appendChild(save); }   // operator only: in the chrome, never in the picture
    var arrivedSheet = false;
    return { render: function () {
      var lines = sheetLines(), key = JSON.stringify(lines);
      if (key !== this.key) { this.key = key; box.textContent = ''; box.appendChild(stageSheet(lines)); }
      fitSheet();
      if (!arrivedSheet && !sections.sheet.hidden && lines.length) { arrivedSheet = true; sheetArrive(box.firstChild); }
    }, resize: function () { fitSheet(); } };
    function fitSheet() {
      var card = box.firstChild; if (!card || sections.sheet.hidden) return;
      // lines from 52 px down to 40 px (never smaller), until the sheet fits its rectangle (1600 × 700 stage px)
      var sv = sections.sheet, u = Math.min(sv.clientWidth / 1600, sv.clientHeight / 700) || 1, f = 52;
      card.style.fontSize = (f * u) + 'px';
      card.classList.remove('is-tight');
      var over = function () { return card.scrollHeight > box.clientHeight + 1 || card.scrollWidth > box.clientWidth + 1; };
      while (f > 40 && over()) { f -= 1; card.style.fontSize = (f * u) + 'px'; }
      if (over()) card.classList.add('is-tight');   // many long (wrapped) lines: closer leading, still 40 px
    }
    /* the stage's lyric sheet: light on the sky (no plate) — title, the class's lines in two columns, the credit.
       A long line breaks after the line's opening words and hangs. The take-home card (MT.sheetCard) is unchanged. */
    function stageSheet(lines) {
      var c = C.sheet;
      var list = h('ul', { class: 'ssheet-lines' + (lines.length > 5 ? ' is-two' : '') });
      list.style.setProperty('--rows', String(lines.length > 5 ? Math.ceil(lines.length / 2) : Math.max(1, lines.length)));
      if (!lines.length) list.appendChild(h('li', { class: 'ssheet-line', text: c.empty }));
      lines.forEach(function (l) {
        var p = MT.lineParts(l);
        list.appendChild(h('li', { class: 'ssheet-line' }, [h('span', { class: 'seg seg-pre', text: p.pre }), ' ', h('span', { class: 'ssheet-rest' }, [h('span', { class: 'seg seg-blank', text: p.blank + p.ga }), ' ', h('span', { class: 'seg seg-post', text: p.post })])]));
      });
      return h('div', { class: 'ssheet' }, [h('div', { class: 'ssheet-title', text: c.title }), list,
        h('div', { class: 'ssheet-credit' }, [h('span', { text: c.credit }), h('span', { class: 'num', text: C.date })])]);
    }
    /* the keepsake image: the same last picture (night ground, star trails, the nine lights joined above, the sheet as
       light), drawn on a canvas so it does not depend on WebGL; 1920 × 1080 at 2× */
    function saveStageSheet(lines) {
      var cv = stageSheetCanvas(lines);
      cv.toBlob(function (b) {
        var a = h('a', { href: URL.createObjectURL(b), download: C.sheet.fileName });
        document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
      }, 'image/png');
    }
    function stageSheetCanvas(lines) {
      var c = C.sheet, k = 2, W = 1920, H = 1080, tk = function (n, d) { return MT.token(n) || d; };   // colours and faces from theme.css tokens
      var cv = document.createElement('canvas'); cv.width = W * k; cv.height = H * k;
      var g = cv.getContext('2d'); g.scale(k, k);
      var ground = tk('--mt-stage-ground', ''), ink = tk('--mt-text', ''), amber = tk('--mt-cat-a', '');
      var gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, tk('--mt-png-sky-top', '')); gr.addColorStop(0.62, tk('--mt-png-sky-mid', '')); gr.addColorStop(1, tk('--mt-png-sky-low', ''));
      g.fillStyle = ground; g.fillRect(0, 0, W, H); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      // star trails: concentric arcs round a pole above the picture (deterministic)
      var px = 960, py = -900, seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
      g.lineCap = 'round';
      for (var i = 0; i < 420; i++) {
        var r = 950 + rnd() * 1500, a0 = Math.PI * (0.18 + rnd() * 0.64), len = 0.02 + rnd() * 0.09;
        var am = a0 + len / 2, mx = px + r * Math.cos(am), my = py + r * Math.sin(am), under = mx > 120 && mx < 1800 && my > 330 && my < 1010;
        g.strokeStyle = ink; g.globalAlpha = (0.05 + rnd() * 0.22) * (under ? 0.22 : 1); g.lineWidth = 0.6 + rnd() * 1.4;   // calm under the words
        g.beginPath(); g.arc(px, py, r, a0, a0 + len); g.stroke();
      }
      g.globalAlpha = 1;
      // the nine lights joined, a wide arc above the sheet (deck I3: x 510–1410, y 120–230)
      var pts = []; for (var j = 0; j < 9; j++) { var t = j / 8, ang = Math.PI * (1 - t); pts.push([960 + 450 * Math.cos(ang), 230 - 110 * Math.sin(ang)]); }
      g.strokeStyle = amber; g.globalAlpha = 0.45; g.lineWidth = 1.5; g.beginPath(); pts.forEach(function (p, q) { if (q) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.stroke();
      pts.forEach(function (p) {
        var rg = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], 26); rg.addColorStop(0, amber); rg.addColorStop(1, 'transparent');
        g.globalAlpha = 0.8; g.fillStyle = rg; g.beginPath(); g.arc(p[0], p[1], 26, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
        g.fillStyle = amber; g.beginPath(); g.arc(p[0], p[1], 4.5, 0, Math.PI * 2); g.fill();
      });
      // the sheet as light, in the deck's I3 rectangle (x 160–1760, y 300–1000)
      var fT = tk('--mt-font-sheet-title', ''), fL = tk('--mt-font-spoken', ''), fC = tk('--mt-font-text', ''), fN = tk('--mt-font-figures', '');
      g.fillStyle = ink; g.textBaseline = 'alphabetic'; g.shadowColor = ground; g.shadowBlur = 14;
      g.textAlign = 'center'; g.font = '700 72px ' + fT; g.fillText(c.title, 960, 300 + 80);
      var two = lines.length > 5, rows = two ? Math.ceil(lines.length / 2) : Math.max(1, lines.length), size = 52, colW = two ? 760 : 1500;
      var txt = lines.map(function (l) { return MT.lineText(l); });
      if (!lines.length) txt = [c.empty];
      function widest() { g.font = '600 ' + size + 'px ' + fL; return Math.max.apply(null, txt.map(function (t) { return g.measureText(t).width; })); }
      while (size > 36 && widest() > colW) size -= 1;
      var lh = Math.min(size * 1.75, (1000 - 470 - 80) / rows), y0 = 470 + size;
      var wl = widest(), x0 = two ? 960 - (wl * 2 + 64) / 2 : 960 - wl / 2;
      g.textAlign = 'left'; g.font = '600 ' + size + 'px ' + fL;
      txt.forEach(function (t, q) { var col = two ? Math.floor(q / rows) : 0, row = two ? q % rows : q; g.fillText(t, x0 + col * (wl + 64), y0 + row * lh); });
      g.textAlign = 'right'; g.font = '500 34px ' + fC; var ce = Math.min(1760, x0 + (two ? wl * 2 + 64 : wl));
      var dw = (g.font = '500 34px ' + fN, g.measureText(C.date).width);
      g.fillText(C.date, ce, 985); g.font = '500 34px ' + fC; g.fillText(c.credit, ce - dw - 34, 985);
      return cv;
    }
    function sheetArrive(sh) {
      if (!sh) return;
      anim(sh.querySelector('.ssheet-title'), [{ opacity: 0 }, { opacity: 1 }], { duration: 700 });
      var li = sh.querySelectorAll('.ssheet-line'), k = li.length || 1;
      Array.prototype.forEach.call(li, function (x, i) { anim(x, [{ opacity: 0, transform: 'translateY(0.25em)' }, { opacity: 1, transform: 'none' }], { duration: 600, delay: 400 + i * Math.round(900 / k) }); });
      anim(sh.querySelector('.ssheet-credit'), [{ opacity: 0 }, { opacity: 1 }], { duration: 600, delay: 1400 });
    }
  })();

  // setup
  V.setup = (function () {
    var el = sections.setup, S = C.setup;
    var last = store.get('mt.screen.last', null);
    var S0 = C.setup;
    var fbIn = h('input', { type: 'url', class: 'text-input', 'data-field': 'fb', placeholder: S0.fbPlaceholder, spellcheck: 'false' });
    fbIn.value = P.fb ? MT.fbForLink(P.fb) : (last && last.fb) || '';
    var baseIn = h('input', { type: 'url', class: 'text-input', 'data-field': 'base', spellcheck: 'false' });
    baseIn.value = effBase(last && last.base);
    var baseNote = LOCAL_PAGE ? MT.phr(h('p', { class: 'setup-note setup-local', 'data-note': 'local' }), C.stageOps.localPage) : null;
    var expIn = h('input', { type: 'number', min: '1', max: '99', class: 'text-input num', 'data-field': 'expected' });
    expIn.value = String(expected());
    function field(label, input) { return h('label', { class: 'setup-field' }, [h('span', { class: 'setup-label', text: label }), input]); }
    var btn = function (act, txt, fn, cls) { var b = h('button', { type: 'button', class: 'btn ' + (cls || ''), 'data-act': act, text: txt }); b.addEventListener('click', fn); return b; };
    var col1 = h('div', { class: 'setup-col' }), col2 = h('div', { class: 'setup-col' });
    el.appendChild(h('div', { class: 'setup-grid' }, [col1, col2]));

    col1.appendChild(h('h2', { class: 'setup-h', text: S.room }));
    var roomRow = h('div', { class: 'btn-row' }, [btn('new-room', S.newRoom, newRoom, 'btn-primary')]);
    if (last && last.r && last.r !== room) roomRow.appendChild(btn('reopen', S.reopen, function () { openRoom(last); }));
    col1.appendChild(roomRow);
    col1.appendChild(field(S.fbLabel, fbIn));
    col1.appendChild(field(S.baseLabel, baseIn));
    col1.appendChild(field(S.expectedLabel, expIn));
    col1.appendChild(h('div', { class: 'btn-row' }, [btn('save', S.save, saveSettings)]));
    var linkBox = h('div', { class: 'setup-links' });
    col1.appendChild(linkBox);

    var relayLine = h('div', { class: 'setup-status' });
    var testOut = h('span', { class: 'selftest-out num' });
    var secLine = h('div', { class: 'setup-status' });
    col2.appendChild(h('h2', { class: 'setup-h', text: S.relay }));
    col2.appendChild(relayLine);
    col2.appendChild(h('div', { class: 'btn-row' }, [btn('selftest', S.selftest, function () {
      testOut.textContent = '…';
      R.selfTest().then(function (r) { testOut.textContent = r.ok ? MT.fmt(S.selftestOk, { ms: r.totalMs }) : MT.fmt(S.selftestFail, { e: r.error }); testOut.setAttribute('data-ok', r.ok ? '1' : '0'); });
    }), testOut]));
    col2.appendChild(secLine);
    col2.appendChild(h('h2', { class: 'setup-h', text: S.steps }));
    var stepRow = h('div', { class: 'btn-row step-row' });
    MT.STEPS.forEach(function (s0) { stepRow.appendChild(btn('step-' + s0, C.screen.steps[s0], function () { setStep(s0); }, 'step-btn')); });
    col2.appendChild(stepRow);
    col2.appendChild(h('div', { class: 'btn-row' }, [
      btn('reveal', S.reveal, function () { setState({ reveal: Object.assign({}, st().reveal || {}, { vote: true }) }); }),
      btn('unreveal', S.unreveal, function () { setState({ reveal: Object.assign({}, st().reveal || {}, { vote: false }) }); }),
      btn('reset-results', S.resetResults, function () { setState({ reveal: Object.assign({}, st().reveal || {}, { results: 0 }) }); }),
      btn('verdict', S.verdict, function () { command('verdict', true); }),
      btn('unverdict', S.unverdict, function () { command('verdict', false); })
    ]));
    var demoOut = h('span', { class: 'setup-note' });
    col2.appendChild(h('div', { class: 'btn-row' }, [
      btn('demo', S.demo, function () { MT.demoFill(R, MT.DEMO_N, 'after', function (pl) { if (!presenterLine()) setState({ presenter: pl }); }); demoOut.textContent = S.demoDone; }), demoOut
    ]));
    var clearBox = h('div', { class: 'confirm', hidden: true, role: 'alertdialog' });
    var clearOut = h('span', { class: 'setup-note' });
    col2.appendChild(h('div', { class: 'btn-row' }, [
      btn('export', S.export, exportJson),
      btn('clear', S.clear, function () { clearBox.hidden = false; }), clearOut
    ]));
    MT.phr(clearBox, S.clearConfirm);
    clearBox.appendChild(h('div', { class: 'btn-row' }, [
      btn('clear-yes', S.clearYes, function () {
        clearBox.hidden = true;
        R.put('', null);
        store.del(orderKey()); store.del('mt.arrive.' + room);
        // the presenter's own line is part of the setup, not of the audience's answers: it goes straight back into
        // the emptied room. (It lives on this machine; the deck's embedded screen has its own storage and can only
        // read it from the room, so without this the line was silently gone until this page was reloaded.)
        var keep = store.get(PL_KEY, null), kept = !!(keep && typeof keep.blank === 'string' && keep.blank);
        if (kept) setState({ presenter: keep });
        clearOut.textContent = kept ? S.clearedKept : S.cleared;
      }, 'btn-primary'),
      btn('clear-no', S.clearNo, function () { clearBox.hidden = true; })
    ]));
    col2.appendChild(clearBox);
    col1.appendChild(h('h2', { class: 'setup-h', text: S.presenter }));
    var plIn = MT.textField({ max: C.line.max, label: S.presenter });
    var plCur = presenterLine();
    plIn.input.value = plCur ? plCur.blank : '';
    plIn.input.setAttribute('data-field', 'presenter');
    var plVerb = plCur ? plCur.verb : C.line.verbs[0];
    var plVb = C.line.verbs.map(function (v) { var b = h('button', { type: 'button', class: 'btn verb-btn', 'data-verb': v, 'aria-pressed': v === plVerb ? 'true' : 'false', text: v }); b.addEventListener('click', function () { plVerb = v; plVb.forEach(function (x) { x.setAttribute('aria-pressed', x.textContent === v ? 'true' : 'false'); }); }); return b; });
    var plOut = h('span', { class: 'setup-note' });
    var plWarn = h('p', { class: 'setup-warn diag', role: 'alert', 'data-warn': 'presenter', hidden: true });
    MT.phr(plWarn, S.presenterEmpty);
    col1.appendChild(h('div', { class: 'add-form presenter-form' }, [h('span', { class: 'line-pre', text: C.line.pre }), h('div', { class: 'field' }, [plIn.input, plIn.counter]), h('span', { class: 'line-ga', text: C.line.ga })].concat(plVb).concat([
      btn('presenter-save', S.presenterSave, function () {
        if (MT.anyComposing()) return;
        var b = plIn.value(), rec = b ? { blank: b, verb: plVerb } : null;
        store.set(PL_KEY, rec);
        setState({ presenter: rec });
        plOut.textContent = S.presenterSaved;
      }, 'btn-primary'), plOut])));
    col1.appendChild(MT.phr(h('p', { class: 'setup-note' }), S.presenterNote));
    col1.appendChild(plWarn);
    col2.appendChild(h('h2', { class: 'setup-h', text: S.lines }));
    col2.appendChild(addLineForm());
    var modList = h('ul', { class: 'mod-list' });
    col2.appendChild(modList);
    if (!room) { var nr = h('p', { class: 'setup-note' }); MT.phr(nr, S.noRoom); col1.appendChild(nr); }

    /* the operator's desk: the three things done before class, numbered; everything else below, secondary */
    (function arrangeDesk() {
      var k = Array.prototype.slice.call(col1.children), O = C.stageOps;
      // col1 as built: h2 room, room buttons, fb, base, expected, save, links, h2 presenter, presenter form, note, warn, [no room]
      var sec = function (n, title, kids) {
        return h('section', { class: 'desk-sec', 'data-desk': String(n) }, [h('h2', { class: 'setup-h desk-h' }, [h('span', { class: 'desk-n num', text: String(n) }), h('span', { text: title })])].concat(kids));
      };
      var noRoom = k[11] || null;
      var s1 = sec(1, O.deskRoom, [k[1], k[2], k[4], k[5], noRoom]);
      var s2 = sec(2, O.deskLine, [k[8], k[9], k[10]]);
      var s3 = sec(3, O.deskLinks, [k[3], baseNote, k[6]]);
      var more = h('details', { class: 'desk-more' }, [h('summary', { class: 'desk-more-h', text: O.deskMore }), col2]);
      more.open = true;
      el.textContent = '';
      el.appendChild(h('div', { class: 'desk' }, [h('div', { class: 'desk-main' }, [s1, s2, s3]), more]));
    })();

    function newRoom() {
      openRoom({ r: MT.randomId(22), k: MT.newKeyString(), fb: MT.normFb(fbIn.value) ? MT.fbForLink(MT.normFb(fbIn.value)) : '', base: effBase(baseIn.value.trim()) });
    }
    function openRoom(o) {
      var fb = o.fb ? MT.normFb(o.fb) : null;
      var rec = { r: o.r, k: o.k, fb: fb ? MT.fbForLink(fb) : '', base: effBase(o.base || baseIn.value.trim()), nt: o.nt || null, demo: !!o.demo };
      store.set('mt.screen.last', rec);
      location.hash = MT.buildHash({ r: rec.r, k: rec.k, fb: rec.fb, relay: fb || rec.demo ? null : 'ntfy', nt: rec.nt, demo: rec.demo, view: 'setup' });
      location.reload();
    }
    function saveSettings() {
      var e = Math.max(1, Math.min(99, Math.round(Number(expIn.value) || C.expectedDefault)));
      if (R && e !== expected()) setState({ expected: e });
      var fbNew = MT.normFb(fbIn.value);
      var rec = { r: room, k: P.k, fb: fbNew ? MT.fbForLink(fbNew) : '', base: effBase(baseIn.value.trim()), nt: P.nt, demo: P.demo };
      baseIn.value = rec.base;
      if (room && (fbNew || null) !== (P.fb || null)) { openRoom(rec); return; }
      if (room) store.set('mt.screen.last', rec);
      renderLinks();
      V.join.render(counts());
    }
    function renderLinks() {
      linkBox.textContent = '';
      if (!room) return;
      [[S.audience, audienceUrl()], [S.embed, embedUrl()]].forEach(function (x) {
        var out = h('input', { type: 'text', class: 'text-input link-out', readonly: true });
        out.value = x[1];
        var cp = btn('copy', S.copy, function () {
          out.select();
          var ok = function () { cp.textContent = S.copied; };
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(x[1]).then(ok, function () { try { document.execCommand('copy'); ok(); } catch (e) { /* ignore */ } });
          else { try { document.execCommand('copy'); ok(); } catch (e) { /* ignore */ } }
        });
        linkBox.appendChild(h('div', { class: 'setup-field' }, [h('span', { class: 'setup-label', text: x[0] }), h('div', { class: 'link-row' }, [out, cp])]));
      });
      var qr = h('div', { class: 'qr-box qr-small' }); qr.appendChild(MT.qrSvg(audienceUrl()));
      linkBox.appendChild(qr);
    }
    renderLinks();
    return { render: function (c) {
      var stt = R ? R.status : null;
      plWarn.hidden = !!presenterLine();
      if (document.activeElement !== plIn.input && !plIn.input.value && presenterLine()) plIn.input.value = presenterLine().blank;   // the field shows the line the room has
      var dsec = plWarn.closest && plWarn.closest('.desk-sec'); if (dsec) dsec.classList.toggle('is-empty', !presenterLine());
      plWarn.classList.toggle('is-urgent', !presenterLine() && !!(st().song && st().song.status));
      relayLine.textContent = mode + ' · ' + statusText();
      secLine.textContent = S.secure + ' : ' + (cryptoOk && window.isSecureContext ? S.yes : S.no);
      if (document.activeElement !== expIn) expIn.value = String(expected());
      // moderation list
      var hid = hiddenSet(), lines = allLines(), ord = orderedLines(false).map(function (l) { return l.id; });
      lines.sort(function (a, b) { var ia = ord.indexOf(a.id), ib = ord.indexOf(b.id); return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib); });
      var key = JSON.stringify([lines, st().hidden]);
      if (key === this.key) return; this.key = key;
      modList.textContent = '';
      lines.forEach(function (l) {
        var hidden = !!hid[l.id];
        var li = h('li', { class: 'mod-row' + (hidden ? ' is-hidden' : ''), 'data-line': l.id }, [
          MT.renderLine(h('span', { class: 'mod-text' }), l),
          l.src === 'manual' ? h('span', { class: 'tag', text: S.manualTag }) : null,
          l.src === 'presenter' ? h('span', { class: 'tag', text: S.presenter }) : null,
          hidden ? h('span', { class: 'tag', text: S.hiddenTag }) : null,
          btn(hidden ? 'show-line' : 'hide-line', hidden ? S.show : S.hide, function () {
            var list = (st().hidden || []).filter(function (x) { return x !== l.id; });
            if (!hidden) list.push(l.id);
            setState({ hidden: list });
          })
        ]);
        modList.appendChild(li);
      });
      void stt; void c;
    } };
  })();

  /* LINK GUARD: phone links are only ever made for an http(s) site. From file: (or any non-http origin) with no saved
     http(s) base, the base is the site's own public address (one constant, MT_PUBLIC_BASE); a saved non-http base is ignored. */
  // (MT_PUBLIC_BASE and LOCAL_PAGE are declared at the top of this file: the setup view reads them while it is built)
  function isHttp(u) { return /^https?:\/\/[^\/\s]+/i.test(String(u || '')); }
  function defaultBase() {
    if (LOCAL_PAGE) return MT_PUBLIC_BASE;
    var u = location.href.replace(/#.*$/, '').replace(/\?.*$/, '');
    return u.replace(/[^\/]*$/, '');
  }
  function effBase(b) { b = isHttp(b) ? String(b).trim() : defaultBase(); return /\/$/.test(b) ? b : b + '/'; }
  function linkBase() { var l = store.get('mt.screen.last', null); return effBase(l && l.r === room ? l.base : null); }
  function linkParams(extra) {
    var o = { r: room, k: P.k, fb: P.fb ? MT.fbForLink(P.fb) : null, relay: !P.fb && !P.demo ? 'ntfy' : null, nt: P.nt || null, demo: P.demo };
    for (var k in extra) o[k] = extra[k];
    return MT.buildHash(o);
  }
  function audienceUrl() { return room ? linkBase() + 'index.html' + linkParams({}) : ''; }
  function embedUrl() { return room ? linkBase() + 'screen.html' + linkParams({ embed: true, view: 'join' }) : ''; }
  function exportJson() {
    var blob = new Blob([JSON.stringify({ room: room, exported: Date.now(), data: data }, null, 2)], { type: 'application/json' });
    var a = h('a', { href: URL.createObjectURL(blob), download: 'mt-' + room + '.json' });
    document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 1000);
  }
  function statusText() {
    if (!R) return '';
    var s = C.screen.status;
    var t = mode === 'demo' ? s.demo : (!navigator.onLine ? s.offline : (R.status.connected ? s.ok : s.down));
    if (R.status.pending) t += ' · ' + MT.fmt(s.pending, { n: R.status.pending });
    return t;
  }

  /* ---------------- view switching / rendering ---------------- */
  /* DEMO ONLY (P.demo): whatever view is shown — after a jump, a reload or a tab — the nine demo phones have answered
     what it needs. Walking the steps in order keeps the live arrival (DemoAuto, 0/9 … 9/9); this only fills what is
     still missing: at once when the room's step is already there (nothing else will come), else after the arrival. */
  var DEMO_NEED = { checkin: 'checkin', songs: 'checkin', vote: 'vote', write: 'write', conductor: 'write', results: 'after', moments: 'after', sheet: 'after' };
  var demoTimer = null;
  function demoEnsure(v, now) {
    if (!P.demo || !R || !DEMO_NEED[v]) return;
    var need = DEMO_NEED[v], ni = MT.stepIndex(need);
    function fill() {
      if (!R || !DEMO_NEED[view]) return;
      need = DEMO_NEED[view]; ni = MT.stepIndex(need);
      // only a view that would be EMPTY is filled: if any phone has already answered at this level, the room is
      // being walked (or a test drives it) and nothing is added
      var lvl = Object.keys(MT.demoDoc(0, need)).length;
      if (Object.keys(data.p).some(function (k) { return Object.keys(data.p[k] || {}).length >= lvl; })) return;
      for (var i = 0; i < MT.DEMO_N; i++) {
        var pid = MT.demoPid(i), doc = MT.demoDoc(i, need), cur = data.p[pid];
        if (cur && Object.keys(cur).length >= Object.keys(doc).length) continue;   // never downgrade answers
        R.put('/p/' + pid, doc);
      }
      if (ni >= MT.stepIndex('write') && !presenterLine()) setState({ presenter: MT.demoPresenterLine() });
    }
    clearTimeout(demoTimer);
    if (now === true || (now !== false && MT.stepIndex(st().step || 'idle') >= ni)) fill(); else demoTimer = setTimeout(fill, 2600);
  }
  /* DEMO ONLY: the deck draws the class as nine lights from the check-in count. After a jump straight to a beat past
     section B no check-in view was ever shown, so demoEnsure had nothing to fill and the sky stayed without them until
     a tool view came up. The talk being past B is enough: the nine demo phones have checked in (only when nobody has
     answered yet: never over a walk, never in a real room). Called with the beat from setPos, and once without when
     the room is ready (the deck's first pos arrives before that). */
  var demoBeat = '';
  function demoPast(beat) {
    if (beat) demoBeat = beat;
    if (!P.demo || !R || !(demoBeat.charAt(0) >= 'C')) return;
    var lvl = Object.keys(MT.demoDoc(0, 'checkin')).length;
    if (Object.keys(data.p).some(function (k) { return Object.keys(data.p[k] || {}).length >= lvl; })) return;
    for (var i = 0; i < MT.DEMO_N; i++) R.put('/p/' + MT.demoPid(i), MT.demoDoc(i, 'checkin'));
  }
  function setView(v) {
    if (VIEWS.indexOf(v) < 0) return;
    view = v;
    demoEnsure(v);
    VIEWS.forEach(function (k) { sections[k].hidden = k !== v; if (navBtns[k]) navBtns[k].setAttribute('aria-current', k === v ? 'true' : 'false'); });
    document.body.setAttribute('data-view', v);
    if (v === 'conductor' || v === 'sheet') orderedLines(true);
    renderAll();
    if (V[v] && V[v].resize) V[v].resize();
  }
  var lastStatus = '';
  function renderAll() {
    var c = counts();
    VIEWS.forEach(function (k) { if (!sections[k].hidden && V[k]) V[k].render(c); });
    if (statusEl) { statusEl.textContent = statusText() + ' · ' + MT.fmt(C.screen.joined, { n: c.joined }); statusEl.setAttribute('data-connected', R && R.status.connected ? '1' : '0'); }
    document.body.setAttribute('data-step', st().step || 'idle');
    if (Sky) { Sky.update(); Sky.people(c); }
    var stat = { type: 'status', connected: !!(R && (R.status.connected || mode === 'demo')), joined: c.joined, counts: { checkin: c.checkin, vote: c.vote, line: c.line, t3: c.t3 } };
    var js = JSON.stringify(stat);
    if (js !== lastStatus) { lastStatus = js; post(stat); }
    scheduleData();
    scheduleAgg();
  }
  /* screen → deck: aggregated data for the control console (no participant ids, no line texts; never relayed) */
  function dataMessage() {
    var c = counts(), A = [0, 0, 0, 0, 0, 0, 0], B = [0, 0, 0, 0, 0, 0, 0], voters = 0, moments = {};
    C.moment.options.forEach(function (o) { moments[o.id] = 0; });
    var mood = [], ios = [];
    function num(v, max) { return typeof v === 'number' && v >= 1 && v <= max ? v : null; }
    pdocs().forEach(function (x) {
      var d = x.d, v = d.vote;
      if (v && (v.strong || v.weak)) { voters++; if (v.strong >= 1 && v.strong <= 7) A[v.strong - 1]++; if (v.weak >= 1 && v.weak <= 7) B[v.weak - 1]++; }
      if (d.moment && moments.hasOwnProperty(d.moment)) moments[d.moment]++;
      var m = [d.checkin && d.checkin.face, d.t2 && d.t2.face, d.t3 && d.t3.face].map(function (q) { return num(q, C.MOOD_LEVELS || 6); });
      var o = [d.checkin && d.checkin.circle, d.t2 && d.t2.circle, d.t3 && d.t3.circle].map(function (q) { return num(q, 7); });
      if (m.some(function (q) { return q !== null; })) mood.push(m);
      if (o.some(function (q) { return q !== null; })) ios.push(o);
    });
    return { type: 'data', n: expected(), joined: c.joined, songs: songTitles(), votes: { a: A, b: B, voters: voters }, mood: mood, ios: ios, moments: moments, lines: c.line + (presenterLine() && !hiddenSet().presenter ? 1 : 0), presenter: !!(presenterLine() && !hiddenSet().presenter) };   // lines = lines in the song (the presenter's included), as before
  }
  /* ---------- public aggregate for the phones (state.agg): counts always; class results only once the stage has shown them ---------- */
  function aggregate() {
    var c = counts(), rv = st().reveal || {}, m = dataMessage(), a = { j: c.joined, c: { ci: c.checkin, v: c.vote, l: c.line, t3: c.t3 }, songs: songTitles() };
    if (rv.vote) a.v = { a: m.votes.a, b: m.votes.b };
    var rs = rv.results || 0;
    if (rs >= 1) a.mood = m.mood;
    if (rs >= 2) a.ios = m.ios;
    if (rs >= 3) a.mom = m.moments;
    if (play && st().song && (st().song.status === 'started' || st().song.status === 'armed' || st().song.status === 'practice')) a.play = play;
    return a;
  }
  var aggTimer = null, aggPending = false;
  function scheduleAgg(soon) {
    if (!R) return;
    if (aggTimer) { aggPending = true; return; }
    aggTimer = setTimeout(function () {
      aggTimer = null;
      var a = aggregate();
      if (JSON.stringify(a) !== JSON.stringify(st().agg || null)) setState({ agg: a });
      if (aggPending) { aggPending = false; scheduleAgg(); }
    }, soon ? 60 : 400);
  }
  /* ---------- position of the talk (state.pos), from the deck's pos messages (or demo keys / test hook) ---------- */
  var BEATS = (window.MT_COMPANION && window.MT_COMPANION.BEATS) || [];
  var posTimer = null, posNext = null;
  function beatN(b) { var i = BEATS.indexOf(b); return i >= 0 ? i + 1 : 0; }
  function setPos(d) {
    if (!d || typeof d.beat !== 'string' || !/^[A-I]\d\.\d+$/.test(d.beat)) return;
    posNext = { beat: d.beat, n: typeof d.n === 'number' ? d.n : beatN(d.beat) };
    demoPast(d.beat);
    if (posTimer) return;
    posTimer = setTimeout(function () {
      posTimer = null;
      var p = posNext, cur = st().pos || {}, max = cur.max || null, maxN = cur.maxN || 0;
      if (!max || p.n > maxN) { max = p.beat; maxN = p.n; }
      if (cur.beat === p.beat && cur.max === max) return;
      setState({ pos: { beat: p.beat, n: p.n, max: max, maxN: maxN } });
    }, 250);
  }
  var lastData = '', dataTimer = null;
  function scheduleData() {
    if (!HAS_PARENT || dataTimer) return;
    dataTimer = setTimeout(function () { dataTimer = null; sendData(false); }, 300);
  }
  function sendData(force) {
    if (!HAS_PARENT) return;
    var m = dataMessage(), js = JSON.stringify(m);
    if (force || js !== lastData) { lastData = js; post(m); }
  }
  var rTimer = null;
  function scheduleRender() { if (rTimer) return; rTimer = setTimeout(function () { rTimer = null; renderAll(); }, 30); }

  /* ---------------- postMessage (deck → screen) ---------------- */
  window.addEventListener('message', function (e) {
    if (!HAS_PARENT || e.source !== window.parent) return;
    var d = e.data;
    if (!d || d.mt !== 1 || typeof d.type !== 'string') return;
    if (d.type === 'show') {
      if (d.view) setView(d.view);
      if (d.step) setStep(d.step);
    } else if (d.type === 'cmd') command(d.cmd, d.value);
    else if (d.type === 'pos') setPos(d);
  });
  function command(cmd, value) {
    switch (cmd) {
      case 'reveal': setState({ reveal: Object.assign({}, st().reveal || {}, { vote: true }) }); break;
      case 'advance': if (view === 'vote') setState({ reveal: Object.assign({}, st().reveal || {}, { vote: true }) }); else advance(); break;
      case 'start': cond.start(); break;
      case 'stop': cond.stop(); break;
      case 'practice': cond.practice(); break;
      case 'next': cond.next(); break;
      case 'prev': cond.prev(); break;
      case 'restart': cond.restart(); break;
      case 'data': sendData(true); break;
      case 'verdict': verdictShown = value !== false; renderAll(); break;
      case 'seats': if (typeof value === 'number') cond.changeSeats(value); break;
      case 'flip': cond.flipSeats(); break;
      case 'tempo': if (value === undefined || value === null) cond.toggleTempo(); else cond.setTempo(value); break;
    }
  }
  window.__mtCommand = command;

  /* ---------------- keys ---------------- */
  var ALWAYS_FWD = { Escape: 1, PageUp: 1, PageDown: 1 };
  window.addEventListener('keydown', function (e) {
    var t = e.target, tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.isComposing) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var k = e.key;
    if (ALWAYS_FWD[k]) { if (HAS_PARENT) { e.preventDefault(); post({ type: 'key', key: k }); } return; }
    if (view === 'conductor') {
      if (k === ' ' || k === 'Spacebar') { e.preventDefault(); cond.toggle(); }
      else if (k === 'ArrowRight') { e.preventDefault(); cond.next(); }
      else if (k === 'ArrowLeft') { e.preventDefault(); cond.prev(); }
      else if (k === 'r' || k === 'R') cond.restart();
      else if (k === 'p' || k === 'P') cond.practice();
      else if (k === 't' || k === 'T') cond.toggleTempo();
      else if (k === '[') cond.changeSeats(-1);
      else if (k === ']') cond.changeSeats(1);
      else if (k === 'f' || k === 'F') cond.flipSeats();
      return;
    }
    if (P.demo && !HAS_PARENT && (k === '.' || k === ',') && BEATS.length) {
      var ci = BEATS.indexOf((st().pos || {}).beat);
      setPos({ beat: BEATS[Math.max(0, Math.min(BEATS.length - 1, ci + (k === '.' ? 1 : -1)))] });
      return;
    }
    if (k === 'ArrowLeft' || k === 'ArrowRight' || k === ' ') {
      if (HAS_PARENT) { e.preventDefault(); post({ type: 'key', key: k }); }
      else if (view === 'results' && (k === 'ArrowRight' || k === ' ')) { e.preventDefault(); advance(); }
    }
  });

  var rz = null;
  window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { if (V[view] && V[view].resize) V[view].resize(); renderAll(); }, 80); });

  /* ---------------- start ---------------- */
  setView(view);
  post({ type: 'ready' });
  if (!room || !cryptoOk) return;
  MT.importKey(P.k).then(function (key) {
    var transport = MT.makeTransport({ demo: P.demo, fb: P.fb, nt: P.nt, room: room });
    var demoAuto = P.demo ? true : null;
    R = new MT.Room({ transport: transport, room: room, key: key, scope: 'room', outboxTag: 'screen',
      onChange: function (v) {
        data = v;
        if (v.state && v.state.seq > maxSeq) maxSeq = v.state.seq;
        if (v.state && v.state.tempo && v.state.tempo !== cond.bpm && v.state.tempo !== cond.pendingBpm) cond.setTempo(v.state.tempo);
        if (demoAuto && demoAuto.onState) demoAuto.onState(v.state);
        if (roomReady && !EMBED) { clearTimeout(keepTimer); keepTimer = setTimeout(keepPresenter, 700); }   // once things have settled
        // keep the phones' lyric sheet in sync while on sheet/end
        if (v.state && MT.stepIndex(v.state.step) >= MT.stepIndex('sheet')) {
          var sl = sheetLines();
          if (JSON.stringify(sl) !== JSON.stringify(v.state.sheet || [])) setState({ sheet: sl });
        }
        scheduleRender();
      },
      onStatus: function () { scheduleRender(); }
    });
    if (demoAuto) demoAuto = MT.DemoAuto(R, MT.DEMO_N, function (pl) { if (!presenterLine()) setState({ presenter: pl }); });
    window.__mt = { room: R, data: function () { return data; }, orderedLines: orderedLines, setView: setView, setStep: setStep, counts: counts, setPos: setPos, aggregate: aggregate, stateChars: stateChars, presenterLine: presenterLine };
    R.start();
    // apply state changes requested before the relay was ready (e.g. a deck "show" right after "ready")
    R.decode().then(function () {
      var q = queuedPatches; queuedPatches = []; q.forEach(function (pt) { setState(pt); });
      demoEnsure(view, false);   // a reload in demo mode lands on a view with its data (after the live arrival had its chance)
      demoPast();                // … and past section B the class has checked in, whatever view is (not) up
      // The presenter's line is put (back) into the room by keepPresenter, and only once the room itself has been
      // heard from. It used to be written right here, from the local mirror: with a stale mirror that wrote a whole
      // stale state (lower seq) over whatever the deck's screen had written since.
      roomReady = true;
      clearTimeout(keepTimer); keepTimer = setTimeout(keepPresenter, 700);
    });
    function wake() { if (document.visibilityState === 'visible') R.resync(); }
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', function () { R.resync(); });
    renderAll();
  });
})();
