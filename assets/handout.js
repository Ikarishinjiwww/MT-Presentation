/* handout.js — handout.html: the companion page in archive mode (everything open, no forms, no personal data).
   Falls back to the plain handout text if the companion cannot run. Not linked before the end of the talk. */
(function () {
  'use strict';
  MT.applyLang();
  var app = document.getElementById('app');
  /* a public file: before the end of the talk it shows only a notice (the phones link to it with #after once the talk has ended) */
  var OPEN_AT = Date.parse('2026-12-16T15:00:00Z');   // 2026-12-17 00:00 JST
  if (!/(^#|&)after(=|&|$)/.test(location.hash) && Date.now() < OPEN_AT && window.MT_COMPANION) {
    document.title = window.MT_COMPANION.header.course;
    app.appendChild(MT.h('main', { class: 'phone-main handout-later' }, [MT.bi(window.MT_COMPANION.ui.archiveLater)]));
    document.body.classList.add('companion'); window.__mtArchiveLocked = true;
    return;
  }
  try {
    if (!window.MT_COMPANION || typeof MT.Companion !== 'function') throw new Error('no companion');
    var comp = new MT.Companion({ app: app, archive: true, room: 'archive', store: MT.makeStore(null) });
    comp.update({});
    window.__mtArchive = comp;
  } catch (e) {
    document.body.classList.remove('companion');
    app.textContent = '';
    var main = MT.h('main', { id: 'handout', class: 'phone-main' });
    app.appendChild(main);
    document.title = window.MT_CONTENT.handoutTitle + ' | ' + window.MT_CONTENT.session;
    MT.renderHandout(main);
  }
})();
