/* phone.js — audience page logic. All wording comes from content.js. */
(function () {
  'use strict';
  var C = window.MT_CONTENT, h = MT.h;
  MT.applyLang();
  document.title = C.session;

  var app = document.getElementById('app');
  var P = MT.parseHash(location.hash);

  function diag(msg) {
    app.textContent = '';
    app.appendChild(h('main', { class: 'phone-main' }, [MT.phr(h('p', { class: 'diag', role: 'alert' }), msg)]));
  }
  if (!P.r || !P.k || !MT.keyValid(P.k)) { diag(C.screen.badlink); return; }
  if (!MT.cryptoAvailable()) { diag(C.screen.nocrypto); return; }

  var room = P.r, store = MT.store;
  var WATCH = P.raw && P.raw.watch === '1';            // presenter's rehearsal view: nothing is sent, not counted
  var COMP = null;                                     // the companion (resume); null = the classic tab page
  var pidKey = 'mt.pid.' + room + (WATCH ? '.watch' : '');   // the watch link keeps its own keys for everything
  var pid = store.get(pidKey);
  if (!MT.PID_RE.test(pid || '')) { pid = MT.randomId(16); store.set(pidKey, pid); }
  var docKey = 'mt.doc.' + room + (WATCH ? '.watch' : ''), subKey = 'mt.subm.' + room + (WATCH ? '.watch' : ''), draftKey = 'mt.draft.' + room + (WATCH ? '.watch' : '');
  var drafts = store.get(draftKey, {}) || {};
  function saveDraft(k, v) { drafts[k] = v; store.set(draftKey, drafts); }
  var doc = store.get(docKey) || { joined: Date.now() };
  var subm = store.get(subKey, {}) || {};   // section -> 'sent' | 'skipped'
  var step = 'idle', view = null, sheetLines = [];
  var R = null;

  /* ---------------- skeleton ---------------- */
  var TABS = ['checkin', 'vote', 'write', 'after', 'handout'];
  var TAB_STEP = { checkin: 'checkin', vote: 'vote', write: 'write', after: 'after', handout: null };
  var header = h('header', { class: 'phone-header' });
  header.appendChild(h('div', { class: 'session-name', text: C.session }));
  var tabbar = h('nav', { class: 'tabs', role: 'tablist' });
  var tabBtns = {};
  TABS.forEach(function (t) {
    var b = h('button', { class: 'tab', type: 'button', role: 'tab', 'data-tab': t, onclick: function () { if (!b.disabled) go(t, true); } }, [MT.bi(C.tabs[t]), h('span', { class: 'tab-mark', 'aria-hidden': 'true' })]);
    tabBtns[t] = b; tabbar.appendChild(b);
  });
  header.appendChild(tabbar);
  var main = h('main', { class: 'phone-main' });
  var footer = h('footer', { class: 'phone-footer' }, [MT.bi(C.privacy, 'privacy')]);
  var toast = h('div', { class: 'toast', role: 'status', hidden: true });
  app.appendChild(header); app.appendChild(main); app.appendChild(footer); app.appendChild(toast);

  var sections = {};
  function section(name) { var el = h('section', { class: 'view view-' + name, 'data-view': name, hidden: true }); sections[name] = el; main.appendChild(el); return el; }

  /* ---------------- components ---------------- */
  function radioGroup(opts) {
    // opts: {label, items:[{render()}], value, onChange, cls}
    var g = h('div', { class: 'choices ' + (opts.cls || ''), role: 'radiogroup', 'aria-label': opts.label || null });
    var btns = opts.items.map(function (it, i) {
      var b = h('button', { type: 'button', role: 'radio', class: 'choice', 'aria-checked': 'false', 'aria-label': it.aria || null, 'data-i': i }, [it.render()]);
      b.addEventListener('click', function () { set(cur === it.value ? null : it.value); opts.onChange(cur); });
      g.appendChild(b);
      return b;
    });
    var cur = null;
    function set(v) {
      cur = v === undefined ? null : v;
      btns.forEach(function (b, i) { var on = opts.items[i].value === cur; b.setAttribute('aria-checked', on ? 'true' : 'false'); b.classList.toggle('is-selected', on); });
    }
    set(opts.value);
    return { el: g, set: set, get: function () { return cur; } };
  }
  function faceGroup(val, onChange) {
    var n = C.MOOD_LEVELS || 6, order = []; for (var k = n - 1; k >= 0; k--) order.push(k);   // happiest at the left
    return radioGroup({ cls: 'faces', value: val, onChange: onChange, items: order.map(function (i) {
      return { value: i + 1, aria: C.mood.labels[i], render: function () { return MT.face(i); } };
    }) });
  }
  function iosGroup(val, onChange) {
    return radioGroup({ cls: 'ios', value: val, onChange: onChange, items: C.IOS_PAIRS.map(function (_, i) {
      return { value: i + 1, aria: C.ios.labels[i], render: function () { return MT.iosPair(i, true); } };
    }) });
  }
  var textField = MT.textField, anyComposing = MT.anyComposing;

  function statusLine(sec) {
    var el = h('p', { class: 'send-status', role: 'status', 'aria-live': 'polite', 'data-sec': sec });
    statusEls.push({ el: el, sec: sec });
    return el;
  }
  var statusEls = [];
  function actions(sec, onSubmit) {
    var sub = h('button', { type: 'button', class: 'btn btn-primary', 'data-act': 'submit', text: C.submit });
    var skip = h('button', { type: 'button', class: 'btn', 'data-act': 'skip', text: C.skip });
    sub.addEventListener('click', function () { if (anyComposing()) return; onSubmit(); });
    skip.addEventListener('click', function () { if (anyComposing()) return; subm[sec] = subm[sec] === 'sent' ? 'sent' : 'skipped'; store.set(subKey, subm); renderStatus(); if (COMP) compCall(function () { COMP.refresh(); }); else nextTab(sec); });
    return h('div', { class: 'actions', 'data-layer': 'sticky' }, [h('div', { class: 'actions-row' }, [sub, skip]), statusLine(sec)]);
  }
  function q(obj) { return h('h2', { class: 'q' }, [MT.bi(obj)]); }

  /* ---------------- data / sending ---------------- */
  function saveDoc(sec) {
    doc.ts = Date.now();
    store.set(docKey, doc);
    if (sec) { subm[sec] = 'sent'; store.set(subKey, subm); }
    if (R && !WATCH) R.put('/p/' + pid, doc);
    renderStatus();
    if (COMP) compCall(function () { COMP.refresh(); });
  }
  function renderStatus() {
    var pend = !WATCH && R && R.isPending('/p/' + pid), failing = !WATCH && R && R.status.failing;
    statusEls.forEach(function (s) {
      var st = subm[s.sec], txt = '', cls = '';
      if (st === 'sent') {
        if (pend && failing) { txt = C.failed; cls = 'is-failed'; }
        else if (pend) { txt = C.sending; cls = 'is-sending'; }
        else { txt = C.sent; cls = 'is-sent'; }
      } else if (st === 'skipped') { txt = C.skipped; cls = 'is-skipped'; }
      MT.phr(s.el, txt);
      s.el.className = 'send-status ' + cls;
    });
    TABS.forEach(function (t) {
      var sec = t === 'write' ? 'write' : t === 'after' ? 'after' : t;
      tabBtns[t].classList.toggle('tab-done', subm[sec] === 'sent');
      tabBtns[t].lastChild.textContent = subm[sec] === 'sent' ? C.tabDoneMark : '';
    });
  }

  /* ---------------- views ---------------- */
  // idle / song
  section('idle').appendChild(h('div', { class: 'big-msg' }, [MT.bi(C.idle)]));
  section('song').appendChild(h('div', { class: 'big-msg' }, [MT.bi(C.song)]));

  // checkin
  (function () {
    var el = section('checkin');
    var ci = doc.checkin || {};
    var fg = faceGroup(ci.face, function () {});
    var ig = iosGroup(ci.circle, function () {});
    var tf = textField({ max: C.songMax, value: drafts.song !== undefined ? drafts.song : (ci.song || ''), label: MT.plain(C.songQ.ja), onInput: function (v) { saveDraft('song', v); } });
    el.appendChild(h('div', { class: 'block' }, [q(C.mood.q), fg.el]));
    el.appendChild(h('div', { class: 'block' }, [q(C.ios.q), ig.el]));
    el.appendChild(h('div', { class: 'block' }, [q(C.songQ), h('div', { class: 'field' }, [tf.input, tf.counter])]));
    el.appendChild(actions('checkin', function () {
      doc.checkin = { face: fg.get(), circle: ig.get(), song: tf.value() || null };
      tf.input.value = doc.checkin.song || '';
      saveDoc('checkin');
    }));
    el._fields = [tf];
  })();

  // vote
  (function () {
    var el = section('vote');
    var v = doc.vote || {};
    var a = v.strong || null, b = v.weak || null;
    var sumA = h('span', { class: 'pick-value' }), sumB = h('span', { class: 'pick-value' });
    var summary = h('div', { class: 'vote-summary' }, [
      h('div', { class: 'pick-row cat-a' }, [h('span', { class: 'cat-mark cat-mark-a', 'aria-hidden': 'true' }), MT.bi(C.vote.a, 'pick-label'), sumA]),
      h('div', { class: 'pick-row cat-b' }, [h('span', { class: 'cat-mark cat-mark-b', 'aria-hidden': 'true' }), MT.bi(C.vote.b, 'pick-label'), sumB])
    ]);
    var rows = [];
    var list = h('ol', { class: 'claims' });
    C.claims.forEach(function (cl) {
      var bA = h('button', { type: 'button', class: 'seg-btn seg-a', 'aria-pressed': 'false', 'data-claim': cl.id, 'data-cat': 'a' }, [h('span', { class: 'cat-mark cat-mark-a', 'aria-hidden': 'true' }), MT.phr(h('span', { class: 'seg-label' }), C.vote.aShort)]);
      var bB = h('button', { type: 'button', class: 'seg-btn seg-b', 'aria-pressed': 'false', 'data-claim': cl.id, 'data-cat': 'b' }, [h('span', { class: 'cat-mark cat-mark-b', 'aria-hidden': 'true' }), MT.phr(h('span', { class: 'seg-label' }), C.vote.bShort)]);
      bA.addEventListener('click', function () { a = a === cl.id ? null : cl.id; if (b === a) b = null; paint(); });
      bB.addEventListener('click', function () { b = b === cl.id ? null : cl.id; if (a === b) a = null; paint(); });
      var li = h('li', { class: 'claim-row', 'data-claim': cl.id }, [
        h('div', { class: 'claim-text' }, [h('span', { class: 'claim-no num', text: String(cl.id) }), MT.bi(cl)]),
        h('div', { class: 'seg-group' }, [bA, bB])
      ]);
      rows.push({ id: cl.id, li: li, bA: bA, bB: bB });
      list.appendChild(li);
    });
    function claimName(id) { var c = C.claims.filter(function (x) { return x.id === id; })[0]; return c ? id + '. ' + MT.plain(c.ja) : C.vote.none; }
    function paint() {
      rows.forEach(function (r) {
        r.bA.setAttribute('aria-pressed', a === r.id ? 'true' : 'false');
        r.bB.setAttribute('aria-pressed', b === r.id ? 'true' : 'false');
        r.li.classList.toggle('is-a', a === r.id); r.li.classList.toggle('is-b', b === r.id);
      });
      sumA.textContent = claimName(a); sumB.textContent = claimName(b);
      sumA.classList.toggle('is-none', !a); sumB.classList.toggle('is-none', !b);
    }
    paint();
    el.appendChild(h('div', { class: 'block' }, [q(C.vote.q), summary]));
    el.appendChild(list);
    el.appendChild(actions('vote', function () { doc.vote = { strong: a, weak: b }; saveDoc('vote'); }));
  })();

  // write (T2 + line)
  (function () {
    var el = section('write');
    var t2 = doc.t2 || {}, ln = doc.line || {};
    var fg = faceGroup(t2.face, function () {}), ig = iosGroup(t2.circle, function () {});
    var tf = textField({ max: C.line.max, value: drafts.line !== undefined ? drafts.line : (ln.blank || ''), label: MT.plain(C.line.q.ja), onInput: function (v) { saveDraft('line', v); } });
    var verb = radioGroup({ cls: 'verbs', value: ln.verb || C.line.verbs[0], onChange: function (v) { if (!v) verb.set(C.line.verbs[0]); }, items: C.line.verbs.map(function (v) {
      return { value: v, render: function () { return h('span', { text: v }); } };
    }) });
    el.appendChild(h('div', { class: 'block' }, [q(C.mood.qAgain), fg.el]));
    el.appendChild(h('div', { class: 'block' }, [q(C.ios.qAgain), MT.phr(h('p', { class: 'q-note' }), C.ios.q.ja), ig.el]));
    el.appendChild(h('div', { class: 'block block-line' }, [
      q(C.line.q),
      h('div', { class: 'line-compose' }, [
        h('span', { class: 'line-pre', text: C.line.pre }),
        h('div', { class: 'field field-line' }, [tf.input, tf.counter]),
        h('span', { class: 'line-tail' }, [h('span', { class: 'line-ga', text: C.line.ga }), verb.el])
      ]),
      h('ul', { class: 'helper notes' }, C.line.notes.map(function (n) { return h('li', null, [MT.bi(n)]); }))
    ]));
    el.appendChild(actions('write', function () {
      doc.t2 = { face: fg.get(), circle: ig.get() };
      var blank = tf.value();
      tf.input.value = blank;
      doc.line = { blank: blank, verb: verb.get() || C.line.verbs[0] };
      saveDoc('write');
    }));
  })();

  // after (T3 + moment) + sheet
  var sheetBox;
  (function () {
    var el = section('after');
    sheetBox = h('div', { class: 'block sheet-box', hidden: true });
    el.appendChild(sheetBox);
    var t3 = doc.t3 || {};
    var fg = faceGroup(t3.face, function () {}), ig = iosGroup(t3.circle, function () {});
    var validMoment = C.moment.options.some(function (o) { return o.id === doc.moment; }) ? doc.moment : null;
    var mg = radioGroup({ cls: 'moments', value: validMoment, onChange: function () {}, items: C.moment.options.map(function (o) {
      return { value: o.id, aria: MT.plain(o.ja), render: function () { return MT.bi(o); } };
    }) });
    // group headings: moments about other people / about the sound (the last option has no group)
    var prevGroup;
    Array.prototype.slice.call(mg.el.querySelectorAll('[role=radio]')).forEach(function (btn, i) {
      var g = C.moment.options[i].group;
      if (g !== prevGroup) {
        var gd = C.moment.groups.filter(function (x) { return x.id === g; })[0];
        mg.el.insertBefore(gd ? h('div', { class: 'choice-group', role: 'presentation' }, [MT.bi(gd)]) : h('div', { class: 'choice-group choice-sep', role: 'presentation' }), btn);
      }
      prevGroup = g;
    });
    el.appendChild(h('div', { class: 'block' }, [q(C.mood.qAgain), fg.el]));
    el.appendChild(h('div', { class: 'block' }, [q(C.ios.qAgain), MT.phr(h('p', { class: 'q-note' }), C.ios.q.ja), ig.el]));
    el.appendChild(h('div', { class: 'block' }, [q(C.moment.q), mg.el]));
    el.appendChild(actions('after', function () { doc.t3 = { face: fg.get(), circle: ig.get() }; doc.moment = mg.get(); saveDoc('after'); }));
  })();
  function renderSheet() {
    var show = MT.stepIndex(step) >= MT.stepIndex('sheet');
    sheetBox.hidden = !show;
    if (!show) return;
    sheetBox.textContent = '';
    sheetBox.appendChild(MT.sheetCard(sheetLines));
    sheetBox.appendChild(h('p', { class: 'thanks' }, [MT.bi(C.sheet.thanks)]));
    sheetBox.appendChild(h('p', { class: 'handout-link' }, [h('a', { href: 'handout.html#after', target: '_blank', rel: 'noopener', class: 'btn link-btn', 'data-act': 'handout-link', text: C.handoutLink })]));
  }

  // handout: locked until step `sheet`; once opened it stays readable on this phone
  var handoutKey = 'mt.handout.' + room, handoutShown = null;
  section('handout');
  function renderHandout() {
    if (COMP) return;
    var open = MT.stepIndex(step) >= MT.stepIndex('sheet') || !!store.get(handoutKey);
    if (open && MT.stepIndex(step) >= MT.stepIndex('sheet')) store.set(handoutKey, 1);
    if (open === handoutShown) return;
    handoutShown = open;
    var el = sections.handout;
    el.textContent = '';
    el.setAttribute('data-locked', open ? '0' : '1');
    if (open) MT.renderHandout(el);
    else el.appendChild(h('div', { class: 'big-msg handout-locked' }, [MT.bi(C.handoutLocked)]));
  }

  /* ---------------- navigation ---------------- */
  var ORDER = ['checkin', 'vote', 'write', 'after'];
  function stepView(st) {
    return { idle: 'idle', checkin: 'checkin', vote: 'vote', write: 'write', song: 'song', after: 'after', sheet: 'after', end: 'after' }[st] || 'idle';
  }
  function tabEnabled(t) { return !TAB_STEP[t] || MT.stepIndex(step) >= MT.stepIndex(TAB_STEP[t]); }
  function go(v, user) {
    view = v;
    if (COMP) { document.body.setAttribute('data-view', v); document.body.setAttribute('data-step', step); return; }
    Object.keys(sections).forEach(function (k) { sections[k].hidden = k !== v; });
    TABS.forEach(function (t) {
      tabBtns[t].disabled = !tabEnabled(t);
      tabBtns[t].setAttribute('aria-disabled', tabBtns[t].disabled ? 'true' : 'false');
      tabBtns[t].setAttribute('aria-selected', t === v ? 'true' : 'false');
      tabBtns[t].title = tabBtns[t].disabled ? C.tabLocked : '';
    });
    document.body.setAttribute('data-view', v);
    document.body.setAttribute('data-step', step);
    if (user) hideToast();
    window.scrollTo(0, 0);
  }
  function nextTab(sec) {
    var i = ORDER.indexOf(sec);
    var nxt = ORDER[i + 1];
    if (nxt && tabEnabled(nxt)) go(nxt, true);
    else if (view !== stepView(step)) go(stepView(step), true);
  }
  function busy() {
    if (anyComposing()) return true;
    var a = document.activeElement;
    return !!(a && a.tagName === 'INPUT' && main.contains(a));
  }
  var pendingView = null;
  function showToast(target) {
    pendingView = target;
    toast.textContent = '';
    toast.appendChild(h('span', { class: 'toast-msg', text: C.toastStep }));
    toast.appendChild(h('button', { type: 'button', class: 'btn btn-primary', 'data-act': 'toast-go', text: C.toastGo, onclick: function () { go(pendingView, true); } }));
    toast.appendChild(h('button', { type: 'button', class: 'btn', 'data-act': 'toast-close', text: C.toastClose, onclick: hideToast }));
    toast.hidden = false;
  }
  function hideToast() { toast.hidden = true; pendingView = null; }

  function onState(st) {
    var newStep = st && MT.STEPS.indexOf(st.step) >= 0 ? st.step : 'idle';
    var lines = st && Array.isArray(st.sheet) ? st.sheet : [];
    var linesChanged = JSON.stringify(lines) !== JSON.stringify(sheetLines);
    sheetLines = lines;
    if (newStep !== step || view === null) {
      step = newStep;
      var target = stepView(step);
      if (view === null || !busy() || COMP) go(target, false);
      else { go(view, false); showToast(target); }
      renderSheet();
      renderHandout();
    } else if (linesChanged) renderSheet();
    if (COMP) { lastState = st; compCall(function () { COMP.update(st || {}); }); }
  }
  var lastState = null;

  /* ---------------- the companion: the page becomes the resume; on any failure the classic page stays ---------------- */
  MT.safeCall = function (fn) { try { return fn(); } catch (e) { if (window.console) console.warn('companion', e); return null; } };
  /* a companion failure AFTER mount: the classic page takes over in place for the rest of this tab's session.
     Chosen over a reload: nothing is re-sent, a half-typed answer and the page's state stay exactly as they are. */
  var classicKey = 'mt.classic.' + room;
  function sessionFlag(set) { try { if (set) window.sessionStorage.setItem(classicKey, '1'); return window.sessionStorage.getItem(classicKey) === '1'; } catch (e) { return false; } }
  function fallBack(err) {
    if (!COMP) return;
    if (window.console) console.warn('companion failed after mount; classic page from now on', err);
    var dead = COMP; COMP = null; sessionFlag(true);
    try { if (dead.destroy) dead.destroy(); } catch (e) { /* ignore */ }
    var holder = app.querySelector('.cp-root');
    try {
      sections.after.insertBefore(sheetBox, sections.after.firstChild);
      ['checkin', 'vote', 'write', 'after'].forEach(function (k) { main.insertBefore(sections[k], sections.handout); sections[k].hidden = true; });
      app.textContent = '';
      app.appendChild(header); app.appendChild(main); app.appendChild(footer); app.appendChild(toast);
      if (holder) holder.remove();
      document.body.classList.remove('companion', 'cp-now-on', 'cp-archive');
      document.documentElement.style.removeProperty('--cp-head-h');
    } catch (e) { /* the sections are attached above whatever happens */ }
    view = null; handoutShown = null;
    go(stepView(step), false); renderSheet(); renderHandout(); renderStatus();
  }
  function compCall(fn) { try { fn(); } catch (e) { fallBack(e); } }
  (function mountCompanion() {
    if (P.raw && P.raw.classic === '1') return;
    if (sessionFlag(false)) return;   // the companion already failed in this tab
    if (!window.MT_COMPANION || typeof MT.Companion !== 'function') return;
    var forms = { checkin: sections.checkin, vote: sections.vote, write: sections.write, after: sections.after };
    var holder = h('div', { class: 'cp-root' });
    try {
      sheetBox.remove();
      Object.keys(forms).forEach(function (k) { forms[k].remove(); });
      app.appendChild(holder);
      COMP = new MT.Companion({ app: holder, forms: forms, sheetBox: sheetBox, room: room + (WATCH ? '.watch' : ''), store: store, watch: WATCH,
        getDoc: function () { return doc; }, getSubm: function () { return subm; } });
      header.remove(); footer.remove(); main.remove();
    } catch (e) {
      if (window.console) console.warn('companion failed; classic page', e);
      COMP = null;
      holder.remove();
      document.body.classList.remove('companion');
      sections.after.insertBefore(sheetBox, sections.after.firstChild);
      ['checkin', 'vote', 'write', 'after'].forEach(function (k) { main.appendChild(forms[k]); });
      main.appendChild(sections.handout);
    }
  })();

  /* ---------------- start ---------------- */
  renderHandout();
  go(stepView(step), false);
  renderStatus();
  MT.importKey(P.k).then(function (key) {
    var transport = MT.makeTransport({ demo: P.demo, fb: P.fb, nt: P.nt, room: room });
    R = new MT.Room({ transport: transport, room: room, key: key, scope: 'state', outboxTag: WATCH ? 'phone.watch' : 'phone',
      onChange: function (v) { onState(v.state); },
      onStatus: function () { renderStatus(); document.body.setAttribute('data-connected', R.status.connected ? '1' : '0'); }
    });
    if (WATCH) { R.put = function () { return Promise.resolve(); }; R.outbox = []; R.kick = R.flush = function () {}; }      // watch link: nothing is ever written, no outbox is ever flushed
    window.__mt = { room: R, pid: pid, doc: function () { return doc; }, companion: function () { return COMP; }, watch: WATCH };
    R.start();
    if (!WATCH && !store.get('mt.joinsent.' + room)) { store.set('mt.joinsent.' + room, 1); R.put('/p/' + pid, doc); }
    function wake() { if (document.visibilityState === 'visible') { R.resync(); if (COMP && lastState) compCall(function () { COMP.update(lastState); }); } }
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', function () { R.resync(); });
    window.addEventListener('pageshow', function (e) { if (e.persisted) R.resync(); });
    renderStatus();
  }, function () { diag(C.screen.badlink); });
})();
