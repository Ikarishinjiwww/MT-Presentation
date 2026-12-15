/* relay.js — transports (firebase | ntfy | demo) and the Room client
   (local mirror, decryption, offline outbox with retry/backoff, resync).
   Works in browsers (classic script) and Node 22 (require; pass EventSource). No user-visible text. */
(function (root) {
  'use strict';
  var MT = root.MT = root.MT || (typeof require === 'function' ? require('./core.js') : {});

  function noop() {}
  function splitPath(p) { return String(p || '').split('/').filter(Boolean); }
  function isObj(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }
  function clone(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }

  /* set value at segments inside obj (null/undefined deletes and prunes empty parents) */
  function setIn(rootObj, segs, val) {
    if (!segs.length) return isObj(val) ? clone(val) : (val === null || val === undefined ? {} : val);
    var stack = [rootObj];
    var cur = rootObj;
    for (var i = 0; i < segs.length - 1; i++) {
      if (!isObj(cur[segs[i]])) {
        if (val === null || val === undefined) return rootObj;
        cur[segs[i]] = {};
      }
      cur = cur[segs[i]];
      stack.push(cur);
    }
    var last = segs[segs.length - 1];
    if (val === null || val === undefined) {
      delete cur[last];
      for (var j = segs.length - 1; j > 0; j--) {
        if (Object.keys(stack[j]).length === 0) delete stack[j - 1][segs[j - 1]];
        else break;
      }
    } else {
      cur[last] = clone(val);
    }
    return rootObj;
  }
  /* apply a Firebase-style put/patch event to a mirror object; returns the new mirror */
  function applyEvent(mirror, kind, path, data) {
    var segs = splitPath(path);
    if (kind === 'put') return setIn(mirror, segs, data);
    if (kind === 'patch' && isObj(data)) {
      Object.keys(data).forEach(function (k) {
        mirror = setIn(mirror, segs.concat(splitPath(k)), data[k]);
      });
    }
    return mirror;
  }
  MT.applyEvent = applyEvent;
  MT.setIn = setIn;

  function timeoutFetch(fetchFn, url, init, ms) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    if (ctl) init.signal = ctl.signal;
    var t = setTimeout(function () { if (ctl) ctl.abort(); }, ms || 12000);
    return fetchFn(url, init).then(function (r) { clearTimeout(t); return r; }, function (e) { clearTimeout(t); throw e; });
  }
  function httpError(status, body) { var e = new Error('HTTP ' + status); e.status = status; e.body = body; return e; }
  function checkJson(r) {
    return r.text().then(function (t) {
      if (!r.ok) throw httpError(r.status, t);
      try { return JSON.parse(t); } catch (e) { return null; }
    });
  }

  /* ======================= Firebase RTDB REST + SSE ======================= */
  function FirebaseTransport(opts) {
    this.origin = opts.origin;
    this.ES = opts.EventSource || root.EventSource;
    this.fetch = opts.fetch || (root.fetch ? root.fetch.bind(root) : null);
    this.staleMs = opts.staleMs || 75000;
    this.kind = 'firebase';
  }
  FirebaseTransport.prototype.url = function (path) { return this.origin + path + '.json'; };
  FirebaseTransport.prototype.get = function (path) {
    return timeoutFetch(this.fetch, this.url(path), { method: 'GET', cache: 'no-store' }).then(checkJson);
  };
  FirebaseTransport.prototype.put = function (path, value) {
    return timeoutFetch(this.fetch, this.url(path), {
      method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(value)
    }).then(checkJson);
  };
  FirebaseTransport.prototype.del = function (path) {
    return timeoutFetch(this.fetch, this.url(path), { method: 'DELETE' }).then(checkJson);
  };
  FirebaseTransport.prototype.listen = function (path, h) {
    var self = this;
    var es = null, closed = false, attempt = 0, retryTimer = null, staleTimer = null;
    function arm() {
      clearTimeout(staleTimer);
      staleTimer = setTimeout(function () { reconnect('stale'); }, self.staleMs);
    }
    function parse(e) { try { return JSON.parse(e.data); } catch (x) { return null; } }
    function connect() {
      if (closed) return;
      try { es = new self.ES(self.url(path)); } catch (e) { schedule('construct'); return; }
      var cur = es;
      es.onopen = function () { if (cur !== es) return; attempt = 0; arm(); (h.onOpen || noop)(); };
      es.addEventListener('put', function (e) {
        if (cur !== es) return; arm(); var d = parse(e); if (d) h.onEvent('put', d.path, d.data);
      });
      es.addEventListener('patch', function (e) {
        if (cur !== es) return; arm(); var d = parse(e); if (d) h.onEvent('patch', d.path, d.data);
      });
      es.addEventListener('keep-alive', function () { if (cur !== es) return; arm(); (h.onAlive || noop)(); });
      es.addEventListener('cancel', function () { if (cur !== es) return; (h.onError || noop)('cancel'); reconnect('cancel'); });
      es.addEventListener('auth_revoked', function () { if (cur !== es) return; reconnect('auth_revoked'); });
      es.onerror = function () { if (cur !== es) return; reconnect('error'); };
      arm();
    }
    function teardown() {
      clearTimeout(staleTimer);
      if (es) { try { es.close(); } catch (e) { /* ignore */ } es = null; }
    }
    function schedule(reason) {
      if (closed) return;
      clearTimeout(retryTimer);
      var d = MT.backoff(attempt++);
      (h.onDown || noop)(reason, d);
      retryTimer = setTimeout(connect, d);
    }
    function reconnect(reason) { teardown(); schedule(reason); }
    connect();
    return {
      close: function () { closed = true; clearTimeout(retryTimer); teardown(); },
      reconnect: function () { if (closed) return; teardown(); clearTimeout(retryTimer); attempt = 0; (h.onDown || noop)('manual', 0); connect(); }
    };
  };

  /* ======================= ntfy (fallback) ======================= */
  function NtfyTransport(opts) {
    this.base = (opts.base || 'https://ntfy.sh').replace(/\/+$/, '');
    this.room = opts.room;
    this.ES = opts.EventSource || root.EventSource;
    this.fetch = opts.fetch || (root.fetch ? root.fetch.bind(root) : null);
    this.staleMs = opts.staleMs || 90000;
    this.kind = 'ntfy';
  }
  NtfyTransport.prototype.topics = function () {
    return { s: 'mt_' + this.room + '_s', p: 'mt_' + this.room + '_p' };
  };
  NtfyTransport.prototype.rel = function (path) {
    var pre = '/mt/' + this.room;
    if (path.indexOf(pre) !== 0) throw new Error('path outside room');
    return path.slice(pre.length) || '/';
  };
  NtfyTransport.prototype.topicFor = function (rel) {
    return /^\/state(\/|$)/.test(rel) ? this.topics().s : this.topics().p;
  };
  NtfyTransport.prototype.publish = function (topic, rel, value) {
    return timeoutFetch(this.fetch, this.base + '/' + topic, {
      method: 'POST', body: JSON.stringify({ p: rel, v: value })
    }).then(function (r) { return r.text().then(function (t) { if (!r.ok) throw httpError(r.status, t); return value; }); });
  };
  NtfyTransport.prototype.put = function (path, value) {
    var rel = this.rel(path);
    if (rel === '/') {
      var t = this.topics(), self = this;
      return Promise.all([self.publish(t.s, '/', value), self.publish(t.p, '/', value)]).then(function () { return value; });
    }
    return this.publish(this.topicFor(rel), rel, value);
  };
  NtfyTransport.prototype.del = function (path) { return this.put(path, null).then(function () { return null; }); };
  NtfyTransport.prototype.poll = function (topic, since) {
    return timeoutFetch(this.fetch, this.base + '/' + topic + '/json?poll=1&since=' + encodeURIComponent(since || '12h'), { method: 'GET', cache: 'no-store' })
      .then(function (r) {
        return r.text().then(function (t) {
          if (!r.ok) throw httpError(r.status, t);
          return t.split('\n').filter(Boolean).map(function (l) { try { return JSON.parse(l); } catch (e) { return null; } })
            .filter(function (m) { return m && m.event === 'message'; });
        });
      });
  };
  function decodeMsg(m) { try { var o = JSON.parse(m.message); if (o && typeof o.p === 'string') return o; } catch (e) { /* ignore */ } return null; }
  /* rebuild a tree (relative to room) from messages in order */
  function reduceMsgs(msgs) {
    var tree = {};
    msgs.forEach(function (m) { var o = decodeMsg(m); if (o) tree = setIn(tree, splitPath(o.p), o.v); });
    return tree;
  }
  NtfyTransport.prototype.get = function (path) {
    var rel = this.rel(path), t = this.topics(), self = this;
    var topics = rel === '/' ? [t.s, t.p] : [this.topicFor(rel)];
    return Promise.all(topics.map(function (tp) { return self.poll(tp); })).then(function (lists) {
      var tree = {};
      lists.forEach(function (l) { var sub = reduceMsgs(l); Object.keys(sub).forEach(function (k) { tree[k] = sub[k]; }); });
      var segs = splitPath(rel), cur = tree;
      for (var i = 0; i < segs.length; i++) { if (!isObj(cur)) return null; cur = cur[segs[i]]; }
      return cur === undefined || (isObj(cur) && !Object.keys(cur).length) ? null : cur;
    });
  };
  NtfyTransport.prototype.listen = function (path, h) {
    var self = this;
    var rel = this.rel(path);
    var t = this.topics();
    var topics = rel === '/' ? [t.s, t.p] : [this.topicFor(rel)];
    var closed = false;
    var subs = {};
    var parts = {}; // topic -> tree relative to room
    function relToListen(p) {
      if (rel === '/') return p;
      if (p === '/') return '/';
      if (p.indexOf(rel) === 0) return p.slice(rel.length) || '/';
      return null;
    }
    function merged() {
      var tree = {};
      topics.forEach(function (tp) { var sub = parts[tp] || {}; Object.keys(sub).forEach(function (k) { tree[k] = sub[k]; }); });
      if (rel === '/') return tree;
      var segs = splitPath(rel), cur = tree;
      for (var i = 0; i < segs.length; i++) { if (!isObj(cur)) return null; cur = cur[segs[i]]; }
      return cur === undefined ? null : cur;
    }
    function startTopic(tp) {
      var st = subs[tp] = { es: null, lastId: null, seen: {}, attempt: 0, retry: null, stale: null };
      function arm() { clearTimeout(st.stale); st.stale = setTimeout(function () { restart('stale'); }, self.staleMs); }
      function teardown() { clearTimeout(st.stale); if (st.es) { try { st.es.close(); } catch (e) { /* ignore */ } st.es = null; } }
      function restart(reason) {
        teardown();
        if (closed) return;
        clearTimeout(st.retry);
        var d = MT.backoff(st.attempt++);
        (h.onDown || noop)(reason, d);
        st.retry = setTimeout(go, d);
      }
      function handle(m) {
        if (!m || m.event !== 'message' || st.seen[m.id]) return;
        st.seen[m.id] = 1; st.lastId = m.id;
        var o = decodeMsg(m); if (!o) return;
        parts[tp] = setIn(parts[tp] || {}, splitPath(o.p), o.v);
        var lp = relToListen(o.p);
        if (lp !== null) h.onEvent('put', lp, o.v);
      }
      function go() {
        if (closed) return;
        // full resync: reload history, rebuild this topic's part, emit whole tree
        self.poll(tp, '12h').then(function (msgs) {
          if (closed) return;
          st.seen = {};
          msgs.forEach(function (m) { st.seen[m.id] = 1; st.lastId = m.id; });
          parts[tp] = reduceMsgs(msgs);
          h.onEvent('put', '/', merged());
          var url = self.base + '/' + tp + '/sse' + (st.lastId ? '?since=' + encodeURIComponent(st.lastId) : '?since=0s');
          var es = st.es = new self.ES(url);
          es.onopen = function () { if (st.es !== es) return; st.attempt = 0; arm(); (h.onOpen || noop)(); };
          es.onmessage = function (e) { if (st.es !== es) return; arm(); var m; try { m = JSON.parse(e.data); } catch (x) { return; } handle(m); };
          es.addEventListener('keepalive', function () { if (st.es === es) { arm(); (h.onAlive || noop)(); } });
          es.addEventListener('open', function () { if (st.es === es) arm(); });
          es.onerror = function () { if (st.es !== es) return; restart('error'); };
          arm();
        }, function () { restart('poll'); });
      }
      st.go = go; st.teardown = teardown;
      go();
    }
    topics.forEach(startTopic);
    return {
      close: function () { closed = true; topics.forEach(function (tp) { clearTimeout(subs[tp].retry); subs[tp].teardown(); }); },
      reconnect: function () { topics.forEach(function (tp) { var s = subs[tp]; s.teardown(); clearTimeout(s.retry); s.attempt = 0; s.go(); }); }
    };
  };

  /* ======================= demo (in-memory, same semantics as Firebase) ======================= */
  var demoHub = { tree: {}, listeners: [] };
  MT.demoHub = demoHub;
  function DemoTransport() { this.kind = 'demo'; }
  function getAt(tree, segs) { var cur = tree; for (var i = 0; i < segs.length; i++) { if (!isObj(cur)) return null; cur = cur[segs[i]]; } return cur === undefined ? null : clone(cur); }
  function demoNotify(path, kind, data) {
    var ps = splitPath(path);
    demoHub.listeners.slice().forEach(function (l) {
      var ls = splitPath(l.path);
      var under = ps.length >= ls.length && ls.every(function (s, i) { return ps[i] === s; });
      var above = ls.length > ps.length && ps.every(function (s, i) { return ls[i] === s; });
      setTimeout(function () {
        if (l.closed) return;
        if (under) l.h.onEvent(kind, '/' + ps.slice(ls.length).join('/'), clone(data));
        else if (above) l.h.onEvent('put', '/', getAt(demoHub.tree, ls));
      }, 5);
    });
  }
  DemoTransport.prototype.get = function (path) { return Promise.resolve(getAt(demoHub.tree, splitPath(path))); };
  DemoTransport.prototype.put = function (path, value) {
    demoHub.tree = setIn(demoHub.tree, splitPath(path), value);
    demoNotify(path, 'put', value);
    return Promise.resolve(value);
  };
  DemoTransport.prototype.del = function (path) { return this.put(path, null).then(function () { return null; }); };
  DemoTransport.prototype.listen = function (path, h) {
    var l = { path: path, h: h, closed: false };
    demoHub.listeners.push(l);
    setTimeout(function () { if (!l.closed) { (h.onOpen || noop)(); h.onEvent('put', '/', getAt(demoHub.tree, splitPath(path))); } }, 5);
    return {
      close: function () { l.closed = true; demoHub.listeners = demoHub.listeners.filter(function (x) { return x !== l; }); },
      reconnect: function () { setTimeout(function () { if (!l.closed) h.onEvent('put', '/', getAt(demoHub.tree, splitPath(path))); }, 5); }
    };
  };

  MT.makeTransport = function (o) {
    if (o.demo) return new DemoTransport();
    if (o.fb) return new FirebaseTransport({ origin: o.fb, EventSource: o.EventSource, fetch: o.fetch, staleMs: o.staleMs });
    return new NtfyTransport({ base: o.nt || undefined, room: o.room, EventSource: o.EventSource, fetch: o.fetch, staleMs: o.staleMs });
  };
  MT.FirebaseTransport = FirebaseTransport;
  MT.NtfyTransport = NtfyTransport;
  MT.DemoTransport = DemoTransport;

  /* ======================= Room client ======================= */
  /* scope 'room': mirror of /mt/<room> (screen); scope 'state': mirror of /mt/<room>/state (phone) */
  function Room(o) {
    this.t = o.transport;
    this.room = o.room;
    this.key = o.key;
    this.scope = o.scope || 'room';
    this.store = o.store || MT.store;
    this.onChange = o.onChange || noop;
    this.onStatus = o.onStatus || noop;
    this.base = '/mt/' + o.room;
    this.mkey = 'mt.mirror.' + this.scope + '.' + o.room;
    this.okey = 'mt.outbox.' + o.room + (o.outboxTag ? '.' + o.outboxTag : '');
    this.raw = this.store.get(this.mkey, {}) || {};
    this.outbox = this.store.get(this.okey, []) || [];
    this.echo = {};   // written but not yet seen back in the stream: path -> {v, c, t}
    this.cache = {};
    this.gen = 0;
    this.view = { state: null, p: {}, manual: {} };
    this.status = { connected: false, everConnected: false, pending: this.outbox.length, failing: false, lastError: null, undecryptable: 0, lastEventAt: 0, rejected: 0 };
    this.attempt = 0;
    this.flushing = false;
    this.retryTimer = null;
    this.waiters = [];
    this.seqId = Date.now();
  }
  Room.prototype.start = function () {
    var self = this;
    this.decode();
    this.handle = this.t.listen(this.scope === 'room' ? this.base : this.base + '/state', {
      onEvent: function (kind, path, data) { self.onEvent(kind, path, data); },
      onOpen: function () { self.setStatus({ connected: true, everConnected: true }); self.kick(); },
      onAlive: function () { self.setStatus({ connected: true, lastEventAt: Date.now() }); },
      onDown: function () { self.setStatus({ connected: false }); },
      onError: function (e) { self.setStatus({ connected: false, lastError: String(e) }); }
    });
    this.flush();
    return this;
  };
  Room.prototype.stop = function () {
    if (this.handle) this.handle.close();
    clearTimeout(this.retryTimer);
    this.stopped = true;
  };
  /* resync: reopen stream (full put "/") and retry outbox now */
  Room.prototype.resync = function () {
    if (this.handle && this.handle.reconnect) this.handle.reconnect();
    this.kick();
  };
  Room.prototype.kick = function () {
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.attempt = 0;
    this.flush();
  };
  Room.prototype.setStatus = function (patch) {
    var changed = false;
    for (var k in patch) if (this.status[k] !== patch[k]) { this.status[k] = patch[k]; changed = true; }
    if (changed) this.onStatus(this.status);
  };
  Room.prototype.onEvent = function (kind, path, data) {
    this.raw = applyEvent(isObj(this.raw) ? this.raw : {}, kind, path, data);
    if (!isObj(this.raw)) this.raw = this.raw === null || this.raw === undefined ? {} : this.raw;
    if (this.scope === 'room' && isObj(this.raw) && !Object.keys(this.raw).length) this.emptySeenAt = Date.now();   // the stream says: the room is empty now
    this.setStatus({ connected: true, everConnected: true, lastEventAt: Date.now() });
    this.persistMirror();
    this.decode();
    var self = this;
    this.waiters = this.waiters.filter(function (w) { if (w.test(self.raw)) { w.resolve(); return false; } return true; });
  };
  Room.prototype.persistMirror = function () {
    var self = this;
    if (this.pmTimer) return;
    this.pmTimer = setTimeout(function () { self.pmTimer = null; self.store.set(self.mkey, self.raw); }, 200);
  };
  Room.prototype.dec = function (doc) {
    var self = this;
    if (!isObj(doc) || typeof doc.c !== 'string') return Promise.resolve(undefined);
    if (!this.cache[doc.c]) {
      this.cache[doc.c] = MT.decrypt(this.key, doc.c).then(null, function () { self.status.undecryptable++; return undefined; });
    }
    return this.cache[doc.c];
  };
  Room.prototype.decode = function () {
    this.pruneEcho();
    var self = this, g = ++this.gen, raw = this.raw;
    var jobs = [], out = { state: null, p: {}, manual: {} };
    if (this.scope === 'state') {
      jobs.push(this.dec(raw).then(function (v) { out.state = v || null; }));
    } else {
      jobs.push(this.dec(raw.state).then(function (v) { out.state = v || null; }));
      ['p', 'manual'].forEach(function (col) {
        var c = isObj(raw[col]) ? raw[col] : {};
        Object.keys(c).forEach(function (id) {
          jobs.push(self.dec(c[id]).then(function (v) { if (v !== undefined && v !== null) out[col][id] = v; }));
        });
      });
    }
    return Promise.all(jobs).then(function () {
      if (g !== self.gen) return;
      self.remote = out;
      self.emit();
    });
  };
  Room.prototype.rawAt = function (path) {
    var segs = splitPath(path), cur = this.scope === 'state' ? { state: this.raw } : this.raw;
    for (var i = 0; i < segs.length; i++) { if (!isObj(cur)) return null; cur = cur[segs[i]]; if (cur === undefined) return null; }
    return cur;
  };
  Room.prototype.pruneEcho = function () {
    var self = this, now = Date.now();
    Object.keys(this.echo).forEach(function (path) {
      var e = self.echo[path], r = self.rawAt(path);
      var seen = e.c === null ? (r === null || (isObj(r) && !Object.keys(r).length)) : (isObj(r) && r.c === e.c);
      if (seen || now - e.t > 15000) delete self.echo[path];
    });
  };
  Room.prototype.overlay = function (base) {
    var v = { state: base.state, p: Object.assign({}, base.p), manual: Object.assign({}, base.manual) };
    var self = this;
    var entries = Object.keys(this.echo).map(function (k) { return { path: k, v: self.echo[k].v }; }).concat(this.outbox);
    entries.forEach(function (e) {
      var s = splitPath(e.path);
      if (!s.length) { if (e.v === null) v = { state: null, p: {}, manual: {} }; return; }
      if (s[0] === 'state' && s.length === 1) {
        if (e.v === null) v.state = null;
        else if (!v.state || (e.v.seq || 0) >= (v.state.seq || 0)) v.state = e.v;
      } else if ((s[0] === 'p' || s[0] === 'manual') && s.length === 2) {
        if (e.v === null) delete v[s[0]][s[1]]; else v[s[0]][s[1]] = e.v;
      }
    });
    return v;
  };
  Room.prototype.emit = function () {
    this.view = this.overlay(this.remote || { state: null, p: {}, manual: {} });
    this.onChange(this.view);
  };
  Room.prototype.saveOutbox = function () {
    this.store.set(this.okey, this.outbox);
    this.setStatus({ pending: this.outbox.length });
  };
  /* queue a write (plain object or null to delete); rel path like "/p/<pid>" or "/state" or "" (room) */
  Room.prototype.put = function (rel, value) {
    rel = rel === '/' ? '' : rel;
    if (rel === '') this.outbox = []; // clearing the room supersedes everything queued
    else this.outbox = this.outbox.filter(function (e) { return e.path !== rel; });
    this.outbox.push({ path: rel, v: value === undefined ? null : clone(value), id: ++this.seqId });
    if (rel === '' && value === null) { this.raw = {}; this.persistMirror(); this.remote = { state: null, p: {}, manual: {} }; this.clearPutAt = Date.now(); }
    this.saveOutbox();
    this.emit();
    this.kick();
  };
  Room.prototype.isPending = function (rel) { return this.outbox.some(function (e) { return e.path === rel; }); };
  Room.prototype.flush = function () {
    var self = this;
    if (this.flushing || this.stopped) return;
    var e = this.outbox[0];
    if (!e) { this.setStatus({ failing: false, pending: 0 }); return; }
    this.flushing = true;
    var sentC = null;
    var p = e.v === null ? this.t.del(this.base + e.path) :
      MT.encrypt(this.key, e.v).then(function (enc) { sentC = enc.c; return self.t.put(self.base + e.path, enc); });
    p.then(function () {
      self.flushing = false;
      if (e.path === '') self.echo = {};
      // A room clear the stream has already confirmed (the room was reported empty after we asked for it) gets no echo:
      // that echo only ends when the room is seen empty, so, arriving late, it would hide everything written after the
      // clear (the next answers, the state) until it timed out.
      if (!(e.path === '' && e.v === null && self.emptySeenAt && self.emptySeenAt >= (self.clearPutAt || 0))) self.echo[e.path] = { v: e.v, c: sentC, t: Date.now() };
      self.outbox = self.outbox.filter(function (x) { return x !== e; });
      self.attempt = 0;
      self.saveOutbox();
      self.setStatus({ failing: false, lastError: null });
      self.flush();
    }, function (err) {
      self.flushing = false;
      var st = err && err.status;
      if (st && st >= 400 && st < 500 && st !== 408 && st !== 429) {
        // permanently rejected (e.g. rules): drop so it does not block the queue
        self.outbox = self.outbox.filter(function (x) { return x !== e; });
        self.saveOutbox();
        self.setStatus({ rejected: self.status.rejected + 1, lastError: 'HTTP ' + st });
        self.flush();
        return;
      }
      self.setStatus({ failing: true, lastError: String(err && err.message || err) });
      clearTimeout(self.retryTimer);
      self.retryTimer = setTimeout(function () { self.retryTimer = null; self.flush(); }, MT.backoff(self.attempt++));
    });
  };
  Room.prototype.waitRaw = function (test, ms) {
    var self = this;
    return new Promise(function (resolve, reject) {
      if (test(self.raw)) return resolve();
      var w = { test: test, resolve: resolve };
      self.waiters.push(w);
      setTimeout(function () { self.waiters = self.waiters.filter(function (x) { return x !== w; }); reject(new Error('timeout')); }, ms || 10000);
    });
  };
  /* round trip: write -> see it in the stream -> delete -> see it gone */
  Room.prototype.selfTest = function () {
    var self = this;
    var id = '_st' + MT.randomId(13);
    var t0 = Date.now(), enc, t1;
    var now = function () { return Date.now(); };
    return MT.encrypt(this.key, { selftest: true }).then(function (e) {
      enc = e;
      var seen = self.scope === 'room' ? self.waitRaw(function (r) { return r.manual && r.manual[id] && r.manual[id].c === enc.c; }, 10000) : Promise.resolve();
      return Promise.all([self.t.put(self.base + '/manual/' + id, enc), seen]);
    }).then(function () {
      t1 = now();
      var gone = self.scope === 'room' ? self.waitRaw(function (r) { return !(r.manual && r.manual[id]); }, 10000) : Promise.resolve();
      return Promise.all([self.t.del(self.base + '/manual/' + id), gone]);
    }).then(function () {
      return { ok: true, writeReadMs: t1 - t0, totalMs: now() - t0 };
    }, function (err) {
      self.t.del(self.base + '/manual/' + id).then(noop, noop);
      return { ok: false, error: String(err && err.message || err) };
    });
  };
  MT.Room = Room;

  if (typeof module !== 'undefined' && module.exports) module.exports = MT;
})(typeof window !== 'undefined' ? window : globalThis);
