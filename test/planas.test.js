import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makePlan, weekend, untilWeekend, countdown, prefs, seeded, weekendPaper } from '../src/planas.js';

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

test('laikrodis iki savaitgalio: iki šeštadienio 00:00 Vilniaus laiku; savaitgalį – 0', () => {
  // Ketvirtadienis 12:00 Vilniuje → šeštadienis 00:00 Vilniuje (2026-12-18 22:00 UTC) – 36 val.
  assert.equal(untilWeekend(new Date('2026-12-17T10:00:00Z')), 36 * 3600e3);
  // Vasarą (UTC+3) – irgi vidurnaktis Vilniuje
  assert.equal(untilWeekend(new Date('2027-06-18T20:00:00Z')), 1 * 3600e3);
  // Šeštadienį ir sekmadienį dieną – savaitgalis jau prasidėjo
  assert.equal(untilWeekend(new Date('2026-12-19T21:30:00Z')), 0);
  assert.equal(untilWeekend(new Date('2026-12-20T10:00:00Z')), 0);
  // Sekmadienio vakarą – jau iki kito šeštadienio
  assert.equal(untilWeekend(new Date('2026-12-20T19:00:00Z')), (5 * 24 + 3) * 3600e3);
});

test('laikrodis: dienos, valandos, minutės, sekundės (su nuliais priekyje)', () => {
  assert.deepEqual(countdown((((1 * 24 + 9) * 60 + 42) * 60 + 17) * 1000 + 400), { d: '1', h: '09', m: '42', s: '17' });
  assert.deepEqual(countdown(0), { d: '0', h: '00', m: '00', s: '00' });
});

const data2 = {
  ...data,
  events: [
    { t: 'Koncertas', k: 'Koncertas', date: '2026-12-12', time: '18:00', href: '/r/k/' },
    { t: 'Animacinis filmas vaikams', k: 'Kinas', date: '2026-12-12', time: '12:00', href: '/r/a/' },
    { t: 'Krepšinis', k: 'Sportas', date: '2026-12-13', time: '17:00', href: '/r/s/' },
  ],
  places: [
    ...data.places,
    { n: 'Muziejus', cat: 'Istorija', lat: 55.0724, lon: 24.2796, href: '/v/m/' },
    { n: 'Parkas', cat: 'Gamta', lat: 55.0726, lon: 24.2794, href: '/v/p/' },
  ],
};
const WED = new Date('2026-12-09T10:00:00Z');

test('planas pasirinktai dienai: tik tos dienos renginiai', () => {
  for (let i = 0; i < 10; i++) {
    const p = makePlan(data2, WED, Math.random, { date: '2026-12-13' });
    assert.equal(p.date, '2026-12-13');
    assert.equal(p.steps.find((s) => s.kind === 'event').title, 'Krepšinis');
  }
});

test('planas pagal atsakymus: su vaikais – vaikiškas renginys, ne baras; kultūra – istorija/architektūra', () => {
  const kids = prefs('kids', 'fun');
  for (let i = 0; i < 20; i++) {
    const p = makePlan(data2, WED, Math.random, { date: '2026-12-12', ...kids });
    assert.equal(p.steps.find((s) => s.kind === 'event').title, 'Animacinis filmas vaikams');
    assert.ok(!/Baras/.test(p.steps.find((s) => s.kind === 'eat').sub));
  }
  const culture = prefs('pair', 'culture');
  for (let i = 0; i < 20; i++) {
    const p = makePlan(data2, WED, Math.random, { date: '2026-12-12', ...culture });
    assert.ok(['Muziejus', 'Šv. Jokūbo bažnyčia'].includes(p.steps.find((s) => s.kind === 'walk').title));
    assert.equal(p.steps.find((s) => s.kind === 'event').title, 'Koncertas');
  }
  // Ramiai – gamta ar miestas
  const calm = prefs('solo', 'calm');
  assert.ok(calm.cats.includes('Gamta'));
});

test('laikraštis: savaitgalio dienos, kiekviena su planu; tas pats visiems tą dieną, vietos nesikartoja', () => {
  const a = weekendPaper(data2, WED), b = weekendPaper(data2, WED);
  assert.deepEqual(a.map((p) => p.date), ['2026-12-12', '2026-12-13']);
  assert.deepEqual(a.map((p) => p.steps.map((s) => s.title)), b.map((p) => p.steps.map((s) => s.title)));
  const walks = a.map((p) => p.steps.find((s) => s.kind === 'walk').title);
  assert.notEqual(walks[0], walks[1]);
  // Sekmadienį – tik šiandiena
  assert.deepEqual(weekendPaper(data2, new Date('2026-12-13T08:00:00Z')).map((p) => p.date), ['2026-12-13']);
  // Seeded – kartojamas
  const r1 = seeded('x'), r2 = seeded('x');
  assert.equal(r1(), r2());
});

test('planas: kavinė su nuotrauka (iš panelės) – žingsnis su nuotrauka; be jos – be (rodomas ženkliukas)', () => {
  const withImg = { ...data, food: data.food.map((f) => (f.n === 'Arti' ? { ...f, img: 'https://r2.test/arti-maza.webp' } : f)) };
  const p = makePlan(withImg, new Date('2026-12-09T10:00:00Z'), seq(0, 0, 0));
  assert.equal(p.steps.find((s) => s.kind === 'eat').img, 'https://r2.test/arti-maza.webp');
  assert.equal(makePlan(data, new Date('2026-12-09T10:00:00Z'), seq(0, 0, 0)).steps.find((s) => s.kind === 'eat').img, undefined);
});
