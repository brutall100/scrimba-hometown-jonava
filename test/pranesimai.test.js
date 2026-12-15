import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plan } from '../src/pranesimai.js';

// 2026-12-14 – pirmadienis
const NOW = new Date('2026-12-14T10:00:00Z');
const find = (items, topic) => items.find((x) => x.topic === topic);

test('pranešimai: nieko įdomaus – nieko ir nesiunčiam', () => {
  assert.deepEqual(plan({ now: NOW }), []);
});

test('pranešimai: rytojaus renginiai – vakare (18:00)', () => {
  const events = [
    { date: '2026-12-14', time: '19:00', title: 'Šiandienos renginys' },
    { date: '2026-12-15', time: '18:00', title: "ACH šokio spektaklis ''ANA KARENINA'' | Jonava", venue: 'Didžioji salė' },
    { date: '2026-12-15', time: '12:00', title: 'Paroda' },
    { date: '2026-12-15', time: '', title: 'Mugė' },
  ];
  const r = find(plan({ now: NOW, events }), 'renginiai');
  assert.deepEqual(r, {
    id: 'renginiai-2026-12-15', topic: 'renginiai', date: '2026-12-14', after: '18:00',
    title: '🎭 Rytoj Jonavoje',
    body: '„Paroda“ 12:00 ir dar 2 renginiai. Pažiūrėkite, kas vyks.',
    url: '/renginiai/',
  });
  assert.equal(find(plan({ now: NOW, events: [events[1]] }), 'renginiai').body, 'ACH šokio spektaklis „ANA KARENINA“ 18:00, Didžioji salė.');
  assert.equal(find(plan({ now: NOW, events: [events[0]] }), 'renginiai'), undefined);
  // Pavadinime jau yra kabutės – papildomų nededam (ne „Spektaklis „X“ Jonavoje“)
  assert.equal(find(plan({ now: NOW, events: [{ date: '2026-12-15', time: '11:00', title: 'Spektaklis „Dvylika iš pašto karietos“ Jonavoje', venue: 'Didžioji salė' }] }), 'renginiai').body,
    'Spektaklis „Dvylika iš pašto karietos“ Jonavoje 11:00, Didžioji salė.');
});

test('pranešimai: šventė – likus lygiai 3 dienoms, 10:00', () => {
  const holidays = [{ date: '12-17', name: 'Testo šventė', iki: 'Testo šventės', emoji: '🎉' }, { date: '12-25', name: 'Kalėdos', iki: 'Kalėdų', emoji: '🎄' }];
  assert.deepEqual(find(plan({ now: NOW, holidays }), 'sventes'), {
    id: 'sventes-2026-12-17', topic: 'sventes', date: '2026-12-14', after: '10:00',
    title: '🎉 Iki Testo šventės – 3 dienos!', body: 'Pažiūrėkite, kas tomis dienomis vyks Jonavoje.', url: '/renginiai/',
  });
  assert.equal(find(plan({ now: new Date('2026-12-22T10:00:00Z'), holidays }), 'sventes').title, '🎄 Iki Kalėdų – 3 dienos!');
  assert.equal(find(plan({ now: new Date('2026-12-21T10:00:00Z'), holidays }), 'sventes'), undefined);
});

test('pranešimai: orų perspėjimas apie rytojų – tik ypatingais atvejais', () => {
  const w = (day) => ({ now: { temp: 0, code: 'cloudy' }, days: [{ date: '2026-12-14', min: -2, max: 1, code: 'cloudy' }, { date: '2026-12-15', ...day }] });
  assert.equal(find(plan({ now: NOW, weather: w({ min: -5, max: 0, code: 'snow' }) }), 'orai'), undefined);
  const cold = find(plan({ now: NOW, weather: w({ min: -22.4, max: -15, code: 'clear' }) }), 'orai');
  assert.deepEqual(cold, { id: 'orai-2026-12-15', topic: 'orai', date: '2026-12-14', after: '18:00', title: '⚠️ Orai Jonavoje rytoj', body: 'Spaudžia šaltis – iki −22°. Rengiamės šilčiau!', url: '/' });
  assert.match(find(plan({ now: NOW, weather: w({ min: 18, max: 31, code: 'clear' }) }), 'orai').body, /^Karšta – iki 31°/);
  assert.match(find(plan({ now: NOW, weather: w({ min: 15, max: 22, code: 'thunderstorms' }) }), 'orai').body, /^Perkūnija/);
  assert.match(find(plan({ now: NOW, weather: w({ min: -2, max: 0, code: 'freezing-rain' }) }), 'orai').body, /^Lijundra/);
  assert.match(find(plan({ now: NOW, weather: w({ min: -4, max: -1, code: 'heavy-snow' }) }), 'orai').body, /^Smarkiai snigs/);
});

test('pranešimai: pulso šuolis (85 ir daugiau) – 12:00', () => {
  const sat = new Date('2027-06-19T10:00:00Z'); // šeštadienis prieš Jonines
  const events = Array.from({ length: 6 }, () => ({ date: '2027-06-19', time: '18:00', title: 'Koncertas' }));
  const holidays = [{ date: '06-23', name: 'Joninės', iki: 'Joninių', emoji: '🔥' }];
  const p = find(plan({ now: sat, events, holidays, weather: { now: { temp: 24, code: 'clear' }, days: [] } }), 'pulsas');
  assert.equal(p.id, 'pulsas-2027-06-19');
  assert.equal(p.after, '12:00');
  assert.match(p.title, /^♥ Jonavos pulsas šiandien (8[5-9]|9\d|100)$/);
  assert.match(p.body, /^Miestas verda! /);
  assert.equal(find(plan({ now: NOW, events: events.slice(0, 1) }), 'pulsas'), undefined);
});
