/* core.js — shared utilities (URL fragment, ids, base64url, AES-GCM, storage, text length).
   Works in browsers (classic script) and in Node 22 (require). Contains no user-visible text. */
(function (root) {
  'use strict';
  var MT = root.MT = root.MT || {};

  var ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  var STEPS = ['idle', 'checkin', 'vote', 'write', 'song', 'after', 'sheet', 'end'];
  MT.STEPS = STEPS;
  MT.ROOM_RE = /^[A-Za-z0-9_-]{22}$/;
  MT.PID_RE = /^[A-Za-z0-9_-]{16}$/;

  function cryptoObj() { return root.crypto || null; }

  MT.randomId = function (len) {
    var c = cryptoObj();
    if (!c || !c.getRandomValues) throw new Error('crypto.getRandomValues unavailable');
    var bytes = new Uint8Array(len);
    c.getRandomValues(bytes);
    var s = '';
    for (var i = 0; i < len; i++) s += ALPHABET[bytes[i] & 63];
    return s;
  };

  MT.b64uEncode = function (bytes) {
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    var b64 = typeof btoa === 'function' ? btoa(bin) : Buffer.from(bin, 'binary').toString('base64');
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  MT.b64uDecode = function (s) {
    if (typeof s !== 'string' || !/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('bad base64url');
    var b64 = s.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    var bin = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  };

  MT.newKeyString = function () {
    var b = new Uint8Array(16);
    cryptoObj().getRandomValues(b);
    return MT.b64uEncode(b);
  };

  /* ---------- Firebase origin normalisation ---------- */
  MT.normFb = function (s) {
    if (typeof s !== 'string') return null;
    s = s.trim();
    if (!s) return null;
    var m = /^(https?):\/\/([^\/?#]+)\/?$/i.exec(s.replace(/\/+$/, '/'));
    var scheme, host;
    if (m) { scheme = m[1].toLowerCase(); host = m[2]; }
    else if (/^[A-Za-z0-9.-]+(:\d+)?$/.test(s)) { scheme = 'https'; host = s; }
    else {
      var m2 = /^(https?):\/\/([^\/?#]+)/i.exec(s);
      if (!m2) return null;
      scheme = m2[1].toLowerCase(); host = m2[2];
    }
    if (!/^[A-Za-z0-9.-]+(:\d+)?$/.test(host)) return null;
    host = host.toLowerCase();
    return scheme + '://' + host;
  };
  /* short form used inside links: host only for https */
  MT.fbForLink = function (origin) {
    if (!origin) return '';
    return /^https:\/\//.test(origin) ? origin.slice(8) : origin;
  };

  /* ---------- fragment ---------- */
  MT.parseHash = function (hash) {
    var h = String(hash || '').replace(/^#/, '');
    var out = {};
    h.split('&').forEach(function (kv) {
      if (!kv) return;
      var i = kv.indexOf('=');
      var k = i < 0 ? kv : kv.slice(0, i);
      var v = i < 0 ? '' : kv.slice(i + 1);
      try { v = decodeURIComponent(v); } catch (e) { /* keep raw */ }
      out[k] = v;
    });
    return {
      r: MT.ROOM_RE.test(out.r || '') ? out.r : null,
      rawR: out.r || null,
      k: out.k || null,
      fb: out.fb ? MT.normFb(out.fb) : null,
      rawFb: out.fb || null,
      view: out.view || null,
      embed: out.embed === '1',
      demo: out.demo === '1',
      relay: out.relay || null,
      nt: out.nt ? MT.normFb(out.nt) : null,
      raw: out
    };
  };
  MT.buildHash = function (o) {
    var parts = [];
    ['r', 'k', 'fb', 'relay', 'nt', 'view', 'embed', 'demo'].forEach(function (key) {
      if (o[key] === undefined || o[key] === null || o[key] === '' || o[key] === false) return;
      var v = o[key] === true ? '1' : String(o[key]);
      parts.push(key + '=' + encodeURIComponent(v).replace(/%3A/gi, ':').replace(/%2F/gi, '/'));
    });
    return '#' + parts.join('&');
  };

  MT.keyValid = function (k) {
    try { return MT.b64uDecode(k).length === 16; } catch (e) { return false; }
  };

  /* ---------- crypto ---------- */
  MT.cryptoAvailable = function () {
    var c = cryptoObj();
    return !!(c && c.subtle && typeof c.subtle.importKey === 'function');
  };
  MT.importKey = function (k) {
    var raw = MT.b64uDecode(k);
    if (raw.length !== 16) return Promise.reject(new Error('key must be 128 bit'));
    return cryptoObj().subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  };
  var enc = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
  var dec = typeof TextDecoder !== 'undefined' ? new TextDecoder() : null;
  MT.encrypt = function (key, obj) {
    var iv = new Uint8Array(12);
    cryptoObj().getRandomValues(iv);
    var pt = enc.encode(JSON.stringify(obj));
    return cryptoObj().subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, pt).then(function (ct) {
      var ctb = new Uint8Array(ct);
      var all = new Uint8Array(12 + ctb.length);
      all.set(iv, 0); all.set(ctb, 12);
      return { c: MT.b64uEncode(all), u: Date.now() };
    });
  };
  MT.decrypt = function (key, c) {
    var all;
    try { all = MT.b64uDecode(c); } catch (e) { return Promise.reject(e); }
    if (all.length < 13) return Promise.reject(new Error('short'));
    return cryptoObj().subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, key, all.slice(12))
      .then(function (pt) { return JSON.parse(dec.decode(pt)); });
  };

  /* ---------- text length (user-perceived characters) ---------- */
  var seg = null;
  try { if (typeof Intl !== 'undefined' && Intl.Segmenter) seg = new Intl.Segmenter('ja', { granularity: 'grapheme' }); } catch (e) { seg = null; }
  MT.chars = function (s) {
    s = String(s == null ? '' : s);
    if (seg) { var a = []; var it = seg.segment(s); for (var x of it) a.push(x.segment); return a; }
    return Array.from(s);
  };
  MT.charLen = function (s) { return MT.chars(s).length; };
  MT.clip = function (s, n) { var a = MT.chars(s); return a.length > n ? a.slice(0, n).join('') : String(s == null ? '' : s); };
  MT.cleanText = function (s, n) {
    // collapse whitespace/newlines, strip control chars, trim, clip
    s = String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
    return MT.clip(s, n);
  };

  /* ---------- storage with in-memory fallback ---------- */
  function makeStore(backend) {
    var mem = {};
    function ok() { try { return !!backend; } catch (e) { return false; } }
    return {
      get: function (k, dflt) {
        var v;
        if (Object.prototype.hasOwnProperty.call(mem, k)) v = mem[k];
        else {
          try { v = ok() ? backend.getItem(k) : null; } catch (e) { v = null; }
        }
        if (v === null || v === undefined) return dflt === undefined ? null : dflt;
        try { return JSON.parse(v); } catch (e) { return dflt === undefined ? null : dflt; }
      },
      set: function (k, val) {
        var s = JSON.stringify(val);
        try { if (ok()) { backend.setItem(k, s); delete mem[k]; return true; } } catch (e) { /* fall through */ }
        mem[k] = s; return false;
      },
      del: function (k) { delete mem[k]; try { if (ok()) backend.removeItem(k); } catch (e) { /* ignore */ } },
      _mem: mem
    };
  }
  var ls = null;
  try { ls = root.localStorage || null; } catch (e) { ls = null; }
  MT.store = makeStore(ls);
  MT.makeStore = makeStore;

  MT.backoff = function (attempt) {
    var base = Math.min(8000, 500 * Math.pow(2, Math.min(attempt, 6)));   // cap 8 s (≤ 10 s with jitter): a recovered relay is used again quickly
    return Math.round(base * (0.75 + Math.random() * 0.5));
  };

  /* deterministic string hash (FNV-1a) for stable jitter etc. */
  MT.hash = function (s) {
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  };
  MT.shuffle = function (arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var r = new Uint32Array(1); cryptoObj().getRandomValues(r);
      var j = r[0] % (i + 1); var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  };

  /* Song cycle list from SONG_FORM (see content.js). lines: array of line objects.
     [intro × introCycles (only withIntro)] → opening refrain → lines with a refrain after every
     `refrainEvery` lines (never directly before the ending) → refrain × endingRefrains → final chord. */
  MT.songPlan = function (lines, form, withIntro) {
    form = form || {};
    var every = Math.max(0, Math.floor(form.refrainEvery === undefined ? 5 : form.refrainEvery));
    var endN = Math.max(0, Math.floor(form.endingRefrains === undefined ? 1 : form.endingRefrains));
    var introN = Math.max(0, Math.floor(form.introCycles === undefined ? 1 : form.introCycles));
    var plan = [], i;
    if (withIntro) for (i = 0; i < introN; i++) plan.push({ type: 'intro' });
    plan.push({ type: 'refrain' });
    lines.forEach(function (l, k) {
      plan.push({ type: 'line', line: l, n: k + 1, of: lines.length });
      if (every > 0 && (k + 1) % every === 0 && k + 1 < lines.length) plan.push({ type: 'refrain', after: k + 1 });
    });
    for (i = 0; i < endN; i++) plan.push({ type: 'refrain', ending: true });
    plan.push({ type: 'final' });
    return plan;
  };
  /* duration in seconds: count-in (4 beats, only from stopped) + 16 beats per cycle, final chord counts 8 beats */
  MT.songSeconds = function (plan, bpm, withCountIn) {
    var beats = (withCountIn ? 4 : 0);
    plan.forEach(function (e) { beats += e.type === 'final' ? 8 : 16; });
    return beats * 60 / bpm;
  };
  /* reading order: line 1 = presenter (0); line i >= 2 = seat ((i - 2) mod N) + 1 */
  MT.seatFor = function (i, N) {
    i = Math.floor(i); N = Math.max(1, Math.floor(N));
    if (i <= 1) return 0;
    return ((i - 2) % N) + 1;
  };
  MT.mmss = function (sec) { sec = Math.round(sec); return Math.floor(sec / 60) + ':' + ('0' + sec % 60).slice(-2); };

  MT.stepIndex = function (s) { var i = STEPS.indexOf(s); return i < 0 ? 0 : i; };

  /* CSS custom property reader (browser only) */
  MT.token = function (name, el) {
    if (typeof getComputedStyle !== 'function') return '';
    return getComputedStyle(el || document.documentElement).getPropertyValue(name).trim();
  };
  MT.tokenNum = function (name, dflt, el) {
    var v = parseFloat(MT.token(name, el));
    return isFinite(v) ? v : dflt;
  };
  /* durations in theme are like "240ms" or "0.3s" */
  MT.tokenMs = function (name, dflt) {
    var v = MT.token(name);
    if (!v) return dflt;
    var n = parseFloat(v);
    if (!isFinite(n)) return dflt;
    return /ms$/.test(v) ? n : n * 1000;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = MT;
})(typeof window !== 'undefined' ? window : globalThis);
