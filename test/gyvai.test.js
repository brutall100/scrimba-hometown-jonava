import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vilnius, pulse, plural, phase, agoText } from '../src/gyvai.js';

test('gyvai: Lietuvos laikas (žiemą UTC+2, vasarą UTC+3)', () => {
  assert.deepEqual(vilnius(new Date('2026-12-12T22:30:00Z')), { iso: '2026-12-13', stamp: '2026-12-13T00:30', day: 0, minutes: 30, hour: 0 });
  assert.equal(vilnius(new Date('2026-07-01T09:05:00Z')).stamp, '2026-07-01T12:05');
});

// 2026-12-14 – pirmadienis, Vilniuje 12:00
const NOW = new Date('2026-12-14T10:00:00Z');
const ev = (date, title = 'Renginys') => ({ date, title });
const nw = (title, hoursAgo = 2, summary = '') => ({ title, summary, date: new Date(+NOW - hoursAgo * 3600e3).toISOString() });
const part = (r, emoji) => r.parts.find((p) => p.emoji === emoji);

test('pulsas: ramus miestas – 60, be jokių priežasčių', () => {
  assert.deepEqual(pulse({ now: NOW }), { bpm: 60, parts: [] });
});

test('pulsas: savaitės renginiai po +1,5 (iki +15), šiandienos – po +3 (iki +9)', () => {
  const r = pulse({ now: NOW, events: [ev('2026-12-15'), ev('2026-12-17'), ev('2026-12-20'), ev('2026-12-21')] });
  assert.deepEqual(part(r, '🎭'), { emoji: '🎭', text: '3 renginiai šią savaitę', value: 5 });
  assert.equal(r.bpm, 65);
  assert.equal(part(pulse({ now: NOW, events: Array(30).fill(ev('2026-12-16')) }), '🎭').value, 15);
  const t = pulse({ now: NOW, events: [ev('2026-12-14')] });
  assert.deepEqual(part(t, '🎟️'), { emoji: '🎟️', text: 'Šiandien 1 renginys', value: 3 });
  assert.equal(part(pulse({ now: NOW, events: Array(5).fill(ev('2026-12-14')) }), '🎟️').value, 9);
});

test('pulsas: artėjanti šventė kelia pulsą (2 savaites iki – iki +15 tą dieną)', () => {
  const holidays = [{ date: '12-25', name: 'Kalėdos', iki: 'Kalėdų', emoji: '🎄' }, { date: '06-24', name: 'Joninės', iki: 'Joninių', emoji: '🔥' }];
  assert.deepEqual(pulse({ now: NOW, holidays }).parts, [{ emoji: '🎄', text: 'Iki Kalėdų 11 d.', value: 3 }]);
  assert.deepEqual(pulse({ now: new Date('2026-12-24T10:00:00Z'), holidays }).parts, [{ emoji: '🎄', text: 'Rytoj – Kalėdos!', value: 14 }]);
  assert.deepEqual(pulse({ now: new Date('2026-12-25T10:00:00Z'), holidays }).parts[0], { emoji: '🎄', text: 'Šiandien – Kalėdos!', value: 15 }); // tai ir penktadienis
  // Konkrečios metų datos (Užgavėnės) ir perėjimas per Naujuosius
  assert.equal(pulse({ now: new Date('2027-02-02T10:00:00Z'), holidays: [{ date: '2027-02-09', name: 'Užgavėnės', iki: 'Užgavėnių', emoji: '🎭' }] }).parts[0].text, 'Iki Užgavėnių 7 d.');
  assert.equal(pulse({ now: new Date('2026-12-28T10:00:00Z'), holidays: [{ date: '01-01', name: 'Naujieji metai', iki: 'Naujųjų metų', emoji: '🎆' }] }).parts[0].value, 11);
});

