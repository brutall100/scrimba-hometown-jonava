import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from '../src/build.js';
import { parse as events } from '../src/fetch/renginiai.js';
import { parse as news } from '../src/fetch/naujienos.js';
import { parse as weather } from '../src/fetch/orai.js';
import { parse as food } from '../src/fetch/maistas.js';

const fx = (f) => readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8');

function setup() {
  const data = mkdtempSync(join(tmpdir(), 'vj-data-'));
  const out = mkdtempSync(join(tmpdir(), 'vj-dist-'));
  const w = (f, v) => writeFileSync(join(data, f), JSON.stringify(v));
  w('renginiai.json', events(fx('jkc-renginiai.html')));
  w('naujienos.json', news(fx('jonavoszinios.xml'), 'Jonavos žinios'));
  w('orai.json', weather(fx('meteo.json'), new Date('2026-12-09T19:20:00Z')));
  w('maistas.json', food(readFileSync(new URL('./overpass-sample.json', import.meta.url), 'utf8')));
  w('status.json', { renginiai: { ok: true, lastSuccess: '2026-12-09T19:00:00Z' } });
  return { data, out };
}

const page = (out, p) => readFileSync(join(out, p), 'utf8');

test('sukuria visus puslapius su turiniu', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-10T08:00:00Z') });
  for (const p of ['index.html', 'renginiai/index.html', 'lankytinos-vietos/index.html', 'lankytinos-vietos/joniniu-slenis/index.html',
    'kur-pavalgyti/index.html', 'naujienos/index.html', '404.html', 'sitemap.xml', 'robots.txt', 'css/site.css', 'js/hours.js']) {
    assert.ok(existsSync(join(out, p)), p);
  }
  const home = page(out, 'index.html');
  assert.match(home, /<html lang="lt"/);
  assert.match(home, /Debesuota|Sniegas|Giedra|lietus|šlapdriba/i);
  assert.match(home, /Joninių slėnis/);
  assert.match(home, /AlditeQ/);
  const ev = page(out, 'renginiai/index.html');
  // 2026-12-09 renginys jau praėjęs, 12-10 – rodomas
  assert.doesNotMatch(ev, /Paliesk mano sielą/);
  assert.match(ev, /Laisvi drugeliai/);
  assert.match(ev, /"@type":"Event"/);
  assert.match(page(out, 'kur-pavalgyti/index.html'), /Testinė kavinė/);
  assert.match(page(out, 'kur-pavalgyti/index.html'), /I–V 08:00–18:00/);
  assert.match(page(out, 'naujienos/index.html'), /Jonavos žinios/);
  assert.match(page(out, 'sitemap.xml'), /lankytinos-vietos\/joniniu-slenis\//);
});

test('tekstas iš šaltinių saugiai užkoduojamas', async () => {
  const { data, out } = setup();
  writeFileSync(join(data, 'naujienos.json'), JSON.stringify([{ title: '<script>alert(1)</script>', url: 'javascript:alert(1)', date: '2026-12-09T10:00:00Z', summary: 'x', source: 'X' }]));
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-10T08:00:00Z') });
  const html = page(out, 'naujienos/index.html');
  assert.doesNotMatch(html, /<script>alert/);
  assert.doesNotMatch(html, /href="javascript:/);
});

test('be duomenų failų svetainė vis tiek susikuria', async () => {
  const data = mkdtempSync(join(tmpdir(), 'vj-empty-'));
  const out = mkdtempSync(join(tmpdir(), 'vj-dist-'));
  await build({ dataDir: data, outDir: out, contentEvents: join(data, 'nera.json'), now: new Date('2026-12-10T08:00:00Z') });
  assert.match(page(out, 'renginiai/index.html'), /Šiuo metu renginių sąraše nėra/);
});

test('šiandienos renginys dingsta praėjus 3 val. nuo pradžios, bet ne po vidurnakčio', async () => {
  const { data, out } = setup();
  // 2026-12-09 20:30 Vilniaus laiku (18:30 UTC): 18:00 renginys dar rodomas
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-09T18:30:00Z') });
  assert.match(page(out, 'renginiai/index.html'), /Paliesk mano sielą/);
  // 21:30 – jau paslėptas
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-09T19:30:00Z') });
  assert.doesNotMatch(page(out, 'renginiai/index.html'), /Paliesk mano sielą/);
  // 12-10 01:00 – to paties vakaro 18:00 renginys rodomas
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-09T23:00:00Z') });
  assert.match(page(out, 'renginiai/index.html'), /Laisvi drugeliai/);
});

test('kai kavinių duomenų nėra, rodoma atsarginė kopija', async () => {
  const data = mkdtempSync(join(tmpdir(), 'vj-empty-'));
  const out = mkdtempSync(join(tmpdir(), 'vj-dist-'));
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-10T08:00:00Z') });
  assert.match(page(out, 'kur-pavalgyti/index.html'), /class="fdc"/);
});

test('pradžioje rodoma juosta „Jonava skaičiais“ (ir su atsargine kopija)', async () => {
  const data = mkdtempSync(join(tmpdir(), 'vj-empty-'));
  const out = mkdtempSync(join(tmpdir(), 'vj-dist-'));
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-10T08:00:00Z') });
  const home = page(out, 'index.html');
  assert.match(home, /Jonava skaičiais/);
  assert.match(home, /41\s382/);
  // Miesto vieta Lietuvoje pagal gyventojų skaičių (content/miestai.json) – didžiajame bloke po „Mieste – …“
  assert.match(home, /Mieste – 26\u00a0319<\/dd>\s*<dd class="stat__rank"><b>9-as<\/b> pagal dydį Lietuvos miestas iš 103 <span>po Mažeikių, prieš Uteną<\/span><\/dd>/);
  // Šaltinis – ne po skaičiais, o poraštėje „Iš kur informacija“ (Aldas 2026-12-27)
  const stats = home.match(/<section class="section stats"[\s\S]*?<\/section>/)[0];
  assert.doesNotMatch(stats, /Šaltinis|statistikos departamentas|stats__src/);
  assert.match(home, /<footer[\s\S]*<li>Jonava skaičiais: <a href="https:\/\/osp\.stat\.gov\.lt"[^>]*>Lietuvos statistikos departamentas<\/a> \(viso rajono, atnaujinama kartą per metus\)<\/li>/);
});

test('galerija: puslapis, juosta pradžioje ir meniu punktas, kai yra nuotraukų', async () => {
  const { data, out } = setup();
  writeFileSync(join(data, 'galerija.json'), JSON.stringify({
    themes: [{ slug: 'ziema', name: 'Žiema' }],
    photos: [{ id: 1, theme: 'ziema', author: 'Jonas <script>', caption: 'Neris sausį', w: 2000, h: 1333, src: 'https://r2.test/a.webp', thumb: 'https://r2.test/a-maza.webp', date: '2026-12-11' }],
  }));
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-11T08:00:00Z') });
  const g = page(out, 'galerija/index.html');
  assert.match(g, /data-value="ziema">Žiema</);
  assert.match(g, /src="https:\/\/r2\.test\/a-maza\.webp"/);
  // Aprašymas ir autorius (dešinėje) – juostoje, kuri išlenda užvedus pelę; lange – „Autorius: …“
  assert.match(g, /<a [^>]*data-cap="Neris sausį · Autorius: Jonas &lt;script&gt;"[^>]*>\s*<img[^>]*>\s*<span class="gal__band"><span class="gal__cap">Neris sausį<\/span><span class="gal__band-by"><span class="sr-only">Autorius: <\/span>Jonas &lt;script&gt;<\/span><\/span>/);
  assert.doesNotMatch(g, /class="gal__by"/);
  assert.doesNotMatch(g, /Nuotr\./);
  assert.doesNotMatch(g, /Jonas <script>/);
  const home = page(out, 'index.html');
  assert.match(home, /Jonava nuotraukose/);
  assert.match(home, /href="\/galerija\/">Galerija</);
  assert.match(page(out, 'sitemap.xml'), /\/galerija\//);
  // Vieša forma numatytai išjungta: kvietimo siųsti nėra
  assert.doesNotMatch(g, /Atsiųskite savo nuotrauką|Atsiųsti savo gali/);
});

test('galerija: svetainės nuotraukos rodomos po panelės nuotraukų, su vietiniu keliu', async () => {
  const { data, out } = setup();
  writeFileSync(join(data, 'galerija.json'), JSON.stringify({
    themes: [{ slug: 'ziema', name: 'Žiema' }],
    photos: [{ id: 1, theme: 'ziema', author: 'Jonas', caption: 'Iš panelės', w: 2000, h: 1333, src: 'https://r2.test/a.webp', thumb: 'https://r2.test/a-maza.webp', date: '' }],
  }));
  const local = join(data, 'vietines.json');
  writeFileSync(local, JSON.stringify({
    themes: [{ slug: 'ziema', name: 'Žiema' }, { slug: 'vasara', name: 'Vasara' }],
    photos: [{ id: 'v1', theme: 'vasara', author: 'Aldas', caption: 'Iš svetainės', w: 2000, h: 1333, src: '/img/galerija/b.webp', thumb: '/img/galerija/b-maza.webp', date: '' }],
  }));
  await build({ dataDir: data, outDir: out, localGallery: local, now: new Date('2026-12-11T08:00:00Z') });
  const g = page(out, 'galerija/index.html');
  assert.match(g, /Iš panelės[\s\S]*Iš svetainės/);
  assert.match(g, /src="\/img\/galerija\/b-maza\.webp"/);
  assert.match(g, /data-full="\/img\/galerija\/b\.webp"/);
  assert.equal(g.match(/data-value="ziema"/g).length, 1);
  assert.match(g, /data-value="vasara">Vasara</);
});

test('pradžios nuotrauka: iš panelės su autoriumi, o be jos – numatytoji', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-11T08:00:00Z') });
  assert.match(page(out, 'index.html'), /hero__media"><img src="\/img\/hero\.webp"[\s\S]*Aidas U\./);

  writeFileSync(join(data, 'galerija.json'), JSON.stringify({
    themes: [{ slug: 'ziema', name: 'Žiema' }],
    photos: [{ id: 1, theme: 'ziema', author: 'Jonas', caption: '', w: 2000, h: 1333, src: 'https://r2.test/a.webp', thumb: 'https://r2.test/a-maza.webp', date: '' }],
    hero: { id: 1, author: 'Jonas <b>', caption: 'Neris žiemą', w: 2000, h: 1333, src: 'https://r2.test/a.webp' },
  }));
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-11T08:00:00Z') });
  const home = page(out, 'index.html');
  assert.match(home, /hero__media"><img src="https:\/\/r2\.test\/a\.webp" alt="Neris žiemą" width="2000" height="1333"/);
  assert.match(home, /Nuotrauka: Jonas &lt;b&gt;/);
  // Pradžios nuotraukos užraše – tik naujas autorius (naujienų iliustracijose kitų autorių būti gali)
  assert.doesNotMatch(home.match(/<p class="hero__credit">[\s\S]*?<\/p>/)[0], /Aidas U\./);
});

test('pradžia: oro efektas fone ir spaudžiamos dienos orų kortelėje', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-09T19:30:00Z') });
  const home = page(out, 'index.html');
  assert.match(home, /<section class="hero" data-fx="partly" data-fx-power="1" data-frost="0" data-wind="2"/);
  assert.match(home, /<canvas class="hero__fx" aria-hidden="true"><\/canvas>/);
  const days = home.match(/<button type="button" class="wx__day"[^>]*>/g);
  assert.equal(days.length, 4);
  assert.match(days[1], /data-fx="snow" data-fx-power="1.6"/);
  assert.match(days[1], /aria-pressed="false"/);
  assert.match(home, /class="wx__toggle"/);
});

test('pradžia: šaltis (−5° ir šalčiau) ir vėjas perduodami fono efektui, šalta diena pažymima', async () => {
  const { data, out } = setup();
  const w = JSON.parse(readFileSync(join(data, 'orai.json'), 'utf8'));
  w.now = { ...w.now, temp: -9.2, wind: 12 };
  w.days[1] = { ...w.days[1], max: -6, min: -14 };
  writeFileSync(join(data, 'orai.json'), JSON.stringify(w));
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-09T19:30:00Z') });
  const home = page(out, 'index.html');
  assert.match(home, /data-frost="1" data-wind="12"/);
  assert.match(home.match(/<button type="button" class="wx__day"[^>]*>/)[0], /data-frost="1"/);
});

test('pradžia: gyva svetainė – bėganti juosta, pulsas, paros laikas; be „Jonava dabar“ ir „Atnaujinta“ poraštėje', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-09T19:30:00Z') }); // 21:30 Vilniuje
  const home = page(out, 'index.html');
  const hero = home.match(/<section class="hero"[^>]*>/)[0];
  assert.match(hero, /data-phase="naktis"/);
  assert.match(hero, /style="--beat: [\d.]+s"/);
  // Pulsas – nebe „Gyvai“ eilutėje, o ženkliuke prie upės linijos; paspaudus – kodėl toks
  assert.match(home, /class="hero__live"[\s\S]*?Gyvai/);
  assert.doesNotMatch(home.match(/<p class="hero__live">[\s\S]*?<\/p>/)[0], /pulsas/);
  const bpm = Number(hero.match(/--beat: ([\d.]+)s/)[1]);
  const badge = home.match(/<button type="button" class="pulse" aria-expanded="false" aria-controls="pulsas"[^>]*>([\s\S]*?)<\/button>/);
  assert.ok(badge, 'pulso ženkliukas');
  assert.match(badge[1], /<svg class="pulse__ecg"/);
  const n = Number(badge[1].match(/<span class="pulse__bpm">(\d+)<\/span>/)[1]);
  assert.ok(n >= 50 && n <= 100);
  assert.equal(bpm, Number((60 / n).toFixed(2)));
  const tip = home.match(/<div class="pulse__tip" id="pulsas" role="tooltip">([\s\S]*?)<\/div>/)[1];
  assert.match(tip, new RegExp(`Miesto pulsas ${n}`));
  assert.match(tip, /<li><span aria-hidden="true">🎭<\/span> \d+ rengini\S* šią savaitę <b>\+\d+<\/b><\/li>/);
  // Bėganti juosta: naujienos ir renginiai, antra kopija paslėpta nuo ekrano skaitytuvų
  const ticker = home.match(/<div class="ticker"[\s\S]*?<\/div>\s*<\/div>/)[0];
  assert.match(ticker, /Naujiena ·/);
  assert.match(ticker, /<ul class="ticker__list" aria-hidden="true">/);
  // Išimta savininko prašymu
  assert.doesNotMatch(home, /class="live"|gyvai-duomenys|Jonava dabar/);
  assert.doesNotMatch(home, /<p>Atnaujinta /);
  assert.match(home, /class="foot__bottom wrap">\s*<p>Svetainę sukūrė/);
  // Oras jaučiamas ir nuslinkus žemyn: antra drobė visam puslapiui
  assert.match(home, /<canvas class="page-fx" aria-hidden="true"><\/canvas>/);
});

test('logotipo širdelė: viršuje, didžiajame užraše, „Šią savaitę J♥navoje“ ir apačioje, o ekrano skaitytuvui – „Jonava“', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-09T19:30:00Z') });
  const home = page(out, 'index.html');
  assert.match(home, /<h1 class="hero__title"><span class="sr-only">Jonava<\/span><span aria-hidden="true">J<svg class="heart[^"]*"/);
  // viršuje, didžiajame užraše, „Šią savaitę“, „Šį savaitgalį“, „Jonava skaičiais“, „Ar pažįsti Jonavą?“ ir apačioje
  assert.equal(home.match(/<svg class="heart/g).length, 7);
});

test('galerija: be nuotraukų puslapio ir meniu punkto nėra', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, localGallery: join(data, 'nera.json'), now: new Date('2026-12-11T08:00:00Z') });
  assert.ok(!existsSync(join(out, 'galerija/index.html')));
  assert.doesNotMatch(page(out, 'index.html'), /Galerija|Jonava nuotraukose/);
});

