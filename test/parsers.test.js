import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse as parseEvents, parseDetails, addDetails } from '../src/fetch/renginiai.js';
import { parse as parseNews, addImages } from '../src/fetch/naujienos.js';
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

test('renginio puslapis: nuotrauka, aprašymas, kaina, bilietai', () => {
  const d = parseDetails(fx('jkc-renginys.html'));
  assert.equal(d.image, 'https://www.jkc.lt/storage/45554/conversions/01M4DT0E2D9DDP23C6M7S8GE8S-item-1280.jpg');
  assert.equal(d.price, 'Nuo 24,60 €');
  assert.equal(d.tickets, 'https://kakava.lt/renginys/domino-teatras-komedija-primadonos/6093/27770');
  // Tik sakiniai: be aktorių sąrašo ir „Daugiau informacijos“
  assert.ok(d.about.length >= 1 && d.about.length <= 3, d.about.join(' | '));
  assert.match(d.about[0], /^Dviem draugams, aktoriams Džekui ir Leo/);
  assert.ok(d.about.every((t) => !/VAIDINA|Daugiau informacijos|Facebook/.test(t)));
  assert.ok(d.about.join(' ').length <= 700);
});

test('renginio puslapis: nemokamas, be bilietų nuorodos', () => {
  const d = parseDetails(fx('jkc-renginys-nemokamas.html'));
  assert.equal(d.price, 'Renginys nemokamas');
  assert.equal(d.tickets, '');
  assert.match(d.about[0], /^Kviečiame ateiti ir susitikti su menininkais/);
});

test('renginio puslapis: nepažįstamas puslapis → tušti laukai', () => {
  assert.deepEqual(parseDetails('<html></html>'), { image: '', about: [], price: '', tickets: '' });
});

test('renginiai: smulkmenos parsiunčiamos tik naujiems renginiams', async () => {
  const a = { date: '2026-12-12', title: 'A', url: 'https://www.jkc.lt/renginys/a' };
  const b = { date: '2026-12-13', title: 'B', url: 'https://www.jkc.lt/renginys/b' };
  const c = { date: '2026-12-14', title: 'C', url: 'https://www.jkc.lt/renginys/c' };
  const prev = [{ ...a, details: { image: '', about: ['Senas.'], price: '5 €', tickets: '' } }];
  const asked = [];
  const load = async (url) => { asked.push(url); if (url.endsWith('/c')) throw new Error('neveikia'); return fx('jkc-renginys.html'); };
  const out = await addDetails([a, b, c], prev, load);
  assert.deepEqual(asked, [b.url, c.url]);
  assert.equal(out[0].details.price, '5 €');
  assert.equal(out[1].details.price, 'Nuo 24,60 €');
  // Nepavyko – bus bandoma kitą kartą, renginys lieka sąraše
  assert.equal(out[2].details, undefined);
  assert.equal(out[2].title, 'C');
});

test('renginiai: per vieną kartą parsiunčiama ne daugiau kaip 8 puslapiai', async () => {
  const list = Array.from({ length: 12 }, (_, i) => ({ date: '2026-12-20', title: `R${i}`, url: `https://www.jkc.lt/renginys/r${i}` }));
  let n = 0;
  const out = await addDetails(list, [], async () => { n++; return '<html></html>'; });
  assert.equal(n, 8);
  assert.equal(out.filter((e) => e.details).length, 8);
});

test('naujienos: nuotrauka iš RSS aprašymo', () => {
  const xml = `<rss><channel><item><title>A</title><link>https://x.lt/a</link><pubDate>Sat, 12 Dec 2026 10:45:00 +0200</pubDate>
    <description><![CDATA[<p>Tekstas apie miestą.</p> <p><img src="https://x.lt/storage/1/a-hw.jpg" alt=""></p>]]></description></item>
    <item><title>B</title><link>https://x.lt/b</link><pubDate>Sat, 12 Dec 2026 09:00:00 +0200</pubDate><description>Be nuotraukos.</description></item></channel></rss>`;
  const [a, b] = parseNews(xml, 'X');
  assert.equal(a.image, 'https://x.lt/storage/1/a-hw.jpg');
  assert.equal(a.summary, 'Tekstas apie miestą.');
  assert.equal(b.image, undefined); // dar nežinoma – bus ieškoma straipsnyje
});

test('naujienos: be nuotraukos – imama iš straipsnio (og:image), žinomos neklausiamos', async () => {
  const list = [
    { title: 'A', url: 'https://x.lt/a', image: 'https://x.lt/a.jpg' },
    { title: 'B', url: 'https://x.lt/b' },
    { title: 'C', url: 'https://x.lt/c' },
    { title: 'D', url: 'https://x.lt/d' },
  ];
  const prev = [{ title: 'C', url: 'https://x.lt/c', image: 'https://x.lt/c-sena.jpg' }];
  const asked = [];
  const load = async (url) => {
    asked.push(url);
    if (url.endsWith('/d')) throw new Error('neveikia');
    return '<meta property="og:image" content="https://x.lt/b-og.jpg"><meta property="og:image" content="https://x.lt/kita.jpg">';
  };
  const out = await addImages(list, prev, load);
  assert.deepEqual(asked, ['https://x.lt/b', 'https://x.lt/d']);
  assert.deepEqual(out.map((n) => n.image), ['https://x.lt/a.jpg', 'https://x.lt/b-og.jpg', 'https://x.lt/c-sena.jpg', undefined]);
  // Straipsnis be og:image – pažymima tuščiu, kad nebūtų klausiama kas valandą
  const none = await addImages([{ title: 'E', url: 'https://x.lt/e' }], [], async () => '<html></html>');
  assert.equal(none[0].image, '');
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
