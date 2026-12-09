import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHours, isOpen, formatHours } from '../src/hours.js';

// 2026-12-09 – trečiadienis
const at = (day, hm) => ({ day, minutes: +hm.slice(0, 2) * 60 + +hm.slice(3) });

test('kasdien be dienų', () => {
  const h = parseHours('11:00-21:00');
  assert.equal(isOpen(h, at(3, '12:00')), true);
  assert.equal(isOpen(h, at(3, '21:30')), false);
  assert.equal(formatHours(h), 'Kasdien 11:00–21:00');
});

test('dienų intervalai ir kelios taisyklės', () => {
  const h = parseHours('Mo-Fr 08:00-18:00; Sa 10:00-16:00');
  assert.equal(isOpen(h, at(1, '09:00')), true);
  assert.equal(isOpen(h, at(6, '17:00')), false);
  assert.equal(isOpen(h, at(0, '12:00')), false);
  assert.equal(formatHours(h), 'I–V 08:00–18:00, VI 10:00–16:00');
});

test('iki vidurnakčio ir visą parą', () => {
  assert.equal(isOpen(parseHours('Mo-Su 11:00-24:00'), at(5, '23:59')), true);
  assert.equal(isOpen(parseHours('Mo-Su 00:00-24:00'), at(2, '03:00')), true);
  assert.equal(formatHours(parseHours('24/7')), 'Visą parą');
});

test('nesuprantamas formatas → null', () => {
  assert.equal(parseHours('by appointment'), null);
  assert.equal(parseHours(''), null);
});
