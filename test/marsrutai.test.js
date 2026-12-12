import { test } from 'node:test';
import assert from 'node:assert/strict';
import { routes } from '../src/marsrutai.js';

const places = [
  { slug: 'a', name: 'A', lat: 55.0700, lon: 24.2800 },
  { slug: 'b', name: 'B', lat: 55.0790, lon: 24.2800 }, // ~1 km į šiaurę
  { slug: 'c', name: 'C', lat: 55.0790, lon: 24.2957 }, // ~1 km į rytus
];

test('maršrutai: sustojimai iš vietų, atstumai tarp jų, ilgis pėsčiomis ir laikas', () => {
  const [r] = routes([{ slug: 'r', name: 'R', lead: 'L', stops: ['a', 'b', 'c'] }], places);
  assert.deepEqual(r.stops.map((s) => s.name), ['A', 'B', 'C']);
  assert.equal(r.legs.length, 2);
  assert.ok(Math.abs(r.legs[0] - 1.0 * 1.3) < 0.05, r.legs[0]); // tiesi linija × 1,3 – gatvės nėra tiesios
  assert.ok(Math.abs(r.km - 2.6) < 0.1, r.km);
  // 2,6 km / 4,5 km/h ≈ 35 min + 10 min kiekvienam sustojimui → apvalinta iki 5 min
  assert.equal(r.minutes, 65);
});

test('maršrutai: nežinoma vieta – aiški klaida (kad nepasimestų tylomis)', () => {
  assert.throws(() => routes([{ slug: 'r', name: 'R', stops: ['a', 'nera'] }], places), /nera/);
});