test('pulsas: Jonavos naujienos per 2 paras – geros kelia, liūdnos (avarijos, promilės…) leidžia', () => {
  const news = [
    nw('Atidaryta Jonavos menininkų darbų paroda'),
    nw('Atidaryta Jonavos menininkų darbų paroda', 3), // ta pati iš kito portalo – skaičiuojama vieną kartą
    nw('Jonavietis pretenduoja į tris apdovanojimus'),
    nw('Ugniagesiams darbo netrūko: Jonavos mieste – virtinė iškvietimų'),
    nw('2,84 promilės – tokio girtumo vairuotojai važinėjo keliais', 20, 'Jonavos rajono policija'),
    nw('Duomenų saugumo incidentas banke'), // ne apie Jonavą
    nw('Jonavoje sulaikytas vagis', 60), // senesnė nei 2 paros
  ];
  assert.deepEqual(part(pulse({ now: NOW, news }), '📰'), { emoji: '📰', text: 'Naujienos: 2 geros, 2 liūdnos', value: 0 });
  const bad = Array.from({ length: 9 }, (_, i) => nw(`Jonavoje avarija nr. ${i}`));
  assert.equal(part(pulse({ now: NOW, news: bad }), '📰').value, -6);
  const good = Array.from({ length: 9 }, (_, i) => nw(`Jonavoje atidaryta paroda nr. ${i}`));
  assert.equal(part(pulse({ now: NOW, news: good }), '📰').value, 5);
});

test('pulsas: šilčiau – greičiau, šalčiau – lėčiau; saulė +3, lietus –3', () => {
  assert.deepEqual(pulse({ now: NOW, weather: { now: { temp: -4.1, code: 'cloudy' } } }).parts, [{ emoji: '🥶', text: 'Šalta, −4°', value: -4 }]);
  assert.deepEqual(pulse({ now: NOW, weather: { now: { temp: 5, code: 'cloudy' } } }).parts, []);
  const sun = pulse({ now: NOW, weather: { now: { temp: 27, code: 'clear' } } });
  assert.deepEqual(sun.parts, [{ emoji: '🌡️', text: 'Karšta, 27°', value: 8 }, { emoji: '☀️', text: 'Saulėta', value: 3 }]);
  assert.equal(part(pulse({ now: NOW, weather: { now: { temp: 5, code: 'heavy-rain' } } }), '🌧️').value, -3);
  assert.equal(part(pulse({ now: NOW, weather: { now: { temp: 5, code: 'thunderstorms' } } }), '⛈️').value, -3);
});

test('pulsas: penktadienį ir šeštadienį +4', () => {
  assert.deepEqual(pulse({ now: new Date('2026-12-18T10:00:00Z') }).parts, [{ emoji: '🎉', text: 'Penktadienis', value: 4 }]);
  assert.equal(pulse({ now: new Date('2026-12-19T10:00:00Z') }).bpm, 64);
  assert.equal(pulse({ now: new Date('2026-12-20T10:00:00Z') }).bpm, 60);
});

test('pulsas: visada nuo 50 iki 100', () => {
  const cold = pulse({ now: NOW, weather: { now: { temp: -30, code: 'heavy-rain' } }, news: Array.from({ length: 9 }, (_, i) => nw(`Jonavoje gaisras ${i}`)) });
  assert.equal(cold.bpm, 50);
  const hot = pulse({ now: new Date('2027-06-25T10:00:00Z'), events: Array(30).fill(ev('2027-06-25')), holidays: [{ date: '06-25', name: 'X', iki: 'X', emoji: '🔥' }], weather: { now: { temp: 30, code: 'clear' } } });
  assert.equal(hot.bpm, 100);
});

test('lietuviški skaičiai: 1 renginys, 3 renginiai, 11 renginių, 21 renginys', () => {
  const f = (n) => plural(n, 'renginys', 'renginiai', 'renginių');
  assert.deepEqual([1, 3, 10, 11, 15, 21, 22, 30].map(f), ['renginys', 'renginiai', 'renginių', 'renginių', 'renginių', 'renginys', 'renginiai', 'renginių']);
});

test('gyvai: paros laikas', () => {
  assert.deepEqual([4, 5, 9, 10, 16, 17, 20, 21, 23].map(phase), ['naktis', 'rytas', 'rytas', 'diena', 'diena', 'vakaras', 'vakaras', 'naktis', 'naktis']);
});

test('gyvai: prieš kiek laiko atnaujinta', () => {
  assert.equal(agoText(20e3), 'ką tik');
  assert.equal(agoText(12 * 60e3), 'prieš 12 min.');
  assert.equal(agoText(65 * 60e3), 'prieš 1 val.');
  assert.equal(agoText(26 * 3600e3), 'prieš 1 d.');
});

