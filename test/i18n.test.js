'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const I = require('../i18n.js');
const C = require('../core.js');

const langs = Object.keys(I.LANGS);
const en = I.STRINGS.en;
const holes = (v) => (typeof v === 'object' ? Object.values(v).join(' ') : v).match(/\{\w+\}/g) || [];

test('every language has every string, with the same placeholders', () => {
  for (const lang of langs) {
    const table = I.STRINGS[lang];
    assert.deepEqual(Object.keys(table).sort(), Object.keys(en).sort(), lang);
    for (const key of Object.keys(en)) {
      assert.equal(typeof table[key], typeof en[key], `${lang}.${key}`);
      const want = new Set(holes(en[key]).filter((h) => h !== '{n}'));
      const got = new Set(holes(table[key]).filter((h) => h !== '{n}'));
      assert.deepEqual([...got].sort(), [...want].sort(), `${lang}.${key}`);
      if (typeof en[key] === 'object') assert.ok(table[key].other, `${lang}.${key} needs an "other" form`);
    }
  }
});

test('Arabic plurals cover every form the language uses', () => {
  for (const [key, v] of Object.entries(I.STRINGS.ar)) {
    if (typeof v !== 'object') continue;
    for (const form of ['zero', 'one', 'two', 'few', 'many', 'other']) assert.ok(v[form], `ar.${key}.${form}`);
  }
});

test('plural forms follow each language', () => {
  assert.equal(I.t('en', 'inDays', { n: 1 }), 'in 1 day');
  assert.equal(I.t('en', 'lateN', { n: 3 }), '3 days late');
  assert.equal(I.t('fr', 'inDays', { n: 0 }), 'dans 0 jour');
  assert.equal(I.t('fr', 'plantsN', { n: 2 }), '2 plantes');
  assert.equal(I.t('ar', 'inDays', { n: 2 }), 'بعد يومين');
  assert.equal(I.t('ar', 'inDays', { n: 5 }), 'بعد 5 أيام');
  assert.equal(I.t('ar', 'inDays', { n: 12 }), 'بعد 12 يومًا');
  assert.equal(I.t('ar', 'plantsN', { n: 1 }), 'نبات واحد');
  assert.equal(I.t('ar', 'every_water', { n: 100 }), 'اسقِ كل 100 يوم');
});

test('missing keys fall back to English, then to the key itself', () => {
  assert.equal(I.t('xx', 'newPlant'), 'New plant');
  assert.equal(I.t('fr', 'no_such_key'), 'no_such_key');
  assert.equal(I.t('en', 'did_water', { name: 'Monty' }), 'Monty watered');
  assert.equal(I.t('ar', 'did_water', { name: 'مونتي' }), 'سُقي مونتي');
});

test('language and sample plants suit the person', () => {
  assert.equal(I.detect(['ar-DZ', 'fr']), 'ar');
  assert.equal(I.detect(['de-DE', 'fr-CA']), 'fr');
  assert.equal(I.detect(['de']), 'en');
  for (const lang of langs) {
    const s = I.samplePlants(lang);
    assert.equal(s.names.length, 6);
    assert.equal(s.rooms.length, 4);
    assert.ok(s.note && s.leafNote);
  }
  assert.notDeepEqual(I.samplePlants('ar').rooms, I.samplePlants('en').rooms);
});

test('every plant kind has a name and a tip in every language', () => {
  for (const lang of langs) for (const sp of C.SPECIES) {
    assert.ok(I.STRINGS[lang]['sp_' + sp.key], `${lang}.sp_${sp.key}`);
    assert.ok(I.STRINGS[lang]['tip_' + sp.key], `${lang}.tip_${sp.key}`);
  }
});

test('every string the page asks for exists, and none is left unused', () => {
  const root = path.join(__dirname, '..');
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const core = fs.readFileSync(path.join(root, 'core.js'), 'utf8');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const used = new Set();
  for (const src of [app, core]) {
    for (const m of src.matchAll(/\bt\('([a-zA-Z0-9_]+)'(?!\s*\+)/g)) used.add(m[1]);
    for (const m of src.matchAll(/t\([^()]*\?\s*'(\w+)'\s*:\s*'(\w+)'/g)) { used.add(m[1]); used.add(m[2]); }
  }
  for (const m of html.matchAll(/data-i18n(?:-title|-aria)?="(\w+)"/g)) used.add(m[1]);
  // Keys the app builds from a name.
  used.delete('a');
  ['petSafe', 'petToxic', 'petUnknown'].forEach((k) => used.add(k));
  C.SPECIES.forEach((s) => { used.add('sp_' + s.key); used.add('tip_' + s.key); });
  C.KINDS.forEach((k) => ['do_', 'did_', 'care_', 'every_'].forEach((p) => used.add(p + k)));
  C.LIGHTS.forEach((k) => { used.add('light_' + k); used.add('likes_' + k); });
  C.POTS.forEach((k) => used.add('pot_' + k));
  C.COLOURS.forEach((k) => used.add('colour_' + k));
  C.SEASONS.forEach((k) => { used.add('season_' + k); used.add('seasonNote_' + k); });
  ['water', 'feed', 'mist', 'rotate', 'repot', 'note', 'growth'].forEach((k) => used.add('log_' + k));
  ['repot', 'note', 'growth'].forEach((k) => { used.add('logTitle_' + k); used.add('logged_' + k); });
  ['system', 'light', 'dark'].forEach((k) => used.add('theme_' + k));
  ['north', 'south'].forEach((k) => used.add('hemi_' + k));
  ['cm', 'in'].forEach((k) => used.add('units_' + k));
  for (let i = 1; i <= 4; i++) used.add('pitch' + i);
  assert.deepEqual([...used].filter((k) => !(k in en)), [], 'strings that do not exist');
  assert.deepEqual(Object.keys(en).filter((k) => !used.has(k)), [], 'strings nobody uses');
});
