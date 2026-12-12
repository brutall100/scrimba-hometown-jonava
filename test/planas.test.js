import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makePlan, weekend } from '../src/planas.js';

const data = {
  center: [55.0723, 24.2797],
  events: [
    { t: 'Koncertas', date: '2026-12-12', time: '18:00', href: '/renginiai/koncertas/', venue: 'Didžioji salė' },
    { t: 'Kinas', date: '2026-12-13', time: '11:00', href: '/renginiai/kinas/' },
    { t: 'Kitą savaitę', date: '2026-12-16', time: '18:00', href: '/renginiai/x/' },
  ],
  places: [
    { n: 'Joninių slėnis', cat: 'Gamta', lat: 55.08, lon: 24.28, href: '/lankytinos-vietos/joniniu-slenis/' },
    { n: 'Šv. Jokūbo bažnyčia', cat: 'Architektūra', lat: 55.0725, lon: 24.2795, href: '/lankytinos-vietos/sv-jokubo-baznycia/' },
  ],
  food: [
    { n: 'Toli', type: 'Kavinė', hours: 'Mo-Su 10:00-22:00', lat: 55.2, lon: 24.5, map: '#' },
    { n: 'Arti', type: 'Restoranas', hours: 'Mo-Su 10:00-22:00', lat: 55.0726, lon: 24.2796, map: '#' },
    { n: 'Uždaryta', type: 'Kavinė', hours: 'Mo-Fr 08:00-12:00', lat: 55.0725, lon: 24.2795, map: '#' },
    { n: 'Nežinoma', type: 'Baras', hours: '', lat: 55.0725, lon: 24.2795, map: '#' },
  ],
  days: [{ date: '2026-12-12', code: 'rain', text: 'Lietus', max: 2, min: -1 }, { date: '2026-12-13', code: 'snow', text: 'Sniegas', max: 0, min: -4 }],
};
const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };

test('savaitgalis: trečiadienį – artimiausias šeštadienis ir sekmadienis, šeštadienį – šiandien ir rytoj, sekmadienį – tik šiandien', () => {
  assert.deepEqual(weekend(new Date('2026-12-09T10:00:00Z')), ['2026-12-12', '2026-12-13']);
  assert.deepEqual(weekend(new Date('2026-12-12T10:00:00Z')), ['2026-12-12', '2026-12-13']);
  assert.deepEqual(weekend(new Date('2026-12-13T10:00:00Z')), ['2026-12-13']);
});

test('planas: vakarinis renginys – pirma pasivaikščiojimas ir valgis netoliese, atidaryta tuo metu; lyjant – vieta po stogu', () => {
  const p = makePlan(data, new Date('2026-12-09T10:00:00Z'), seq(0, 0, 0));
  assert.equal(p.date, '2026-12-12');
  assert.equal(p.label, 'Šeštadienis');
  assert.deepEqual(p.steps.map((s) => [s.time, s.kind]), [['15:00', 'walk'], ['16:30', 'eat'], ['18:00', 'event']]);
  assert.equal(p.steps[0].title, 'Šv. Jokūbo bažnyčia'); // lyja – ne Joninių slėnis
  assert.equal(p.steps[1].title, 'Arti'); // atidaryta ir arčiausiai (ne „Uždaryta“, ne „Toli“)
  assert.match(p.steps[1].sub, /tuo metu atidaryta/);
  assert.equal(p.weather.text, 'Lietus');
});

test('planas: rytinis renginys – valgis ir pasivaikščiojimas po jo; kitos savaitės renginiai neįtraukiami', () => {
  const p = makePlan(data, new Date('2026-12-09T10:00:00Z'), seq(0.6, 0, 0));
  assert.equal(p.date, '2026-12-13');
  assert.deepEqual(p.steps.map((s) => [s.time, s.kind]), [['11:00', 'event'], ['13:30', 'eat'], ['15:00', 'walk']]);
  for (let i = 0; i < 20; i++) assert.notEqual(makePlan(data).steps.find((s) => s.kind === 'event')?.title, 'Kitą savaitę');
});

test('planas: be renginių – pasivaikščiojimas ir pietūs; šiandien praėję renginiai netinka', () => {
  const p = makePlan({ ...data, events: [] }, new Date('2026-12-09T10:00:00Z'), seq(0.9, 0, 0));
  assert.equal(p.noEvent, true);
  assert.deepEqual(p.steps.map((s) => [s.time, s.kind]), [['12:00', 'walk'], ['14:00', 'eat']]);
  // Šeštadienį 19:00 (Vilniaus laiku) koncertas jau prasidėjęs – lieka tik sekmadienio kinas
  const late = makePlan(data, new Date('2026-12-12T17:00:00Z'), seq(0, 0, 0));
  assert.equal(late.steps.find((s) => s.kind === 'event').title, 'Kinas');
});

test('planas vakare: šiandiena nebesiūloma (šeštadienį – rytojus, sekmadienį – kitas savaitgalis), laikai normalūs', () => {
  const sat = makePlan({ ...data, events: [] }, new Date('2026-12-12T21:45:00Z'), seq(0, 0, 0));
  assert.equal(sat.date, '2026-12-13');
  assert.deepEqual(weekend(new Date('2026-12-13T19:30:00Z')), ['2026-12-19', '2026-12-20']);
  for (let i = 0; i < 20; i++) {
    const p = makePlan(data, new Date('2026-12-12T21:45:00Z'));
    assert.ok(p.steps.every((s) => s.time < '23:00'), JSON.stringify(p.steps));
  }
});

test('planas: vieta už miesto – kavinė ieškoma mieste, ne už 12 km', () => {
  const far = { ...data, events: [], days: [], places: [{ n: 'Piliakalnis', cat: 'Baltų paveldas', lat: 55.15, lon: 24.45, href: '/x/' }] };
  const p = makePlan(far, new Date('2026-12-09T10:00:00Z'), seq(0, 0, 0));
  assert.equal(p.steps.find((s) => s.kind === 'eat').title, 'Arti');
  assert.match(p.steps.find((s) => s.kind === 'eat').sub, /centr/);
});
