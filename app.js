/* Sproutly: the page. Reads and draws state, handles forms and undo. */
(function () {
  'use strict';

  var C = window.SproutlyCore;
  var I = window.SproutlyI18n;
  var DATA_KEY = 'sproutly.data';
  var PREFS_KEY = 'sproutly.prefs';

  var state = C.emptyState();
  var prefs = { lang: null, theme: 'system' };
  var lang = 'en';
  var undoStack = [];
  var ui = { room: '', query: '', showArchived: false, away: null };
  var toastTimer = null;
  var lastFocus = null;

  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };

  function t(key, vars) { return I.t(lang, key, vars); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function today() { return C.localToday(); }
  function fld(form, name) { return form.querySelector('[name="' + name + '"]'); }
  function locale() { return I.LANGS[lang].locale; }

  /* ---------- Saving ---------- */

  function save() {
    try { localStorage.setItem(DATA_KEY, JSON.stringify(state)); return true; }
    catch (e) { toast(t('saveFailed')); return false; }
  }
  function savePrefs() { try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) {} }

  function loadAll() {
    try { prefs = Object.assign(prefs, JSON.parse(localStorage.getItem(PREFS_KEY) || '{}')); } catch (e) {}
    try { state = C.load(JSON.parse(localStorage.getItem(DATA_KEY) || 'null')); } catch (e) { state = C.emptyState(); }
    lang = I.LANGS[prefs.lang] ? prefs.lang : I.detect(navigator.languages || [navigator.language || 'en']);
  }

  // Every change goes through here, so it can be undone.
  function change(message, fn) {
    undoStack.push(JSON.stringify(state));
    if (undoStack.length > 30) undoStack.shift();
    fn();
    save();
    render();
    if (message) toast(message, true);
  }

  function undo() {
    var prev = undoStack.pop();
    if (!prev) return;
    state = C.load(JSON.parse(prev));
    save();
    render();
    toast(t('undone'));
  }

  /* ---------- Words for things ---------- */

  function spName(key) { return t('sp_' + key); }
  function plantLabel(p) { return p ? p.name : ''; }
  function fmtDate(d, opts) {
    var p = d.split('-');
    var date = new Date(+p[0], +p[1] - 1, +p[2]);
    try { return new Intl.DateTimeFormat(locale(), opts || { weekday: 'short', day: 'numeric', month: 'short' }).format(date); }
    catch (e) { return d; }
  }
  function fmtLong(d) { return fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' }); }
  function fmtShort(d) { return fmtDate(d, { day: 'numeric', month: 'short' }); }
  function fmtFull(d) { return fmtDate(d, { day: 'numeric', month: 'short', year: 'numeric' }); }
  function relDay(d) {
    var n = C.diffDays(today(), d);
    if (n === 0) return t('todayWord');
    if (n === 1) return t('tomorrow');
    if (n === -1) return t('yesterday');
    return n > 0 ? t('inDays', { n: n }) : t('daysAgo', { n: -n });
  }
  function fmtNum(n) { try { return new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(n); } catch (e) { return String(n); } }
  function unit() { return t(state.settings.units === 'in' ? 'unit_in' : 'unit_cm'); }

  /* ---------- Drawings ---------- */

  var KIND_ICONS = {
    water: '<path d="M12 3.5c3.2 4.2 5.5 7.3 5.5 10.2a5.5 5.5 0 0 1-11 0c0-2.9 2.3-6 5.5-10.2z" fill="currentColor"/>',
    feed: '<path d="M7 20h10l1-9H6zM9 11V8a3 3 0 0 1 6 0v3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="15.5" r="1.6" fill="currentColor"/>',
    mist: '<circle cx="7" cy="8" r="1.4" fill="currentColor"/><circle cx="12" cy="6" r="1.4" fill="currentColor"/><circle cx="17" cy="8" r="1.4" fill="currentColor"/><circle cx="9" cy="12.5" r="1.4" fill="currentColor"/><circle cx="15" cy="12.5" r="1.4" fill="currentColor"/><circle cx="12" cy="17" r="1.4" fill="currentColor"/>',
    rotate: '<path d="M19 12a7 7 0 1 1-2.1-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M17.5 3v4.5H13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    repot: '<path d="M5 10h14l-1.6 9.5a1 1 0 0 1-1 .8H7.6a1 1 0 0 1-1-.8zM4 10h16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 10V4M9 6.5 12 4l3 2.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    note: '<path d="M6 4h9l3 3v13H6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 11h6M9 15h4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    growth: '<path d="M8 20V4M8 4 5 7M8 4l3 3M14 8h5M14 12h3M14 16h5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'
  };
  function icon(kind, cls) { return '<svg class="ico ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (KIND_ICONS[kind] || '') + '</svg>'; }

  var LEAF = 'var(--leaf)';
  var LEAF2 = 'var(--leaf-2)';
  function foliage(shape) {
    switch (shape) {
      case 'trail':
        return '<path d="M22 30c-6 6-9 14-8 22M42 30c6 6 9 14 8 22M32 30v14" fill="none" stroke="' + LEAF2 + '" stroke-width="2"/>' +
          '<ellipse cx="32" cy="24" rx="14" ry="9" fill="' + LEAF + '"/>' +
          [[16, 40], [14, 50], [48, 40], [50, 50], [32, 44]].map(function (q) { return '<ellipse cx="' + q[0] + '" cy="' + q[1] + '" rx="4" ry="3" fill="' + LEAF + '"/>'; }).join('');
      case 'blade':
        return '<path d="M26 34c-3-10-2-20 1-28 2 8 2 18 1 28zM32 34c-1-12 0-22 3-30 2 9 1 20-1 30zM38 34c1-9 4-16 8-22-1 8-3 15-6 22zM22 34c-2-6-5-11-9-15 2 6 4 11 6 15z" fill="' + LEAF + '" stroke="' + LEAF2 + '" stroke-width="1"/>';
      case 'grass':
        return '<path d="M32 34C30 22 22 14 10 12c10 4 16 12 18 22zM32 34c2-12 10-20 22-22-10 4-16 12-18 22zM32 34c0-12 2-20 4-26 0 8-1 18-2 26zM32 34c-4-8-12-12-22-10 10 0 16 4 20 10zM32 34c4-8 12-12 22-10-10 0-16 4-20 10z" fill="' + LEAF + '"/>';
      case 'flower':
        return '<path d="M32 34V16" stroke="' + LEAF2 + '" stroke-width="2"/><ellipse cx="24" cy="28" rx="8" ry="4.5" transform="rotate(-25 24 28)" fill="' + LEAF + '"/><ellipse cx="40" cy="28" rx="8" ry="4.5" transform="rotate(25 40 28)" fill="' + LEAF + '"/>' +
          '<g fill="var(--bloom)"><circle cx="32" cy="11" r="4"/><circle cx="27" cy="15" r="4"/><circle cx="37" cy="15" r="4"/><circle cx="29" cy="20" r="4"/><circle cx="35" cy="20" r="4"/></g><circle cx="32" cy="16" r="2.6" fill="var(--sun)"/>';
      case 'tree':
        return '<path d="M32 34V18" stroke="var(--trunk)" stroke-width="3"/><circle cx="32" cy="14" r="10" fill="' + LEAF + '"/><circle cx="23" cy="19" r="7" fill="' + LEAF + '"/><circle cx="41" cy="19" r="7" fill="' + LEAF + '"/><circle cx="35" cy="11" r="4" fill="' + LEAF2 + '" opacity=".35"/>';
      case 'succulent':
        return '<g fill="' + LEAF + '" stroke="' + LEAF2 + '" stroke-width="1"><path d="M32 34c-8-2-16-1-20 2 6 1 14 1 20-2zM32 34c8-2 16-1 20 2-6 1-14 1-20-2z"/><path d="M32 34c-6-6-10-13-10-19 4 4 8 11 10 19zM32 34c6-6 10-13 10-19-4 4-8 11-10 19z"/><path d="M32 34c-2-8-2-16 0-22 2 6 2 14 0 22z"/></g>';
      case 'cactus':
        return '<g fill="' + LEAF + '" stroke="' + LEAF2 + '" stroke-width="1.2"><rect x="27" y="6" width="10" height="30" rx="5"/><path d="M27 24h-5a3 3 0 0 1-3-3v-7a2.5 2.5 0 0 1 5 0v5h3zM37 20h5v-6a2.5 2.5 0 0 1 5 0v6a4 4 0 0 1-4 4h-6z"/></g><circle cx="32" cy="6.5" r="2.4" fill="var(--bloom)"/>';
      case 'herb':
        return '<path d="M32 34V12M32 26l-9-7M32 22l9-7M32 30l8-4" stroke="' + LEAF2 + '" stroke-width="1.6" fill="none"/>' +
          [[32, 10], [22, 18], [42, 14], [26, 26], [41, 25], [36, 19], [28, 15]].map(function (q) { return '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="4" fill="' + LEAF + '"/>'; }).join('');
      default: // big leaves
        return '<path d="M32 34V20M32 30 20 22M32 28l12-8" stroke="' + LEAF2 + '" stroke-width="2" fill="none"/>' +
          '<path d="M20 22c-9 1-13-7-9-14 8 0 12 6 9 14z" fill="' + LEAF + '"/><path d="M44 20c9 1 13-7 9-14-8 0-12 6-9 14z" fill="' + LEAF + '"/>' +
          '<path d="M32 20c-7-3-8-11-1-17 7 5 7 13 1 17z" fill="' + LEAF + '"/><path d="M14 13l4 3M50 11l-4 3M31 9l1 5" stroke="var(--bg)" stroke-width="1.4" stroke-linecap="round"/>';
    }
  }
  function avatar(p, size) {
    var sp = C.species(p.species);
    return '<svg class="avatar c-' + esc(p.colour || 'leaf') + '" width="' + (size || 48) + '" height="' + (size || 48) + '" viewBox="0 0 64 64" aria-hidden="true">' +
      '<circle cx="32" cy="32" r="31" class="avatar-bg"/>' + foliage(sp.shape) +
      '<path d="M18 34h28l-3.5 20a3 3 0 0 1-3 2.5H24.5a3 3 0 0 1-3-2.5z" class="pot"/><rect x="16" y="32" width="32" height="6" rx="2" class="pot-rim"/></svg>';
  }

  /* ---------- Rendering ---------- */

  function route() {
    var h = location.hash.replace(/^#\/?/, '');
    var parts = h.split('/');
    if (parts[0] === 'plant' && parts[1]) return { name: 'plant', id: decodeURIComponent(parts[1]) };
    if (['plants', 'plan', 'stats'].indexOf(parts[0]) >= 0) return { name: parts[0] };
    return { name: 'today' };
  }

  function applyLang() {
    var L = I.LANGS[lang];
    document.documentElement.lang = lang;
    document.documentElement.dir = L.dir;
    document.title = t('pageTitle');
    $$('[data-i18n]').forEach(function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
    $$('[data-i18n-title]').forEach(function (el) { el.title = t(el.getAttribute('data-i18n-title')); });
    $$('[data-i18n-aria]').forEach(function (el) { el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria'))); });
    var sel = $('#lang');
    sel.innerHTML = Object.keys(I.LANGS).map(function (k) {
      return '<option value="' + k + '"' + (k === lang ? ' selected' : '') + '>' + I.LANGS[k].name + '</option>';
    }).join('');
    $('#add-btn span').textContent = t('newPlant');
  }

  function applyTheme() {
    if (prefs.theme === 'light' || prefs.theme === 'dark') document.documentElement.dataset.theme = prefs.theme;
    else delete document.documentElement.dataset.theme;
  }

  function render() {
    var r = route();
    var view = $('#view');
    var active = r.name === 'plant' ? 'plants' : r.name;
    $$('.tabs a').forEach(function (a) {
      var on = a.getAttribute('data-route') === active;
      a.classList.toggle('on', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    var due = C.tasksDue(state, today());
    var badge = $('.tabs .badge');
    var count = {};
    due.forEach(function (x) { count[x.plantId] = true; });
    var n = Object.keys(count).length;
    badge.hidden = !n;
    badge.textContent = n;
    badge.setAttribute('aria-label', t('plantsNeedN', { n: n }));

    var hasPlants = state.plants.length > 0;
    $('#add-btn').hidden = !hasPlants || !(r.name === 'today' || r.name === 'plants');
    if (!hasPlants && r.name !== 'stats' && r.name !== 'plan') view.innerHTML = renderWelcome();
    else if (r.name === 'plants') view.innerHTML = renderPlants();
    else if (r.name === 'plant') view.innerHTML = renderPlant(r.id);
    else if (r.name === 'plan') view.innerHTML = renderPlan();
    else if (r.name === 'stats') view.innerHTML = renderStats();
    else view.innerHTML = renderToday(due);
    view.setAttribute('data-view', r.name);
  }

  function renderWelcome() {
    return '<section class="welcome">' +
      '<div class="welcome-art">' + avatar({ species: 'monstera', colour: 'clay' }, 120) + avatar({ species: 'cactus', colour: 'sand' }, 88) + avatar({ species: 'orchid', colour: 'rose' }, 100) + '</div>' +
      '<h1>' + esc(t('welcomeTitle')) + '</h1><p class="lead">' + esc(t('welcomeHint')) + '</p>' +
      '<ul class="pitch">' + [1, 2, 3, 4].map(function (i) { return '<li>' + esc(t('pitch' + i)) + '</li>'; }).join('') + '</ul>' +
      '<div class="row center"><button class="btn primary" data-act="new-plant">' + esc(t('addFirstPlant')) + '</button>' +
      '<button class="btn" data-act="sample">' + esc(t('trySample')) + '</button></div>' +
      '<p class="muted small">' + esc(t('privacyNote')) + '</p></section>';
  }

  function seasonChip() {
    var s = C.season(today(), state.settings.hemisphere);
    return '<p class="season s-' + s + '"><strong>' + esc(t('season_' + s)) + '</strong> ' + esc(t('seasonNote_' + s)) + '</p>';
  }

  function taskRow(task) {
    var p = C.byId(state, task.plantId);
    var when = task.late ? '<span class="late">' + esc(t('lateN', { n: task.late })) + '</span>' :
      (task.due === today() ? '' : '<span class="muted">' + esc(relDay(task.due)) + '</span>');
    var extra = task.kind === 'water'
      ? '<button class="btn ghost small" data-act="damp" data-id="' + esc(p.id) + '" title="' + esc(t('dampHint')) + '">' + esc(t('dampBtn')) + '</button>'
      : '<button class="btn ghost small" data-act="later" data-id="' + esc(p.id) + '" data-kind="' + task.kind + '">' + esc(t('laterBtn')) + '</button>';
    return '<li class="task k-' + task.kind + '">' +
      '<a class="task-plant" href="#/plant/' + encodeURIComponent(p.id) + '">' + avatar(p, 44) +
      '<span><strong>' + esc(p.name) + '</strong><small>' + esc(p.room || spName(p.species)) + '</small></span></a>' +
      '<span class="task-what">' + icon(task.kind) + '<span>' + esc(t('do_' + task.kind)) + '</span>' + when + '</span>' +
      '<span class="task-btns">' + extra +
      '<button class="btn done small" data-act="done" data-id="' + esc(p.id) + '" data-kind="' + task.kind + '" aria-label="' + esc(t('markDone', { what: t('do_' + task.kind), name: p.name })) + '">' +
      '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>' + esc(t('doneBtn')) + '</button></span></li>';
  }

  function renderToday(due) {
    var d = today();
    var late = due.filter(function (x) { return x.late > 0; });
    var now = due.filter(function (x) { return !x.late; });
    var soon = C.tasksDue(state, d, C.addDays(d, 3)).filter(function (x) { return x.due > d; });
    var plantsDue = {};
    due.forEach(function (x) { plantsDue[x.plantId] = true; });
    var nDue = Object.keys(plantsDue).length;
    var waterDue = due.filter(function (x) { return x.kind === 'water'; });
    var html = '<header class="page-head"><div><h1>' + esc(t('todayTitle')) + '</h1><p class="muted">' + esc(fmtLong(d)) + '</p></div>' +
      (waterDue.length > 1 ? '<button class="btn primary" data-act="water-all">' + icon('water') + esc(t('waterAllN', { n: waterDue.length })) + '</button>' : '') + '</header>';
    html += '<p class="summary">' + esc(nDue ? t('plantsNeedN', { n: nDue }) : t('allGood')) + '</p>';
    html += seasonChip();
    if (late.length) html += '<h2 class="sec late-h">' + esc(t('lateTitle')) + '</h2><ul class="tasks">' + late.map(taskRow).join('') + '</ul>';
    if (now.length) html += '<h2 class="sec">' + esc(t('dueToday')) + '</h2><ul class="tasks">' + now.map(taskRow).join('') + '</ul>';
    if (!due.length) {
      var next = C.tasksDue(state, d, C.addDays(d, 365))[0];
      html += '<div class="empty"><p>' + esc(t('nothingToday')) + '</p>' +
        (next ? '<p class="muted">' + esc(t('nextUp', { name: C.byId(state, next.plantId).name, what: t('do_' + next.kind).toLowerCase(), when: relDay(next.due) })) + '</p>' : '') + '</div>';
    }
    if (soon.length) {
      html += '<h2 class="sec">' + esc(t('soonTitle')) + '</h2><ul class="soon">' + soon.map(function (x) {
        var p = C.byId(state, x.plantId);
        return '<li><a href="#/plant/' + encodeURIComponent(p.id) + '">' + avatar(p, 32) + '<span>' + esc(p.name) + '</span></a>' + icon(x.kind) +
          '<span>' + esc(t('do_' + x.kind)) + '</span><span class="muted">' + esc(relDay(x.due)) + '</span></li>';
      }).join('') + '</ul>';
    }
    return html;
  }

  function thirstLabel(p) {
    var due = C.nextDue(state, p, 'water', today());
    if (!due) return '';
    var n = C.diffDays(today(), due);
    if (n < 0) return t('lateN', { n: -n });
    if (n === 0) return t('waterToday');
    return t('waterIn', { when: relDay(due) });
  }

  function thirstBar(p) {
    var v = C.thirst(state, p, today());
    var pct = Math.min(100, Math.round(v * 100));
    var cls = v > 1 ? 'over' : v >= 1 ? 'due' : v > 0.7 ? 'soon' : 'ok';
    return '<div class="thirst ' + cls + '" role="img" aria-label="' + esc(thirstLabel(p)) + '"><span style="width:' + (100 - pct) + '%"></span></div>';
  }

  function renderPlants() {
    var q = ui.query.trim().toLowerCase();
    var all = state.plants.filter(function (p) { return ui.showArchived ? p.archived : !p.archived; });
    var list = all.filter(function (p) {
      if (ui.room && p.room !== ui.room) return false;
      if (!q) return true;
      return (p.name + ' ' + spName(p.species) + ' ' + p.room + ' ' + p.notes).toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) { return C.thirst(state, b, today()) - C.thirst(state, a, today()) || a.name.localeCompare(b.name); });
    var rooms = state.rooms.filter(function (r) { return state.plants.some(function (p) { return p.room === r && !!p.archived === ui.showArchived; }); });
    var archived = state.plants.filter(function (p) { return p.archived; }).length;
    var html = '<header class="page-head"><div><h1>' + esc(ui.showArchived ? t('archivedTitle') : t('plantsTitle')) + '</h1><p class="muted">' + esc(t('plantsN', { n: all.length })) + '</p></div></header>';
    html += '<div class="filters"><label class="sr" for="search">' + esc(t('search')) + '</label>' +
      '<input id="search" type="search" placeholder="' + esc(t('searchHint')) + '" value="' + esc(ui.query) + '">';
    if (rooms.length) {
      html += '<div class="chips" role="group" aria-label="' + esc(t('rooms')) + '"><button class="chip' + (!ui.room ? ' on' : '') + '" data-act="room" data-room="" aria-pressed="' + !ui.room + '">' + esc(t('allRooms')) + '</button>' +
        rooms.map(function (r) { return '<button class="chip' + (ui.room === r ? ' on' : '') + '" data-act="room" data-room="' + esc(r) + '" aria-pressed="' + (ui.room === r) + '">' + esc(r) + '</button>'; }).join('') + '</div>';
    }
    html += '</div>';
    if (!list.length) html += '<div class="empty"><p>' + esc(all.length ? t('noMatch') : t('noArchived')) + '</p></div>';
    html += '<ul class="cards">' + list.map(function (p) {
      var sp = C.species(p.species);
      return '<li><a class="card" href="#/plant/' + encodeURIComponent(p.id) + '">' + avatar(p, 64) +
        '<span class="card-body"><strong>' + esc(p.name) + '</strong><small>' + esc(spName(p.species)) + (p.room ? ' · ' + esc(p.room) : '') + '</small>' +
        (p.archived ? '' : thirstBar(p) + '<small class="thirst-label">' + esc(thirstLabel(p)) + '</small>') + '</span>' +
        (sp.pets === false ? '<span class="pet-flag" title="' + esc(t('petToxic')) + '" aria-label="' + esc(t('petToxic')) + '">!</span>' : '') + '</a></li>';
    }).join('') + '</ul>';
    if (archived || ui.showArchived) html += '<p class="center"><button class="btn link" data-act="toggle-archived">' + esc(ui.showArchived ? t('backToPlants') : t('archivedN', { n: archived })) + '</button></p>';
    return html;
  }

  function careCard(p, kind) {
    var d = today();
    var hemi = state.settings.hemisphere;
    var base = C.baseInterval(p, kind);
    var iv = C.interval(p, kind, d, hemi);
    var body;
    if (!base) body = '<p class="muted">' + esc(t('notNeeded')) + '</p>';
    else if (!iv) body = '<p class="muted">' + esc(t('feedPaused')) + '</p>';
    else {
      var due = C.nextDue(state, p, kind, d);
      var last = C.lastDone(state, p.id, kind);
      var late = due && due < d;
      body = '<p><strong>' + esc(t('everyDays', { n: iv })) + '</strong></p>' +
        '<p class="' + (late ? 'late' : 'muted') + '">' + esc(due ? (late ? t('lateN', { n: C.diffDays(due, d) }) : t('nextOn', { date: fmtDate(due) + ' (' + relDay(due) + ')' })) : '') + '</p>' +
        '<p class="muted small">' + esc(last ? t('lastOn', { date: relDay(last) }) : t('neverYet')) + '</p>' +
        '<div class="row">' + (p.archived ? '' : '<button class="btn small done" data-act="done" data-id="' + esc(p.id) + '" data-kind="' + kind + '">' + esc(t('doneToday')) + '</button>') +
        (kind === 'water' && !p.archived ? '<button class="btn small ghost" data-act="damp" data-id="' + esc(p.id) + '">' + esc(t('dampBtn')) + '</button>' : '') + '</div>';
    }
    return '<div class="care k-' + kind + '"><h3>' + icon(kind) + esc(t('care_' + kind)) + '</h3>' + body + '</div>';
  }

  function growthChart(points) {
    if (points.length < 2) return '';
    var units = state.settings.units;
    var W = 320, H = 120, P = 24;
    var vals = points.map(function (x) { return C.cmToUnit(x.value, units); });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    if (hi === lo) { hi += 1; lo = Math.max(0, lo - 1); }
    var t0 = C.toDays(points[0].date), t1 = C.toDays(points[points.length - 1].date) || t0 + 1;
    var span = Math.max(1, t1 - t0);
    var xy = points.map(function (x, i) {
      return [P + (C.toDays(x.date) - t0) / span * (W - 2 * P), H - P - (vals[i] - lo) / (hi - lo) * (H - 2 * P)];
    });
    var path = xy.map(function (q, i) { return (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1); }).join(' ');
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(t('growthTitle')) + '">' +
      '<path d="' + path + '" fill="none" stroke="var(--leaf)" stroke-width="2.5" stroke-linejoin="round"/>' +
      xy.map(function (q) { return '<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="3.5" fill="var(--leaf)"/>'; }).join('') +
      '<text x="' + P + '" y="' + (H - 6) + '" class="axis">' + esc(fmtShort(points[0].date)) + '</text>' +
      '<text x="' + (W - P) + '" y="' + (H - 6) + '" class="axis" text-anchor="end">' + esc(fmtShort(points[points.length - 1].date)) + '</text>' +
      '<text x="4" y="' + (P - 8) + '" class="axis">' + esc(fmtNum(hi) + ' ' + unit()) + '</text></svg>';
  }

  function logText(l) {
    var units = state.settings.units;
    var base;
    if (l.kind === 'growth') base = t('log_growth', { value: fmtNum(C.cmToUnit(l.value, units)), unit: unit() });
    else base = t('log_' + l.kind);
    if (l.late) base += ' · ' + t('lateN', { n: l.late });
    return base;
  }

  function renderPlant(id) {
    var p = C.byId(state, id);
    if (!p) return '<div class="empty"><p>' + esc(t('plantGone')) + '</p><p><a class="btn" href="#/plants">' + esc(t('backToPlants')) + '</a></p></div>';
    var sp = C.species(p.species);
    var pet = sp.pets === true ? 'petSafe' : sp.pets === false ? 'petToxic' : 'petUnknown';
    var learned = p.auto !== false && p.learned && Math.abs(p.learned - 1) >= 0.05
      ? '<span class="badge-soft">' + esc(t(p.learned < 1 ? 'learnedFaster' : 'learnedSlower', { pct: Math.round(Math.abs(1 - p.learned) * 100) })) + '</span>' : '';
    var logs = C.logsFor(state, p.id).slice().reverse();
    var points = C.growth(state, p.id);
    var html = '<p><a class="back" href="#/plants">' + esc(t('backToPlants')) + '</a></p>';
    html += '<header class="hero">' + avatar(p, 96) + '<div><h1>' + esc(p.name) + (p.archived ? ' <span class="badge-soft">' + esc(t('archivedTag')) + '</span>' : '') + '</h1>' +
      '<p class="muted">' + esc([spName(p.species), p.room, t('light_' + p.light), t('pot_' + p.pot)].filter(Boolean).join(' · ')) + '</p>' +
      '<p class="badges"><span class="pet ' + pet + '">' + esc(t(pet)) + '</span>' + learned + '</p></div></header>';
    if (!p.archived) html += '<div class="thirst-wrap">' + thirstBar(p) + '<span>' + esc(thirstLabel(p)) + '</span></div>';
    html += '<div class="care-grid">' + C.KINDS.map(function (k) { return careCard(p, k); }).join('') + '</div>';
    html += '<p class="tip">' + esc(t('tip_' + sp.key)) + '</p>';
    if (p.notes) html += '<p class="notes">' + esc(p.notes) + '</p>';
    html += '<div class="row wrap actions">' +
      '<button class="btn" data-act="log-repot" data-id="' + esc(p.id) + '">' + icon('repot') + esc(t('logRepot')) + '</button>' +
      '<button class="btn" data-act="log-note" data-id="' + esc(p.id) + '">' + icon('note') + esc(t('addNote')) + '</button>' +
      '<button class="btn" data-act="log-growth" data-id="' + esc(p.id) + '">' + icon('growth') + esc(t('addHeight')) + '</button></div>';
    if (points.length) {
      var first = points[0], lastP = points[points.length - 1];
      var units = state.settings.units;
      html += '<h2 class="sec">' + esc(t('growthTitle')) + '</h2>' +
        '<p class="muted">' + esc(points.length > 1
          ? t('grewSince', { now: fmtNum(C.cmToUnit(lastP.value, units)), unit: unit(), diff: fmtNum(C.cmToUnit(lastP.value - first.value, units)), date: fmtFull(first.date) })
          : t('heightNow', { now: fmtNum(C.cmToUnit(lastP.value, units)), unit: unit() })) + '</p>' + growthChart(points);
    }
    html += '<h2 class="sec">' + esc(t('historyTitle')) + '</h2>';
    if (!logs.length) html += '<p class="muted">' + esc(t('noHistory')) + '</p>';
    else html += '<ul class="history">' + logs.slice(0, 40).map(function (l) {
      return '<li>' + icon(l.kind) + '<span class="when">' + esc(fmtFull(l.date)) + '</span><span class="what">' + esc(logText(l)) +
        (l.note ? '<small>' + esc(l.note) + '</small>' : '') + '</span>' +
        '<button class="icon-btn small" data-act="del-log" data-log="' + esc(l.id) + '" aria-label="' + esc(t('deleteEntry')) + '" title="' + esc(t('deleteEntry')) + '">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></li>';
    }).join('') + '</ul>' + (logs.length > 40 ? '<p class="muted small">' + esc(t('olderHidden', { n: logs.length - 40 })) + '</p>' : '');
    html += '<div class="row wrap actions end">' +
      '<button class="btn" data-act="edit-plant" data-id="' + esc(p.id) + '">' + esc(t('edit')) + '</button>' +
      '<button class="btn" data-act="share-care" data-id="' + esc(p.id) + '">' + esc(t('shareCare')) + '</button>' +
      '<button class="btn" data-act="archive" data-id="' + esc(p.id) + '">' + esc(p.archived ? t('unarchive') : t('archive')) + '</button>' +
      '<button class="btn danger" data-act="delete-plant" data-id="' + esc(p.id) + '">' + esc(t('delete')) + '</button></div>';
    return html;
  }

  function renderPlan() {
    var d = today();
    var days = C.plan(state, d, 14);
    var html = '<header class="page-head"><div><h1>' + esc(t('planTitle')) + '</h1><p class="muted">' + esc(t('planHint')) + '</p></div>' +
      (state.plants.length ? '<button class="btn" data-act="ics">' + esc(t('exportIcs')) + '</button>' : '') + '</header>';
    if (!state.plants.length) html += '<div class="empty"><p>' + esc(t('planEmpty')) + '</p><button class="btn primary" data-act="new-plant">' + esc(t('addFirstPlant')) + '</button></div>';
    else html += '<ol class="days">' + days.map(function (day) {
      var wk = C.weekday(day.date) === 5 || C.weekday(day.date) === 6;
      return '<li class="day' + (day.date === d ? ' is-today' : '') + (wk ? ' weekend' : '') + '"><div class="day-head"><strong>' + esc(day.date === d ? t('todayWord') : fmtDate(day.date, { weekday: 'long' })) + '</strong><span class="muted">' + esc(fmtShort(day.date)) + '</span></div>' +
        (day.tasks.length ? '<ul class="day-tasks">' + day.tasks.map(function (x) {
          var p = C.byId(state, x.plantId);
          return '<li class="k-' + x.kind + '"><a href="#/plant/' + encodeURIComponent(p.id) + '" title="' + esc(t('do_' + x.kind)) + '">' + icon(x.kind) + '<span>' + esc(p.name) + '</span></a></li>';
        }).join('') + '</ul>' : '<p class="muted small">' + esc(t('restDay')) + '</p>') + '</li>';
    }).join('') + '</ol>';
    html += renderAway();
    return html;
  }

  function renderAway() {
    var d = today();
    var a = state.away || {};
    var from = a.from || C.addDays(d, 7), to = a.to || C.addDays(d, 14);
    var html = '<section class="panel away"><h2>' + esc(t('awayTitle')) + '</h2><p class="muted">' + esc(t('awayHint')) + '</p>' +
      '<form class="row wrap" id="away-form" novalidate><label>' + esc(t('leaving')) + '<input type="date" name="from" value="' + from + '" min="' + d + '" required></label>' +
      '<label>' + esc(t('backHome')) + '<input type="date" name="to" value="' + to + '" min="' + d + '" required></label>' +
      '<button class="btn primary" type="submit">' + esc(t('planTrip')) + '</button>' +
      (state.away ? '<button class="btn ghost" type="button" data-act="clear-away">' + esc(t('clearTrip')) + '</button>' : '') + '</form><p class="error" id="away-error" role="alert"></p>';
    if (state.away && state.plants.some(function (p) { return !p.archived; })) {
      var plan = C.awayPlan(state, state.away.from, state.away.to);
      var name = function (r) { return esc(C.byId(state, r.plantId).name); };
      var before = plan.rows.filter(function (r) { return r.waterBefore; });
      var stretch = plan.rows.filter(function (r) { return r.state === 'stretch'; });
      var fine = plan.rows.filter(function (r) { return r.state === 'fine'; });
      html += '<div class="trip"><p class="summary">' + esc(t('tripSummary', { from: fmtLong(plan.from), to: fmtLong(plan.to) })) + ' ' + esc(t('nightsN', { n: plan.nights })) + '</p>';
      if (before.length) html += '<h3>' + icon('water') + esc(t('waterBefore', { date: fmtDate(C.addDays(plan.from, -1)) })) + '</h3><p>' + before.map(name).join(', ') + '</p>';
      if (stretch.length) html += '<h3>' + esc(t('soakTitle')) + '</h3><p>' + stretch.map(name).join(', ') + '</p><p class="muted small">' + esc(t('soakHint')) + '</p>';
      if (plan.visitDays.length) {
        html += '<h3>' + esc(t('visitsN', { n: plan.visitDays.length })) + '</h3><ul class="visits">' + plan.visitDays.map(function (vd) {
          return '<li><strong>' + esc(fmtDate(vd)) + '</strong> ' + plan.rows.filter(function (r) { return r.visits.indexOf(vd) >= 0; }).map(name).join(', ') + '</li>';
        }).join('') + '</ul><button class="btn" data-act="share-sitter">' + esc(t('copySitter')) + '</button>';
      } else html += '<p class="good">' + esc(t('noVisits')) + '</p>';
      if (fine.length && fine.length < plan.rows.length) html += '<p class="muted small">' + esc(t('fineN', { n: fine.length })) + '</p>';
      html += '</div>';
    }
    return html + '</section>';
  }

  function renderStats() {
    var d = today();
    var st = C.stats(state, d);
    var html = '<header class="page-head"><div><h1>' + esc(t('statsTitle')) + '</h1><p class="muted">' + esc(t('statsHint')) + '</p></div></header>';
    html += '<div class="tiles">' +
      tile(fmtNum(st.plants), t('plantsLabel')) +
      tile(fmtNum(st.care30), t('care30')) +
      tile(st.onTimeRate === null ? '–' : fmtNum(st.onTimeRate) + '%', t('onTime')) +
      tile(fmtNum(st.streak), t('streakLabel')) + '</div>';
    var hm = C.heatmap(state, d, 16);
    var max = 1;
    hm.forEach(function (col) { col.forEach(function (c) { if (c.n > max) max = c.n; }); });
    html += '<section class="panel"><h2>' + esc(t('heatTitle')) + '</h2><div class="heat" role="img" aria-label="' + esc(t('heatTitle')) + '">' + hm.map(function (col) {
      return '<div class="heat-col">' + col.map(function (c) {
        var lvl = c.n < 0 ? 'future' : c.n === 0 ? 'l0' : 'l' + Math.min(4, Math.ceil(c.n / max * 4));
        return '<span class="' + lvl + '" title="' + esc(fmtFull(c.date) + ': ' + t('careN', { n: Math.max(0, c.n) })) + '"></span>';
      }).join('') + '</div>';
    }).join('') + '</div><p class="heat-legend muted small"><span>' + esc(t('less')) + '</span><i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i><span>' + esc(t('more')) + '</span></p></section>';
    var top = st.byPlant.filter(function (x) { return x.count > 0; }).slice(0, 5);
    html += '<section class="panel"><h2>' + esc(t('thirstiest')) + '</h2>';
    if (!top.length) html += '<p class="muted">' + esc(t('noCareYet')) + '</p>';
    else {
      var most = top[0].count;
      html += '<ul class="bars">' + top.map(function (x) {
        var p = C.byId(state, x.plantId);
        return '<li><span class="bar-name">' + esc(p.name) + '</span><span class="bar"><span style="width:' + Math.round(x.count / most * 100) + '%"></span></span><span class="bar-n">' + esc(t('timesN', { n: x.count })) + '</span></li>';
      }).join('') + '</ul>';
    }
    html += '</section>';
    var rooms = {};
    state.plants.forEach(function (p) { if (!p.archived) rooms[p.room || t('noRoom')] = (rooms[p.room || t('noRoom')] || 0) + 1; });
    var roomNames = Object.keys(rooms);
    if (roomNames.length) {
      html += '<section class="panel"><h2>' + esc(t('byRoom')) + '</h2><ul class="room-list">' + roomNames.sort().map(function (r) {
        return '<li><span>' + esc(r) + '</span><span class="muted">' + esc(t('plantsN', { n: rooms[r] })) + '</span></li>';
      }).join('') + '</ul></section>';
    }
    if (st.pets) html += '<p class="warn">' + esc(t('petsWarnN', { n: st.pets })) + '</p>';
    return html;
  }

  function tile(value, label) { return '<div class="tile"><strong>' + esc(value) + '</strong><span>' + esc(label) + '</span></div>'; }

  /* ---------- Dialogs ---------- */

  function openDialog(title, body, onOpen) {
    lastFocus = document.activeElement;
    $('#dialog-title').textContent = title;
    $('#dialog-body').innerHTML = body;
    $('#dialog').hidden = false;
    $('#backdrop').hidden = false;
    document.body.classList.add('locked');
    if (onOpen) onOpen($('#dialog-body'));
    var first = $('#dialog-body input, #dialog-body select, #dialog-body textarea, #dialog-body button');
    (first || $('#dialog-x')).focus();
  }
  function closeDialog() {
    $('#dialog').hidden = true;
    $('#backdrop').hidden = true;
    document.body.classList.remove('locked');
    if (lastFocus && document.body.contains(lastFocus)) lastFocus.focus();
  }

  function sortedSpecies() {
    var coll;
    try { coll = new Intl.Collator(locale()); } catch (e) { coll = { compare: function (a, b) { return a < b ? -1 : a > b ? 1 : 0; } }; }
    var list = C.SPECIES.filter(function (s) { return s.key !== 'other'; }).sort(function (a, b) { return coll.compare(spName(a.key), spName(b.key)); });
    return list.concat([C.species('other')]);
  }

  function plantForm(p) {
    var isNew = !p;
    p = p || { name: '', species: 'monstera', room: '', light: 'medium', pot: 'medium', colour: C.COLOURS[Math.floor(Math.random() * C.COLOURS.length)], auto: true, custom: {}, notes: '' };
    var radios = function (name, values, cur, prefix) {
      return '<div class="seg" role="radiogroup">' + values.map(function (v) {
        return '<label><input type="radio" name="' + name + '" value="' + v + '"' + (v === cur ? ' checked' : '') + '><span>' + esc(t(prefix + v)) + '</span></label>';
      }).join('') + '</div>';
    };
    var html = '<form id="plant-form" novalidate>' +
      '<label class="field">' + esc(t('fName')) + '<input name="name" maxlength="60" value="' + esc(p.name) + '" placeholder="' + esc(t('fNameHint')) + '" required autocomplete="off"></label><p class="error" data-err="name"></p>' +
      '<label class="field">' + esc(t('fKind')) + '<select name="species">' + sortedSpecies().map(function (s) {
        return '<option value="' + s.key + '"' + (s.key === p.species ? ' selected' : '') + '>' + esc(spName(s.key)) + '</option>';
      }).join('') + '</select></label><p class="hint" id="kind-hint"></p>' +
      '<label class="field">' + esc(t('fRoom')) + '<input name="room" maxlength="40" list="room-list" value="' + esc(p.room) + '" placeholder="' + esc(t('fRoomHint')) + '" autocomplete="off"></label>' +
      '<datalist id="room-list">' + state.rooms.map(function (r) { return '<option value="' + esc(r) + '">'; }).join('') + '</datalist>' +
      '<fieldset><legend>' + esc(t('fLight')) + '</legend>' + radios('light', C.LIGHTS, p.light, 'light_') + '</fieldset>' +
      '<fieldset><legend>' + esc(t('fPot')) + '</legend>' + radios('pot', C.POTS, p.pot, 'pot_') + '</fieldset>' +
      '<fieldset><legend>' + esc(t('fColour')) + '</legend><div class="swatches">' + C.COLOURS.map(function (c) {
        return '<label class="swatch c-' + c + '"><input type="radio" name="colour" value="' + c + '"' + (c === p.colour ? ' checked' : '') + '><span title="' + esc(t('colour_' + c)) + '"></span><b class="sr">' + esc(t('colour_' + c)) + '</b></label>';
      }).join('') + '</div></fieldset>';
    if (isNew) html += '<label class="field">' + esc(t('fLastWatered')) + '<input type="date" name="lastWater" value="' + today() + '" max="' + today() + '"></label>' +
      '<label class="check"><input type="checkbox" name="unknown"> ' + esc(t('fDontKnow')) + '</label>';
    html += '<details class="adv"' + (Object.keys(p.custom || {}).length ? ' open' : '') + '><summary>' + esc(t('fAdvanced')) + '</summary><p class="hint">' + esc(t('fAdvancedHint')) + '</p><div class="grid4">' +
      C.KINDS.map(function (k) {
        var v = p.custom && typeof p.custom[k] === 'number' ? p.custom[k] : '';
        return '<label class="field">' + esc(t('care_' + k)) + '<input type="number" inputmode="numeric" min="0" max="365" step="1" name="c_' + k + '" value="' + v + '" data-suggest="' + k + '"></label>';
      }).join('') + '</div><p class="error" data-err="custom"></p>' +
      '<label class="check"><input type="checkbox" name="auto"' + (p.auto !== false ? ' checked' : '') + '> ' + esc(t('fAuto')) + '</label></details>' +
      '<label class="field">' + esc(t('fNotes')) + '<textarea name="notes" rows="2" maxlength="1000" placeholder="' + esc(t('fNotesHint')) + '">' + esc(p.notes) + '</textarea></label>' +
      '<div class="row end"><button type="button" class="btn ghost" data-act="close">' + esc(t('cancel')) + '</button><button type="submit" class="btn primary">' + esc(isNew ? t('addPlant') : t('save')) + '</button></div></form>';
    openDialog(isNew ? t('newPlant') : t('editPlant'), html, function (body) {
      var form = $('#plant-form', body);
      var lightTouched = !isNew;
      var update = function () {
        var sp = C.species(fld(form, 'species').value);
        if (!lightTouched) $$('input[name=light]', form).forEach(function (r) { r.checked = r.value === sp.light; });
        var bits = [t('likes_' + sp.light)];
        if (sp.pets === false) bits.push(t('petToxic'));
        if (sp.pets === true) bits.push(t('petSafe'));
        $('#kind-hint', form).textContent = bits.join(' · ');
        var probe = { species: sp.key, light: (form.querySelector('input[name=light]:checked') || {}).value || sp.light, pot: (form.querySelector('input[name=pot]:checked') || {}).value || 'medium', auto: false };
        $$('[data-suggest]', form).forEach(function (inp) {
          var iv = C.interval(probe, inp.getAttribute('data-suggest'), today(), state.settings.hemisphere);
          inp.placeholder = iv ? t('autoN', { n: iv }) : t('notNeededShort');
        });
      };
      fld(form, 'species').addEventListener('change', update);
      $$('input[name=light]', form).forEach(function (r) { r.addEventListener('change', function () { lightTouched = true; update(); }); });
      $$('input[name=pot]', form).forEach(function (r) { r.addEventListener('change', update); });
      if (fld(form, 'unknown')) fld(form, 'unknown').addEventListener('change', function () { fld(form, 'lastWater').disabled = fld(form, 'unknown').checked; });
      update();
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var name = fld(form, 'name').value.trim();
        $$('.error', form).forEach(function (el) { el.textContent = ''; });
        var ok = true;
        if (!name) { $('[data-err=name]', form).textContent = t('nameRequired'); ok = false; }
        var custom = {};
        C.KINDS.forEach(function (k) {
          var raw = fld(form, 'c_' + k).value.trim();
          if (raw === '') return;
          var n = Number(raw);
          if (!isFinite(n) || n < 0 || n > 365 || Math.round(n) !== n) { $('[data-err=custom]', form).textContent = t('badNumber'); ok = false; return; }
          custom[k] = n;
        });
        var last = fld(form, 'lastWater') && !fld(form, 'unknown').checked ? fld(form, 'lastWater').value : '';
        if (last && (!C.isISO(last) || last > today())) { last = ''; }
        if (!ok) { (form.querySelector('.error:not(:empty)').previousElementSibling.querySelector('input') || fld(form, 'name')).focus(); return; }
        var values = {
          name: name, species: fld(form, 'species').value, room: fld(form, 'room').value.trim().slice(0, 40),
          light: form.querySelector('input[name=light]:checked').value, pot: form.querySelector('input[name=pot]:checked').value,
          colour: form.querySelector('input[name=colour]:checked').value, custom: custom, auto: fld(form, 'auto').checked, notes: fld(form, 'notes').value.trim()
        };
        closeDialog();
        if (isNew) {
          var plant = Object.assign({ id: C.uid(), added: today(), learned: 1, damp: 0, archived: false, snooze: {} }, values);
          change(t('plantAdded', { name: name }), function () {
            state.plants.push(plant);
            addRoom(values.room);
            if (last) state.logs.push({ id: C.uid(), plantId: plant.id, kind: 'water', date: last, at: Date.now() });
          });
          location.hash = '#/plant/' + encodeURIComponent(plant.id);
        } else {
          change(t('saved'), function () {
            var cur = C.byId(state, p.id);
            Object.assign(cur, values);
            addRoom(values.room);
          });
        }
      });
    });
  }

  function addRoom(r) {
    if (r && !state.rooms.some(function (x) { return x.toLowerCase() === r.toLowerCase(); })) state.rooms.push(r);
  }

  function logForm(p, kind) {
    var isGrowth = kind === 'growth';
    var html = '<form id="log-form" novalidate>' +
      '<label class="field">' + esc(t('fDate')) + '<input type="date" name="date" value="' + today() + '" max="' + today() + '" required></label>' +
      (isGrowth ? '<label class="field">' + esc(t('fHeight', { unit: unit() })) + '<input type="number" name="value" min="0.1" max="3000" step="0.1" inputmode="decimal" required></label>' : '') +
      '<label class="field">' + esc(t(kind === 'note' ? 'fNote' : 'fNoteOptional')) + '<textarea name="note" rows="3" maxlength="1000"' + (kind === 'note' ? ' required' : '') + '></textarea></label>' +
      '<p class="error" data-err="log"></p>' +
      '<div class="row end"><button type="button" class="btn ghost" data-act="close">' + esc(t('cancel')) + '</button><button type="submit" class="btn primary">' + esc(t('save')) + '</button></div></form>';
    openDialog(t('logTitle_' + kind, { name: p.name }), html, function (body) {
      var form = $('#log-form', body);
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var date = fld(form, 'date').value;
        var note = fld(form, 'note').value.trim();
        var err = $('[data-err=log]', form);
        if (!C.isISO(date) || date > today()) { err.textContent = t('badDate'); fld(form, 'date').focus(); return; }
        var value;
        if (isGrowth) {
          value = Number(fld(form, 'value').value);
          if (!fld(form, 'value').value || !isFinite(value) || value <= 0 || value > 3000) { err.textContent = t('badHeight'); fld(form, 'value').focus(); return; }
          value = C.unitToCm(value, state.settings.units);
        }
        if (kind === 'note' && !note) { err.textContent = t('noteRequired'); fld(form, 'note').focus(); return; }
        closeDialog();
        change(t('logged_' + kind), function () {
          var log = { id: C.uid(), plantId: p.id, kind: kind, date: date, at: Date.now() };
          if (note) log.note = note;
          if (isGrowth) log.value = value;
          state.logs.push(log);
        });
      });
    });
  }

  function settingsDialog() {
    var opt = function (name, values, cur, prefix) {
      return '<select name="' + name + '">' + values.map(function (v) { return '<option value="' + v + '"' + (v === cur ? ' selected' : '') + '>' + esc(t(prefix + v)) + '</option>'; }).join('') + '</select>';
    };
    var html = '<form id="settings-form">' +
      '<label class="field">' + esc(t('language')) + '<select name="lang">' + Object.keys(I.LANGS).map(function (k) { return '<option value="' + k + '"' + (k === lang ? ' selected' : '') + '>' + I.LANGS[k].name + '</option>'; }).join('') + '</select></label>' +
      '<label class="field">' + esc(t('theme')) + opt('theme', ['system', 'light', 'dark'], prefs.theme || 'system', 'theme_') + '</label>' +
      '<label class="field">' + esc(t('hemisphere')) + opt('hemisphere', ['north', 'south'], state.settings.hemisphere, 'hemi_') + '</label><p class="hint">' + esc(t('hemisphereHint')) + '</p>' +
      '<label class="field">' + esc(t('units')) + opt('units', ['cm', 'in'], state.settings.units, 'units_') + '</label>' +
      '</form><h3>' + esc(t('yourData')) + '</h3><p class="hint">' + esc(t('dataHint')) + '</p>' +
      '<div class="row wrap"><button class="btn" data-act="export">' + esc(t('exportData')) + '</button>' +
      '<label class="btn file">' + esc(t('importData')) + '<input type="file" id="import-file" accept="application/json,.json" class="sr"></label>' +
      (state.plants.length ? '' : '<button class="btn" data-act="sample">' + esc(t('trySample')) + '</button>') +
      '<button class="btn danger" data-act="erase">' + esc(t('eraseAll')) + '</button></div><p class="error" id="import-error" role="alert"></p>' +
      '<p class="muted small">' + esc(t('privacyNote')) + '</p>';
    openDialog(t('settings'), html, function (body) {
      var form = $('#settings-form', body);
      form.addEventListener('change', function (e) {
        var n = e.target.name, v = e.target.value;
        if (n === 'lang') { setLang(v); settingsDialog(); return; }
        if (n === 'theme') { prefs.theme = v; savePrefs(); applyTheme(); return; }
        if (n === 'hemisphere' || n === 'units') { change(t('saved'), function () { state.settings[n] = v; }); }
      });
      $('#import-file', body).addEventListener('change', function (e) {
        var file = e.target.files && e.target.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
          var data;
          try { data = JSON.parse(reader.result); } catch (err) { data = null; }
          var next = C.load(data);
          if (!data || !next.plants.length) { $('#import-error').textContent = t('importFailed'); return; }
          closeDialog();
          change(t('imported', { n: next.plants.length }), function () { state = next; });
        };
        reader.readAsText(file);
      });
    });
  }

  function setLang(v) {
    if (!I.LANGS[v]) return;
    lang = v;
    prefs.lang = v;
    savePrefs();
    applyLang();
    render();
  }

  function confirmDialog(title, text, okLabel, onOk) {
    openDialog(title, '<p>' + esc(text) + '</p><div class="row end"><button class="btn ghost" data-act="close">' + esc(t('cancel')) + '</button><button class="btn danger" id="confirm-ok">' + esc(okLabel) + '</button></div>', function (body) {
      $('#confirm-ok', body).addEventListener('click', function () { closeDialog(); onOk(); });
    });
  }

  /* ---------- Sharing and files ---------- */

  function shareText(title, text) {
    if (navigator.share) {
      navigator.share({ title: title, text: text }).catch(function () {});
      return;
    }
    copy(text);
  }
  function copy(text) {
    var done = function () { toast(t('copied')); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); });
    else fallbackCopy(text);
  }
  function fallbackCopy(text) {
    openDialog(t('copyTitle'), '<textarea class="copy-box" rows="10" readonly>' + esc(text) + '</textarea><p class="hint">' + esc(t('copyHint')) + '</p>', function (body) {
      var ta = $('textarea', body);
      setTimeout(function () { ta.focus(); ta.select(); }, 0);
    });
  }
  function download(name, type, text) {
    var blob = new Blob([text], { type: type });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  /* ---------- Sample garden ---------- */

  function loadSample() {
    var d = today();
    var sample = I.samplePlants(lang);
    var next = C.emptyState();
    next.settings = state.settings;
    // [species, light, pot, colour, room index, days since watered, days since fed]
    var setup = [
      ['monstera', 'medium', 'large', 'clay', 0, 6, 20],
      ['basil', 'bright', 'small', 'sand', 1, 3, 10],
      ['snake', 'low', 'medium', 'slate', 2, 9, 40],
      ['orchid', 'medium', 'small', 'rose', 0, 7, 16],
      ['cactus', 'bright', 'small', 'sand', 3, 12, 50],
      ['pothos', 'low', 'medium', 'teal', 2, 2, 26]
    ];
    setup.forEach(function (s, i) {
      var p = { id: C.uid() + i, name: sample.names[i], species: s[0], room: sample.rooms[s[4]], light: s[1], pot: s[2], colour: s[3],
        added: C.addDays(d, -120), auto: true, learned: 1, damp: 0, archived: false, custom: {}, snooze: {}, notes: i === 0 ? sample.note : '' };
      next.plants.push(p);
      // A history of waterings over the last few months, a little late now and then.
      var iv = C.interval(p, 'water', d, next.settings.hemisphere);
      var day = C.addDays(d, -s[5]);
      for (var k = 0; k < 12 && day > p.added; k++) {
        next.logs.push({ id: C.uid(), plantId: p.id, kind: 'water', date: day, at: k, late: k % 4 === 1 ? 1 : k % 5 === 2 ? 3 : 0 });
        day = C.addDays(day, -iv - (k % 3 === 0 ? 1 : 0));
      }
      next.logs.push({ id: C.uid(), plantId: p.id, kind: 'feed', date: C.addDays(d, -s[6]), at: 99, late: 0 });
      next.logs.push({ id: C.uid(), plantId: p.id, kind: 'rotate', date: C.addDays(d, -(s[5] + 2)), at: 98, late: 0 });
    });
    var monty = next.plants[0];
    [[-110, 48], [-80, 53], [-50, 57.5], [-20, 63]].forEach(function (g) {
      next.logs.push({ id: C.uid(), plantId: monty.id, kind: 'growth', date: C.addDays(d, g[0]), at: 0, value: g[1] });
    });
    next.logs.push({ id: C.uid(), plantId: monty.id, kind: 'note', date: C.addDays(d, -15), at: 0, note: sample.leafNote });
    next.logs.push({ id: C.uid(), plantId: next.plants[2].id, kind: 'repot', date: C.addDays(d, -60), at: 0 });
    next.rooms = sample.rooms.slice();
    next = C.load(next);
    change(t('sampleLoaded'), function () { state = next; });
    location.hash = '#/';
  }

  /* ---------- Toast ---------- */

  function toast(msg, canUndo) {
    var el = $('#toast');
    $('#toast-msg').textContent = msg;
    $('#toast-undo').hidden = !canUndo;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, canUndo ? 6000 : 2600);
  }

  /* ---------- Events ---------- */

  function onClick(e) {
    var btn = e.target.closest('[data-act]');
    if (!btn) return;
    var act = btn.getAttribute('data-act');
    var id = btn.getAttribute('data-id');
    var p = id ? C.byId(state, id) : null;
    var kind = btn.getAttribute('data-kind');
    var d = today();
    switch (act) {
      case 'new-plant': plantForm(); break;
      case 'sample': closeDialog(); loadSample(); break;
      case 'close': closeDialog(); break;
      case 'done':
        if (!p) return;
        change(t('did_' + kind, { name: p.name }), function () { C.logCare(state, p, kind, d); });
        break;
      case 'damp':
        if (!p) return;
        change(t('dampDone', { name: p.name, when: relDay(C.addDays(d, 2)) }), function () { C.stillDamp(p, d, 2); });
        break;
      case 'later':
        if (!p) return;
        change(t('laterDone', { name: p.name }), function () { C.snoozeCare(p, kind, d, 1); });
        break;
      case 'water-all':
        var due = C.tasksDue(state, d).filter(function (x) { return x.kind === 'water'; });
        change(t('wateredN', { n: due.length }), function () {
          due.forEach(function (x) { C.logCare(state, C.byId(state, x.plantId), 'water', d); });
        });
        break;
      case 'room': ui.room = btn.getAttribute('data-room'); render(); break;
      case 'toggle-archived': ui.showArchived = !ui.showArchived; ui.room = ''; render(); break;
      case 'edit-plant': if (p) plantForm(p); break;
      case 'log-repot': if (p) logForm(p, 'repot'); break;
      case 'log-note': if (p) logForm(p, 'note'); break;
      case 'log-growth': if (p) logForm(p, 'growth'); break;
      case 'del-log':
        var logId = btn.getAttribute('data-log');
        change(t('entryDeleted'), function () { state.logs = state.logs.filter(function (l) { return l.id !== logId; }); });
        break;
      case 'archive':
        if (!p) return;
        var was = p.archived;
        change(t(was ? 'unarchived' : 'archived', { name: p.name }), function () { p.archived = !was; });
        break;
      case 'delete-plant':
        if (!p) return;
        confirmDialog(t('deletePlantQ', { name: p.name }), t('deletePlantHint'), t('delete'), function () {
          change(t('plantDeleted', { name: p.name }), function () { C.removePlant(state, p.id); });
          location.hash = '#/plants';
        });
        break;
      case 'share-care':
        if (p) shareText(p.name, C.careText(state, p, d, plantLabel, t, fmtDate));
        break;
      case 'clear-away': change('', function () { delete state.away; }); break;
      case 'share-sitter':
        if (state.away) shareText(t('sitterShareTitle'), C.sitterText(state, C.awayPlan(state, state.away.from, state.away.to), plantLabel, t, fmtLong));
        break;
      case 'ics':
        download('sproutly-care.ics', 'text/calendar', C.toICS(state, d, 60, function (x) { return t('do_' + x.kind) + ' ' + C.byId(state, x.plantId).name; }));
        break;
      case 'export':
        download('sproutly-backup-' + d + '.json', 'application/json', JSON.stringify(state, null, 2));
        break;
      case 'erase':
        confirmDialog(t('eraseQ'), t('eraseHint'), t('eraseAll'), function () {
          change(t('erased'), function () { var s = state.settings; state = C.emptyState(); state.settings = s; });
          location.hash = '#/';
        });
        break;
    }
  }

  function onSubmit(e) {
    if (e.target.id !== 'away-form') return;
    e.preventDefault();
    var f = e.target;
    var from = fld(f, 'from').value, to = fld(f, 'to').value;
    var err = $('#away-error');
    if (!C.isISO(from) || !C.isISO(to)) { err.textContent = t('badDate'); return; }
    if (to <= from) { err.textContent = t('backAfter'); fld(f, 'to').focus(); return; }
    if (from < today()) { err.textContent = t('leaveFuture'); fld(f, 'from').focus(); return; }
    change('', function () { state.away = { from: from, to: to }; });
  }

  function init() {
    loadAll();
    applyTheme();
    applyLang();
    // A trip that is over is forgotten.
    if (state.away && state.away.to < today()) { delete state.away; save(); }
    render();
    document.addEventListener('click', onClick);
    document.addEventListener('submit', onSubmit);
    document.addEventListener('input', function (e) {
      if (e.target.id === 'search') {
        ui.query = e.target.value;
        var pos = e.target.selectionStart;
        render();
        var s = $('#search');
        s.focus();
        try { s.setSelectionRange(pos, pos); } catch (err) {}
      }
    });
    $('#lang').addEventListener('change', function (e) { setLang(e.target.value); });
    $('#theme-btn').addEventListener('click', function () {
      var dark = document.documentElement.dataset.theme === 'dark' ||
        (!document.documentElement.dataset.theme && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
      prefs.theme = dark ? 'light' : 'dark';
      savePrefs();
      applyTheme();
    });
    $('#settings-btn').addEventListener('click', settingsDialog);
    $('#add-btn').addEventListener('click', function () { plantForm(); });
    $('#dialog-x').addEventListener('click', closeDialog);
    $('#backdrop').addEventListener('click', closeDialog);
    $('#toast-undo').addEventListener('click', function () { $('#toast').hidden = true; undo(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !$('#dialog').hidden) closeDialog();
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && $('#dialog').hidden && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); undo(); }
    });
    window.addEventListener('hashchange', function () { render(); window.scrollTo(0, 0); });
    window.addEventListener('storage', function (e) { if (e.key === DATA_KEY) { loadAll(); render(); } });
    // A new day may have started while the page was open.
    var day = today();
    setInterval(function () { if (today() !== day) { day = today(); render(); } }, 60000);
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(function () {});
  }

  init();
})();