test('renginiai turi savo puslapius su kalendoriaus failu', async () => {
  const { data, out } = setup();
  const list = events(fx('jkc-renginiai.html'));
  const i = list.findIndex((e) => e.title.includes('Laisvi drugeliai'));
  list[i].details = { image: 'https://www.jkc.lt/storage/1/drugeliai-item-1280.jpg', about: ['Muzikinis spektaklis apie drąsą, draugystę ir svajones.', 'Antra pastraipa – tik jkc.lt.'], price: 'Nuo 12 €', tickets: 'https://kakava.lt/renginys/drugeliai/1/2' };
  list[i].title = 'PREMJERA! Laisvi drugeliai, Jonava';
  // Tas pats renginys kitą dieną – kitas adresas
  list.push({ ...list[i], date: '2026-12-12', details: undefined });
  writeFileSync(join(data, 'renginiai.json'), JSON.stringify(list));
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-10T08:00:00Z') });

  const slug = 'premjera-muzikinis-spektaklis-laisvi-drugeliai-jonava';
  const p = page(out, `renginiai/${slug}/index.html`);
  assert.match(p, /<h1[^>]*>PREMJERA! Laisvi drugeliai, Jonava<\/h1>/);
  assert.match(p, /Nuo 12 €/);
  assert.match(p, /Muzikinis spektaklis apie drąsą/);
  // Iš jkc.lt – tik aprašymo pradžia, visas tekstas – jų svetainėje
  assert.doesNotMatch(p, /Antra pastraipa/);
  assert.match(p, /Skaityti visą aprašymą – jkc\.lt/);
  assert.match(p, /<img[^>]+src="https:\/\/www\.jkc\.lt\/storage\/1\/drugeliai-item-1280\.jpg"/);
  assert.match(p, /<a[^>]+href="https:\/\/kakava\.lt\/renginys\/drugeliai\/1\/2"[^>]+target="_blank"[^>]*>[\s\S]*?Pirkti bilietus/);
  assert.match(p, /href="\/renginiai\/premjera-muzikinis-spektaklis-laisvi-drugeliai-jonava\/renginys\.ics" download/);
  assert.match(p, /Įsidėti į kalendorių/);
  assert.match(p, /href="\/lankytinos-vietos\/kulturos-centras\/"/);
  assert.match(p, /Kaip nuvykti/);
  assert.match(p, /"@type":"Event"/);
  // Google renginių aprašymas: tekstas, kaina eurais, bilietų nuoroda
  const ld = (html) => JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  const ev = ld(p);
  assert.equal(ev.description, 'Muzikinis spektaklis apie drąsą, draugystę ir svajones.');
  assert.deepEqual(ev.offers, { '@type': 'Offer', url: 'https://kakava.lt/renginys/drugeliai/1/2', price: '12.00', priceCurrency: 'EUR', availability: 'https://schema.org/InStock' });
  const other = ld(page(out, `renginiai/${slug}-2026-12-12/index.html`));
  assert.match(other.description, /^PREMJERA! Laisvi drugeliai, Jonava – renginys Jonavos kultūros centre/);
  assert.equal(other.offers, undefined);

  const ics = page(out, `renginiai/${slug}/renginys.ics`);
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /\r\nDTSTART:20261210T160000Z\r\n/); // 18:00 Vilniuje žiemą = 16:00 UTC
  assert.match(ics, /\r\nSUMMARY:PREMJERA! Laisvi drugeliai\\, Jonava\r\n/);
  assert.match(ics, /\r\nBEGIN:VALARM\r\n/);
  assert.match(ics, /END:VCALENDAR\r\n$/);

  // Antra data – atskiras puslapis; be smulkmenų – nuoroda į jkc.lt
  const p2 = page(out, `renginiai/${slug}-2026-12-12/index.html`);
  assert.match(p2, /<a[^>]+href="https:\/\/www\.jkc\.lt\/renginys\/premjera[^"]*"[^>]+target="_blank"/);
  // Praėjęs renginys puslapio neturi
  assert.ok(!existsSync(join(out, 'renginiai/adventinis-koncertas-paliesk-mano-siela/index.html')));

  // Visos renginių nuorodos svetainėje veda į mūsų puslapius
  for (const f of ['index.html', 'renginiai/index.html']) {
    assert.doesNotMatch(page(out, f), /href="https:\/\/www\.jkc\.lt\/renginys\//, f);
    assert.match(page(out, f), new RegExp(`href="/renginiai/${slug}/"`), f);
  }
  assert.match(page(out, 'sitemap.xml'), new RegExp(`/renginiai/${slug}/</loc>`));
});

test('naujienos atsidaro naujame skirtuke', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-10T08:00:00Z') });
  for (const f of ['index.html', 'naujienos/index.html']) {
    const links = page(out, f).match(/<a [^>]*href="https:\/\/www\.jonavoszinios\.lt\/naujiena\/[^>]*>/g);
    assert.ok(links?.length, f);
    for (const a of links) assert.match(a, /target="_blank" rel="noopener"/, a);
  }
});

