import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse as parseEvents } from '../src/fetch/renginiai.js';
import { parse as parseNews } from '../src/fetch/naujienos.js';
import { parse as parseWeather, effect } from '../src/fetch/orai.js';
import { parse as parseFood } from '../src/fetch/maistas.js';

const fx = (f) => readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8');

test('renginiai: ištraukia renginius iš jkc.lt', () => {
  const ev = parseEvents(fx('jkc-renginiai.html'));
  assert.equal(ev.length, 20);
  assert.deepEqual(ev[0], {
    date: '2026-12-09',
    time: '18:00',
    venue: 'Didžioji salė',
    title: 'Adventinis koncertas „Paliesk mano sielą“',
    url: 'https://www.jkc.lt/renginys/adventinis-koncertas-paliesk-mano-siela',
  });
  // HTML simboliai iššifruoti
  assert.ok(ev.some((e) => e.title.includes("''Laisvi drugeliai''")));
  // laikas su pabaiga
  assert.ok(ev.some((e) => e.time === '18:00–20:00'));
});

test('renginiai: tuščias puslapis → tuščias sąrašas', () => {
  assert.deepEqual(parseEvents('<html></html>'), []);
});

test('naujienos: skaito RSS su CDATA ir be jo', () => {
  const a = parseNews(fx('jonavoszinios.xml'), 'Jonavos žinios');
  assert.equal(a.length, 3);
  assert.equal(a[0].title, 'Jonavos kalėdinių eglučių miestelyje – nemalonus akibrokštas: nuniokotas vienas iš kūrinių');
  assert.match(a[0].url, /^https:\/\/www\.jonavoszinios\.lt\/naujiena\//);
  assert.equal(a[0].date, '2026-12-09T16:41:00.000Z');
  assert.equal(a[0].source, 'Jonavos žinios');
  assert.ok(a[0].summary.length > 20 && a[0].summary.length <= 220);
  assert.doesNotMatch(a[0].summary, /<|&#/);

  const b = parseNews(fx('jonavosnaujienos.xml'), 'Jonavos naujienos');
  assert.equal(b.length, 3);
  assert.equal(b[0].title, 'Jonavos ligoninėje – du išmanieji naujos kartos echoskopai');
  assert.doesNotMatch(b[0].summary, /The post|\[…\]|&#/);
});

test('orai: dabartiniai orai ir kelios dienos', () => {
  const w = parseWeather(fx('meteo.json'), new Date('2026-12-09T19:20:00Z'));
  assert.equal(w.now.temp, -0.9);
  assert.equal(w.now.code, 'cloudy-with-sunny-intervals');
  assert.equal(w.now.text, 'Debesuota su pragiedruliais');
  assert.ok(w.days.length >= 4);
  for (const d of w.days) {
    assert.match(d.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(d.max >= d.min);
    assert.ok(d.text);
  }
});

test('maistas: pavadinimas privalomas, tipai išversti', () => {
  const f = parseFood(readFileSync(new URL('./overpass-sample.json', import.meta.url), 'utf8'));
  assert.equal(f.length, 3);
  const cafe = f.find((x) => x.name === 'Testinė kavinė');
  assert.equal(cafe.type, 'Kavinė');
  assert.equal(cafe.hours, 'Mo-Fr 08:00-18:00; Sa 10:00-16:00');
  assert.equal(cafe.address, 'Žeimių g. 1');
  assert.equal(f.find((x) => x.name === 'Testinis restoranas').lat, 55.072);
  // surikiuota pagal abėcėlę
  assert.deepEqual(f.map((x) => x.name), [...f.map((x) => x.name)].sort((a, b) => a.localeCompare(b, 'lt')));
});

test('orai: pagal orą parenkamas fono efektas ir jo stiprumas', () => {
  assert.deepEqual(effect('heavy-snow'), ['snow', 1.6]);
  assert.deepEqual(effect('light-snow'), ['snow', 0.6]);
  assert.deepEqual(effect('rain'), ['rain', 1]);
  assert.deepEqual(effect('light-rain'), ['drizzle', 1]);
  assert.deepEqual(effect('thunderstorms'), ['storm', 1]);
  assert.deepEqual(effect('heavy-rain-with-thunderstorms'), ['storm', 1.6]);
  assert.deepEqual(effect('light-sleet'), ['sleet', 0.6]);
  assert.deepEqual(effect('hail'), ['hail', 1]);
  assert.deepEqual(effect('freezing-rain'), ['freezing', 1]);
  assert.deepEqual(effect('clear'), ['sun', 1]);
  assert.deepEqual(effect('partly-cloudy'), ['partly', 1]);
  assert.deepEqual(effect('cloudy-with-sunny-intervals'), ['partly', 1]);
  assert.deepEqual(effect('cloudy'), ['cloud', 1]);
  assert.deepEqual(effect('fog'), ['fog', 1]);
  assert.deepEqual(effect('nezinomas'), ['', 1]);
});
