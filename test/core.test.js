'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../core.js');

function garden(plants, logs, hemisphere) {
  const s = C.emptyState();
  s.settings.hemisphere = hemisphere || 'north';
  plants.forEach((p, i) => s.plants.push(Object.assign({ id: 'p' + i, name: 'Plant ' + i, species: 'other', light: 'medium', pot: 'medium', added: '2026-01-01', auto: true, learned: 1, custom: {}, snooze: {} }, p)));
  (logs || []).forEach((l, i) => s.logs.push(Object.assign({ id: 'l' + i, at: i }, l)));
  return s;
}

test('dates add up across months, years and leap days', () => {
  assert.equal(C.addDays('2026-12-30', 3), '2027-01-02');
  assert.equal(C.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(C.diffDays('2026-03-01', '2026-02-27'), -2);
  assert.equal(C.weekday('2026-12-24'), 4); // Thursday
  assert.ok(C.isISO('2028-02-29'));
  assert.ok(!C.isISO('2026-02-29'));
  assert.ok(!C.isISO('24/12/2026'));
});

test('seasons follow the hemisphere', () => {
  assert.equal(C.season('2026-01-15', 'north'), 'winter');
  assert.equal(C.season('2026-04-15', 'north'), 'spring');
  assert.equal(C.season('2026-07-15', 'north'), 'summer');
  assert.equal(C.season('2026-10-15', 'north'), 'autumn');
  assert.equal(C.season('2026-01-15', 'south'), 'summer');
  assert.equal(C.season('2026-07-15', 'south'), 'winter');
  assert.equal(C.season('2026-12-01', 'north'), 'winter');
});

test('watering gaps follow the kind of plant, the light, the pot and the season', () => {
  const s = garden([{ species: 'monstera' }]);
  const p = s.plants[0];
  assert.equal(C.interval(p, 'water', '2026-04-10', 'north'), 7);
  assert.equal(C.interval(p, 'water', '2026-07-10', 'north'), 6); // summer: drinks faster
  assert.equal(C.interval(p, 'water', '2026-01-10', 'north'), 11); // winter: 60% longer
  assert.equal(C.interval(p, 'water', '2026-01-10', 'south'), 6);
  p.light = 'low'; p.pot = 'large';
  assert.equal(C.interval(p, 'water', '2026-04-10', 'north'), 11); // 7 x 1.25 x 1.25
  p.light = 'bright'; p.pot = 'small';
  assert.equal(C.interval(p, 'water', '2026-04-10', 'north'), 5);
  assert.equal(C.interval({ species: 'cactus', light: 'bright', pot: 'medium' }, 'water', '2026-01-10', 'north'), 54);
});

test('feeding pauses in winter, and care a plant does not need is never due', () => {
  const s = garden([{ species: 'pothos' }], [{ plantId: 'p0', kind: 'feed', date: '2026-10-01' }]);
  const p = s.plants[0];
  assert.equal(C.interval(p, 'feed', '2026-01-10', 'north'), 0);
  assert.equal(C.interval(p, 'feed', '2026-05-10', 'north'), 30);
  assert.equal(C.nextDue(s, p, 'feed', '2026-12-24'), null);
  assert.equal(C.nextDue(s, p, 'mist', '2026-12-24'), null); // pothos needs no misting
  assert.equal(C.nextDue(s, p, 'feed', '2026-10-20'), '2026-10-31');
});

test('your own numbers win over the plant kind', () => {
  const s = garden([{ species: 'monstera', custom: { water: 4, mist: 0 }, learned: 1.5 }], [{ plantId: 'p0', kind: 'water', date: '2026-04-01' }]);
  const p = s.plants[0];
  assert.equal(C.interval(p, 'water', '2026-01-10', 'north'), 4); // no winter stretch or learning either
  C.logCare(s, p, 'water', '2026-04-02');
  assert.equal(p.learned, 1.5); // and watering early does not change it
  assert.equal(C.interval(p, 'mist', '2026-04-10', 'north'), 0);
});

test('what is due today, late or soon', () => {
  const s = garden([{ species: 'monstera' }, { species: 'cactus', light: 'bright' }, { name: 'Gone', archived: true }], [
    { plantId: 'p0', kind: 'water', date: '2026-04-01' },
    { plantId: 'p1', kind: 'water', date: '2026-04-05' }
  ]);
  const today = '2026-04-10';
  assert.equal(C.nextDue(s, s.plants[0], 'water', today), '2026-04-08');
  const due = C.tasksDue(s, today).filter((t) => t.kind === 'water');
  assert.deepEqual(due, [{ plantId: 'p0', kind: 'water', due: '2026-04-08', late: 2 }]);
  // A plant never watered is due today; an archived one never is.
  const fresh = garden([{ species: 'basil' }]);
  assert.equal(C.nextDue(fresh, fresh.plants[0], 'water', today), today);
  assert.ok(!C.tasksDue(s, today, '2026-12-31').some((t) => t.plantId === 'p2'));
});

test('the plan repeats care that falls due more than once', () => {
  const s = garden([{ species: 'basil', light: 'bright' }], [{ plantId: 'p0', kind: 'water', date: '2026-04-09' }]);
  const week = C.plan(s, '2026-04-10', 7);
  assert.equal(week.length, 7);
  const waterDays = week.filter((d) => d.tasks.some((t) => t.kind === 'water')).map((d) => d.date);
  assert.deepEqual(waterDays, ['2026-04-11', '2026-04-13', '2026-04-15']);
});

test('late care shows on today in the plan', () => {
  const s = garden([{ species: 'monstera' }], [{ plantId: 'p0', kind: 'water', date: '2026-04-01' }]);
  const week = C.plan(s, '2026-04-10', 3);
  assert.equal(week[0].tasks.find((t) => t.kind === 'water').late, 2);
});

test('still damp asks again later, and teaches a slower gap', () => {
  const s = garden([{ species: 'monstera' }], [{ plantId: 'p0', kind: 'water', date: '2026-04-01' }]);
  const p = s.plants[0];
  C.stillDamp(p, '2026-04-08', 3);
  assert.equal(C.nextDue(s, p, 'water', '2026-04-08'), '2026-04-11');
  assert.equal(C.tasksDue(s, '2026-04-08').filter((t) => t.kind === 'water').length, 0);
  const log = C.logCare(s, p, 'water', '2026-04-11');
  assert.equal(log.late, 0);
  assert.ok(p.learned > 1, 'learned ' + p.learned);
  assert.equal(p.damp, 0);
  assert.equal(p.snooze.water, undefined);
  assert.equal(C.interval(p, 'water', '2026-04-12', 'north'), 8);
});

test('watering early teaches a faster gap, watering late on a busy week teaches nothing', () => {
  const s = garden([{ species: 'monstera' }], [{ plantId: 'p0', kind: 'water', date: '2026-04-01' }]);
  const p = s.plants[0];
  C.logCare(s, p, 'water', '2026-04-04');
  assert.ok(p.learned < 1);
  const before = p.learned;
  C.logCare(s, p, 'water', '2026-04-25');
  assert.equal(p.learned, before);
  assert.equal(s.logs[s.logs.length - 1].late, 21 - Math.round(7 * before));
  // Turning learning off keeps the plant kind's numbers.
  p.auto = false;
  assert.equal(C.interval(p, 'water', '2026-04-12', 'north'), 7);
});

test('learning stays within half and double the usual gap', () => {
  const s = garden([{ species: 'monstera' }], [{ plantId: 'p0', kind: 'water', date: '2026-04-01' }]);
  const p = s.plants[0];
  let d = '2026-04-01';
  for (let i = 0; i < 30; i++) { d = C.addDays(d, 1); C.logCare(s, p, 'water', d); }
  assert.equal(p.learned, 0.5);
  for (let i = 0; i < 30; i++) { C.stillDamp(p, d, 1); d = C.addDays(d, 40); C.logCare(s, p, 'water', d); }
  assert.equal(p.learned, 2);
});

test('thirst runs from just watered to due and past', () => {
  const s = garden([{ species: 'monstera' }], [{ plantId: 'p0', kind: 'water', date: '2026-04-01' }]);
  const p = s.plants[0];
  assert.equal(C.thirst(s, p, '2026-04-01'), 0);
  assert.ok(Math.abs(C.thirst(s, p, '2026-04-04') - 3 / 7) < 1e-9);
  assert.equal(C.thirst(s, p, '2026-04-08'), 1);
  assert.ok(C.thirst(s, p, '2026-04-12') > 1);
});

test('a trip away: what to water before leaving and when someone should visit', () => {
  const s = garden([
    { species: 'basil', light: 'bright' },
    { species: 'cactus', light: 'bright' },
    { species: 'monstera' },
    { species: 'snake', light: 'medium' }
  ], [
    { plantId: 'p0', kind: 'water', date: '2026-05-01' },
    { plantId: 'p1', kind: 'water', date: '2026-05-01' },
    { plantId: 'p2', kind: 'water', date: '2026-05-01' },
    { plantId: 'p3', kind: 'water', date: '2026-04-28' }
  ]);
  const plan = C.awayPlan(s, '2026-05-05', '2026-05-12');
  assert.equal(plan.nights, 7);
  const row = (i) => plan.rows.find((r) => r.plantId === 'p' + i);
  assert.equal(row(0).state, 'visit');
  assert.ok(row(0).waterBefore);
  assert.deepEqual(row(0).visits, ['2026-05-06', '2026-05-08', '2026-05-10']);
  assert.equal(row(1).state, 'fine'); // cactus can wait
  assert.ok(!row(1).waterBefore);
  assert.equal(row(2).state, 'stretch'); // monstera lasts 8 days with a good soak
  assert.equal(row(3).state, 'fine');
  assert.ok(!row(3).waterBefore); // due the day they come home
  assert.deepEqual(plan.visitDays, ['2026-05-06', '2026-05-08', '2026-05-10']);
  const text = C.sitterText(s, plan, (p) => p.name, (k, v) => k + JSON.stringify(v || {}), (d) => d);
  assert.match(text, /2026-05-08\n- Plant 0/);
});

test('stats: care this month, on time, streak and heat map', () => {
  const s = garden([{ species: 'monstera' }, { species: 'pothos' }], [
    { plantId: 'p0', kind: 'water', date: '2026-04-08', late: 0 },
    { plantId: 'p0', kind: 'water', date: '2026-04-09', late: 3 },
    { plantId: 'p1', kind: 'feed', date: '2026-04-10', late: 1 },
    { plantId: 'p1', kind: 'note', date: '2026-04-10', note: 'new leaf' },
    { plantId: 'p0', kind: 'water', date: '2026-01-01', late: 0 }
  ]);
  const st = C.stats(s, '2026-04-10');
  assert.equal(st.plants, 2);
  assert.equal(st.care30, 3);
  assert.equal(st.water30, 2);
  assert.equal(st.onTimeRate, 67);
  assert.equal(st.streak, 3);
  assert.equal(st.pets, 2);
  assert.deepEqual(st.byPlant[0], { plantId: 'p0', count: 2 });
  const hm = C.heatmap(s, '2026-04-10', 4);
  assert.equal(hm.length, 4);
  const last = hm[3];
  assert.equal(last[0].date, '2026-04-06'); // Monday
  assert.equal(last[4].n, 1); // Friday the 10th: the feed, not the note
  assert.equal(last[6].n, -1); // Sunday is still to come
});

test('growth keeps only real heights, and units convert both ways', () => {
  const s = garden([{}], [
    { plantId: 'p0', kind: 'growth', date: '2026-03-01', value: 20 },
    { plantId: 'p0', kind: 'growth', date: '2026-04-01', value: 24.5 }
  ]);
  assert.deepEqual(C.growth(s, 'p0'), [{ date: '2026-03-01', value: 20 }, { date: '2026-04-01', value: 24.5 }]);
  assert.equal(C.cmToUnit(25.4, 'in'), 10);
  assert.equal(C.unitToCm(10, 'in'), 25.4);
  assert.equal(C.cmToUnit(12.34, 'cm'), 12.3);
});

test('load keeps good data and drops the rest', () => {
  const s = C.load({
    settings: { hemisphere: 'south', units: 'in' },
    rooms: ['Kitchen', 'kitchen', ''],
    plants: [
      { id: 'a', name: '  Monty ', species: 'monstera', room: 'Living room', light: 'weird', pot: 'large', learned: 9, custom: { water: 5, feed: 'x' }, snooze: { water: '2026-13-01' } },
      { id: 'a', name: 'Duplicate' },
      { id: 'b', name: '' },
      { id: 'c', name: 'Mystery', species: 'triffid' }
    ],
    logs: [
      { plantId: 'a', kind: 'water', date: '2026-04-01', late: 2 },
      { plantId: 'a', kind: 'growth', date: '2026-04-01', value: -3 },
      { plantId: 'zzz', kind: 'water', date: '2026-04-01' },
      { plantId: 'a', kind: 'dance', date: '2026-04-01' }
    ]
  });
  assert.equal(s.settings.hemisphere, 'south');
  assert.equal(s.settings.units, 'in');
  assert.equal(s.plants.length, 2);
  const a = s.plants[0];
  assert.equal(a.name, 'Monty');
  assert.equal(a.light, 'medium');
  assert.equal(a.learned, 2);
  assert.deepEqual(a.custom, { water: 5 });
  assert.deepEqual(a.snooze, {});
  assert.equal(s.plants[1].species, 'other');
  assert.equal(s.logs.length, 1);
  assert.deepEqual(s.rooms, ['Kitchen', 'Living room']);
  assert.deepEqual(C.load(null), C.emptyState());
  assert.deepEqual(C.load('nonsense').plants, []);
});

test('removing a plant removes its history; the calendar file lists each day once', () => {
  const s = garden([{ species: 'basil', light: 'bright' }, { species: 'monstera' }], [{ plantId: 'p0', kind: 'water', date: '2026-04-09' }]);
  const ics = C.toICS(s, '2026-04-10', 7, (t) => t.kind + ';' + t.plantId);
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /SUMMARY:[^\r]*water\\;p1/);
  const days = ics.match(/DTSTART;VALUE=DATE:\d+/g);
  assert.equal(new Set(days).size, days.length);
  C.removePlant(s, 'p0');
  assert.equal(s.plants.length, 1);
  assert.equal(s.logs.length, 0);
});

test('a care sheet for a friend lists only the care the plant needs', () => {
  const s = garden([{ name: 'Monty', species: 'pothos', room: 'Hall' }], [{ plantId: 'p0', kind: 'water', date: '2026-04-05' }]);
  const text = C.careText(s, s.plants[0], '2026-04-10', (p) => p.name, (k, v) => k + ':' + (v.n || v.room || v.date), (d) => d);
  assert.deepEqual(text.split('\n').slice(0, 3), ['Monty', 'inRoom:Hall', '- every_water:8 (nextOn:2026-04-13)']);
  assert.ok(!/every_mist/.test(text));
});
