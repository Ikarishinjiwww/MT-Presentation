/* demo.js — simulated participants for rehearsal and screenshots (writes encrypted docs through the Room). */
(function (root) {
  'use strict';
  var MT = root.MT = root.MT || {};
  function C() { return root.MT_CONTENT; }

  function rnd(seed) { var x = MT.hash(seed); return function () { x = Math.imul(x ^ (x >>> 15), 2246822507) >>> 0; x = Math.imul(x ^ (x >>> 13), 3266489909) >>> 0; x ^= x >>> 16; return (x >>> 0) / 4294967296; }; }
  function pick(r, lo, hi) { return lo + Math.floor(r() * (hi - lo + 1)); }

  /* deterministic simulated doc for participant i, answered up to `step` */
  MT.demoDoc = function (i, step) {
    var r = rnd('demo' + i), d = C().DEMO, si = MT.stepIndex(step);
    var doc = { joined: Date.now() - 600000 + i * 1000 };
    var f1 = pick(r, 2, 5), c1 = pick(r, 2, 5);   // mood 1..6 (6 = happiest)
    if (si >= 1) doc.checkin = { face: f1, circle: c1, song: d.songs[i % d.songs.length] };
    if (si >= 2) {
      var a = pick(r, 1, 7), b = pick(r, 1, 7); if (b === a) b = a % 7 + 1;
      doc.vote = { strong: a, weak: b };
    }
    if (si >= 3) {
      doc.t2 = { face: Math.max(1, Math.min(6, f1 + pick(r, -1, 1))), circle: Math.min(7, c1 + pick(r, 0, 1)) };
      doc.line = { blank: d.blanks[i % d.blanks.length], verb: C().line.verbs[(d.iru || []).indexOf(i % d.blanks.length) >= 0 ? 1 : 0] };   // the verb each sample needs
    }
    if (si >= 5) {
      doc.t3 = { face: Math.min(6, doc.t2.face + pick(r, 0, 2)), circle: Math.min(7, doc.t2.circle + pick(r, 0, 2)) };
      doc.moment = C().moment.options[pick(r, 0, C().moment.options.length - 1)].id;
    }
    doc.ts = Date.now();
    return doc;
  };
  MT.demoPid = function (i) { return ('demo' + i + 'xxxxxxxxxxxxxxxxxx').slice(0, 16).replace(/[^A-Za-z0-9_-]/g, '_'); };

  /* fill all n participants at once (setup button) */
  MT.DEMO_N = 9;                                   // = expected audience
  MT.DEMO_PRESENTER_ID = 'demoPresenterLn0';       // the presenter's own line (manual), 10th line
  MT.demoPresenterLine = function () {
    var d = C().DEMO;
    return { blank: d.blanks[(d.blanks.length - 1)], verb: C().line.verbs[0], ts: 1 };
  };
  MT.demoFill = function (room, n, step, presenter) {
    for (var i = 0; i < n; i++) room.put('/p/' + MT.demoPid(i), MT.demoDoc(i, step || 'after'));
    if (presenter && typeof presenter === 'function') presenter(MT.demoPresenterLine());
  };

  /* automatic rehearsal: participants answer each step after small random delays */
  MT.DemoAuto = function (room, n, setPresenter) {
    var lastStep = null, timers = [];
    return {
      onState: function (st) {
        var step = st && st.step || 'idle';
        if (step === lastStep) return;
        lastStep = step;
        timers.forEach(clearTimeout); timers = [];
        if (MT.stepIndex(step) >= MT.stepIndex('write') && setPresenter && !(st && st.presenter && st.presenter.blank)) setPresenter(MT.demoPresenterLine());
        for (var i = 0; i < n; i++) (function (i) {
          timers.push(setTimeout(function () {
            var pid = MT.demoPid(i), doc = MT.demoDoc(i, step), cur = room.view.p[pid];
            if (cur && Object.keys(cur).length >= Object.keys(doc).length) return; // never downgrade answers
            room.put('/p/' + pid, doc);
          }, 200 + i * 180 + Math.floor(Math.random() * 300)));
        })(i);
      }
    };
  };
})(window);
