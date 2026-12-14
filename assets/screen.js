/* screen.js — projector / embeddable screen. Views: setup, join, checkin, vote, write, conductor, results, sheet.
   postMessage interface for the deck. All wording from content.js. */
(function () {
  'use strict';
  var C = window.MT_CONTENT, h = MT.h, store = MT.store;
  MT.applyLang();
  document.title = C.session;
  var P = MT.parseHash(location.hash);
  var EMBED = P.embed;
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
    app.appendChild(header);
  }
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
    c.line = allLines().filter(function (l) { return !hid[l.id]; }).length;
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

  /* ---------------- state writes ---------------- */
  var queuedPatches = [];
  function setState(patch) {
    if (!R) { queuedPatches.push(patch); return; }   // commands that arrive before the relay is ready
    var cur = st();
    var nx = Object.assign({}, cur, patch);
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
    return { el: h('div', { class: 'counter-row' }, [txt, dots]), set: function (n, m) { txt.textContent = MT.fmt(label, { n: n, m: m }); MT.dots(dots, n, m); } };
  }

  /* ---------------- views ---------------- */
  var V = {};

  // join
  V.join = (function () {
    var el = sections.join;
    var qrBox = h('div', { class: 'qr-box' });
    var instr = MT.phr(h('div', { class: 'join-instr' }), C.screen.joinInstr);
    var cnt = h('div', { class: 'count join-count num' });
    var url = h('div', { class: 'join-url' });
    el.appendChild(h('div', { class: 'join-layout' }, [qrBox, h('div', { class: 'join-side' }, [instr, cnt, url])]));
    var lastUrl = null;
    return { render: function (c) {
      var u = audienceUrl();
      if (u && u !== lastUrl) { lastUrl = u; qrBox.textContent = ''; qrBox.appendChild(MT.qrSvg(u)); qrBox.setAttribute('data-url', u); url.textContent = u.replace(/#.*$/, ''); }
      cnt.textContent = MT.fmt(C.screen.joined, { n: c.joined });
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
      var li = h('li', { class: 'claim-row', 'data-claim': cl.id }, [
        h('div', { class: 'claim-text' }, [h('span', { class: 'claim-no num', text: String(cl.id) }), MT.bi(cl)]),
        vd,
        h('div', { class: 'claim-bars' }, [h('div', { class: 'bar-row' }, [h('span', { class: 'bar-track' }, [barA]), nA]), h('div', { class: 'bar-row' }, [h('span', { class: 'bar-track' }, [barB]), nB])])
      ]);
      rows[cl.id] = { barA: barA, barB: barB, nA: nA, nB: nB, vd: vd };
      list.appendChild(li);
    });
    el.appendChild(h('div', { class: 'vote-head' }, [ctr.el, legend]));
    el.appendChild(list);
    return { render: function (c) {
      ctr.set(c.vote, expected());
      var rev = !!(st().reveal && st().reveal.vote);
      el.classList.toggle('is-revealed', rev);
      el.classList.toggle('has-verdicts', verdictShown);
      var A = {}, B = {}, max = 1;
      pdocs().forEach(function (x) { var v = x.d.vote; if (!v) return; if (v.strong) A[v.strong] = (A[v.strong] || 0) + 1; if (v.weak) B[v.weak] = (B[v.weak] || 0) + 1; });
      C.claims.forEach(function (cl) { max = Math.max(max, A[cl.id] || 0, B[cl.id] || 0); });
      C.claims.forEach(function (cl) {
        var r = rows[cl.id], a = rev ? (A[cl.id] || 0) : 0, b = rev ? (B[cl.id] || 0) : 0;
        r.barA.style.width = (a / max * 100) + '%'; r.barB.style.width = (b / max * 100) + '%';
        r.nA.textContent = rev ? String(a) : ''; r.nB.textContent = rev ? String(b) : '';
        r.vd.textContent = verdictShown ? (C.VERDICTS[cl.id] || '') : '';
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
    el.appendChild(ctr.el); el.appendChild(h('div', { class: 'write-tools' }, [plus])); el.appendChild(box);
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
    onTempo: function (bpm) { if (st().tempo !== bpm) setState({ tempo: bpm }); }
  });
  window.__mtc = cond;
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
    return { render: function (c) {
      var n = (st().reveal && st().reveal.results) || 0;
      ctr.set(c.t3, expected());
      el.setAttribute('data-shown', String(n));
      [pMood, pIos, pMom].forEach(function (p, i) { p.classList.toggle('is-shown', i === n - 1); });
      var key = JSON.stringify([data.p, n, C.SHOW_ZH]);
      if (key === this.key) return; this.key = key;
      drawTrajectories(pMood, 'face', 5, C.results.mood);
      drawTrajectories(pIos, 'circle', 7, C.results.ios);
      drawMoments(pMom, C.results.caption);
    } };
  })();
  // moments: the moment bars alone
  V.moments = (function () {
    var el = sections.moments, fig = h('figure', { class: 'result-panel is-shown moments-panel' });
    el.appendChild(fig);
    return { render: function () { var key = JSON.stringify(data.p); if (key === this.key) return; this.key = key; drawMoments(fig); } };
  })();
  function advance() { var n = (st().reveal && st().reveal.results) || 0; if (n < 3) setState({ reveal: Object.assign({}, st().reveal || {}, { results: n + 1 }) }); }

  function drawTrajectories(fig, field, levels, title) {
    fig.textContent = '';
    fig.appendChild(h('figcaption', { class: 'panel-title', text: title }));
    var W = 300, H = 330, L = 70, Rr = 40, T = 14, B = 32;
    var svg = MT.s('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'chart', role: 'img', 'aria-label': title, preserveAspectRatio: 'xMidYMid meet' });
    var xs = [0, 1, 2].map(function (i) { return L + i * (W - L - Rr) / 2; });
    function y(v) { return T + (levels - v) * (H - T - B) / (levels - 1); }
    for (var lv = 1; lv <= levels; lv++) {
      svg.appendChild(MT.s('line', { x1: L, x2: W - Rr, y1: y(lv), y2: y(lv), class: 'grid' }));
      var mark = field === 'face' ? MT.face(lv - 1) : MT.iosPair(lv - 1, false);
      var sz = field === 'face' ? 20 : 30;
      mark.setAttribute('x', 4); mark.setAttribute('y', y(lv) - sz / 2 / (field === 'face' ? 1 : 1.6)); mark.setAttribute('width', sz); mark.setAttribute('height', field === 'face' ? sz : sz / 1.6);
      mark.setAttribute('class', (mark.getAttribute('class') || '') + ' axis-mark');
      svg.appendChild(mark);
    }
    xs.forEach(function (x, i) {
      svg.appendChild(MT.s('line', { x1: x, x2: x, y1: T, y2: H - B, class: 'axis' }));
      var t = MT.s('text', { x: x, y: H - 8, 'text-anchor': 'middle', class: 'axis-label' }); t.textContent = C.results.t[i]; svg.appendChild(t);
    });
    var people = pdocs().map(function (x) {
      var d = x.d;
      return { pid: x.pid, v: [d.checkin && d.checkin[field], d.t2 && d.t2[field], d.t3 && d.t3[field]].map(function (v) { return typeof v === 'number' && v >= 1 && v <= levels ? v : null; }) };
    }).filter(function (p) { return p.v.some(function (v) { return v !== null; }); });
    var n = people.length, step = (H - T - B) / (levels - 1);
    var spread = Math.min(0.5, 0.06 * n) * step;
    people.forEach(function (p, rank) {
      var off = n > 1 ? (rank / (n - 1) - 0.5) * spread : 0;
      var g = MT.s('g', { class: 'person', 'data-pid': p.pid });
      for (var i = 0; i < 2; i++) if (p.v[i] !== null && p.v[i + 1] !== null) g.appendChild(MT.s('line', { x1: xs[i], y1: y(p.v[i]) + off, x2: xs[i + 1], y2: y(p.v[i + 1]) + off, class: 'traj' }));
      p.v.forEach(function (v, i) { if (v !== null) g.appendChild(MT.s('circle', { cx: xs[i], cy: y(v) + off, class: 'traj-dot' })); });
      svg.appendChild(g);
    });
    fig.appendChild(svg);
  }
  function drawMoments(fig, caption) {
    fig.textContent = '';
    fig.appendChild(h('figcaption', { class: 'panel-title', text: C.results.moment }));
    if (caption) fig.appendChild(h('div', { class: 'panel-caption', text: caption }));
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
      list.appendChild(h('li', { class: 'moment-row', 'data-moment': o.id }, [
        MT.phr(h('span', { class: 'moment-label' }), o.ja),
        h('span', { class: 'bar-row' }, [h('span', { class: 'bar-track' }, [h('span', { class: 'bar bar-a', style: 'width:' + (n / max * 100) + '%' })]), h('span', { class: 'bar-n num', text: String(n) })])
      ]));
    });
    fig.appendChild(list);
  }

  // sheet
  V.sheet = (function () {
    var el = sections.sheet;
    var box = h('div', { class: 'sheet-wrap' });
    var save = h('button', { type: 'button', class: 'btn sheet-save', 'data-act': 'save-png', text: C.sheet.save });
    save.addEventListener('click', function () { MT.saveSheetPng(sheetLines()); });
    el.appendChild(box);
    if (!EMBED) el.appendChild(save);
    return { render: function () {
      var lines = sheetLines(), key = JSON.stringify(lines);
      if (key !== this.key) { this.key = key; box.textContent = ''; box.appendChild(MT.sheetCard(lines)); }
      fitSheet();
    }, resize: function () { fitSheet(); } };
    function fitSheet() { var card = box.firstChild; if (card && !sections.sheet.hidden) MT.fit(card, parseFloat(getComputedStyle(box).fontSize) || 24, 6, box); }
  })();

  // setup
  V.setup = (function () {
    var el = sections.setup, S = C.setup;
    var last = store.get('mt.screen.last', null);
    var S0 = C.setup;
    var fbIn = h('input', { type: 'url', class: 'text-input', 'data-field': 'fb', placeholder: S0.fbPlaceholder, spellcheck: 'false' });
    fbIn.value = P.fb ? MT.fbForLink(P.fb) : (last && last.fb) || '';
    var baseIn = h('input', { type: 'url', class: 'text-input', 'data-field': 'base', spellcheck: 'false' });
    baseIn.value = (last && last.base) || defaultBase();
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
      btn('demo', S.demo, function () { MT.demoFill(R, MT.DEMO_N, 'after', true); demoOut.textContent = S.demoDone; }), demoOut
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
        clearOut.textContent = S.cleared;
      }, 'btn-primary'),
      btn('clear-no', S.clearNo, function () { clearBox.hidden = true; })
    ]));
    col2.appendChild(clearBox);
    col2.appendChild(h('h2', { class: 'setup-h', text: S.lines }));
    col2.appendChild(addLineForm());
    var modList = h('ul', { class: 'mod-list' });
    col2.appendChild(modList);
    if (!room) { var nr = h('p', { class: 'setup-note' }); MT.phr(nr, S.noRoom); col1.appendChild(nr); }

    function newRoom() {
      openRoom({ r: MT.randomId(22), k: MT.newKeyString(), fb: MT.normFb(fbIn.value) ? MT.fbForLink(MT.normFb(fbIn.value)) : '', base: baseIn.value.trim() });
    }
    function openRoom(o) {
      var fb = o.fb ? MT.normFb(o.fb) : null;
      var rec = { r: o.r, k: o.k, fb: fb ? MT.fbForLink(fb) : '', base: o.base || baseIn.value.trim(), nt: o.nt || null, demo: !!o.demo };
      store.set('mt.screen.last', rec);
      location.hash = MT.buildHash({ r: rec.r, k: rec.k, fb: rec.fb, relay: fb || rec.demo ? null : 'ntfy', nt: rec.nt, demo: rec.demo, view: 'setup' });
      location.reload();
    }
    function saveSettings() {
      var e = Math.max(1, Math.min(99, Math.round(Number(expIn.value) || C.expectedDefault)));
      if (R && e !== expected()) setState({ expected: e });
      var fbNew = MT.normFb(fbIn.value);
      var rec = { r: room, k: P.k, fb: fbNew ? MT.fbForLink(fbNew) : '', base: baseIn.value.trim(), nt: P.nt, demo: P.demo };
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

  function defaultBase() {
    var u = location.href.replace(/#.*$/, '').replace(/\?.*$/, '');
    return u.replace(/[^\/]*$/, '');
  }
  function linkBase() { var l = store.get('mt.screen.last', null); var b = (l && l.r === room && l.base) || defaultBase(); return /\/$/.test(b) ? b : b + '/'; }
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
  function setView(v) {
    if (VIEWS.indexOf(v) < 0) return;
    view = v;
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
    var stat = { type: 'status', connected: !!(R && (R.status.connected || mode === 'demo')), joined: c.joined, counts: { checkin: c.checkin, vote: c.vote, line: c.line, t3: c.t3 } };
    var js = JSON.stringify(stat);
    if (js !== lastStatus) { lastStatus = js; post(stat); }
    scheduleData();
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
      var m = [d.checkin && d.checkin.face, d.t2 && d.t2.face, d.t3 && d.t3.face].map(function (q) { return num(q, 5); });
      var o = [d.checkin && d.checkin.circle, d.t2 && d.t2.circle, d.t3 && d.t3.circle].map(function (q) { return num(q, 7); });
      if (m.some(function (q) { return q !== null; })) mood.push(m);
      if (o.some(function (q) { return q !== null; })) ios.push(o);
    });
    return { type: 'data', n: expected(), joined: c.joined, songs: songTitles(), votes: { a: A, b: B, voters: voters }, mood: mood, ios: ios, moments: moments, lines: c.line };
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
        // keep the phones' lyric sheet in sync while on sheet/end
        if (v.state && MT.stepIndex(v.state.step) >= MT.stepIndex('sheet')) {
          var sl = sheetLines();
          if (JSON.stringify(sl) !== JSON.stringify(v.state.sheet || [])) setState({ sheet: sl });
        }
        scheduleRender();
      },
      onStatus: function () { scheduleRender(); }
    });
    if (demoAuto) demoAuto = MT.DemoAuto(R, MT.DEMO_N);
    window.__mt = { room: R, data: function () { return data; }, orderedLines: orderedLines, setView: setView, setStep: setStep, counts: counts };
    R.start();
    // apply state changes requested before the relay was ready (e.g. a deck "show" right after "ready")
    R.decode().then(function () { var q = queuedPatches; queuedPatches = []; q.forEach(function (pt) { setState(pt); }); });
    function wake() { if (document.visibilityState === 'visible') R.resync(); }
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', function () { R.resync(); });
    renderAll();
  });
})();
