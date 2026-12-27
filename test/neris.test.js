import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse, riverNow } from '../src/fetch/neris.js';
import { parse as weather } from '../src/fetch/orai.js';
import { build } from '../src/build.js';

// Matuoklio atsakymas: [valanda, lygis, temperatūra]
const json = (rows) => ({ station: { code: 'jonavos-vms' }, observations: rows.map(([h, waterLevel, waterTemperature]) => ({ observationTimeUtc: `2026-12-24 ${String(h).padStart(2, '0')}:00:00`, waterLevel, waterTemperature })) });
const NOW = new Date('2026-12-24T10:20:00Z');

test('Neris: naujausias matavimas, lygis apvalinamas, kryptis – pagal paskutines 6 valandas', () => {
  const d = parse(json([[2, 140, 3.9], [4, 118.2, 3.8], [7, 121, 3.8], [10, 123.1, 3.8]]));
  assert.deepEqual(d, { time: '2026-12-24T10:00:00.000Z', level: 123, temp: 3.8, trend: 'up' });
  assert.equal(parse(json([[4, 125, 3], [10, 121, 3]])).trend, 'down');
  assert.equal(parse(json([[4, 121.6, 3], [10, 121, 3]])).trend, 'same');
});

test('Neris: trūkstami skaičiai – kryptis ar temperatūra praleidžiama, be lygio – klaida', () => {
  assert.deepEqual(parse(json([[10, -6, null]])), { time: '2026-12-24T10:00:00.000Z', level: -6, temp: null, trend: null });
  assert.equal(parse(json([[4, 118, 3.7], [9, 122, 3.8], [10, null, 3.8]])).time, '2026-12-24T09:00:00.000Z');
  assert.throws(() => parse(json([[10, null, 3.8]])), /Neries/);
  assert.throws(() => parse({ observations: [] }), /Neries/);
});

test('Neris: senas matavimas (daugiau nei 6 val.) nerodomas', () => {
  const at = (time) => riverNow({ time, level: 123, temp: 3.8, trend: 'up' }, NOW);
  assert.ok(at('2026-12-24T05:00:00Z'));
  assert.equal(at('2026-12-24T04:00:00Z'), null);
  assert.equal(riverNow(null, NOW), null);
});

async function home(neris) {
  const data = mkdtempSync(join(tmpdir(), 'vj-data-')), out = mkdtempSync(join(tmpdir(), 'vj-dist-'));
  const w = weather(readFileSync(new URL('./fixtures/meteo.json', import.meta.url), 'utf8'), new Date('2026-12-09T19:20:00Z'));
  writeFileSync(join(data, 'orai.json'), JSON.stringify(w));
  if (neris) writeFileSync(join(data, 'neris.json'), JSON.stringify(neris));
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-09T19:30:00Z') });
  return readFileSync(join(out, 'index.html'), 'utf8');
}
const line = (html) => html.match(/<p class="wx__river">([\s\S]*?)<\/p>/)?.[1].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

test('pradžia: Neries eilutė orų kortelėje, šaltinis – poraštėje', async () => {
  const time = '2026-12-09T19:00:00Z';
  const html = await home({ time, level: 123, temp: 3.8, trend: 'up' });
  assert.equal(line(html), 'Neris šiandien: 123 cm, kyla ↑, vanduo 3,8 °C');
  assert.match(html, /<span aria-hidden="true">↑<\/span>/);
  assert.match(html, /Orai ir Neris: <a href="https:\/\/www\.meteo\.lt"[^>]*>LHMT<\/a>/);
  assert.equal(line(await home({ time, level: -6, temp: null, trend: 'down' })), 'Neris šiandien: −6 cm, slūgsta ↓');
  assert.equal(line(await home({ time, level: 80, temp: 4, trend: 'same' })), 'Neris šiandien: 80 cm, nesikeičia, vanduo 4 °C');
  assert.equal(line(await home({ time, level: 80, temp: 4, trend: null })), 'Neris šiandien: 80 cm, vanduo 4 °C');
});

test('pradžia: matuoklis tyli ar duomenys seni – eilutės nėra, orai lieka', async () => {
  for (const d of [null, { time: '2026-12-09T10:00:00Z', level: 123, temp: 3.8, trend: 'up' }]) {
    const html = await home(d);
    assert.doesNotMatch(html, /wx__river/);
    assert.match(html, /class="wx__now"/);
  }
});
