import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vilnius, beat, phase, agoText } from '../src/gyvai.js';

test('gyvai: Lietuvos laikas (žiemą UTC+2, vasarą UTC+3)', () => {
  assert.deepEqual(vilnius(new Date('2026-12-12T22:30:00Z')), { iso: '2026-12-13', stamp: '2026-12-13T00:30', day: 0, minutes: 30, hour: 0 });
  assert.equal(vilnius(new Date('2026-07-01T09:05:00Z')).stamp, '2026-07-01T12:05');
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