test('renginiai, naujienos ir kavinės – kortelės su paveikslėliais', async () => {
  const { data, out } = setup();
  const list = events(fx('jkc-renginiai.html'));
  for (const e of list) e.details = { image: `https://www.jkc.lt/storage/${e.url.split('/').pop()}.jpg`, about: [], price: '8 €', tickets: '' };
  const kino = list.find((e) => e.date === '2026-12-12');
  kino.title = 'Kino filmas „Tėvas“';
  kino.details.price = 'Renginys nemokamas';
  writeFileSync(join(data, 'renginiai.json'), JSON.stringify(list));
  const nws = news(fx('jonavoszinios.xml'), 'Jonavos žinios');
  nws[0].image = 'https://www.jonavoszinios.lt/storage/a-hw.jpg';
  nws[1].title = 'Joninių slėnyje atnaujinti takai';
  writeFileSync(join(data, 'naujienos.json'), JSON.stringify(nws));
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-10T08:00:00Z') });

  const ev = page(out, 'renginiai/index.html');
  // Nemokamas renginys Google aprašyme: kaina 0, nuoroda – į renginio puslapį (bilietų nėra)
  const free = JSON.parse(ev.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'].find((x) => x.name === 'Kino filmas „Tėvas“');
  assert.equal(free.offers.price, '0.00');
  assert.match(free.offers.url, /^https:\/\/[^#]+\/renginiai\/[a-z0-9-]+\/$/);
  assert.match(ev, /class="evtop"/); // artimiausias renginys
  assert.match(ev, /<a class="evc"[^>]*data-tags="[^"]*"/);
  assert.match(ev, /data-tags="[^"]*\bkinas\b[^"]*\bnemokami\b[^"]*"[^>]*>[\s\S]*?Kino filmas „Tėvas“/);
  // Plakatai rodomi atvirai (be referrerpolicy – nesislepiame nuo jkc.lt)
  assert.match(ev, /<img[^>]+src="https:\/\/www\.jkc\.lt\/storage\/[^"]+\.jpg"/);
  assert.doesNotMatch(ev, /referrerpolicy/);
  for (const chip of ['Šią savaitę', 'Savaitgalį', 'Kinas', 'Nemokami']) assert.match(ev, new RegExp(`class="chip"[^>]*>${chip}<`), chip);
  assert.match(ev, /data-group/);
  // Plakatas „išskrenda“ į renginio puslapį: tas pats perėjimo vardas sąraše ir puslapyje
  const slug = list.find((e) => e.date === '2026-12-11').url.split('/').pop();
  const name = `view-transition-name: p-${slug}`;
  assert.ok(ev.includes(name), name);
  assert.ok(page(out, `renginiai/${slug}/index.html`).includes(name));

  const nw = page(out, 'naujienos/index.html');
  // Portalų nuotraukų nerodome. Mūsų vietos nuotrauka – tik jei naujienoje ta vieta minima, kitaip – temos kortelė
  assert.doesNotMatch(nw, /jonavoszinios\.lt\/storage/);
  assert.match(nw, /class="nwc"/);
  const cards = nw.match(/<a class="nw(?:lead|c)"[\s\S]*?<\/a>/g);
  assert.equal(cards.length, nws.length);
  for (const c of cards) {
    assert.ok(/<img[^>]+src="\/img\/vietos\/[^"]+"[\s\S]*?class="nwill">Iliustracija · [^<]+</.test(c) || /<span class="ntile" style="--c: #[0-9a-f]{6}" data-tema="[^"]+">/.test(c), c.slice(0, 300));
  }
  // Naujienoje minima vieta – tos vietos nuotrauka
  assert.match(cards.find((c) => c.includes('Joninių slėnyje')), /src="\/img\/vietos\/joniniu-slenis\.webp"/);
  // Vieta minima, bet jos nuotraukos neturime (Ramybės skveras) – temos kortelė, ne kita nuotrauka
  assert.match(cards.find((c) => c.includes('Ramybės skvere')), /class="ntile"/);
  // Be vietos – ne atsitiktinė nuotrauka, o temos kortelė (kainos → „Pinigai“)
  const price = cards.find((c) => c.includes('Dažno vartojimo prekių'));
  assert.doesNotMatch(price, /<img/);
  assert.match(price, /data-tema="Pinigai"[\s\S]*?<span class="ntile__label">Pinigai<\/span>/);

  const fd = page(out, 'kur-pavalgyti/index.html');
  assert.match(fd, /<article class="fdc"[^>]*data-type="Kavinė"/);
  assert.match(fd, /class="fdico"/);
  assert.match(fd, /id="atidaryta-dabar"/);
  // Prie mažųjų žemėlapių – OpenStreetMap užrašas
  assert.match(fd, /Žemėlapiai: <a href="https:\/\/www\.openstreetmap\.org\/copyright"[^>]*>© OpenStreetMap<\/a>/);

  const css = page(out, 'css/site.css');
  assert.match(css, /@view-transition\s*{\s*navigation: auto;/);
  assert.match(css, /prefers-reduced-motion/);
});

test('priartinimas: vietos nuotrauka ir renginio plakatas atsidaro per visą ekraną, pradžia artėja slenkant', async () => {
  const { data, out } = setup();
  const list = events(fx('jkc-renginiai.html'));
  for (const e of list) e.details = { image: 'https://www.jkc.lt/storage/x.jpg', about: [], price: '', tickets: '' };
  writeFileSync(join(data, 'renginiai.json'), JSON.stringify(list));
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-10T08:00:00Z') });
  const place = page(out, 'lankytinos-vietos/joniniu-slenis/index.html');
  assert.match(place, /class="place__hero"[^>]*data-zoom/);
  assert.match(place, /<dialog class="lb"/);
  const slug = list.find((e) => e.date === '2026-12-11').url.split('/').pop();
  const ev = page(out, `renginiai/${slug}/index.html`);
  assert.match(ev, /<img class="evd__img"[^>]*data-zoom/);
  assert.match(ev, /<dialog class="lb"/);
  assert.match(page(out, 'css/site.css'), /animation-timeline: auto, auto, scroll\(root\)/);
});

test('kavinių kortelės: nuotrauka iš panelės, o be jos – žemėlapio gabalėlis su tašku', async () => {
  const { data, out } = setup();
  writeFileSync(join(data, 'galerija.json'), JSON.stringify({
    themes: [{ slug: 'miestas', name: 'Miestas' }],
    photos: [{ id: 1, theme: 'miestas', author: 'Jonas', caption: 'Baras vakare', w: 2000, h: 1333, src: 'https://r2.test/a.webp', thumb: 'https://r2.test/a-maza.webp', date: '', place: 'testinis-baras' }],
  }));
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-11T08:00:00Z') });
  const fd = page(out, 'kur-pavalgyti/index.html');
  const card = (name) => fd.match(new RegExp(`<article class="fdc[^"]*"(?:(?!</article>)[\\s\\S])*${name}[\\s\\S]*?</article>`))[0];
  const bar = card('Testinis baras');
  assert.match(bar, /class="fdc__ph"[^>]*>[\s\S]*src="https:\/\/r2\.test\/a-maza\.webp"/);
  assert.match(bar, /Nuotr\. Jonas/);
  assert.doesNotMatch(bar, /tile\.openstreetmap\.org/);
  const cafe = card('Testinė kavinė');
  assert.match(cafe, /class="fdc__map"/);
  assert.match(cafe, /src="https:\/\/tile\.openstreetmap\.org\/17\/\d+\/\d+\.png"/);
  assert.match(cafe, /loading="lazy"/);
});

test('juosta netrūkčioja: judančiai pradžios nuotraukai nededamas filtras (jį tektų perskaičiuoti kas kadrą)', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-11T08:00:00Z') });
  assert.doesNotMatch(page(out, 'css/site.css'), /hero__media img \{[^}]*filter/);
  assert.doesNotMatch(page(out, 'css/site.css'), /\.wx \{[^}]*backdrop-filter/);
  // Priartinimas slenkant – ant paveikslėlio, ne ant viso bloko su perdangomis (kitaip slenkant krenta kadrai)
  assert.match(page(out, 'css/site.css'), /\.hero__media img \{[^}]*hero-zoom[^}]*animation-timeline: auto, auto, scroll\(root\)/);
  assert.doesNotMatch(page(out, 'css/site.css'), /\.hero__media \{[^}]*hero-zoom/);
  // Pulso ženkliuko ratilas plečiasi transform / opacity, ne šešėliu (šešėlį tektų piešti kas kadrą)
  assert.match(page(out, 'css/site.css'), /@keyframes pulse-ring \{[^}]*transform: scale/);
  assert.doesNotMatch(page(out, 'css/site.css'), /@keyframes pulse-ring \{[^@]*box-shadow/);
});

test('telefone pradžioje nėra didelio tuščio tarpo virš užrašo „Gyvai“ (kompiuteryje – erdviau)', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-11T08:00:00Z') });
  const css = page(out, 'css/site.css');
  assert.match(css, /\.hero__inner \{[^}]*padding-block: 2rem 2\.5rem/);
  assert.match(css, /@media \(min-width: 900px\) \{\s*\.hero__inner \{ padding-block: 8rem 5rem; \}/);
});

test('garso nėra (Aldas 2026-12-23): širdelė užraše – tik paveikslėlis; garso failo ir mygtuko nėra; oro efekto mygtukas – mažas', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-11T08:00:00Z') });
  const home = page(out, 'index.html');
  assert.match(home, /<h1 class="hero__title"><span class="sr-only">Jonava<\/span><span aria-hidden="true">J<svg class="heart[^"]*"[\s\S]*?<\/svg>nava<\/span><\/h1>/);
  assert.doesNotMatch(home, /class="[^"]*\bsound\b|wx__sound|garsą/);
  assert.ok(!existsSync(join(out, 'js/garsas.js')));
  assert.doesNotMatch(readFileSync(join(out, 'js/site.js'), 'utf8'), /garsas/);
  // Oro efekto mygtukėlis – kampe, tik ženkliukas (tekstas – ekrano skaitytuvui ir užvedus pelę)
  assert.match(home, /<button type="button" class="wx__toggle" aria-pressed="false" aria-label="Išjungti oro efektą" title="Išjungti oro efektą" hidden><\/button>/);
  const css = readFileSync(join(out, 'css/site.css'), 'utf8');
  assert.match(css, /\.wx__toggle \{[^}]*position: absolute; top: \.55rem; right: \.55rem;[^}]*width: 1\.6rem; height: 1\.6rem/);
  assert.doesNotMatch(css, /\.sound|wx__sound/);
});

test('pranešimų dėžutė: variklis įsimena gautus pranešimus ir rodo skaičiuką; varpelis – su sąrašu', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-11T08:00:00Z') });
  const sw = readFileSync(join(out, 'sw.js'), 'utf8');
  assert.match(sw, /function addItem\(/, 'dėžutės funkcijos įdėtos į variklį');
  assert.doesNotMatch(sw, /^export /m);
  assert.match(sw, /'pranesimai-dezute'/);
  // Skaičiuką ant ikonos Android rodo pagal pranešimus juostoje; setAppBadge variklyje nulaužia Chromium (išmatuota) – nenaudojam
  assert.doesNotMatch(sw, /setAppBadge/);
  assert.match(sw, /postMessage\(\{ type: 'dezute' \}\)/);
  assert.ok(existsSync(join(out, 'js/dezute.js')) && existsSync(join(out, 'js/varpelis.js')));
  assert.match(readFileSync(join(out, 'js/varpelis.js'), 'utf8'), /getNotifications[\s\S]*n\.close\(\)/);
  assert.match(readFileSync(join(out, 'js/site.js'), 'utf8'), /import\('\.\/varpelis\.js'\)/);
  // Dėžutės atmintinės variklis neištrina (ji ne „jonava-…“)
  assert.doesNotMatch(sw, /'jonava-dezute/);
  const home = page(out, 'index.html');
  assert.match(home, /<a class="iconbtn bell" href="\/programele\/#pranesimai"[^>]*>[\s\S]*?<span class="bell__n" hidden><\/span><\/a>/);
});

test('renginiai į telefono kalendorių: visų renginių prenumerata, kuri atsinaujina pati', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-10T08:00:00Z') });
  const ics = page(out, 'renginiai/kalendorius.ics');
  const n = JSON.parse(readFileSync(join(data, 'renginiai.json'), 'utf8')).length;
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /\r\nX-WR-CALNAME:Jonavos renginiai\r\n/);
  assert.match(ics, /\r\nREFRESH-INTERVAL;VALUE=DURATION:PT6H\r\n/);
  assert.ok(ics.match(/BEGIN:VEVENT/g).length >= 1 && ics.match(/BEGIN:VEVENT/g).length <= n);
  assert.equal(new Set(ics.match(/UID:[^\r]+/g)).size, ics.match(/BEGIN:VEVENT/g).length);
  assert.doesNotMatch(ics, /VALARM/); // prenumeratoje priminimų nededam – kiekvienas renginys netrukdo
  assert.ok(ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75));
  const list = page(out, 'renginiai/index.html');
  assert.match(list, /id="kalendorius"/);
  assert.match(list, /href="webcal:\/\/[^"]+\/renginiai\/kalendorius\.ics"/);
  assert.match(list, /href="https:\/\/calendar\.google\.com\/calendar\/render\?cid=webcal%3A%2F%2F[^"]+kalendorius\.ics"/);
  assert.match(list, /href="\/renginiai\/kalendorius\.ics" download/);
  // atskiro renginio failas – kaip buvo, su priminimu
  assert.match(page(out, `renginiai/${list.match(/href="\/renginiai\/([^/"]+)\/"/)[1]}/renginys.ics`), /VALARM/);
});

test('savaitgalio planas: skiltis pradžioje su duomenimis naršyklei, be JavaScript – paslėpta', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-10T08:00:00Z') });
  const home = page(out, 'index.html');
  assert.match(home, /<section class="section plan" id="planas"[^>]*hidden/);
  assert.match(home, /<h2 class="h2" id="plan-h" aria-label="Šį savaitgalį Jonavoje">Šį savaitgalį <span class="nw">J<svg class="heart"/);
  // Laikrodis, savaitgalio laikraštis, klausimai ir dienos juosta – juos užpildo naršyklė
  assert.match(home, /<div class="plan__count" id="plan-count"><\/div>/);
  assert.match(home, /<div class="paper" id="plan-paper"><\/div>/);
  assert.match(home, /<button[^>]*id="plan-go"[^>]*>Pritaikyti man</);
  assert.match(home, /<div class="plan__ask" id="plan-ask" hidden><\/div>/);
  assert.ok(existsSync(join(out, 'js/savaitgalis.js')));
  const json = JSON.parse(home.match(/<script type="application\/json" id="plan-data">([\s\S]*?)<\/script>/)[1]);
  assert.ok(json.places.length > 0 && json.food.length > 0 && Array.isArray(json.events) && Array.isArray(json.days));
  // Renginio tema – atrinkti pagal atsakymus („su vaikais“, „linksmai“)
  assert.ok(json.events.every((e) => typeof e.k === 'string' && e.k));
  assert.equal(json.buddy.url, 'https://play.google.com/store/apps/details?id=lt.pasitusinam.app');
  assert.ok(json.places.every((p) => p.href.startsWith('/lankytinos-vietos/')));
  assert.doesNotMatch(home.match(/id="plan-data">[\s\S]*?<\/script>/)[0].slice(15, -9), /</); // „<“ užkoduotas
  assert.ok(existsSync(join(out, 'js/planas.js')));
});

