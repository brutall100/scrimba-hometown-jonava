import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { series, combine } from '../src/fetch/statistika.js';

const fx = (f) => JSON.parse(readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8'));

test('statistika: Jonavos gyventojai pagal metus (miestas ir kaimas kartu)', () => {
  assert.deepEqual(series(fx('osp-gyventojai.json')), { 2025: 41595, 2026: 41382 });
  assert.deepEqual(series(fx('osp-gyventojai.json'), { Vietove: 'Miestas' }), { 2025: 26690, 2026: 26319 });
});

test('statistika: gimusieji – abi lytys kartu', () => {
  assert.deepEqual(series(fx('osp-gimusieji.json')), { 2023: 277, 2024: 267, 2025: 222 });
});

test('statistika: Jonava randama pagal pavadinimą, ne pagal eilę', () => {
  const json = {
    structure: { dimensions: { observation: [
      { id: 'savivaldybesRegdb', values: [{ id: '46', name: 'Jonavos r. sav.' }, { id: '13', name: 'Vilniaus m. sav.' }] },
      { id: 'LAIKOTARPIS', values: [{ id: '2025', name: '2025' }] },
    ] } },
    dataSets: [{ observations: { '0:0': [100, 0, null], '1:0': [999, 0, null] } }],
  };
  assert.deepEqual(series(json), { 2025: 100 });
});

test('statistika: sujungia į naujausius metus su palyginimu', () => {
  const s = combine({
    gyventojai: series(fx('osp-gyventojai.json')),
    gyventojaiMieste: series(fx('osp-gyventojai.json'), { Vietove: 'Miestas' }),
    gimusieji: series(fx('osp-gimusieji.json')),
    mirusieji: series(fx('osp-mirusieji.json')),
    santuokos: series(fx('osp-santuokos.json')),
    migracija: series(fx('osp-migracija.json')),
  });
  assert.deepEqual(s.gyventojai, { year: 2026, value: 41382, prev: 41595 });
  assert.deepEqual(s.gyventojaiMieste, { year: 2026, value: 26319, prev: 26690 });
  assert.deepEqual(s.gimusieji, { year: 2025, value: 222, prev: 267 });
  assert.deepEqual(s.mirusieji, { year: 2025, value: 569, prev: 553 });
  assert.deepEqual(s.santuokos, { year: 2025, value: 202, prev: 176 });
  assert.deepEqual(s.migracija, { year: 2025, value: 134, prev: 391 });
});
