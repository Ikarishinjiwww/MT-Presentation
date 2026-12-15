/* conductor.js — performance view engine: beat timeline (practice / song), WebAudio accompaniment
   (Karplus–Strong ukulele strums + shaker), look-ahead scheduler, visuals driven by the same clock.
   No user-visible strings here (all from content.js). */
(function (root) {
  'use strict';
  var MT = root.MT = root.MT || {};
  var h = MT.h, s = MT.s;
  function C() { return root.MT_CONTENT; }

  var COUNT_IN = 4, CYCLE = 16;
  var NOTES = { G4: 392.0, C4: 261.63, E4: 329.63, C5: 523.25, A4: 440.0 };
  var CHORDS = { C: ['G4', 'C4', 'E4', 'C5'], Am: ['A4', 'C4', 'E4', 'A4'] };
  var STRUM_GAP = 0.012, LOOKAHEAD = 0.18, TICK_MS = 25;

  /* ---------------- synth ---------------- */
  function ksBuffer(ctx, freq, dur, decay) {
    var sr = ctx.sampleRate, len = Math.floor(sr * dur), N = Math.max(2, Math.round(sr / freq));
    var ring = new Float32Array(N), out = new Float32Array(len);
    var prev = 0;
    for (var i = 0; i < N; i++) { var r = Math.random() * 2 - 1; prev = prev * 0.5 + r * 0.5; ring[i] = prev; }
    var idx = 0, peak = 0;
    for (var j = 0; j < len; j++) {
      var nx = (idx + 1) % N;
      var v = ring[idx];
      out[j] = v;
      ring[idx] = decay * 0.5 * (v + ring[nx]);
      idx = nx;
      if (Math.abs(v) > peak) peak = Math.abs(v);
    }
    var fadeN = Math.min(len, Math.floor(sr * 0.05));
    for (var k = 0; k < fadeN; k++) out[len - 1 - k] *= k / fadeN;
    if (peak > 0) for (var m = 0; m < len; m++) out[m] /= peak;
    var b = ctx.createBuffer(1, len, sr);
    b.getChannelData(0).set(out);
    return b;
  }
  function noiseBuffer(ctx, dur) {
    var len = Math.floor(ctx.sampleRate * dur), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    return b;
  }

  function Conductor(container, opts) {
    this.el = container;
    this.opts = opts;               // {getLines(), onEvent(name), onTempo(bpm), embed}
    this.phase = 'stopped';
    this.bpm = opts.tempo || C().TEMPO_DEFAULT || 72;
    this.skey = 'mt.seats.' + (opts.roomKey || '');
    var sv = MT.store.get(this.skey, null) || {};
    this.seatOverride = sv.n || null;
    this.seatFlip = !!sv.flip;
    this.pendingBpm = null;
    this.card = 0;
    this.armed = false;
    this.volume = MT.store.get('mt.volume', 0.8);
    this.ctx = null; this.master = null; this.buffers = null;
    this.clockDomain = 'perf'; this.off = 0;
    this.beats = {};                // g -> {g,t,c,b,ph}
    this.strumLog = []; this.visLog = []; this.logVis = false; this.shownLog = []; this.cycleLog = [];
    this.sources = [];
    this.lastRenderKey = '';
    this.build();
    var self = this;
    this.raf = function () { self.frame(); self.rafId = root.requestAnimationFrame(self.raf); };
    this.rafId = root.requestAnimationFrame(this.raf);
    this.tick = setInterval(function () { self.schedule(); }, TICK_MS);
  }
  var P = Conductor.prototype;

  /* ---------------- clock ---------------- */
  P.now = function () {
    if (this.clockDomain === 'audio' && this.ctx) return this.ctx.currentTime + this.off;
    return root.performance.now() / 1000 + this.off;
  };
  P.audioOk = function () { return !!(this.ctx && this.ctx.state === 'running' && this.clockDomain === 'audio'); };
  /* switch from performance clock to audio clock without a jump */
  P.toAudioClock = function () {
    if (this.clockDomain === 'audio' || !this.ctx || this.ctx.state !== 'running') return;
    var songNow = this.now();
    this.off = songNow - this.ctx.currentTime;
    this.clockDomain = 'audio';
  };
  P.ensureAudio = function () {
    var self = this;
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return Promise.resolve(false);
    if (!this.ctx) {
      try { this.ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { return Promise.resolve(false); }
      this.ctx.onstatechange = function () { if (self.ctx.state === 'running') { self.soundBtn.hidden = true; } };
    }
    if (!this.buffers) {
      var c = this.ctx;
      this.buffers = {};
      Object.keys(NOTES).forEach(function (n) { self.buffers[n] = ksBuffer(c, NOTES[n], 2.2, 0.996); self.buffers[n + '_long'] = ksBuffer(c, NOTES[n], 5.0, 0.9985); });
      this.buffers.noise = noiseBuffer(c, 0.06);
    }
    if (!this.master) {
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'running') return Promise.resolve(true);
    var p = this.ctx.resume ? this.ctx.resume() : Promise.resolve();
    return Promise.race([
      Promise.resolve(p).then(function () { return self.ctx.state === 'running'; }, function () { return false; }),
      new Promise(function (r) { setTimeout(function () { r(self.ctx.state === 'running'); }, 150); })
    ]);
  };
  P.unlockAudio = function () {
    var self = this;
    this.ensureAudio().then(function (ok) {
      if (ok) { self.soundBtn.hidden = true; if (self.phase === 'practice' || self.phase === 'song') self.toAudioClock(); }
    });
  };

  /* ---------------- timeline ---------------- */
  P.buildPlan = function (withIntro) {
    return MT.songPlan(this.opts.getLines() || [], C().SONG_FORM, withIntro);
  };
  P.begin = function (kind) {
    // kind: 'practice' | 'song' (from stopped/ended)
    var self = this;
    this.stopAudio();
    this.beats = {}; this.strumLog = []; this.visLog = []; this.shownLog = []; this.cycleLog = []; this.loggedC = null;
    this.armed = false;
    if (this.pendingBpm) { this.bpm = this.pendingBpm; this.pendingBpm = null; }
    this.phases = kind === 'practice' ? [{ kind: 'practice', fromCycle: 0 }] : [{ kind: 'song', fromCycle: 0, plan: this.buildPlan(true), shift: 0 }];
    this.phase = kind;
    this.endBeat = null;
    this.lastG = -1;
    this.emitted = {};
    var startWith = function (audio) {
      self.clockDomain = audio ? 'audio' : 'perf';
      self.off = 0;
      self.soundBtn.hidden = !!audio || !self.wantAudio;
      self.nextG = 0;
      self.nextT = self.now() + 0.12;
      self.spb = 60 / self.bpm;
      self.schedule();
      if (kind === 'practice') self.fire('practice');
      else self.fire('started');
      self.render(true);
    };
    this.wantAudio = true;
    this.pendingStart = true;
    this.ensureAudio().then(function (ok) {
      self.pendingStart = false;
      if (self.phase !== kind) return;
      startWith(ok);
    });
    this.phaseStarting = kind;
    this.render(true);
  };
  P.fire = function (name) { if (this.opts.onEvent) this.opts.onEvent(name); };
  P.phaseAt = function (c) {
    var ph = this.phases[0];
    for (var i = 0; i < this.phases.length; i++) if (this.phases[i].fromCycle <= c) ph = this.phases[i];
    return ph;
  };
  P.entryAt = function (c, ph) {
    if (!ph || ph.kind !== 'song') return null;
    var idx = c - ph.fromCycle + ph.shift;
    return { idx: idx, e: ph.plan[Math.max(0, idx)] || { type: 'done' } };
  };
  P.schedule = function () {
    if (this.phase !== 'practice' && this.phase !== 'song') return;
    if (this.nextT === undefined || this.pendingStart) return;
    var horizon = this.now() + LOOKAHEAD;
    while (this.nextT < horizon && this.endBeat === null) {
      var g = this.nextG, t = this.nextT;
      var rec = { g: g, t: t, c: -1, b: g };
      if (g >= COUNT_IN) {
        var c = Math.floor((g - COUNT_IN) / CYCLE), b = (g - COUNT_IN) % CYCLE;
        rec.c = c; rec.b = b;
        if (b === 0) {
          if (this.pendingBpm) { this.bpm = this.pendingBpm; this.pendingBpm = null; this.spb = 60 / this.bpm; this.tempoChangedAt = g; }
          var cur = this.phaseAt(c);
          if (cur.kind === 'practice' && this.armed) {
            this.phases.push({ kind: 'song', fromCycle: c, plan: this.buildPlan(false), shift: 0 });
            this.armed = false;
            this.transitionBeat = g;
          }
        }
        rec.ph = this.phaseAt(c);
        var en = this.entryAt(c, rec.ph);
        if (en && (en.e.type === 'done' || (en.e.type === 'final' && b >= 8))) { this.endBeat = g; rec.end = true; }
      } else rec.countIn = true;
      this.beats[g] = rec;
      if (!rec.end) this.playBeat(rec);
      this.nextG = g + 1;
      this.nextT = t + this.spb;
      rec.spb = this.spb;
    }
  };
  /* ---------------- audio per beat ---------------- */
  P.playBeat = function (rec) {
    var audio = this.audioOk();
    var type = 'strum';
    if (rec.countIn) type = 'count';
    else {
      var en = this.entryAt(rec.c, rec.ph);
      if (en && en.e.type === 'final') type = rec.b === 0 ? 'final' : 'none';
    }
    var chord = rec.countIn || rec.b < 8 ? 'C' : 'Am';
    if (type === 'final') chord = 'C';
    // backing duck: beats 1–8 of line cycles (one person reads), incl. practice card ⑤
    var reading = false;
    if (!rec.countIn && rec.b < 8) {
      var en2 = this.entryAt(rec.c, rec.ph);
      if (en2) reading = en2.e.type === 'line';
      else if (rec.ph && rec.ph.kind === 'practice') reading = (C().conductor.cards[this.card] || {}).kind === 'line';
    }
    var db = Number(C().BACKING_DUCK_DB) || 0;
    var duck = reading && db ? Math.pow(10, db / 20) : 1;
    this.strumLog.push({ g: rec.g, t: rec.t, type: type, chord: chord, audio: audio, duck: duck, c: rec.c, b: rec.b, line: reading });
    if (this.strumLog.length > 4000) this.strumLog.shift();
    if (!audio) return;
    var ctx = this.ctx, at = rec.t - this.off;
    if (at < ctx.currentTime) return; // never schedule in the past
    var self = this;
    if (type === 'count') { this.shaker(at, rec.g === 0 ? 0.5 : 0.3, 3000); return; }
    if (type === 'none') return;
    var accent = rec.b === 0 ? 1.0 : (rec.b % 4 === 0 ? 0.8 : 0.65);
    CHORDS[chord].forEach(function (n, i) {
      var src = ctx.createBufferSource();
      src.buffer = self.buffers[type === 'final' ? n + '_long' : n];
      var g = ctx.createGain();
      g.gain.value = 0.22 * accent * duck;
      src.connect(g); g.connect(self.master);
      src.start(at + i * STRUM_GAP);
      self.track(src);
    });
    if (type !== 'final') this.shaker(at + this.spb / 2, 0.12 * duck, 6000);
  };
  P.shaker = function (at, vol, freq) {
    var ctx = this.ctx, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.buffers.noise; f.type = 'highpass'; f.frequency.value = freq; g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(at); this.track(src);
  };
  P.track = function (src) {
    var self = this;
    this.sources.push(src);
    src.onended = function () { self.sources = self.sources.filter(function (x) { return x !== src; }); };
  };
  P.stopAudio = function () {
    var self = this;
    this.sources.forEach(function (s0) { try { s0.stop(); } catch (e) { /* ignore */ } });
    this.sources = [];
    if (this.master && this.ctx) {
      var old = this.master;
      try { old.gain.setTargetAtTime(0, this.ctx.currentTime, 0.01); } catch (e) { /* ignore */ }
      setTimeout(function () { try { old.disconnect(); } catch (e) { /* ignore */ } }, 200);
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
      void self;
    }
  };

  /* ---------------- commands ---------------- */
  P.start = function () {
    // stopped/ended -> song with count-in + intro; practice -> arm/cancel
    if (this.phase === 'practice') { this.armed = !this.armed; if (this.armed) this.fire('armed'); this.render(true); return; }
    if (this.phase === 'song') return;
    this.begin('song');
  };
  P.toggle = function () {
    if (this.phase === 'song') this.stop();
    else this.start();
  };
  P.practice = function () {
    if (this.phase === 'practice') return;
    this.card = 0;
    this.begin('practice');
  };
  P.stop = function () {
    this.phase = 'stopped';
    this.armed = false;
    this.endBeat = null;
    this.nextT = undefined;
    this.stopAudio();
    this.soundBtn.hidden = true;
    this.render(true);
  };
  P.next = function (d) {
    d = d || 1;
    if (this.phase === 'practice') { this.card = Math.max(0, Math.min(C().conductor.cards.length - 1, this.card + d)); this.render(true); return; }
    if (this.phase !== 'song') return;
    var cur = this.current();
    if (!cur || !cur.ph || cur.ph.kind !== 'song') return;
    var ph = cur.ph, idx = cur.c - ph.fromCycle + ph.shift;
    var target = Math.max(0, Math.min(ph.plan.length - 1, idx + d));
    ph.shift += target - idx;
    this.render(true);
  };
  P.prev = function () { this.next(-1); };
  P.restart = function () {
    if (this.phase !== 'song') return;
    var cur = this.current();
    if (!cur || !cur.ph || cur.ph.kind !== 'song') return;
    var ph = cur.ph, first = 0;
    for (var i = 0; i < ph.plan.length; i++) if (ph.plan[i].type === 'refrain') { first = i; break; }
    ph.shift = first - (cur.c - ph.fromCycle);
    this.render(true);
  };
  P.setTempo = function (bpm) {
    bpm = Number(bpm);
    if (!isFinite(bpm) || bpm < 20 || bpm > 2000) return;
    if (this.phase === 'practice' || this.phase === 'song') this.pendingBpm = bpm;
    else { this.bpm = bpm; this.pendingBpm = null; }
    if (this.opts.onTempo) this.opts.onTempo(bpm);
    this.render(true);
  };
  P.toggleTempo = function () { var cur = this.pendingBpm || this.bpm; this.setTempo(cur === 72 ? 84 : 72); };
  P.setVolume = function (v) {
    this.volume = v; MT.store.set('mt.volume', v);
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
  };

  /* ---------------- current position ---------------- */
  P.current = function () {
    if (this.phase !== 'practice' && this.phase !== 'song') return null;
    if (this.nextT === undefined) return null;
    var now = this.now(), g = this.lastG;
    // advance to the latest scheduled beat whose time has arrived
    var k = Math.max(0, g);
    while (this.beats[k + 1] && this.beats[k + 1].t <= now) k++;
    if (!this.beats[k] || this.beats[k].t > now) return { pre: true };
    return this.beats[k];
  };

  /* ---------------- DOM ---------------- */
  P.build = function () {
    var self = this, c = C().conductor;
    var el = this.el;
    el.textContent = '';
    this.lights = h('div', { class: 'beat-lights' });
    for (var i = 0; i < 4; i++) this.lights.appendChild(h('span', { class: 'beat-light' }));
    this.quietEl = h('div', { class: 'quiet-cue', text: c.quiet });
    this.chordName = h('div', { class: 'chord-name num' });
    this.finger = h('div', { class: 'fingering' });
    this.counter = h('div', { class: 'line-counter num' });
    this.tempoLabel = h('div', { class: 'tempo-label' });
    this.seatsLabel = h('div', { class: 'seats-label' });
    this.armedEl = h('div', { class: 'armed-indicator', role: 'status', hidden: true, text: c.armed });
    this.cardNo = h('div', { class: 'card-counter num' });
    /* layout: head (counter, beat lights, "quiet" | tempo, seats, armed) / stage (the line | seat arc + chord)
       / the response row ("aru aru!" or the next line) / the 16-beat band */
    var top = h('div', { class: 'cond-top' }, [
      h('div', { class: 'cond-meta cond-count' }, [this.counter, this.cardNo]),
      h('div', { class: 'lights-box' }, [this.lights, this.quietEl]),
      h('div', { class: 'cond-meta cond-info' }, [this.armedEl, this.tempoLabel, this.seatsLabel])
    ]);
    this.nowTag = h('div', { class: 'chord-now', text: (C().stageOps || {}).now || '' });
    this.chordBox = h('div', { class: 'chord-box' }, [this.nowTag, this.chordName, this.finger]);
    this.bar = h('div', { class: 'cycle-bar' });
    var zoneSpans = [[0, 8], [8, 12], [12, 16]];
    this.zones = zoneSpans.map(function (z, zi) {
      var zone = h('div', { class: 'cycle-zone zone-' + zi, style: '--cells:' + (z[1] - z[0]) });
      // the chord of each span, over the band (C while one reads, Am from beat 9); the lit one is the chord of now
      zone.appendChild(h('div', { class: 'zone-chord num', 'data-chord': zi === 0 ? 'C' : 'Am', text: zi === 0 ? c.chordC : c.chordAm }));
      var cells = h('div', { class: 'zone-cells' });
      for (var b = z[0]; b < z[1]; b++) cells.appendChild(h('span', { class: 'cycle-cell', 'data-b': b }));
      zone.appendChild(cells);
      zone.appendChild(h('div', { class: 'zone-label', text: c.zones[zi] }));
      self.bar.appendChild(zone);
      return zone;
    });
    this.cells = Array.prototype.slice.call(this.bar.querySelectorAll('.cycle-cell'));
    this.lineBox = h('div', { class: 'line-box', 'data-layer': 'stage' });
    this.lineEl = h('div', { class: 'line-current' });
    this.lineBox.appendChild(this.lineEl);
    this.arcBox = h('div', { class: 'seat-arc', hidden: true });
    this.cue = h('div', { class: 'cue-response', text: c.response });
    this.preview = h('div', { class: 'line-next' });
    var sb = this.soundBtn = h('button', { type: 'button', class: 'btn btn-primary sound-btn', hidden: true, text: c.sound, 'data-layer': 'overlay' });
    sb.addEventListener('click', function () { self.unlockAudio(); });
    var btn = function (act, txt, fn) { var b = h('button', { type: 'button', class: 'btn cond-btn', 'data-act': act, text: txt }); b.addEventListener('click', function (e) { fn(); e.currentTarget.blur(); }); return b; };
    this.startBtn = btn('start', c.start, function () { self.toggle(); });
    this.vol = h('input', { type: 'range', min: '0', max: '1', step: '0.05', class: 'volume', 'aria-label': c.volume });
    this.vol.value = String(this.volume);
    this.vol.addEventListener('input', function () { self.setVolume(Number(self.vol.value)); });
    var controls = h('div', { class: 'cond-controls' }, [
      this.startBtn, btn('practice', c.practice, function () { self.practice(); }),
      btn('prev', c.prev, function () { self.prev(); }), btn('next', c.next, function () { self.next(); }),
      btn('restart', c.restart, function () { self.restart(); }),
      h('label', { class: 'vol-label' }, [h('span', { text: c.volume }), this.vol])
    ]);
    el.appendChild(top);
    el.appendChild(h('div', { class: 'cond-stage' }, [this.lineBox, h('div', { class: 'cond-side' }, [this.arcBox, this.chordBox])]));
    el.appendChild(h('div', { class: 'cond-lower' }, [this.cue, this.preview]));
    el.appendChild(this.bar);
    el.appendChild(controls);
    el.appendChild(sb);
    this.render(true);
  };

  /* ---------------- seats ---------------- */
  P.seatCount = function () {
    if (this.seatOverride) return this.seatOverride;
    // listeners only (the presenter is the separate marker): default = expected audience size (setup), not joined phones
    var j = this.opts.getDefaultSeats ? this.opts.getDefaultSeats() : 9;
    return Math.max(3, Math.min(12, j || 0));
  };
  P.seatsLocked = function () { return this.phase === 'song' || (this.phase === 'practice' && this.armed); };
  P.changeSeats = function (d) {
    if (this.seatsLocked()) return false;
    this.seatOverride = Math.max(3, Math.min(12, this.seatCount() + d));
    MT.store.set(this.skey, { n: this.seatOverride, flip: this.seatFlip });
    this.arcKey = ''; this.render(true);
    return true;
  };
  P.flipSeats = function () {
    if (this.seatsLocked()) return false;
    this.seatFlip = !this.seatFlip;
    MT.store.set(this.skey, { n: this.seatOverride, flip: this.seatFlip });
    this.arcKey = ''; this.render(true);
    return true;
  };
  /* semicircle of N seats (seat 1 at the left end, or the right end when flipped) + presenter marker */
  P.drawArc = function () {
    var N = this.seatCount(), flip = this.seatFlip, c = C().conductor;
    var key = N + '|' + flip;
    if (this.arcKey === key) return;
    this.arcKey = key;
    /* viewBox units ≈ stage px (the arc is drawn ~440 px wide in the 1680×920 iframe): seats are points of light,
       their numbers outside the arc; the presenter is a separate point at the centre */
    /* 1 unit = 1 px of the 1680×920 stage iframe; in the deck the box is pinned so that (cx, cy) is the sky's pole
       and R the radius of its seat arc (stage centre 1501.9, 457.7; R 184.6 — see app.css "embed: seat arc") */
    var W = 560, H = 392, cx = W / 2, cy = 290, R = 184.6, RN = R + 52;
    var svg = s('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'arc-svg', 'aria-hidden': 'true' });
    svg.appendChild(s('path', { d: 'M' + (cx - R) + ' ' + cy + ' A' + R + ' ' + R + ' 0 0 1 ' + (cx + R) + ' ' + cy, class: 'seat-path' }));
    this.seatEls = { 0: null };
    for (var k = 1; k <= N; k++) {
      var pos = flip ? N + 1 - k : k;
      var ang = Math.PI - (pos - 1) * Math.PI / (N - 1);
      var x = cx + R * Math.cos(ang), y = cy - R * Math.sin(ang);
      var g = s('g', { class: 'seat', 'data-seat': k });
      g.appendChild(s('circle', { cx: x, cy: y, r: 7, class: 'seat-shape' }));
      g.appendChild(s('circle', { cx: x, cy: y, r: 20, class: 'seat-ring' }));
      // the numeral outside the arc, centred on its ray (baseline offset ≈ 0.36 em of the 40 px figure)
      var tx = cx + RN * Math.cos(ang), ty = cy - RN * Math.sin(ang) + 14;
      var t = s('text', { x: tx.toFixed(1), y: ty.toFixed(1), 'text-anchor': 'middle', class: 'seat-num' });
      t.textContent = String(k);
      g.appendChild(t);
      svg.appendChild(g);
      this.seatEls[k] = g;
    }
    // the presenter is the centre (the sky's pole); the label sits below it with a clear gap
    var pg = s('g', { class: 'seat seat-presenter', 'data-seat': 0 });
    pg.appendChild(s('circle', { cx: cx, cy: cy, r: 7, class: 'seat-shape' }));
    pg.appendChild(s('circle', { cx: cx, cy: cy, r: 20, class: 'seat-ring' }));
    var pt = s('text', { x: cx, y: cy + 82, 'text-anchor': 'middle', class: 'seat-num seat-presenter-label' });
    pt.textContent = c.presenter;
    pg.appendChild(pt);
    svg.appendChild(pg);
    this.seatEls[0] = pg;
    this.arcBox.textContent = '';
    this.arcBox.appendChild(svg);
    this.arcBox.setAttribute('data-flip', flip ? '1' : '0');
  };
  P.markSeats = function (current, next) {
    var self = this;
    Object.keys(this.seatEls || {}).forEach(function (k) {
      var g = self.seatEls[k]; if (!g) return;
      g.classList.toggle('is-current', current !== null && Number(k) === current);
      g.classList.toggle('is-next', next !== null && Number(k) === next && current === null);
    });
    this.arcBox.setAttribute('data-current', current === null ? '' : String(current));
    this.arcBox.setAttribute('data-next', next === null ? '' : String(next));
  };

  /* ---------------- diagrams (SVG; colours via classes → theme tokens) ---------------- */
  function label(x, y, str, cls, anchor) {
    var t = s('text', { x: x, y: y, 'text-anchor': anchor || 'middle', class: 'dia-label ' + (cls || '') });
    var parts = String(str).split('|');
    if (parts.length === 1) { t.textContent = str; return t; }
    parts.forEach(function (p, i) { var ts = s('tspan', { x: x, dy: i ? '1.15em' : '0' }); ts.textContent = p; t.appendChild(ts); });
    return t;
  }
  /* the chord as the class sees it on the instrument in their hands ("player" view, the form used at the
     earlier workshop): the neck drawn horizontally, headstock on the left, nut, the first four frets counted from
     the nut, the start of the body on the right; the 1st string (A) on the top line, the 4th (G) on the bottom.
     o.chart = {string (1–4 = G C E A), fret, finger}; o.open draws the open strings only; o.mini = compact. */
  P.chordChart = function (o) {
    var mini = !!o.mini;
    var gap = mini ? 28 : 40, fw = mini ? 66 : 130, r = mini ? 26 : 26, fs = mini ? 42 : 36;
    var pad = gap * 0.55, hx0 = mini ? 10 : 22, nut = hx0 + (mini ? 74 : 128);
    var y0 = gap * 1.35 + pad, top = y0 - pad, bot = y0 + 3 * gap + pad;
    var xb = nut + 4 * fw + fw * 0.3, W = xb + gap * 2.6, H = bot + gap * 1.35;
    var svg = s('svg', { viewBox: '0 0 ' + W.toFixed(0) + ' ' + H.toFixed(0), class: 'card-diagram chord-chart neck' + (mini ? ' chart-mini' : ''), 'aria-hidden': 'true' });
    var fl = gap * 0.7, post = hx0 + (nut - hx0) * 0.34;
    // headstock (flares away from the nut), with four tuning posts
    svg.appendChild(s('path', { class: 'stroke-draw neck-wood', d: 'M' + nut + ' ' + top + ' L' + (hx0 + gap * 0.5) + ' ' + (top - fl) + ' Q' + hx0 + ' ' + (top - fl) + ' ' + hx0 + ' ' + (top - fl + gap * 0.5) +
      ' L' + hx0 + ' ' + (bot + fl - gap * 0.5) + ' Q' + hx0 + ' ' + (bot + fl) + ' ' + (hx0 + gap * 0.5) + ' ' + (bot + fl) + ' L' + nut + ' ' + bot }));
    // neck edges, then the body's shoulders and the rim of the sound hole
    svg.appendChild(s('path', { class: 'stroke-draw neck-wood', d: 'M' + nut + ' ' + top + ' L' + xb + ' ' + top + ' C' + (xb + gap * 0.9) + ' ' + top + ' ' + (xb + gap * 1.4) + ' ' + (top - gap * 1.1) + ' ' + W + ' ' + (top - gap * 1.25) }));
    svg.appendChild(s('path', { class: 'stroke-draw neck-wood', d: 'M' + nut + ' ' + bot + ' L' + xb + ' ' + bot + ' C' + (xb + gap * 0.9) + ' ' + bot + ' ' + (xb + gap * 1.4) + ' ' + (bot + gap * 1.1) + ' ' + W + ' ' + (bot + gap * 1.25) }));
    var hr = gap * 1.55, hc = W + gap * 0.75;
    svg.appendChild(s('path', { class: 'stroke-draw thin neck-wood', d: 'M' + W + ' ' + ((top + bot) / 2 - Math.sqrt(hr * hr - Math.pow(hc - W, 2))) + ' A' + hr + ' ' + hr + ' 0 0 0 ' + W + ' ' + ((top + bot) / 2 + Math.sqrt(hr * hr - Math.pow(hc - W, 2))) }));
    // frets 1–4 (the nut is fret 0, drawn bold)
    for (var f = 1; f <= 4; f++) svg.appendChild(s('line', { x1: nut + f * fw, y1: top, x2: nut + f * fw, y2: bot, class: 'stroke-draw thin fret' }));
    svg.appendChild(s('line', { x1: nut, y1: top - 2, x2: nut, y2: bot + 2, class: 'stroke-draw nut' }));
    // four strings, row 0 (top) = 1st string A … row 3 (bottom) = 4th string G
    for (var i = 0; i < 4; i++) {
      var y = y0 + i * gap;
      svg.appendChild(s('line', { x1: post, y1: y, x2: W, y2: y, class: 'stroke-draw thin string string-' + (4 - i) }));
      svg.appendChild(s('circle', { cx: post, cy: y, r: mini ? 3.5 : 5, class: 'fill-draw neck-post' }));
    }
    if (o.chart) {
      var cx = nut + (o.chart.fret - 0.5) * fw, cy = y0 + (4 - o.chart.string) * gap;
      svg.appendChild(s('circle', { cx: cx, cy: cy, r: r, class: 'fill-draw finger-dot finger-' + (o.chart === C().conductor.charts.C ? 'c' : 'am') }));
      var t = s('text', { x: cx, y: cy + fs * 0.36, 'text-anchor': 'middle', class: 'dia-label dia-dotnum', style: 'font-size:' + fs + 'px' });
      t.textContent = o.chart.finger;
      svg.appendChild(t);
    }
    svg.__geo = { nut: nut, fw: fw, top: top, bot: bot, xb: xb, W: W, H: H, y0: y0, gap: gap };
    if (o.sides) {
      // which line is which, in the hand: the top line is the string nearest the floor, the bottom one nearest the face
      var lx = W + 14, vw = W + 128;
      svg.appendChild(label(lx, y0 + 11, C().conductor.sideFloor, 'dia-small dia-side', 'start'));
      svg.appendChild(label(lx, y0 + 3 * gap + 11, C().conductor.sideFace, 'dia-small dia-side', 'start'));
      svg.setAttribute('viewBox', '0 0 ' + vw.toFixed(0) + ' ' + H.toFixed(0));
      svg.__geo.W = vw;
    }
    if (o.open) for (var j = 0; j < 4; j++) svg.appendChild(s('circle', { cx: nut - gap * 0.62, cy: y0 + j * gap, r: gap * 0.22, class: 'stroke-draw open-mark' }));
    return svg;
  };
  /* card 1, the strum: the same instrument; the right thumb strokes down over the body, the left hand only touches */
  P.rhythmDiagram = function () {
    var c = C().conductor;
    var svg = this.chordChart({}), g = svg.__geo;
    var H = g.H + 70, ax = g.xb + g.gap * 0.9;
    svg.setAttribute('viewBox', '0 0 ' + g.W.toFixed(0) + ' ' + H.toFixed(0));
    svg.setAttribute('class', svg.getAttribute('class') + ' rhythm');
    svg.appendChild(s('path', { d: 'M' + ax + ' ' + (g.top - g.gap * 0.9) + ' L' + ax + ' ' + (g.bot + g.gap * 0.6) + ' M' + (ax - 18) + ' ' + (g.bot + g.gap * 0.6 - 26) + ' L' + ax + ' ' + (g.bot + g.gap * 0.6 + 2) + ' L' + (ax + 18) + ' ' + (g.bot + g.gap * 0.6 - 26), class: 'stroke-draw bold strum-arrow' }));
    var tx = g.nut + g.fw * 1.5, ty = g.top - 14;
    svg.appendChild(s('path', { d: 'M' + (tx - 42) + ' ' + ty + ' q21 -26 42 0 q21 -26 42 0', class: 'stroke-draw touch-mark' }));
    svg.appendChild(label(tx, H - 12, c.touch, 'dia-small'));
    svg.appendChild(label(Math.min(ax, g.W - 90), H - 12, c.thumb, 'dia-small'));
    return svg;
  };
  /* ⑤ the 16-beat band as on the song screen: 8 / 4 / 4 points */
  P.bandDiagram = function () {
    var c = C().conductor;
    var svg = s('svg', { viewBox: '0 0 700 170', class: 'card-diagram band', 'aria-hidden': 'true' });
    var x = 30, step = 34;
    var cx = [];
    for (var b = 0; b < 16; b++) {
      if (b === 8 || b === 12) x += 34;
      svg.appendChild(s('circle', { cx: x, cy: 30, r: b < 8 ? 6 : 8, class: 'band-cell band-' + (b < 8 ? 'read' : b < 12 ? 'aru' : 'strum') }));
      cx.push(x); x += step;
    }
    svg.appendChild(label((cx[0] + cx[7]) / 2, 92, c.bandRead, 'dia-small'));
    svg.appendChild(label((cx[8] + cx[11]) / 2, 92, c.bandAru, 'dia-small dia-aru'));
    svg.appendChild(label((cx[12] + cx[15]) / 2, 92, c.bandStrum, 'dia-small'));
    return svg;
  };

  P.setText = function (el, txt) { if (el.textContent !== txt) el.textContent = txt; };
  P.showLine = function (line) {
    var key = 'L' + (line ? line.blank + '|' + line.verb : '');
    if (this.mainKey === key) return;
    this.mainKey = key;
    this.shownLog.push(key);
    this.lineBox.className = 'line-box mode-line';
    MT.renderLine(this.lineEl, line);
    this.fitMain();
  };
  P.showText = function (kind, txt) {
    var key = kind + '|' + txt;
    if (this.mainKey === key) return;
    this.mainKey = key;
    this.shownLog.push(key);
    this.lineBox.className = 'line-box mode-' + kind;
    this.lineEl.textContent = '';
    if (kind === 'refrain') {
      this.lineEl.appendChild(h('div', { class: 'card-title refrain-label', text: C().conductor.refrainLabel }));
      this.lineEl.appendChild(h('div', { class: 'refrain-text', text: txt }));
      this.lineEl.appendChild(h('div', { class: 'refrain-text', text: txt }));
    } else MT.phr(this.lineEl, txt);
    this.fitMain();
  };
  P.showCard = function (idx) {
    var key = 'card|' + idx;
    if (this.mainKey === key) return;
    this.mainKey = key;
    this.shownLog.push(key);
    var c = C().conductor, card = c.cards[idx], el = this.lineEl;
    this.lineBox.className = 'line-box mode-card cardkind-' + card.kind;
    this.lineBox.setAttribute('data-card', String(idx + 1));
    el.textContent = '';
    el.appendChild(h('div', { class: 'card-title', text: card.title }));
    if (card.kind === 'rhythm') el.appendChild(this.rhythmDiagram());
    else if (card.kind === 'open') el.appendChild(this.chordChart({ open: true, sides: true }));
    else if (card.kind === 'chordC' || card.kind === 'chordAm') {
      el.appendChild(this.chordChart({ chart: c.charts[card.kind === 'chordC' ? 'C' : 'Am'], sides: true }));
    }
    else if (card.kind === 'line') { el.appendChild(this.bandDiagram()); el.appendChild(MT.renderLine(h('div', { class: 'card-line' }), c.exampleLine)); }
    else if (card.kind === 'refrain') { el.appendChild(h('div', { class: 'refrain-text', text: c.refrain })); el.appendChild(h('div', { class: 'refrain-text', text: c.refrain })); }
    if (card.body) el.appendChild(MT.phr(h('div', { class: 'card-body' }), card.body));
    if (card.note) el.appendChild(MT.phr(h('div', { class: 'card-note' }), card.note));
    if (card.hold) el.appendChild(h('div', { class: 'card-hold' }, card.hold.map(function (x) { return MT.phr(h('div'), x); })));
    this.fitMain();
  };
  P.fitMain = function () {
    var max = parseFloat(getComputedStyle(this.lineBox).fontSize) || 48;
    // look only: a pathologically wide line (e.g. 20 emoji) may also use the width beside the seat arc
    this.el.classList.remove('is-long');
    var got = MT.fit(this.lineEl, Math.max(10, max), 8, this.lineBox);
    if (this.mainKey && this.mainKey.charAt(0) === 'L' && got < root.innerHeight * 0.052) { this.el.classList.add('is-long'); MT.fit(this.lineEl, Math.max(10, max), 8, this.lineBox); }
    this.fitSize = this.lineBox.clientWidth + 'x' + this.lineBox.clientHeight;
  };
  P.resize = function () { this.mainKey = ''; this.arcKey = ''; this.render(true); };
  P.frame = function () {
    if (this.phase !== 'practice' && this.phase !== 'song') return;
    var cur = this.current();
    if (!cur || cur.pre) return;
    if (cur.g !== this.lastG) {
      this.lastG = cur.g;
      if (this.logVis) this.visLog.push({ g: cur.g, at: this.now(), sched: cur.t, audioTime: this.ctx ? this.ctx.currentTime : null, domain: this.clockDomain });
      if (this.transitionBeat === cur.g) { this.transitionBeat = null; this.phase = 'song'; this.fire('started'); }
      if (cur.end) { this.finish(); return; }
      if (!cur.countIn && cur.c !== this.loggedC) {   // a new cycle, even if a slow frame missed its first beat
        this.loggedC = cur.c;
        var en0 = cur.ph && cur.ph.kind === 'song' ? this.entryAt(cur.c, cur.ph) : null;
        this.cycleLog.push({ c: cur.c, kind: cur.ph.kind, type: en0 ? en0.e.type : 'practice', n: en0 && en0.e.n || null, blank: en0 && en0.e.line ? en0.e.line.blank : null, card: this.card, bpm: this.bpm, t: cur.t, seats: this.seatCount() });
        if (this.opts.onCycle) { var oc = this.opts.onCycle, ce = en0 ? en0.e : null, cs = ce && ce.type === 'line' ? MT.seatFor(ce.n, this.seatCount()) : null, cb = this.bpm; try { oc({ type: ce ? ce.type : 'practice', line: ce && ce.line ? { blank: ce.line.blank, verb: ce.line.verb } : null, seat: cs, bpm: cb }); } catch (e) { /* never disturb the song */ } }
      }
      this.render(false);
    }
  };
  P.finish = function () {
    this.phase = 'ended';
    this.nextT = undefined;
    this.fire('ended');
    this.render(true);
  };
  P.render = function () {
    var c = C().conductor;
    var cur = this.current();
    var running = this.phase === 'practice' || this.phase === 'song';
    var b = cur && !cur.pre ? cur.b : -1;
    var countIn = cur && cur.countIn;
    // beat lights & cycle bar
    var lb = countIn ? cur.g % 4 : (b >= 0 ? b % 4 : -1);
    for (var i = 0; i < 4; i++) this.lights.children[i].classList.toggle('is-on', running && i === lb);
    for (var k = 0; k < 16; k++) { this.cells[k].classList.toggle('is-on', running && !countIn && k === b); this.cells[k].classList.toggle('is-past', running && !countIn && k < b); }
    var zone = countIn || b < 0 ? -1 : (b < 8 ? 0 : b < 12 ? 1 : 2);
    this.zones.forEach(function (z, zi) { z.classList.toggle('is-active', running && zi === zone); });
    // chord
    var chord = !running || countIn || b < 8 ? 'C' : 'Am';
    var entry = null;
    if (cur && cur.ph && !countIn) entry = this.entryAt(cur.c, cur.ph);
    if (entry && entry.e.type === 'final') chord = 'C';
    // what the left hand holds now, for the lamps (they are what people strum to): nothing yet on the first two
    // practice cards (the strum, open strings), from then on the chord of the beat
    var handKind = this.phase === 'practice' ? (c.cards[this.card] || {}).kind : '';
    var hand = handKind === 'rhythm' || handKind === 'open' ? 'open' : chord;
    if (this.handKey !== hand) { this.handKey = hand; this.el.setAttribute('data-hand', hand); }
    // one label per chord span: a zone that keeps the previous zone's chord shows none (Am spans beats 9–16 once)
    var zNow = running && !countIn && b >= 0 ? (b < 8 ? 0 : b < 12 ? 1 : 2) : -1, prevName = null, owner = -1, owners = [];
    this.zones.forEach(function (z, zi) {
      var zc = z.firstChild, name = entry && entry.e.type === 'final' ? 'C' : (zi === 0 ? 'C' : 'Am');
      if (zc.getAttribute('data-chord') !== name) { zc.setAttribute('data-chord', name); zc.textContent = name === 'C' ? c.chordC : c.chordAm; }
      var cont = name === prevName; zc.classList.toggle('is-cont', cont); if (!cont) owner = zi; owners[zi] = owner; prevName = name;
    });
    this.zones.forEach(function (z, zi) { z.firstChild.classList.toggle('is-now', zNow >= 0 && owners[zNow] === zi); });
    this.chordBox.classList.toggle('is-running', running);
    if (this.chordKey !== chord) { this.chordKey = chord; this.chordName.textContent = chord === 'C' ? c.chordC : c.chordAm; this.finger.textContent = ''; this.finger.appendChild(this.chordChart({ mini: true, chart: c.charts[chord === 'C' ? 'C' : 'Am'] })); }
    // tempo, seats, armed
    var tl = c.tempos[this.bpm] || MT.fmt(c.tempoOther, { n: this.bpm });
    if (this.pendingBpm) tl = MT.fmt(c.tempoPending, { a: tl, b: c.tempos[this.pendingBpm] || MT.fmt(c.tempoOther, { n: this.pendingBpm }) });
    this.setText(this.tempoLabel, tl);
    this.setText(this.seatsLabel, MT.fmt(c.seatsInfo, { n: this.seatCount() }));
    this.armedEl.hidden = !(this.phase === 'practice' && this.armed);
    this.setText(this.startBtn, this.phase === 'song' ? c.stop : c.start);
    this.el.setAttribute('data-phase', this.phase);
    this.el.classList.toggle('is-armed', this.phase === 'practice' && this.armed);
    // main area
    var cueOn = false, preview = '', counter = '', cardNo = '', quiet = false;
    var showArc = false, curSeat = null, nextSeat = null;
    var N = this.seatCount();
    if (!running && this.phase !== 'ended') {
      this.showText('ready', this.pendingStart ? '' : c.ready);
    } else if (this.phase === 'ended') {
      this.showText('final', c.ending);
      counter = c.ended;
    } else if (!cur || cur.pre || countIn) {
      var n = countIn ? c.countIn[cur.g % 4] : '';
      this.showText('count', n);
    } else if (cur.ph.kind === 'practice') {
      var card = c.cards[this.card];
      cardNo = MT.fmt(c.cardCounter, { n: this.card + 1, m: c.cards.length });
      this.showCard(this.card);
      if (card.kind === 'line') { cueOn = b >= 8 && b < 12; quiet = b < 8; if (b >= 12) preview = MT.lineText(c.exampleLine); }
      if (card.kind === 'order') showArc = true;
    } else if (entry) {
      var e = entry.e, ph = cur.ph;
      var nxt = ph.plan[entry.idx + 1];
      var lines = ph.plan.filter(function (x) { return x.type === 'line'; }).length;
      var done = ph.plan.slice(0, entry.idx).filter(function (x) { return x.type === 'line'; }).length;
      showArc = true;
      if (e.type === 'intro') this.showText('intro', c.intro);
      else if (e.type === 'refrain') this.showText('refrain', c.refrain);
      else if (e.type === 'line') {
        this.showLine(e.line); cueOn = b >= 8 && b < 12; quiet = b < 8;
        if (b < 8) curSeat = MT.seatFor(e.n, N);
      } else if (e.type === 'final' || e.type === 'done') this.showText('final', c.ending);
      if (e.type === 'intro' && b >= 12) this.showText('count', c.countIn[b - 12]);
      counter = MT.fmt(c.counter, { n: e.type === 'line' ? e.n : done, m: lines });
      if (b >= 12 && nxt) {
        preview = nxt.type === 'line' ? MT.lineText(nxt.line) : (nxt.type === 'refrain' ? c.refrain : '');
        if (nxt.type === 'line') nextSeat = MT.seatFor(nxt.n, N);
      }
    }
    this.cue.classList.toggle('is-on', cueOn);
    // look only: the line steps back while "aru aru!" takes the stage; the response row exists where it is used
    var ck = running && cur && !cur.pre && !countIn && cur.ph && cur.ph.kind === 'practice' ? (c.cards[this.card] || {}).kind : '';
    this.el.classList.toggle('is-response', cueOn);
    this.el.classList.toggle('has-cue', this.phase === 'song' || ck === 'line');
    this.el.setAttribute('data-card-kind', ck || '');
    this.el.setAttribute('data-entry', entry && running ? entry.e.type : '');
    this.lights.classList.toggle('is-quiet', quiet);
    this.quietEl.classList.toggle('is-on', quiet);
    this.el.classList.toggle('is-quiet', quiet);
    this.setText(this.preview, preview);
    this.preview.classList.toggle('is-on', !!preview);
    this.arcBox.hidden = !showArc;
    if (showArc) { this.drawArc(); this.markSeats(curSeat, nextSeat); }
    if (this.phase === 'stopped' || this.phase === 'practice' || this.phase === 'ended') {
      var nl = (this.opts.getLines() || []).length;
      var fromStop = this.phase !== 'practice';
      var secs = MT.songSeconds(MT.songPlan(new Array(nl).fill(0), C().SONG_FORM, fromStop), this.pendingBpm || this.bpm, fromStop);
      if (this.phase !== 'ended') counter = MT.fmt(c.planInfo, { n: nl, t: MT.mmss(secs) });
    }
    this.setText(this.counter, counter);
    this.setText(this.cardNo, cardNo);
    // the stage may have changed size (arc shown/hidden, meta lines): refit if so
    if (this.fitSize !== this.lineBox.clientWidth + 'x' + this.lineBox.clientHeight) this.fitMain();
  };
  P.destroy = function () { clearInterval(this.tick); root.cancelAnimationFrame(this.rafId); this.stopAudio(); };
  P.debug = function () {
    return { phase: this.phase, armed: this.armed, bpm: this.bpm, pendingBpm: this.pendingBpm, card: this.card, clock: this.clockDomain,
      ctxState: this.ctx ? this.ctx.state : null, seats: this.seatCount(), flip: this.seatFlip, quiet: this.lights.classList.contains('is-quiet'), cur: (function (x) { return x && !x.pre ? { g: x.g, c: x.c, b: x.b, kind: x.ph && x.ph.kind } : null; })(this.current()) };
  };
  MT.Conductor = Conductor;
})(window);