test('maršrutai: sąrašas, kiekvieno puslapis su žemėlapiu, sustojimais ir Google Maps pėsčiųjų nuoroda', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-10T08:00:00Z') });
  const list = page(out, 'marsrutai/index.html');
  assert.match(list, /href="\/marsrutai\/senoji-jonava\/"/);
  assert.equal(list.match(/class="route"/g).length, 3);
  const r = page(out, 'marsrutai/senoji-jonava/index.html');
  assert.match(r, /<ol class="stops"/);
  assert.equal(r.match(/<li class="stop"/g).length, 7);
  assert.match(r, /class="map map--route" data-route data-points="/);
  assert.match(r, /\d+,\d km/);
  assert.match(r, /href="https:\/\/www\.google\.com\/maps\/dir\/\?api=1&amp;origin=[\d.]+,[\d.]+&amp;destination=[\d.]+,[\d.]+&amp;waypoints=[^"]+&amp;travelmode=walking"/);
  assert.match(page(out, 'lankytinos-vietos/index.html'), /href="\/marsrutai\/senoji-jonava\/"/);
  assert.match(page(out, 'sitemap.xml'), /\/marsrutai\/senoji-jonava\//);
});

test('viktorina: puslapis su duomenimis naršyklei, nuoroda į viktorina.live, kvietimas pradžioje ir apačioje', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-10T08:00:00Z') });
  const v = page(out, 'viktorina/index.html');
  assert.match(v, /<h1 class="phead__title" aria-label="Ar pažįsti Jonavą\?">Ar pažįsti <span class="nw">J<svg class="heart"/);
  assert.match(v, /<button[^>]*id="quiz-go"[^>]*>Pradėti</);
  const json = JSON.parse(v.match(/<script type="application\/json" id="quiz-data">([\s\S]*?)<\/script>/)[1]);
  assert.ok(json.facts.length >= 10 && json.places.some((p) => p.img));
  assert.ok(json.facts.every((f) => f.href.startsWith('/lankytinos-vietos/') && f.pn));
  // Į kitą savininko svetainę – tame pačiame lange, su širdelės šuoliu
  assert.match(v, /href="https:\/\/viktorina\.live" data-jump="viktorina\.live"/);
  assert.ok(existsSync(join(out, 'js/viktorina.js')));
  assert.match(page(out, 'index.html'), /href="\/viktorina\/"/);
  assert.match(page(out, 'renginiai/index.html'), /href="\/viktorina\/"/); // poraštėje
  assert.match(page(out, 'sitemap.xml'), /\/viktorina\//);
});

test('programėlė (PWA): manifestas, ikonos, service worker ir puslapis „Programėlė ir pranešimai“', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-11T08:00:00Z') });
  const m = JSON.parse(page(out, 'manifest.webmanifest'));
  assert.equal(m.short_name, 'Jonava');
  assert.equal(m.lang, 'lt');
  assert.equal(m.display, 'standalone');
  assert.equal(m.start_url, '/?is=programeles');
  assert.equal(m.scope, '/');
  for (const i of m.icons) assert.ok(existsSync(join(out, i.src.replace(/^\//, ''))), i.src);
  assert.ok(m.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'));
  assert.ok(m.icons.some((i) => i.sizes === '192x192' && i.purpose === 'any'));
  const home = page(out, 'index.html');
  assert.match(home, /<link rel="manifest" href="\/manifest\.webmanifest">/);
  assert.match(home, /<link rel="apple-touch-icon" href="\/img\/icons\/apple-touch-icon\.png">/);
  // Service worker – svetainės šaknyje, kad veiktų visiems puslapiams; moka parodyti pranešimą
  const sw = page(out, 'sw.js');
  assert.match(sw, /^const BASE = '';/);
  assert.match(sw, /addEventListener\('push'/);
  assert.match(sw, /addEventListener\('notificationclick'/);
  assert.match(page(out, 'neprisijungus.html'), /Nėra interneto/);
  // Puslapis su diegimu ir pranešimų nustatymais, nuoroda poraštėje
  const app = page(out, 'programele/index.html');
  assert.match(app, /Įsidiegti programėlę/);
  for (const t of ['renginiai', 'sventes', 'orai', 'pulsas']) assert.match(app, new RegExp(`<input type="checkbox" name="temos" value="${t}" checked>`));
  assert.match(app, /Išjungti pranešimus/);
  assert.match(app, /data-api="\/pranesimai"/);
  assert.match(home, /<a href="\/programele\/">Programėlė ir pranešimai<\/a>/);
  assert.match(page(out, 'sitemap.xml'), /\/programele\//);
  // Ką šiandien pranešti – panelė šį failą skaito ir išsiunčia
  const push = JSON.parse(page(out, 'pranesimai.json'));
  assert.equal(push.generated, '2026-12-11T08:00:00.000Z');
  assert.ok(Array.isArray(push.items));
  assert.ok(push.items.every((x) => x.id && x.topic && x.after && x.title && x.url));
});

test('varpelis antraštėje veda į pranešimų įjungimą; telefone pradžioje – be „Gyvai“ ir aprašymo eilučių', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-11T08:00:00Z') });
  for (const p of ['index.html', 'renginiai/index.html']) {
    assert.match(page(out, p), /<a class="iconbtn bell" href="\/programele\/#pranesimai" aria-label="Pranešimai: įjungti ar išjungti" title="Pranešimai">[\s\S]*?#i-bell/, p);
  }
  const css = page(out, 'css/site.css');
  assert.match(css, /@media \(max-width: 899px\) \{\s*\.hero__live, \.hero__lead \{ display: none; \}/);
});

test('pulso ženkliukas – viršutiniame dešiniame kampe; telefone pirmame ekrane telpa ir bėganti eilutė', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-11T08:00:00Z') });
  const home = page(out, 'index.html');
  assert.match(home, /<div class="hero__corner">\s*<button type="button" class="pulse"[\s\S]*?<div class="pulse__tip" id="pulsas"/);
  assert.ok(home.indexOf('class="hero__corner"') < home.indexOf('class="hero__inner'), 'kampas – prieš turinį');
  const css = page(out, 'css/site.css');
  assert.match(css, /\.hero__corner \{ position: absolute; top: [^;]+; right: [^;]+;/);
  // Telefone: ekranas − viršutinė juosta − bėganti eilutė
  assert.match(css, /@media \(max-width: 899px\) \{[^@]*\.hero \{ min-height: calc\(100svh - var\(--top-h\) - var\(--ticker-h\)\); \}/);
});

test('telefono vaizdo plokštė neperkraunama: page-fx išjungtas, kol nereikia; upė plaka ryškumu, ne filtru; juosta trumpesnė', async () => {
  const { data, out } = setup();
  writeFileSync(join(data, 'naujienos.json'), JSON.stringify([{ title: 'Labai ilga antraštė '.repeat(8).trim(), url: 'https://x.lt/a', date: '2026-12-10T10:00:00Z', summary: '', source: 'X' }]));
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-11T08:00:00Z') });
  const css = page(out, 'css/site.css');
  assert.match(css, /\.page-fx \{[^}]*display: none;/);
  assert.match(css, /\.page-fx\.is-on \{[^}]*display: block;/);
  const thump = css.match(/@keyframes thump \{[\s\S]*?\n\}/)[0];
  assert.doesNotMatch(thump, /filter/);
  assert.match(thump, /opacity/);
  const items = [...page(out, 'index.html').matchAll(/<ul class="ticker__list">([\s\S]*?)<\/ul>/g)][0][1].match(/<\/b> ([^<]*)<\/a>/g).map((x) => x.slice(5, -4));
  assert.ok(items.length > 1);
  for (const t of items) assert.ok(t.length <= 62, t);
  assert.ok(items.length <= 8, 'ne daugiau 8 įrašų');
  assert.ok(items.some((t) => t.endsWith('…')));
  assert.ok(items.every((t) => !/\| Jonava$/.test(t)));
});

test('telefone orų kortelė kompaktiškesnė (kompiuteryje – kaip buvo)', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-11T08:00:00Z') });
  const css = page(out, 'css/site.css');
  const m = css.match(/\/\* Telefone orų kortelė kompaktiškesnė \*\/\n@media \(max-width: 899px\) \{([\s\S]*?)\n\}/);
  assert.ok(m, 'telefono taisyklės');
  for (const sel of ['.wx {', '.wx__temp {', '.wx__icon {', '.wx__day {']) assert.ok(m[1].includes(sel), sel);
});

test('⚙ „Valdymo skydas“: yra antraštėje, bet paslėptas – rodomas tik įrenginyje su žyma „valdytojas“', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-11T08:00:00Z') });
  const home = page(out, 'index.html');
  assert.match(home, /<a class="iconbtn gear" href="\/valdymas\/" rel="nofollow" aria-label="Valdymo skydas" title="Valdymo skydas">[\s\S]*?#i-gear/);
  // Žyma patikrinama dar prieš piešiant puslapį – mygtukas nesumirga
  assert.match(home, /<script>[^<]*valdytojas=1[^<]*dataset\.admin[^<]*<\/script>[\s\S]*<\/head>/);
  const css = page(out, 'css/site.css');
  assert.match(css, /\.gear \{ display: none; \}/);
  assert.match(css, /:root\[data-admin\] \.gear \{ display: inline-grid; \}/);
  // 5 paspaudimai ant logotipo – site.js
  assert.match(page(out, 'js/site.js'), /Valdymo skydas: 5 paspaudimai/);
});

test('telefone: „J♥nava“ pakeltas į viršų (lygiai su pulsu), antraštėje – tik logotipas be žodžio', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-11T08:00:00Z') });
  const css = page(out, 'css/site.css');
  const m = css.match(/\/\* Telefone: užrašas viršuje, antraštėje tik logotipas \*\/\n@media \(max-width: 899px\) \{([\s\S]*?)\n\}/);
  assert.ok(m, 'telefono taisyklės');
  assert.match(m[1], /\.brand__word \{ display: none; \}/);
  assert.match(m[1], /\.hero__inner \{ align-self: start;/);
  // Ekrano skaitytuvui ir paieškai pavadinimas lieka
  assert.match(page(out, 'index.html'), /<a class="brand" href="\/" aria-label="Jonavos gidas, į pradžią">/);
});

test('pradžios naujienos: su mūsų nuotraukomis („Iliustracija“), telefone – sąrašas, kompiuteryje – slenkamos kortelės su rodyklėmis', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-11T08:00:00Z') });
  const home = page(out, 'index.html');
  const list = home.match(/<ul class="newslist newslist--pics" id="pradzios-naujienos">([\s\S]*?)<\/ul>/);
  assert.ok(list, 'sąrašas');
  const items = list[1].split('<li').slice(1);
  assert.ok(items.length >= 2 && items.length <= 6);
  assert.match(items[0], /class="news news--big"/);
  for (const it of items) {
    // Tik mūsų nuotraukos (vietų arba galerijos), niekada portalų
    // Vietos nuotrauka su „Iliustracija“ arba temos kortelė (be „Iliustracija“ užrašo)
    const photo = /<span class="news__img"><img src="\/img\/vietos\/[^"]+" alt="" loading="lazy" decoding="async"><\/span>/.test(it);
    const tile = /<span class="news__img"><span class="ntile" style="--c: #[0-9a-f]{6}" data-tema="[^"]+">/.test(it);
    assert.ok(photo !== tile, it.slice(0, 300));
    assert.equal(/<span class="news__ill">Iliustracija · [^<]+<\/span>/.test(it), photo);
    assert.doesNotMatch(it, /jonavoszinios\.lt\/[^"]*\.(jpe?g|png|webp)|jonavosnaujienos\.lt\/[^"]*\.(jpe?g|png|webp)/);
  }
  assert.match(items[0], /class="news__sum"/);
  assert.match(home, /<div class="newsnav" data-for="pradzios-naujienos">\s*<button type="button" class="newsnav__btn" data-dir="-1" aria-label="Ankstesnės naujienos"[^>]*>[\s\S]*?<button type="button" class="newsnav__btn" data-dir="1" aria-label="Kitos naujienos"/);
  const css = page(out, 'css/site.css');
  assert.match(css, /@media \(min-width: 900px\) \{[^@]*\.newslist--pics \{[^}]*overflow-x: auto;[^}]*scroll-snap-type: x mandatory;/);
  assert.match(css, /\.newsnav \{ display: none;/);
});

test('naujienos tema pagal antraštę: įvykiai, sportas, sveikata, švietimas, kultūra, pinigai, savivalda, gamta, kita', async () => {
  const { newsTopic } = await import('../src/pages.js');
  const t = (title, summary = '') => newsTopic({ title, summary }).label;
  assert.equal(t('Jonavos rajone ugniagesiai šalino ant kelių nuvirtusius medžius'), 'Įvykiai');
  assert.equal(t('FK „Jonava“ pratęsė sutartį su Aurimu Raginiu'), 'Sportas');
  assert.equal(t('Eilėms pas gydytojus mažinti – naujos priemonės'), 'Sveikata');
  assert.equal(t('Gimnazijos mokiniai laimėjo olimpiadą'), 'Švietimas');
  assert.equal(t('Atidaryta Jonavos menininkų darbų paroda'), 'Kultūra');
  assert.equal(t('Dažno vartojimo prekių krepšelių kainos gali skirtis ženkliai'), 'Pinigai');
  assert.equal(t('Savivaldybės taryba patvirtino biudžetą'), 'Savivalda');
  assert.equal(t('Miškininkai ragina atidėti pasivaikščiojimus miškuose'), 'Gamta');
  assert.equal(t('Jonavos daugiabučių gyventojams – perspėjimas prieš šventes'), 'Jonava');
  assert.equal(t('„Regitra“ ir mokslininkai sutaria: vyresnis amžius – ne priežastis'), 'Keliai');
  assert.equal(t('Kurjeris nepasiekė namų. Tai, kokiomis padangomis važiavo'), 'Keliai');
  assert.equal(t('Kaip gyvybės draudimas padeda užtikrinti šeimos saugumą?'), 'Pinigai');
  // Tik antraštė: santraukose per daug pašalinių žodžių (pvz., „slauga“ žinutėje apie daugiabučius)
  assert.equal(t('Jonavos daugiabučių gyventojams – perspėjimas', 'Slaugos ir pinigų reikalai'), 'Jonava');
  const x = newsTopic({ title: 'FK Jonava' });
  assert.match(x.color, /^#[0-9a-f]{6}$/);
  assert.ok(x.emoji);
});

test('JKC sąlygos (2026-12-16): prie plakatų – šaltinis JKC; ir kalendoriuje tik trumpa ištrauka su nuoroda', async () => {
  const { data, out } = setup();
  const list = JSON.parse(readFileSync(join(data, 'renginiai.json'), 'utf8'));
  const long = 'Labai ilgas renginio aprašymas. '.repeat(40).trim();
  list[0].details = { ...(list[0].details ?? {}), about: [long, 'Antra pastraipa, kurios nerodome.'], image: list[0].details?.image ?? 'https://www.jkc.lt/storage/1/plakatas.jpg' };
  writeFileSync(join(data, 'renginiai.json'), JSON.stringify(list));
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-09T08:00:00Z') });
  const credit = (what) => new RegExp(`Informacija ir ${what} – <a href="https:\\/\\/www\\.jkc\\.lt"[^>]*>Jonavos kultūros centras \\(jkc\\.lt\\)<\\/a>`);
  // Pradžioje – poraštėje (JKC leido 2026-12-18)
  assert.match(page(out, 'index.html'), /<li>Renginiai ir plakatai: <a href="https:\/\/www\.jkc\.lt\/renginiai"/);
  assert.match(page(out, 'renginiai/index.html'), credit('plakatai'));
  const slugs = readdirSync(join(out, 'renginiai'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  const withPoster = slugs.map((x) => page(out, `renginiai/${x}/index.html`)).filter((h) => /class="evd__img"/.test(h) && /jkc\.lt\/renginys/.test(h));
  assert.ok(withPoster.length);
  for (const h of withPoster) assert.match(h, credit('plakatas'));
  // Kalendoriuje (.ics) – ta pati trumpa ištrauka (iki 300 ženklų) ir nuoroda į visą aprašymą jkc.lt
  const e0 = JSON.parse(readFileSync(join(data, 'renginiai.json'), 'utf8'))[0];
  const icsFile = slugs.map((x) => join(out, 'renginiai', x, 'renginys.ics')).find((f) => existsSync(f) && readFileSync(f, 'utf8').includes('Labai ilgas'));
  assert.ok(icsFile, 'renginio kalendoriaus failas');
  const unfolded = readFileSync(icsFile, 'utf8').replace(/\r\n[ \t]/g, '');
  const desc = unfolded.match(/^DESCRIPTION:(.*)$/m)[1].replace(/\\([,;\\])/g, '$1');
  const [excerpt, more] = desc.split('\\n\\nVisas aprašymas: ');
  assert.ok(excerpt.length <= 300, `ištrauka ${excerpt.length} ženklų`);
  assert.ok(excerpt.endsWith('…'));
  assert.equal(more, e0.url);
  assert.doesNotMatch(unfolded, /Antra pastraipa/);
});

test('naujienos: be vietos – temos nuotrauka iš panelės (gretimos skirtingos), be jos – temos kortelė', async () => {
  const { data, out } = setup();
  const ph = (id, news, author) => ({ id, theme: 'ziema', author, caption: '', w: 1600, h: 1000, src: `https://r2.test/${id}.webp`, thumb: `https://r2.test/${id}-m.webp`, date: '2026-12-01', news });
  writeFileSync(join(data, 'galerija.json'), JSON.stringify({ themes: [{ slug: 'ziema', name: 'Žiema' }], photos: [ph(1, 'pinigai', 'Vidmantas Kalita'), ph(2, 'pinigai', 'Aidas U.'), ph(3, 'sveikata', 'Vidmantas Kalita')] }));
  const n = (title, h) => ({ title, url: `https://x.lt/${h}`, date: `2026-12-10T1${h}:00:00Z`, summary: '', source: 'Jonavos žinios' });
  writeFileSync(join(data, 'naujienos.json'), JSON.stringify([n('Kainos parduotuvėse kyla', 5), n('Pensijos didės nuo sausio', 4), n('Eilės pas gydytojus mažės', 3), n('FK Jonava laimėjo', 2), n('Joninių slėnyje – nauji suoliukai', 1)]));
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-11T08:00:00Z') });
  const nw = page(out, 'naujienos/index.html');
  const cards = nw.match(/<a class="nw(?:lead|c)"[\s\S]*?<\/a>/g);
  const card = (t) => cards.find((c) => c.includes(t));
  const src = (c) => c.match(/<img[^>]+src="([^"]+)"/)?.[1];
  // Dvi „Pinigų“ naujienos – dvi skirtingos „Pinigų“ nuotraukos su autoriumi
  assert.match(src(card('Kainos parduotuvėse')), /^https:\/\/r2\.test\/[12]-m\.webp$/);
  assert.match(src(card('Pensijos didės')), /^https:\/\/r2\.test\/[12]-m\.webp$/);
  assert.notEqual(src(card('Kainos parduotuvėse')), src(card('Pensijos didės')));
  assert.match(card('Eilės pas gydytojus'), /src="https:\/\/r2\.test\/3-m\.webp"[\s\S]*?class="nwill">Iliustracija · Vidmantas Kalita</);
  // Sportui nuotraukų nėra – temos kortelė
  assert.match(card('FK Jonava'), /class="ntile"/);
  // Minima vieta – vis tiek vietos nuotrauka (pirmenybė)
  assert.match(card('Joninių slėnyje'), /src="\/img\/vietos\/joniniu-slenis\.webp"/);
  // Ir pradžioje – tos pačios taisyklės
  assert.match(page(out, 'index.html'), /<span class="news__img"><img src="https:\/\/r2\.test\/3-m\.webp"/);
});

test('naujienos: iliustracija pagal raktažodžius pirmesnė už temos nuotrauką (bet ne už minimą vietą)', async () => {
  const { data, out } = setup();
  const ph = (id, news, keywords) => ({ id, theme: 'ziema', author: 'EMotography', caption: '', w: 1600, h: 1000, src: `https://r2.test/${id}.webp`, thumb: `https://r2.test/${id}-m.webp`, date: '2026-12-01', news, ...(keywords && { keywords }) });
  writeFileSync(join(data, 'galerija.json'), JSON.stringify({ themes: [{ slug: 'ziema', name: 'Žiema' }], photos: [
    ph(1, 'ivykiai'), ph(2, 'ivykiai', ['girtas', 'promilės']), ph(3, 'keliai', ['sniegas', 'kelių valymas']), ph(4, 'sveikata', ['greitoji', 'medikai'])] }));
  const n = (title, h) => ({ title, url: `https://x.lt/${h}`, date: `2026-12-10T1${h}:00:00Z`, summary: '', source: 'Jonavos žinios' });
  writeFileSync(join(data, 'naujienos.json'), JSON.stringify([n('Policija sulaikė girtą vairuotoją', 5), n('Naktį pasnigo – vyksta kelių valymas', 4), n('Greitosios medikai skubėjo į pagalbą', 3), n('Pavogtas dviratis', 2), n('Joninių slėnyje – girtas jaunuolis', 1)]));
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-11T08:00:00Z') });
  const cards = page(out, 'naujienos/index.html').match(/<a class="nw(?:lead|c)"[\s\S]*?<\/a>/g);
  const src = (t) => cards.find((c) => c.includes(t)).match(/<img[^>]+src="([^"]+)"/)?.[1];
  assert.equal(src('girtą vairuotoją'), 'https://r2.test/2-m.webp');
  assert.equal(src('kelių valymas'), 'https://r2.test/3-m.webp');
  assert.equal(src('Greitosios medikai'), 'https://r2.test/4-m.webp');
  // Be raktažodžio – temos („Įvykiai“) nuotrauka
  assert.equal(src('Pavogtas dviratis'), 'https://r2.test/1-m.webp');
  // Minima vieta – vietos nuotrauka
  assert.equal(src('Joninių slėnyje'), '/img/vietos/joniniu-slenis.webp');
  assert.match(cards.find((c) => c.includes('girtą vairuotoją')), /class="nwill">Iliustracija · EMotography</);
});

test('„Tik prie naujienų“ nuotraukos – prie naujienų, bet ne galerijoje; jei tik tokių – galerijos puslapio nėra', async () => {
  const { data, out } = setup();
  const ph = (id, extra) => ({ id, theme: 'ziema', author: `Autorius ${id}`, caption: `Nuotrauka ${id}`, w: 1600, h: 1000, src: `https://r2.test/${id}.webp`, thumb: `https://r2.test/${id}-m.webp`, date: '2026-12-01', ...extra });
  const n = { title: 'Kainos parduotuvėse kyla', url: 'https://x.lt/a', date: '2026-12-10T15:00:00Z', summary: '', source: 'Jonavos žinios' };
  writeFileSync(join(data, 'naujienos.json'), JSON.stringify([n]));
  writeFileSync(join(data, 'galerija.json'), JSON.stringify({ themes: [{ slug: 'ziema', name: 'Žiema' }], photos: [ph(1, { news: 'pinigai', newsOnly: true }), ph(2, {})] }));
  await build({ dataDir: data, outDir: out, localGallery: join(data, 'nera.json'), now: new Date('2026-12-11T08:00:00Z') });
  assert.match(page(out, 'naujienos/index.html'), /src="https:\/\/r2\.test\/1-m\.webp"/);
  const gal = page(out, 'galerija/index.html');
  assert.match(gal, /r2\.test\/2/);
  assert.doesNotMatch(gal, /r2\.test\/1[.-]/);
  // Tik „tik naujienoms“ nuotraukos – galerijos nėra
  writeFileSync(join(data, 'galerija.json'), JSON.stringify({ themes: [{ slug: 'ziema', name: 'Žiema' }], photos: [ph(1, { news: 'pinigai', newsOnly: true })] }));
  await build({ dataDir: data, outDir: out, localGallery: join(data, 'nera.json'), now: new Date('2026-12-11T08:00:00Z') });
  assert.ok(!existsSync(join(out, 'galerija/index.html')));
  assert.match(page(out, 'naujienos/index.html'), /src="https:\/\/r2\.test\/1-m\.webp"/);
});

test('kiti renginiai (ticketmarket.lt): rodomi su savo vieta ir šaltiniu, be plakato; JKC dublikatai praleidžiami', async () => {
  const { data, out } = setup();
  const jkc = JSON.parse(readFileSync(join(data, 'renginiai.json'), 'utf8'));
  const tm = (title, date, place, extra = {}) => ({ date, time: '17:00', venue: '', title, url: `https://www.ticketmarket.lt/lt/e/renginys/${title.toLowerCase().replace(/[^a-z]+/g, '-')}`, source: 'ticketmarket', place, details: { image: '', about: [], price: 'Nuo 8 €', tickets: 'https://www.ticketmarket.lt/lt/e/renginys/x' }, ...extra });
  writeFileSync(join(data, 'ticketmarket.json'), JSON.stringify([
    tm('Jonavos Hipocredit - KK Lietkabelis', '2026-12-11', 'Jonavos sporto arena'),
    tm(jkc[1].title, jkc[1].date, 'Jonavos kultūros centras'), // tas pats JKC renginys – nedubliuojam
  ]));
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-09T08:00:00Z') });
  const list = page(out, 'renginiai/index.html');
  assert.equal(list.split(jkc[1].title).length - 1 >= 1, true);
  assert.equal((list.match(/Jonavos Hipocredit - KK Lietkabelis/g) ?? []).length >= 1, true);
  const ev = page(out, 'renginiai/jonavos-hipocredit-kk-lietkabelis/index.html');
  assert.match(ev, /<dt>Vieta<\/dt><dd>Jonavos sporto arena<br><span class="facts__sub">Žeimių g\. 17, Jonava<\/span>/);
  assert.match(ev, /Informacija – <a href="https:\/\/www\.ticketmarket\.lt\/lt\/miestas\/Jonava"[^>]*>ticketmarket\.lt<\/a>/);
  // Pačiame renginio aprašyme – jokio JKC (poraštėje šaltiniai išvardyti visiems puslapiams)
  assert.doesNotMatch(ev.match(/<div class="evd__grid">[\s\S]*?<\/aside>/)[0], /jkc\.lt|Jonavos kultūros centras/);
  assert.doesNotMatch(ev, /class="evd__img"/);
  assert.match(ev, /"organizer":\{"@type":"Organization","name":"Jonavos sporto arena"/);
  const ics = readFileSync(join(out, 'renginiai/jonavos-hipocredit-kk-lietkabelis/renginys.ics'), 'utf8').replace(/\r\n[ \t]/g, '');
  assert.match(ics, /LOCATION:Jonavos sporto arena\\, Žeimių g\. 17\\, Jonava/);
  // Dublikatas – tik vieną kartą (iš JKC)
  // (jei būtų įtrauktas antrą kartą, gautų adresą su data gale)
  const dupSlug = jkc[1].title.toLowerCase().replace(/[^a-z]+/g, '-');
  assert.ok(!existsSync(join(out, `renginiai/${dupSlug}-${jkc[1].date}/index.html`)));
  assert.ok(!readdirSync(join(out, 'renginiai')).some((x) => x.endsWith(`-${jkc[1].date}`) && x.startsWith(dupSlug)));
  // Pradžioje – vieta vietoj salės
  assert.match(page(out, 'index.html'), /Jonavos Hipocredit - KK Lietkabelis<\/span>\s*<span class="agenda__meta">[\s\S]*?· Jonavos sporto arena<\/span>/);
});

test('panelėje patvirtinti renginiai (pvz., šokių studija) rodomi su savo vieta, adresu ir šaltiniu', async () => {
  const { data, out } = setup();
  writeFileSync(join(data, 'renginiai-panele.json'), JSON.stringify([{ date: '2026-12-12', time: '18:00', venue: '', title: 'KD Legacy kalėdinis koncertas', url: 'https://kdlegacy.lt/renginiai', source: 'panele', place: 'Jonavos krašto muziejus', address: 'Žeimių g. 13, Jonava', organizer: 'KD Legacy šokių studija', details: { image: '', about: [], price: 'Nemokamai', tickets: '' } }]));
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-09T08:00:00Z') });
  const ev = page(out, 'renginiai/renginiai/index.html');
  assert.match(ev, /<h1 class="evd__title">KD Legacy kalėdinis koncertas<\/h1>/);
  assert.match(ev, /<dt>Vieta<\/dt><dd>Jonavos krašto muziejus<br><span class="facts__sub">Žeimių g\. 13, Jonava<\/span>/);
  assert.match(ev, /<dt>Organizatorius<\/dt><dd>KD Legacy šokių studija<\/dd>/);
  assert.match(ev, /"organizer":\{"@type":"Organization","name":"KD Legacy šokių studija"/);
  assert.match(ev, /Informacija – <a href="https:\/\/kdlegacy\.lt\/renginiai"[^>]*>kdlegacy\.lt<\/a>/);
  assert.match(ev, /Daugiau informacijos – kdlegacy\.lt/); // nemokamas – ne „Bilietai“
  assert.match(page(out, 'renginiai/index.html'), /Kiti renginiai – [\s\S]*?kdlegacy\.lt/);
});

test('⚙ mygtukas: žyma „valdytojas“ atpažįstama ir tada, kai prieš ją yra kitų slapukų', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-11T08:00:00Z') });
  const src = page(out, 'index.html').match(/if\((\/\(\^\|;[^/]*\/)\.test\(document\.cookie\)\)/)[1];
  const re = new Function(`return ${src}`)();
  assert.ok(re.test('valdytojas=1'));
  assert.ok(re.test('_ga=GA1.1; valdytojas=1'));
  assert.ok(!re.test('nevaldytojas=1'));
});

test('renginių sąrašas: mažas plakatas (tik JKC – leido) arba temos ženkliukas, su data ir temos žyme', async () => {
  const { eventKind } = await import('../src/pages.js');
  const k = (title) => eventKind({ title }).label;
  assert.equal(k('Jonavos Hipocredit - KK Lietkabelis'), 'Sportas');
  assert.equal(k('Atviras aerobinės gimnastikos Kalėdinis turnyras 2026'), 'Sportas');
  assert.equal(k('Animacinis kino filmas KALĖDŲ SENELIO DIRBTUVĖS'), 'Kinas');
  assert.equal(k('Spektaklis „Juodvarnių seserys“'), 'Teatras');
  assert.equal(k('Vilniaus tango teatras - TANGO INSTINKTAS'), 'Šokiai');
  assert.equal(k('KD Legacy kalėdinis šokių vakaras'), 'Šokiai');
  assert.equal(k('Šventinis koncertas „Siaučiant pūgai“'), 'Koncertas');
  assert.equal(k('Jonavos menininkų paroda'), 'Paroda');
  assert.equal(k('„Humoro klubas“ su programa „Komedija plius PVM“'), 'Humoras');
  assert.equal(k('MERŪNAS. Naujo albumo pristatymas / JONAVA'), 'Koncertas');
  assert.equal(k('Kristina Zmailaitė ir Edmundas Seilius I Phantom sounds: scena ir kinas'), 'Koncertas');
  assert.equal(k('Kalėdinė mugė'), 'Renginys');
  assert.equal(k('PAMOKA. E.Ionesco (rež. R.Kazlas) / JONAVA'), 'Teatras');
  // JKC Didžioji salė be aiškios temos – dažniausiai koncertas
  assert.equal(eventKind({ title: 'Česlovas Gabalis ir Pelenai. Bryan Adams – Jonavoje', venue: 'Didžioji salė' }).label, 'Koncertas');

  const { data, out } = setup();
  const jkc = JSON.parse(readFileSync(join(data, 'renginiai.json'), 'utf8'));
  for (const e of jkc) e.details = { ...(e.details ?? {}), image: 'https://www.jkc.lt/storage/1/plakatas.jpg' };
  writeFileSync(join(data, 'renginiai.json'), JSON.stringify(jkc));
  writeFileSync(join(data, 'ticketmarket.json'), JSON.stringify([{ date: '2026-12-11', time: '17:00', venue: '', title: 'Jonavos Hipocredit - KK Lietkabelis', url: 'https://www.ticketmarket.lt/lt/e/renginys/a', source: 'ticketmarket', place: 'Jonavos sporto arena', details: { image: 'https://www.ticketmarket.lt/files/x.png', about: [], price: 'Nuo 8 €', tickets: 'https://www.ticketmarket.lt/lt/e/renginys/a' } }]));
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-09T08:00:00Z') });
  const items = page(out, 'index.html').match(/<li class="agenda__item">[\s\S]*?<\/li>/g);
  const item = (t) => items.find((x) => x.includes(t));
  // JKC renginys su plakatu – plakatas
  assert.match(items.find((x) => !x.includes('Hipocredit')), /<span class="agenda__thumb" style="--c: #[0-9a-f]{6}"><img src="https:\/\/www\.jkc\.lt\/storage\/1\/plakatas\.jpg" alt="" loading="lazy" decoding="async">/);
  // Kitų šaltinių plakatų nerodome (leidimo nėra) – temos ženkliukas
  const arena = item('Jonavos Hipocredit - KK Lietkabelis');
  assert.doesNotMatch(arena, /<img/);
  assert.match(arena, /<span class="agenda__emoji" aria-hidden="true">🏀<\/span>/);
  assert.match(arena, /<span class="agenda__chip" style="--c: #[0-9a-f]{6}">Sportas<\/span>/);
  // Data – ant kortelės
  assert.match(arena, /<time class="agenda__badge" datetime="2026-12-11"><b>11<\/b>/);
});

test('krepšinio rungtynės: iš klubo tvarkaraščio su klubo logotipu; ticketmarket.lt dublikatas – tik kaina ir bilietai', async () => {
  const { parse: games } = await import('../src/fetch/krepsinis.js');
  const { data, out } = setup();
  writeFileSync(join(data, 'krepsinis.json'), JSON.stringify(games(fx('bcjonava-tvarkarastis.html'), new Date('2026-12-17T10:00:00Z'))));
  writeFileSync(join(data, 'ticketmarket.json'), JSON.stringify([{ date: '2026-12-19', time: '17:00', venue: '', title: 'Jonavos Hipocredit - KK Lietkabelis', url: 'https://www.ticketmarket.lt/lt/e/renginys/a', source: 'ticketmarket', place: 'Jonavos sporto arena', details: { image: '', about: [], price: 'Nuo 8 €', tickets: 'https://www.ticketmarket.lt/lt/e/renginys/a' } }]));
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-17T10:00:00Z') });
  const list = page(out, 'renginiai/index.html');
  // Viena kortelė, ne dvi: ticketmarket.lt dublikato puslapio nėra
  assert.ok(!existsSync(join(out, 'renginiai/a/index.html')));
  assert.doesNotMatch(list, /KK Lietkabelis/);
  const ev = page(out, 'renginiai/krepsinis-2026-12-19-lietkabelis/index.html');
  assert.match(ev, /<h1 class="evd__title">Jonavos „Hipocredit“ – Lietkabelis<\/h1>/);
  // Logotipas (ne plakatas) ir jo šaltinis
  assert.match(ev, /<div class="evd__vs"><img src="\/img\/renginiai\/bc-jonava-hipocredit\.webp" alt="BC Jonava Hipocredit"[^>]*><span aria-hidden="true">–<\/span><img src="\/img\/klubai\/lietkabelis\.webp" alt="Lietkabelis"[^>]*><\/div>/);
  assert.match(ev, /<p class="srcnote">Logotipai – BC Jonava Hipocredit ir Lietkabelis<\/p>/);
  assert.match(ev, /Informacija – <a href="https:\/\/www\.bcjonavahipocredit\.lt\/tvarkarastis"[^>]*>bcjonavahipocredit\.lt<\/a>/);
  // Vieta ir organizatorius
  assert.match(ev, /Jonavos sporto arena<br><span class="facts__sub">Žeimių g\. 17, Jonava<\/span>/);
  assert.match(ev, /<dt>Organizatorius<\/dt><dd>BC Jonava Hipocredit<\/dd>/);
  // Kaina – iš ticketmarket.lt; bilietų nuoroda – klubo (jau buvo)
  assert.match(ev, /<dt>Kaina<\/dt><dd>Nuo 8 €<\/dd>/);
  assert.match(ev, /href="https:\/\/www\.ticketmarket\.lt\/lt\/e\/renginys\/bc-hipocredit-jonava-rungtynes-bilietai-20261219"[^>]*>Pirkti bilietus/);
  // Pradžioje – logotipas sporto kortelėje
  const item = page(out, 'index.html').match(/<li class="agenda__item">[\s\S]*?<\/li>/g).find((x) => x.includes('Lietkabelis'));
  assert.match(item, /<span class="agenda__thumb is-logo is-vs" style="--c: #[0-9a-f]{6}"><img src="\/img\/renginiai\/bc-jonava-hipocredit\.webp"[^>]*><img src="\/img\/klubai\/lietkabelis\.webp"/);
  assert.match(item, /agenda__chip[^>]*>Sportas</);
  // Šaltinis prie sąrašo
  assert.match(list, /Kiti renginiai – [^\n]*bcjonavahipocredit\.lt/);
  // Pradžioje „Kiti renginiai“ – ne prie sąrašo, o apačioje (poraštėje, prie „Renginiai:“)
  const home = page(out, 'index.html');
  assert.doesNotMatch(home.match(/<section class="section wrap week"[\s\S]*?<\/section>/)[0], /Kiti renginiai/);
  assert.match(home.match(/<footer[\s\S]*<\/footer>/)[0], /<li>Renginiai ir plakatai: <a href="https:\/\/www\.jkc\.lt\/renginiai"[^>]*>Jonavos kultūros centras<\/a>, <a href="https:\/\/www\.ticketmarket\.lt\/lt\/miestas\/Jonava"[^>]*>ticketmarket\.lt<\/a>, <a href="https:\/\/www\.bcjonavahipocredit\.lt\/tvarkarastis"[^>]*>bcjonavahipocredit\.lt<\/a>(, <a [^>]+>[a-z.]+<\/a>)*<\/li>/);
  assert.ok(existsSync(join(out, 'img/renginiai/bc-jonava-hipocredit.webp')));
  assert.ok(existsSync(join(out, 'img/klubai/lietkabelis.webp')));
  // Naujas varžovas: logotipas, kurį atnaujinimas parsiuntė į data/klubai/, keliauja į dist/
  const g = JSON.parse(readFileSync(join(data, 'krepsinis.json'), 'utf8'));
  g[0].details.opponentSlug = 'naujokai';
  writeFileSync(join(data, 'krepsinis.json'), JSON.stringify(g));
  mkdirSync(join(data, 'klubai'));
  writeFileSync(join(data, 'klubai/naujokai.webp'), 'RIFF');
  g[1].details.opponentSlug = 'nezinomi';
  writeFileSync(join(data, 'krepsinis.json'), JSON.stringify(g));
  const out2 = join(out, '..', `${out.split('/').pop()}-2`);
  await build({ dataDir: data, outDir: out2, now: new Date('2026-12-17T10:00:00Z') });
  assert.ok(existsSync(join(out2, 'img/klubai/naujokai.webp')));
  assert.match(page(out2, 'renginiai/krepsinis-2026-12-19-lietkabelis/index.html'), /<img src="\/img\/klubai\/naujokai\.webp"/);
  // Logotipo dar nėra – tik mūsų logotipas
  const zal = page(out2, 'renginiai/krepsinis-2026-12-26-zalgiris/index.html');
  assert.doesNotMatch(zal, /evd__vs/);
  assert.match(zal, /<img class="evd__img is-logo"/);
  // Kortelė renginių sąraše – abu logotipai
  assert.match(list, /<span class="evc__img is-logo is-vs"><img src="\/img\/renginiai\/bc-jonava-hipocredit\.webp"[^>]*><img src="\/img\/klubai\/zalgiris\.webp"/);
});

test('renginiai iš content/renginiai.json (pridėti per kodą): rodomi; vyksta JKC – vieta su nuoroda ir „Kaip nuvykti“', async () => {
  const list = JSON.parse(readFileSync(new URL('../content/renginiai.json', import.meta.url), 'utf8'));
  for (const e of list) {
    assert.match(e.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(e.title && e.place && e.source === 'panele', e.title);
    assert.ok(!e.url || /^https:\/\//.test(e.url));
  }
  const { data, out } = setup();
  const extra = join(data, 'kiti.json');
  writeFileSync(extra, JSON.stringify([{ ...list[0], date: '2026-12-12' }]));
  await build({ dataDir: data, outDir: out, contentEvents: extra, now: new Date('2026-12-09T08:00:00Z') });
  const slug = list[0].url.split('/').pop();
  const ev = page(out, `renginiai/${slug}/index.html`);
  assert.match(ev, /<h1 class="evd__title">Kalėdinis KD Legacy šokių studijos koncertas<\/h1>/);
  assert.match(ev, /<dt>Vieta<\/dt><dd><a href="\/lankytinos-vietos\/kulturos-centras\/">Jonavos kultūros centras, Didžioji salė<\/a><br><span class="facts__sub">Žeimių g\. 15, Jonava<\/span>/);
  assert.match(ev, /<dt>Organizatorius<\/dt><dd>KD Legacy šokių studija<\/dd>/);
  assert.match(ev, /Kaip nuvykti/);
  assert.match(ev, /<dt>Kaina<\/dt><dd>Nemokamai<\/dd>/);
  assert.match(page(out, 'renginiai/index.html'), /Kalėdinis KD Legacy šokių studijos koncertas/);
  // Organizatoriaus plakatas (su leidimu – nurodyta, kieno): svetainėje laikomas failas, su užrašu
  assert.ok(existsSync(join(out, 'img/renginiai/kd-legacy-kaledinis-2026.webp')));
  assert.match(ev, /<img class="evd__img" src="\/img\/renginiai\/kd-legacy-kaledinis-2026\.webp"/);
  assert.match(ev, /<p class="srcnote">Plakatas – KD Legacy šokių studija<\/p>/);
  assert.match(ev, /"image":"https?:\/\/[^"]+\/img\/renginiai\/kd-legacy-kaledinis-2026\.webp"/);
  // Renginių sąraše – kortelė su plakatu
  const card = page(out, 'renginiai/index.html').match(/<a class="evc" href="[^"]*2-kaledinis-studijos-koncertas[^"]*"[\s\S]*?<\/a>/)[0];
  assert.match(card, /<img src="\/img\/renginiai\/kd-legacy-kaledinis-2026\.webp"/);
});

test('pradžia: „Šią savaitę J♥navoje“ – be aprašymo; „Visi renginiai“ ir šaltiniai – po sąrašu', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-10T08:00:00Z') });
  const sec = page(out, 'index.html').match(/<section class="section wrap week" id="savaite"[\s\S]*?<\/section>/)?.[0];
  assert.ok(sec, 'yra savaitės blokas');
  assert.match(sec, /<h2 class="h2 week__title" id="savaite-h" aria-label="Šią savaitę Jonavoje">Šią savaitę <span class="nw">J<svg class="heart"[^>]*>[\s\S]*?<\/svg>navoje<\/span><\/h2>/);
  assert.doesNotMatch(sec, /class="lead"/);
  const list = sec.indexOf('<ol class="agenda">'), all = sec.indexOf('Visi renginiai');
  assert.ok(list > 0 && all > list, 'mygtukas – po sąrašu');
  // JKC leido (2026-12-18): šaltinis pradžioje – poraštėje, ne po sąrašu
  assert.doesNotMatch(sec, /Jonavos kultūros centras \(jkc\.lt\)|week__credits/);
  assert.match(page(out, 'index.html').match(/<footer[\s\S]*<\/footer>/)[0], /<li>Renginiai ir plakatai: <a href="https:\/\/www\.jkc\.lt\/renginiai"[^>]*>Jonavos kultūros centras<\/a>/);
  // „Visi renginiai“ – plakatų puokštė ir kalendoriaus lapelis (iki kada ir kiek)
  const link = sec.match(/<a class="weekall" href="\/renginiai\/">[\s\S]*?<\/a>/)?.[0];
  assert.ok(link, 'yra nuoroda „Visi renginiai“');
  // Visi būsimi renginiai – kaip renginių puslapio ld+json
  const events = [...page(out, 'renginiai/index.html').matchAll(/"@type":"Event"[^]*?"startDate":"(\d{4}-\d{2}-\d{2})/g)].map((m) => ({ date: m[1] }));
  const last = events.map((e) => e.date).sort().at(-1);
  const short = ['sau', 'vas', 'kov', 'bal', 'geg', 'bir', 'lie', 'rgp', 'rgs', 'spa', 'lap', 'gru'][Number(last.slice(5, 7)) - 1].toUpperCase();
  // Kairėje – 3 plakatų puokštė, viduryje – pavadinimas ir dažniausios temos, dešinėje – lapelis vietoj rodyklės
  assert.match(link, /^<a class="weekall" href="\/renginiai\/">\s*<span class="weekall__fan" aria-hidden="true">(<img src="[^"]+" alt="" loading="lazy" decoding="async">){1,3}<\/span>/);
  assert.match(link, /<b class="weekall__title">Visi renginiai <span class="sr-only">\(\d+, iki \p{L}+\)<\/span><\/b><span class="weekall__sub">\p{Lu}\p{Ll}+(, \p{Ll}+){0,2}<\/span>/u);
  assert.match(link, new RegExp(`<span class="weekall__cal" aria-hidden="true"><i>IKI ${short}\\.</i><b>${events.length}</b></span>\\s*</a>$`));
  assert.doesNotMatch(link, /i-arrow/);
  // Plakatai – ne tų renginių, kurie jau sąraše viršuje
  const shown = [...sec.slice(0, sec.indexOf('weekall')).matchAll(/<img src="([^"]+)"/g)].map((m) => m[1]);
  for (const [, src] of link.matchAll(/<img src="([^"]+)"/g)) assert.ok(!shown.includes(src), src);
});

test('„Visi renginiai“ temos: dažniausios pirmos, daugiskaita; bendrinė „Renginys“ – ne', async () => {
  const { eventTopics } = await import('../src/pages.js');
  const ev = (title) => ({ title, venue: '' });
  assert.equal(eventTopics([ev('Koncertas A'), ev('Koncertas B'), ev('Animacinis kino filmas'), ev('Hipocredit – Rytas'), ev('Kalėdinis vakaras'), ev('Spektaklis (rež. X)')]), 'Koncertai, kinas, sportas');
  assert.equal(eventTopics([ev('Kalėdinis vakaras')]), '');
});

test('antraštėse „Jonava…“ – širdelė vietoj „o“, ekrano skaitytuvui – visas žodis', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-10T08:00:00Z') });
  const home = page(out, 'index.html');
  const heart = '<svg class="heart"[^>]*>[\\s\\S]*?<\\/svg>';
  assert.match(home, new RegExp(`<h2 class="h2" id="quiz-h" aria-label="Ar pažįsti Jonavą\\?">Ar pažįsti <span class="nw">J${heart}navą\\?</span></h2>`));
  assert.match(home, new RegExp(`<h2 class="h2" id="stats-h" aria-label="Jonava skaičiais"><span class="nw">J${heart}nava</span> skaičiais</h2>`));
  assert.match(page(out, 'renginiai/index.html'), new RegExp(`<h1 class="phead__title" aria-label="Renginiai Jonavoje">Renginiai <span class="nw">J${heart}navoje</span></h1>`));
  assert.match(page(out, 'naujienos/index.html'), new RegExp(`<h1 class="phead__title" aria-label="Jonavos naujienos"><span class="nw">J${heart}navos</span> naujienos</h1>`));
  // Be „Jonavos“ – kaip buvo
  assert.match(page(out, 'kur-pavalgyti/index.html'), /<h1 class="phead__title" aria-label="Kur pavalgyti Jonavoje">/);
  assert.doesNotMatch(home, /<h2 class="h2"[^>]*aria-label="[^"]*"[^>]*>[^<]*Jonav/);
});

test('„Gyvai“ taškelis – akcento spalvos ir mirksi', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-10T08:00:00Z') });
  const css = page(out, 'css/site.css');
  assert.match(css, /\.live-dot \{[^}]*background: var\(--amber\)[^}]*animation: blink/);
});

test('pradžios renginiai: iki 9 (savaitės + artimiausi), kompiuteryje – 3 stulpeliai, telefone – 6', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-10T08:00:00Z') });
  const sec = page(out, 'index.html').match(/<section class="section wrap week"[\s\S]*?<\/section>/)[0];
  const total = [...page(out, 'renginiai/index.html').matchAll(/"@type":"Event"/g)].length;
  assert.equal((sec.match(/<li class="agenda__item">/g) ?? []).length, Math.min(9, total));
  const css = page(out, 'css/site.css');
  assert.match(css, /\.week \.agenda__item:nth-child\(n \+ 7\) \{ display: none; \}/);
  assert.match(css, /\.week \.agenda \{ grid-template-columns: repeat\(3, 1fr\)/);
});

test('sporto renginių ženkliukas pagal sporto šaką', async () => {
  const { eventKind } = await import('../src/pages.js');
  const e = (title) => eventKind({ title, venue: '' }).emoji;
  assert.equal(e('Jonavos „Hipocredit“ – Rytas'), '🏀');
  assert.equal(e('Atviras aerobinės gimnastikos Kalėdinis turnyras 2026'), '🤸');
  assert.equal(e('Futbolo varžybos'), '⚽');
  assert.equal(e('Tinklinio turnyras'), '🏐');
  assert.equal(e('Kalėdinis bėgimas'), '🏃');
  assert.equal(e('Šachmatų čempionatas'), '🏅');
});

test('savininko projektai – tik ten, kur natūraliai tinka, be sąrašo ir reklamos; nuorodos su širdelės šuoliu', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-10T08:00:00Z') });
  const home = page(out, 'index.html');
  // Jokio atviro sąrašo „Kiti mano projektai“
  assert.doesNotMatch(home, /Kiti mano projektai|class="proj"/);
  // Nuoga Siela ir Palydėk mane – miesto gide natūralios vietos neturi: niekur nerodomos
  const list = page(out, 'renginiai/index.html');
  const ev = page(out, `renginiai/${list.match(/href="\/renginiai\/([^/"]+)\/"/)[1]}/index.html`);
  for (const html of [home, list, ev, page(out, 'naujienos/index.html'), page(out, 'viktorina/index.html')]) assert.doesNotMatch(html, /nuogasiela|palydekmane/);
  // Viktorina: po „Ar pažįsti Jonavą?“ – „Žaisti gyvai“ (tame pačiame lange, su šuoliu)
  // Aldas 2026-12-22: šis vienas kvietimas – kortelė su viktorinos logotipu („gyvas bilietas“)
  for (const html of [home, page(out, 'viktorina/index.html')]) {
    const card = html.match(/<a class="livecard" href="https:\/\/viktorina\.live" data-jump="viktorina\.live">[\s\S]*?<\/a>/)?.[0] ?? '';
    assert.match(card, /<img class="livecard__logo" src="[^"]*\/img\/projektai\/viktorina\.webp" alt="" width="144" height="144"/);
    assert.doesNotMatch(card, /Gyvai|livecard__on/); // Aldas 2026-12-27: rausvo „Gyvai“ nereikia
    assert.match(card, /viktorina\.live/);
    assert.match(card, /Žaisti su draugais/);
    // Nuotraukų vėduoklė su klaustuku – puošmena (ekrano skaitytuvui nerodoma)
    assert.match(html, /<div class="quizfan" aria-hidden="true">(?:<img [^>]*>){3}<span class="quizfan__q">\?<\/span><\/div>/);
  }
  assert.ok(existsSync(join(out, 'img/projektai/viktorina.webp')));
  // Baigus viktoriną – ta pati kortelė (nukopijuojama iš pradžios)
  assert.match(page(out, 'js/zaidimas.js'), /querySelector\('\.livecard'\)\?\.cloneNode\(true\)/);
  // Renginio puslapis: viena tyli eilutė, be logotipo ir programėlės pavadinimo – kur veda, pasako tik šuolis
  assert.match(ev, /<p class="buddy">Nėra su kuo eiti\? <a href="https:\/\/play\.google\.com\/store\/apps\/details\?id=lt\.pasitusinam\.app" data-jump="Pasitūsinam">Rask kompaniją šiam vakarui<\/a><\/p>/);
  assert.doesNotMatch(ev, /img\/projektai/);
  // Naršyklėje – šuolio animacija
  assert.match(page(out, 'js/site.js'), /a\[data-jump\]/);
  assert.match(page(out, 'css/site.css'), /\.jump__heart \{/);
});

test('ataskaitos pataisos: antraštė nelūžta žodžio viduryje, išskirtinis renginys/naujiena – su filtrais, „Visi“ – visų skaičius', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-10T08:00:00Z') });
  // „J♥navoje“ – vienas nelūžtantis žodis
  assert.match(page(out, 'renginiai/index.html'), /<h1 class="phead__title" aria-label="Renginiai Jonavoje">Renginiai <span class="nw">J<svg class="heart"[^>]*>[\s\S]*?<\/svg>navoje<\/span><\/h1>/);
  assert.match(page(out, 'css/site.css'), /\.nw \{ white-space: nowrap; \}/);
  // Išskirtinis renginys filtruojamas kartu su sąrašu
  const ev = page(out, 'renginiai/index.html');
  assert.match(ev, /<article class="evtop" data-filter-extra="#renginiai" data-tags="[^"]*">/);
  const total = (ev.match(/"@type":"Event"/g) ?? []).length;
  assert.match(ev, new RegExp(`data-value="">Visi <span class="count">${total}</span>`));
  // Išskirtinė naujiena – taip pat
  assert.match(page(out, 'naujienos/index.html'), /<a class="nwlead" data-filter-extra="#naujienos" data-src="[^"]+"/);
  // Naršyklėje: papildomi elementai filtruojami, „dabar atidaryta“ perskaičiuojama
  const js = page(out, 'js/site.js');
  assert.match(js, /data-filter-extra/);
  assert.match(js, /countOpen\(\)/);
});

test('ETag: versijos žymė ?v= – iš dizaino ir JS turinio, ne iš laiko (kas valandą nesikeičia)', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-10T08:00:00Z') });
  const v1 = page(out, 'index.html').match(/site\.css\?v=([a-z0-9]+)/)[1];
  const out2 = mkdtempSync(join(tmpdir(), 'vj-dist-'));
  await build({ dataDir: data, outDir: out2, now: new Date('2026-12-10T09:00:00Z') });
  const v2 = page(out2, 'index.html').match(/site\.css\?v=([a-z0-9]+)/)[1];
  assert.equal(v1, v2);
  assert.match(v1, /^[a-z0-9]{8}$/);
  assert.match(page(out, 'index.html'), new RegExp(`site\\.js\\?v=${v1}`));
});

test('ETag: nepasikeitę failai išlaiko seną datą, pasikeitę ir nauji – gauna naują', async () => {
  const { keepTimes } = await import('../src/build.js');
  const { utimesSync, statSync } = await import('node:fs');
  const old = mkdtempSync(join(tmpdir(), 'vj-old-')), neu = mkdtempSync(join(tmpdir(), 'vj-new-'));
  const past = new Date('2026-01-01T00:00:00Z');
  for (const [f, s] of [['a.txt', 'tas pats'], ['b.txt', 'senas'], ['d/c.txt', 'giliau']]) {
    mkdirSync(join(old, f, '..'), { recursive: true });
    writeFileSync(join(old, f), s);
    utimesSync(join(old, f), past, past);
  }
  for (const [f, s] of [['a.txt', 'tas pats'], ['b.txt', 'naujas'], ['d/c.txt', 'giliau'], ['naujas.txt', 'x']]) {
    mkdirSync(join(neu, f, '..'), { recursive: true });
    writeFileSync(join(neu, f), s);
  }
  const kept = keepTimes(old, neu);
  assert.equal(kept, 2);
  assert.equal(+statSync(join(neu, 'a.txt')).mtime, +past);
  assert.equal(+statSync(join(neu, 'd/c.txt')).mtime, +past);
  assert.notEqual(+statSync(join(neu, 'b.txt')).mtime, +past);
  // Pirmą kartą (seno aplanko nėra) – nieko nedaro
  assert.equal(keepTimes(join(old, 'nera'), neu), 0);
});

test('ETag: kalendoriaus failai per tą pačią dieną nesikeičia (DTSTAMP – dienos pradžia)', async () => {
  const { data, out } = setup();
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-10T08:00:00Z') });
  const out2 = mkdtempSync(join(tmpdir(), 'vj-dist-'));
  await build({ dataDir: data, outDir: out2, now: new Date('2026-12-10T15:30:00Z') });
  assert.equal(page(out, 'renginiai/kalendorius.ics'), page(out2, 'renginiai/kalendorius.ics'));
  assert.match(page(out, 'renginiai/kalendorius.ics'), /DTSTAMP:20261210T000000Z/);
});

test('vietos nuotrauka iš panelės: vieta be savo nuotraukos rodo panelės nuotrauką (puslapis, plytelė, planas); savoji nuotrauka išlieka; plane kavinė – su nuotrauka', async () => {
  const { data, out } = setup();
  writeFileSync(join(data, 'galerija.json'), JSON.stringify({
    themes: [{ slug: 'miestas', name: 'Miestas' }],
    photos: [
      { id: 1, theme: 'miestas', author: 'Vidmantas', caption: 'Skveras', w: 1600, h: 1067, src: 'https://r2.test/skv.webp', thumb: 'https://r2.test/skv-maza.webp', date: '2026-12-01', place: 'ramybes-skveras' },
      { id: 2, theme: 'miestas', author: 'Jonas', caption: 'Slėnis', w: 1600, h: 1067, src: 'https://r2.test/sl.webp', thumb: 'https://r2.test/sl-maza.webp', date: '2026-12-01', place: 'joniniu-slenis' },
      { id: 3, theme: 'miestas', author: 'Jonas', caption: 'Baras', w: 1600, h: 1067, src: 'https://r2.test/bar.webp', thumb: 'https://r2.test/bar-maza.webp', date: '2026-12-01', place: 'testinis-baras' },
    ],
  }));
  await build({ dataDir: data, outDir: out, now: new Date('2026-12-10T08:00:00Z') });
  const sq = page(out, 'lankytinos-vietos/ramybes-skveras/index.html');
  assert.match(sq, /class="place__hero"[^>]*data-full="https:\/\/r2\.test\/skv\.webp"/);
  assert.match(sq, /<img src="https:\/\/r2\.test\/skv\.webp"[^>]*width="1600" height="1067"/);
  assert.match(sq, /Nuotrauka: Vidmantas/);
  // Vieta su sava (Wikimedia) nuotrauka – ją ir rodo
  assert.match(page(out, 'lankytinos-vietos/joniniu-slenis/index.html'), /\/img\/vietos\/joniniu-slenis\.webp/);
  assert.match(page(out, 'lankytinos-vietos/index.html'), /<img src="https:\/\/r2\.test\/skv\.webp"/);
  const json = JSON.parse(page(out, 'index.html').match(/<script type="application\/json" id="plan-data">([\s\S]*?)<\/script>/)[1]);
  assert.equal(json.places.find((p) => p.n === 'Ramybės skveras').img, 'https://r2.test/skv-maza.webp');
  assert.equal(json.food.find((f) => f.n === 'Testinis baras').img, 'https://r2.test/bar-maza.webp');
  assert.equal(json.food.find((f) => f.n === 'Testinė kavinė').img, undefined);
});
