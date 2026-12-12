import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vilnius, plural, openCount, todayCount, nextEvent, untilText, beat, phase, agoText, newsToday } from '../src/gyvai.js';

test('gyvai: Lietuvos laikas (žiemą UTC+2, vasarą UTC+3)', () => {
  assert.deepEqual(vilnius(new Date('2026-12-12T22:30:00Z')), { iso: '2026-12-13', stamp: '2026-12-13T00:30', day: 0, minutes: 30, hour: 0 });
  assert.equal(vilnius(new Date('2026-07-01T09:05:00Z')).stamp, '2026-07-01T12:05');
});

test('gyvai: lietuviškos daugiskaitos formos', () => {
  const r = ['renginys', 'renginiai', 'renginių'];
  assert.deepEqual([0, 1, 2, 9, 10, 11, 15, 21, 22, 30, 101, 111].map((n) => plural(n, r)),
    ['renginių', 'renginys', 'renginiai', 'renginiai', 'renginių', 'renginių', 'renginių', 'renginys', 'renginiai', 'renginių', 'renginys', 'renginių']);
});

test('gyvai: kiek kavinių atidaryta dabar (be darbo laiko – neskaičiuojamos)', () => {
  const hours = ['Mo-Su 08:00-20:00', 'Mo-Fr 09:00-17:00', '24/7', 'Fr-Sa 18:00-02:00', '', 'nesuprantama'];
  // 2026-12-12 šeštadienis 12:00 Vilniuje
  assert.deepEqual(openCount(hours, new Date('2026-12-12T10:00:00Z')), { open: 2, total: 4 });
  // šeštadienio naktis 01:00 (sekmadienį) – baras dar dirba nuo šeštadienio
  assert.deepEqual(openCount(hours, new Date('2026-12-12T23:00:00Z')), { open: 2, total: 4 });
});

const EVENTS = [
  { date: '2026-12-12', time: '11:00', title: 'Rytinis' },
  { date: '2026-12-12', time: '', title: 'Visą dieną' },
  { date: '2026-12-12', time: '18:30', title: 'Koncertas' },
  { date: '2026-12-14', time: '10:00', title: 'Paroda' },
];

test('gyvai: šiandienos renginiai ir artimiausias prasidedantis', () => {
  const now = new Date('2026-12-12T14:15:00Z'); // 16:15 Vilniuje
  assert.equal(todayCount(EVENTS, now), 3);
  const n = nextEvent(EVENTS, now);
  assert.equal(n.event.title, 'Koncertas');
  assert.equal(n.ms, (2 * 60 + 15) * 60e3);
  assert.equal(nextEvent(EVENTS, new Date('2026-12-14T09:00:00Z')), null);
});

test('gyvai: kiek liko iki renginio – tekstu', () => {
  assert.equal(untilText(30e3), 'prasideda dabar');
  assert.equal(untilText(15 * 60e3), '15 min.');
  assert.equal(untilText((2 * 60 + 15) * 60e3), '2 val. 15 min.');
  assert.equal(untilText(3 * 3600e3), '3 val.');
  assert.equal(untilText((26 * 60 + 5) * 60e3), '1 d. 2 val.');
});

test('gyvai: miesto pulsas nuo 55 iki 90 pagal savaitės renginius', () => {
  assert.equal(beat(0), 55);
  assert.equal(beat(10), 75);
  assert.equal(beat(40), 90);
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

test('gyvai: šiandienos naujienos skaičiuojamos pagal Lietuvos laiką', () => {
  const dates = ['2026-12-11T22:30:00Z', '2026-12-12T08:00:00Z', '2026-12-11T21:00:00Z', 'netinka'];
  assert.equal(newsToday(dates, new Date('2026-12-12T10:00:00Z')), 2);
});
