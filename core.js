/* Sproutly core: plant kinds, care schedules that follow the seasons and learn
   from you, trips away, and the numbers behind the stats.
   No access to the page, so it can be tested in Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SproutlyCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DAY = 86400000;

  /* ---------- Plant kinds ----------
     water: days between waterings in spring, for a medium pot in medium light.
     winter: how much longer the gap gets in winter (1.8 = 80% longer).
     feed: days between feeds in the growing season (0 = never). Feeding stops in winter.
     mist: days between mistings (0 = not needed). rotate: days between turns of the pot.
     light: what it likes. pets: true when it is safe for cats and dogs.
     shape: how the drawing looks. */
  var SPECIES = [
    { key: 'monstera', water: 7, winter: 1.6, feed: 30, mist: 7, rotate: 14, light: 'medium', pets: false, shape: 'big' },
    { key: 'pothos', water: 8, winter: 1.5, feed: 30, mist: 0, rotate: 14, light: 'low', pets: false, shape: 'trail' },
    { key: 'snake', water: 14, winter: 2, feed: 60, mist: 0, rotate: 30, light: 'low', pets: false, shape: 'blade' },
    { key: 'zz', water: 14, winter: 2, feed: 60, mist: 0, rotate: 30, light: 'low', pets: false, shape: 'blade' },
    { key: 'spider', water: 6, winter: 1.5, feed: 30, mist: 0, rotate: 14, light: 'medium', pets: true, shape: 'grass' },
    { key: 'peace_lily', water: 5, winter: 1.4, feed: 30, mist: 4, rotate: 14, light: 'low', pets: false, shape: 'flower' },
    { key: 'fiddle', water: 7, winter: 1.5, feed: 30, mist: 0, rotate: 7, light: 'bright', pets: false, shape: 'tree' },
    { key: 'rubber', water: 8, winter: 1.5, feed: 30, mist: 0, rotate: 14, light: 'medium', pets: false, shape: 'tree' },
    { key: 'aloe', water: 14, winter: 2, feed: 60, mist: 0, rotate: 21, light: 'bright', pets: false, shape: 'succulent' },
    { key: 'jade', water: 14, winter: 2, feed: 60, mist: 0, rotate: 21, light: 'bright', pets: false, shape: 'succulent' },
    { key: 'cactus', water: 21, winter: 3, feed: 60, mist: 0, rotate: 30, light: 'bright', pets: true, shape: 'cactus' },
    { key: 'orchid', water: 7, winter: 1.4, feed: 14, mist: 4, rotate: 0, light: 'medium', pets: true, shape: 'flower' },
    { key: 'basil', water: 2, winter: 1.5, feed: 14, mist: 0, rotate: 3, light: 'bright', pets: true, shape: 'herb' },
    { key: 'mint', water: 3, winter: 1.5, feed: 21, mist: 0, rotate: 7, light: 'medium', pets: true, shape: 'herb' },
    { key: 'rosemary', water: 7, winter: 1.7, feed: 30, mist: 0, rotate: 7, light: 'bright', pets: true, shape: 'herb' },
    { key: 'calathea', water: 5, winter: 1.4, feed: 30, mist: 3, rotate: 14, light: 'low', pets: true, shape: 'big' },
    { key: 'fern', water: 3, winter: 1.4, feed: 30, mist: 2, rotate: 14, light: 'medium', pets: true, shape: 'grass' },
    { key: 'philodendron', water: 7, winter: 1.5, feed: 30, mist: 0, rotate: 14, light: 'low', pets: false, shape: 'trail' },
    { key: 'aglaonema', water: 8, winter: 1.5, feed: 30, mist: 0, rotate: 14, light: 'low', pets: false, shape: 'big' },
    { key: 'dracaena', water: 10, winter: 1.6, feed: 30, mist: 0, rotate: 14, light: 'medium', pets: false, shape: 'blade' },
    { key: 'succulent', water: 10, winter: 2, feed: 60, mist: 0, rotate: 14, light: 'bright', pets: true, shape: 'succulent' },
    { key: 'geranium', water: 5, winter: 1.6, feed: 21, mist: 0, rotate: 7, light: 'bright', pets: false, shape: 'flower' },
    { key: 'jasmine', water: 4, winter: 1.5, feed: 21, mist: 0, rotate: 14, light: 'bright', pets: true, shape: 'flower' },
    { key: 'olive', water: 7, winter: 1.8, feed: 30, mist: 0, rotate: 30, light: 'bright', pets: true, shape: 'tree' },
    { key: 'lemon', water: 5, winter: 1.6, feed: 21, mist: 0, rotate: 30, light: 'bright', pets: false, shape: 'tree' },
    { key: 'other', water: 7, winter: 1.5, feed: 30, mist: 0, rotate: 14, light: 'medium', pets: null, shape: 'big' }
  ];
  var KINDS = ['water', 'feed', 'mist', 'rotate'];
  var LIGHTS = ['low', 'medium', 'bright'];
  var POTS = ['small', 'medium', 'large'];
  var SEASONS = ['winter', 'spring', 'summer', 'autumn'];
  var COLOURS = ['leaf', 'moss', 'sage', 'teal', 'clay', 'sand', 'rose', 'slate'];
  var LIGHT_FACTOR = { low: 1.25, medium: 1, bright: 0.85 };
  var POT_FACTOR = { small: 0.8, medium: 1, large: 1.25 };

  function species(key) {
    for (var i = 0; i < SPECIES.length; i++) if (SPECIES[i].key === key) return SPECIES[i];
    return SPECIES[SPECIES.length - 1];
  }

  /* ---------- Plain dates as 'YYYY-MM-DD' ---------- */

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(y, m, d) { return y + '-' + pad(m) + '-' + pad(d); }
  function toDays(s) { var p = s.split('-'); return Math.round(Date.UTC(+p[0], +p[1] - 1, +p[2]) / DAY); }
  function fromDays(n) { var d = new Date(n * DAY); return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); }
  function addDays(s, n) { return fromDays(toDays(s) + n); }
  function diffDays(a, b) { return toDays(b) - toDays(a); }
  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function daysInMonth(y, m) { return [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]; }
  function localToday(now) {
    var d = now || new Date();
    return iso(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }
  function isISO(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var p = s.split('-').map(Number);
    return p[1] >= 1 && p[1] <= 12 && p[2] >= 1 && p[2] <= daysInMonth(p[0], p[1]);
  }
  function monthOf(s) { return +s.slice(5, 7); }
  function weekday(s) { return (toDays(s) + 4) % 7; } // 0 = Sunday

  /* ---------- Seasons ---------- */

  // Meteorological seasons: winter is Dec to Feb in the north and Jun to Aug in the south.
  function season(date, hemisphere) {
    var m = monthOf(date);
    if (hemisphere === 'south') m = ((m + 5) % 12) + 1;
    if (m === 12 || m <= 2) return 'winter';
    if (m <= 5) return 'spring';
    if (m <= 8) return 'summer';
    return 'autumn';
  }

  function seasonFactor(sp, date, hemisphere) {
    var s = season(date, hemisphere);
    if (s === 'winter') return sp.winter;
    if (s === 'summer') return 0.85;
    if (s === 'autumn') return (1 + sp.winter) / 2;
    return 1;
  }

  function resting(plant, date, hemisphere) {
    return season(date, hemisphere) === 'winter' && species(plant.species).key !== 'other';
  }

  /* ---------- How often ---------- */

  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }

  // The plant's own base interval for a kind of care: its custom value, or the
  // kind's value adjusted for the light and pot it is in.
  function baseInterval(plant, kind) {
    var sp = species(plant.species);
    var custom = plant.custom && plant.custom[kind];
    if (typeof custom === 'number') return custom;
    var v = sp[kind] || 0;
    if (!v) return 0;
    if (kind === 'water') v = v * (LIGHT_FACTOR[plant.light] || 1) * (POT_FACTOR[plant.pot] || 1);
    return v;
  }

  // Days between two of this care on a given date. 0 means this care is not needed then.
  function interval(plant, kind, date, hemisphere) {
    var v = baseInterval(plant, kind);
    if (!v) return 0;
    var custom = plant.custom && typeof plant.custom[kind] === 'number';
    if (kind === 'feed' && resting(plant, date, hemisphere)) return 0;
    // Your own number is used as it is: no season stretch and no learning on top.
    if (!custom && (kind === 'water' || kind === 'mist')) {
      v = v * seasonFactor(species(plant.species), date, hemisphere);
      if (kind === 'water' && plant.auto !== false) v = v * (plant.learned || 1);
    }
    return Math.max(1, Math.round(v));
  }

  /* ---------- What is due ---------- */

  function logsFor(state, plantId, kind) {
    return state.logs.filter(function (l) { return l.plantId === plantId && (!kind || l.kind === kind); })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.at || 0) - (b.at || 0); });
  }

  function lastDone(state, plantId, kind) {
    var list = logsFor(state, plantId, kind);
    return list.length ? list[list.length - 1].date : null;
  }

  // When a kind of care is next due, or null when it is not needed right now.
  function nextDue(state, plant, kind, today) {
    var hemi = state.settings.hemisphere;
    if (kind === 'feed' && resting(plant, today, hemi)) return null;
    var last = lastDone(state, plant.id, kind);
    var iv = interval(plant, kind, last || today, hemi);
    if (!iv) return null; // not needed, or feeding paused for winter
    var due;
    if (!last) due = kind === 'water' ? today : addDays(plant.added || today, Math.min(iv, 7));
    else {
      // Use the interval for the date it falls due, so a gap that crosses into winter stretches.
      due = addDays(last, iv);
      var iv2 = interval(plant, kind, due, hemi);
      if (iv2 && iv2 !== iv) due = addDays(last, Math.round((iv + iv2) / 2));
      if (!iv2 && kind === 'feed') return null;
    }
    var snooze = plant.snooze && plant.snooze[kind];
    if (snooze && snooze > due) due = snooze;
    return due;
  }

  // Every care task due on or before a date, for plants that are not archived.
  function tasksDue(state, today, until) {
    var end = until || today;
    var out = [];
    state.plants.forEach(function (p) {
      if (p.archived) return;
      KINDS.forEach(function (k) {
        var due = nextDue(state, p, k, today);
        if (due && due <= end) out.push({ plantId: p.id, kind: k, due: due, late: Math.max(0, diffDays(due, today)) });
      });
    });
    var order = { water: 0, feed: 1, mist: 2, rotate: 3 };
    return out.sort(function (a, b) {
      return a.due < b.due ? -1 : a.due > b.due ? 1 : order[a.kind] - order[b.kind];
    });
  }

  // Tasks for each of the next days, repeating care that falls due more than once.
  function plan(state, today, days) {
    var out = [];
    var end = addDays(today, days - 1);
    state.plants.forEach(function (p) {
      if (p.archived) return;
      KINDS.forEach(function (k) {
        var due = nextDue(state, p, k, today);
        var guard = 0;
        while (due && due <= end && guard++ < 60) {
          out.push({ plantId: p.id, kind: k, due: due < today ? today : due, late: Math.max(0, diffDays(due, today)) });
          var from = due < today ? today : due;
          var iv = interval(p, k, from, state.settings.hemisphere);
          if (!iv) break;
          due = addDays(from, iv);
        }
      });
    });
    var byDay = [];
    for (var i = 0; i < days; i++) {
      var d = addDays(today, i);
      byDay.push({ date: d, tasks: out.filter(function (t) { return t.due === d; }) });
    }
    return byDay;
  }

  // How thirsty a plant is: 0 just watered, 1 due today, above 1 overdue.
  function thirst(state, plant, today) {
    var last = lastDone(state, plant.id, 'water');
    var due = nextDue(state, plant, 'water', today);
    if (!last || !due) return due && due <= today ? 1 : 0;
    var span = diffDays(last, due);
    if (span <= 0) return 1;
    return Math.max(0, diffDays(last, today) / span);
  }

  /* ---------- Learning from you ----------
     Watering before it is due means the plant drinks faster than we thought.
     Saying the soil is still damp and watering later means it drinks slower.
     Watering late with no "still damp" is just a busy week, so it teaches nothing. */
  function learnFrom(state, plant, date) {
    if (plant.auto === false || (plant.custom && typeof plant.custom.water === 'number')) return plant.learned || 1;
    var list = logsFor(state, plant.id, 'water');
    if (!list.length) return plant.learned || 1;
    var last = list[list.length - 1].date;
    var gap = diffDays(last, date);
    if (gap <= 0) return plant.learned || 1;
    var learned = plant.learned || 1;
    var expected = interval(plant, 'water', last, state.settings.hemisphere);
    var damp = (plant.damp || 0) > 0;
    var ratio = null;
    if (gap < expected) ratio = gap / expected;
    else if (damp && gap > expected) ratio = gap / expected;
    if (ratio === null) return learned;
    ratio = clamp(ratio, 0.5, 2);
    return Math.round(clamp(learned * (0.7 + 0.3 * ratio), 0.5, 2) * 100) / 100;
  }

  // Records a care task. Returns the new log.
  function logCare(state, plant, kind, date, extra) {
    var today = date;
    var due = nextDue(state, plant, kind, today);
    if (kind === 'water') {
      plant.learned = learnFrom(state, plant, date);
      plant.damp = 0;
    }
    var log = { id: uid(), plantId: plant.id, kind: kind, date: date, at: Date.now() };
    if (due) log.late = Math.max(0, diffDays(due, date));
    if (extra) for (var k in extra) if (extra[k] !== undefined && extra[k] !== '') log[k] = extra[k];
    state.logs.push(log);
    if (plant.snooze) delete plant.snooze[kind];
    return log;
  }

  // "The soil is still damp": ask again in a few days, and remember it for learning.
  function stillDamp(plant, today, days) {
    plant.snooze = plant.snooze || {};
    plant.snooze.water = addDays(today, days || 2);
    plant.damp = (plant.damp || 0) + 1;
  }

  function snoozeCare(plant, kind, today, days) {
    plant.snooze = plant.snooze || {};
    plant.snooze[kind] = addDays(today, days || 1);
  }

  /* ---------- Away from home ----------
     Given the days someone is away (leave on `from`, back on `to`), work out
     which plants to water the day before and which need a visit, and when. */
  function awayPlan(state, from, to) {
    var hemi = state.settings.hemisphere;
    var before = addDays(from, -1);
    var rows = [];
    state.plants.forEach(function (p) {
      if (p.archived) return;
      var iv = interval(p, 'water', from, hemi) || 1;
      var due = nextDue(state, p, 'water', before);
      var row = { plantId: p.id, interval: iv, waterBefore: false, visits: [], state: 'fine' };
      if (due && due < to) {
        // Water it the day before leaving, then every interval until back home.
        row.waterBefore = true;
        var gap = diffDays(before, to);
        if (gap > iv) {
          if (gap <= Math.round(iv * 1.3)) row.state = 'stretch';
          else {
            row.state = 'visit';
            for (var d = addDays(before, iv), guard = 0; d < to && guard < 60; d = addDays(d, iv), guard++) row.visits.push(d);
          }
        }
      }
      rows.push(row);
    });
    var visitDays = {};
    rows.forEach(function (r) { r.visits.forEach(function (d) { visitDays[d] = true; }); });
    return { from: from, to: to, nights: diffDays(from, to), rows: rows, visitDays: Object.keys(visitDays).sort() };
  }

  // The visit list for whoever looks after the plants, as plain text.
  function sitterText(state, plan, name, t, fmt) {
    var lines = [t('sitterTitle', { from: fmt(plan.from), to: fmt(plan.to) })];
    plan.visitDays.forEach(function (d) {
      lines.push('');
      lines.push(fmt(d));
      plan.rows.forEach(function (r) {
        if (r.visits.indexOf(d) < 0) return;
        var p = byId(state, r.plantId);
        lines.push('- ' + name(p) + (p.room ? ' (' + p.room + ')' : ''));
      });
    });
    if (!plan.visitDays.length) { lines.push(''); lines.push(t('sitterNone')); }
    return lines.join('\n');
  }

  /* ---------- Growth and stats ---------- */

  function growth(state, plantId) {
    return logsFor(state, plantId, 'growth').filter(function (l) { return typeof l.value === 'number' && l.value > 0; })
      .map(function (l) { return { date: l.date, value: l.value }; });
  }

  function stats(state, today) {
    var since = addDays(today, -29);
    var recent = state.logs.filter(function (l) { return l.date >= since && l.date <= today; });
    var waters = recent.filter(function (l) { return l.kind === 'water'; });
    var timed = recent.filter(function (l) { return typeof l.late === 'number' && KINDS.indexOf(l.kind) >= 0; });
    var onTime = timed.filter(function (l) { return l.late <= 1; }).length;
    var active = state.plants.filter(function (p) { return !p.archived; });
    var byPlant = active.map(function (p) {
      return { plantId: p.id, count: waters.filter(function (l) { return l.plantId === p.id; }).length };
    }).sort(function (a, b) { return b.count - a.count; });
    return {
      plants: active.length,
      care30: recent.filter(function (l) { return KINDS.indexOf(l.kind) >= 0; }).length,
      water30: waters.length,
      onTimeRate: timed.length ? Math.round(onTime / timed.length * 100) : null,
      byPlant: byPlant,
      streak: streak(state, today),
      pets: active.filter(function (p) { return species(p.species).pets === false; }).length
    };
  }

  // Days in a row, ending today, on which some care was logged.
  function streak(state, today) {
    var days = {};
    state.logs.forEach(function (l) { if (KINDS.indexOf(l.kind) >= 0) days[l.date] = true; });
    var n = 0;
    var d = days[today] ? today : addDays(today, -1);
    while (days[d]) { n++; d = addDays(d, -1); }
    return n;
  }

  // Care counts for each of the last `weeks` weeks, Monday to Sunday, oldest first.
  function heatmap(state, today, weeks) {
    var counts = {};
    state.logs.forEach(function (l) { if (KINDS.indexOf(l.kind) >= 0) counts[l.date] = (counts[l.date] || 0) + 1; });
    var wd = (weekday(today) + 6) % 7; // 0 = Monday
    var start = addDays(today, -wd - (weeks - 1) * 7);
    var cols = [];
    for (var w = 0; w < weeks; w++) {
      var col = [];
      for (var i = 0; i < 7; i++) {
        var d = addDays(start, w * 7 + i);
        col.push({ date: d, n: d > today ? -1 : (counts[d] || 0) });
      }
      cols.push(col);
    }
    return cols;
  }

  /* ---------- Calendar file ---------- */

  function icsEscape(s) { return String(s).replace(/[\\;,]/g, function (c) { return '\\' + c; }).replace(/\n/g, '\\n'); }

  function toICS(state, today, days, label) {
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Sproutly//EN', 'CALSCALE:GREGORIAN'];
    plan(state, today, days).forEach(function (day) {
      if (!day.tasks.length) return;
      var d = day.date.replace(/-/g, '');
      var next = addDays(day.date, 1).replace(/-/g, '');
      var summary = day.tasks.map(function (t) { return label(t); }).join(', ');
      lines.push('BEGIN:VEVENT', 'UID:sproutly-' + d + '@sproutly.local', 'DTSTAMP:' + d + 'T000000Z',
        'DTSTART;VALUE=DATE:' + d, 'DTEND;VALUE=DATE:' + next, 'SUMMARY:' + icsEscape(summary), 'END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
  }

  /* ---------- State ---------- */

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  function byId(state, id) {
    for (var i = 0; i < state.plants.length; i++) if (state.plants[i].id === id) return state.plants[i];
    return null;
  }

  function emptyState() {
    return { v: 1, plants: [], logs: [], rooms: [], settings: { hemisphere: 'north', units: 'cm' } };
  }

  function str(v, max) { return typeof v === 'string' ? v.slice(0, max || 200) : ''; }

  // Reads saved or imported data, keeping only what makes sense.
  function load(raw) {
    var s = emptyState();
    if (!raw || typeof raw !== 'object') return s;
    if (raw.settings && typeof raw.settings === 'object') {
      if (raw.settings.hemisphere === 'south') s.settings.hemisphere = 'south';
      if (raw.settings.units === 'in') s.settings.units = 'in';
    }
    var ids = {};
    (Array.isArray(raw.plants) ? raw.plants : []).forEach(function (p) {
      if (!p || typeof p !== 'object' || !str(p.name).trim() || typeof p.id !== 'string' || ids[p.id]) return;
      ids[p.id] = true;
      var plant = {
        id: p.id, name: str(p.name, 60).trim(), species: species(p.species).key, room: str(p.room, 40).trim(),
        light: LIGHTS.indexOf(p.light) >= 0 ? p.light : species(p.species).light,
        pot: POTS.indexOf(p.pot) >= 0 ? p.pot : 'medium',
        colour: COLOURS.indexOf(p.colour) >= 0 ? p.colour : COLOURS[0],
        added: isISO(p.added) ? p.added : null, notes: str(p.notes, 1000),
        auto: p.auto !== false, learned: typeof p.learned === 'number' ? clamp(p.learned, 0.5, 2) : 1,
        damp: typeof p.damp === 'number' && p.damp > 0 ? Math.floor(p.damp) : 0,
        archived: !!p.archived, custom: {}, snooze: {}
      };
      KINDS.forEach(function (k) {
        if (p.custom && typeof p.custom[k] === 'number' && p.custom[k] >= 0 && p.custom[k] <= 365) plant.custom[k] = Math.round(p.custom[k]);
        if (p.snooze && isISO(p.snooze[k])) plant.snooze[k] = p.snooze[k];
      });
      s.plants.push(plant);
    });
    var logKinds = KINDS.concat(['repot', 'note', 'growth']);
    (Array.isArray(raw.logs) ? raw.logs : []).forEach(function (l) {
      if (!l || !ids[l.plantId] || logKinds.indexOf(l.kind) < 0 || !isISO(l.date)) return;
      var log = { id: typeof l.id === 'string' ? l.id : uid(), plantId: l.plantId, kind: l.kind, date: l.date, at: typeof l.at === 'number' ? l.at : 0 };
      if (typeof l.late === 'number' && l.late >= 0) log.late = Math.floor(l.late);
      if (l.note) log.note = str(l.note, 1000);
      if (l.kind === 'growth') { if (!(typeof l.value === 'number' && l.value > 0 && l.value < 10000)) return; log.value = l.value; }
      s.logs.push(log);
    });
    if (raw.away && isISO(raw.away.from) && isISO(raw.away.to) && raw.away.to > raw.away.from) s.away = { from: raw.away.from, to: raw.away.to };
    var rooms = {};
    (Array.isArray(raw.rooms) ? raw.rooms : []).concat(s.plants.map(function (p) { return p.room; })).forEach(function (r) {
      r = str(r, 40).trim();
      if (r && !rooms[r.toLowerCase()]) { rooms[r.toLowerCase()] = true; s.rooms.push(r); }
    });
    return s;
  }

  function removePlant(state, id) {
    state.plants = state.plants.filter(function (p) { return p.id !== id; });
    state.logs = state.logs.filter(function (l) { return l.plantId !== id; });
  }

  function plantsIn(state, room) {
    return state.plants.filter(function (p) { return !p.archived && (room === undefined || p.room === room); });
  }

  // A plant's care as plain text for a friend looking after it.
  function careText(state, plant, today, name, t, fmt) {
    var lines = [name(plant)];
    if (plant.room) lines.push(t('inRoom', { room: plant.room }));
    KINDS.forEach(function (k) {
      var iv = interval(plant, k, today, state.settings.hemisphere);
      if (!iv) return;
      var due = nextDue(state, plant, k, today);
      lines.push('- ' + t('every_' + k, { n: iv }) + (due ? ' (' + t('nextOn', { date: fmt(due) }) + ')' : ''));
    });
    if (plant.notes) lines.push(plant.notes);
    return lines.join('\n');
  }

  function cmToUnit(cm, units) { return units === 'in' ? Math.round(cm / 2.54 * 10) / 10 : Math.round(cm * 10) / 10; }
  function unitToCm(v, units) { return units === 'in' ? Math.round(v * 2.54 * 10) / 10 : v; }

  return {
    SPECIES: SPECIES, KINDS: KINDS, LIGHTS: LIGHTS, POTS: POTS, SEASONS: SEASONS, COLOURS: COLOURS,
    species: species, iso: iso, addDays: addDays, diffDays: diffDays, daysInMonth: daysInMonth, localToday: localToday,
    isISO: isISO, monthOf: monthOf, weekday: weekday, toDays: toDays, fromDays: fromDays,
    season: season, resting: resting, baseInterval: baseInterval, interval: interval,
    logsFor: logsFor, lastDone: lastDone, nextDue: nextDue, tasksDue: tasksDue, plan: plan, thirst: thirst,
    learnFrom: learnFrom, logCare: logCare, stillDamp: stillDamp, snoozeCare: snoozeCare,
    awayPlan: awayPlan, sitterText: sitterText, growth: growth, stats: stats, streak: streak, heatmap: heatmap, toICS: toICS,
    uid: uid, byId: byId, emptyState: emptyState, load: load, removePlant: removePlant, plantsIn: plantsIn, careText: careText,
    cmToUnit: cmToUnit, unitToCm: unitToCm
  };
});
