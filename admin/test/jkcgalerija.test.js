import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from '../src/db.js';
import { parseAlbums, parseAlbum, pickEven, jkcImporter } from '../src/jkcgalerija.js';

const fx = (f) => readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8');

test('JKC galerijos: albumų sąrašas – nuo naujausio, tik jkc.lt nuorodos', () => {
  const list = parseAlbums(fx('jkc-galerijos.html'));
  assert.equal(list.length, 21);
  assert.deepEqual(list[0], { url: 'https://www.jkc.lt/nuotrauku-galerija/akcija-visa-lietuva-soka', title: 'Akcija „Visa Lietuva šoka“' });
  assert.equal(list[1].title, 'Tradicinis rudens kermošius Jonavoje');
  assert.deepEqual(parseAlbums('<h2 class="title"><a href="https://blogas.lt/nuotrauku-galerija/x">X</a></h2>'), []);
});

test('JKC albumas: pavadinimas, data ir didelės nuotraukos (be pasikartojimų)', () => {
  const a = parseAlbum(fx('jkc-albumas.html'));
  assert.equal(a.title, 'Tradicinis rudens kermošius Jonavoje');
  assert.equal(a.date, '2026-09-21');
  assert.ok(a.photos.length > 100);
  assert.ok(a.photos.every((u) => /^https:\/\/www\.jkc\.lt\/storage\/\d+\/conversions\/[A-Z0-9]+-item-1280\.jpg$/.test(u)));
  assert.equal(new Set(a.photos).size, a.photos.length);
});

test('tolygiai iš viso albumo: pradžia, vidurys, pabaiga', () => {
  assert.deepEqual(pickEven([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 4), [1, 4, 7, 10]);
  assert.deepEqual(pickEven([1, 2], 6), [1, 2]);
});

function setup(start) {
  const db = openDb(mkdtempSync(join(tmpdir(), 'jkc-')));
  let albums = start, day = '2026-12-18';
  const pages = {};
  const render = () => {
    pages['https://www.jkc.lt/nuotrauku-galerijos/2026'] = albums.map(([slug, title]) => `<h2 class="title"><a href="https://www.jkc.lt/nuotrauku-galerija/${slug}">${title}</a></h2>`).join('');
    pages['https://www.jkc.lt/nuotrauku-galerijos/2025'] = '';
    for (const [slug, title, date, n] of albums) {
      pages[`https://www.jkc.lt/nuotrauku-galerija/${slug}`] = `<h2 class="title">${title}</h2><div class="blog-post-meta"><i class="fas fa-calendar-alt"></i> ${date}</div>`
        + Array.from({ length: n }, (_, i) => `<a href="https://www.jkc.lt/storage/${slug.length}${i}/conversions/ABC${i}-item-1280.jpg"><img src="https://www.jkc.lt/storage/${slug.length}${i}/conversions/ABC${i}-item-800x600.jpg"></a>`).join('');
    }
  };
  render();
  const asked = [], stored = [], removed = [];
  let rebuilt = 0;
  const run = jkcImporter({
    db,
    get: async (url) => { asked.push(url); if (!(url in pages)) throw new Error('404'); return pages[url]; },
    getBuffer: async (url) => Buffer.from(url),
    process: async (buf) => ({ full: buf, thumb: buf, width: 1280, height: 853, faces: 2 }),
    put: async (key) => { stored.push(key); },
    remove: async (key) => { removed.push(key); },
    changed: async () => { rebuilt++; },
    now: () => new Date(`${day}T07:30:00Z`),
    log: () => {},
  });
  return { db, run, asked, stored, removed, rebuilt: () => rebuilt, addAlbum: (x) => { albums = [x, ...albums]; render(); }, nextDay: (d) => { day = d; } };
}

test('JKC importas: pirmą kartą – 4 naujausi albumai po 6 nuotraukas į „Šventės ir renginiai“, autorius – JKC; senesni tik pažymimi', async () => {
  const { db, run, stored, rebuilt, asked } = setup([
    ['kaledu-egle', 'Kalėdų eglės įžiebimas', '2026-12-05', 40],
    ['rudens-koncertas', 'Rudens koncertas', '2026-11-02', 3],
    ['kermosius', 'Tradicinis rudens kermošius', '2026-09-21', 50],
    ['jonines', 'Joninės', '2026-06-24', 20],
    ['senas', 'Senas albumas', '2026-05-01', 10],
  ]);
  await run();
  const rows = db.prepare('SELECT n.*, t.slug FROM nuotraukos n JOIN temos t ON t.id = n.tema_id ORDER BY n.id').all();
  assert.equal(rows.length, 6 + 3 + 6 + 6);
  assert.ok(rows.every((r) => r.autorius === 'Jonavos kultūros centras' && r.saltinis === 'jkc' && r.busena === 'rodoma' && r.slug === 'sventes-ir-renginiai'));
  assert.equal(rows[0].aprasymas, 'Kalėdų eglės įžiebimas, 2026 m. gruodžio 5 d.');
  assert.equal(rows[0].veidai, 2);
  assert.equal(rows[0].fotografuota, '2026-12-05'); // albumo data – rikiuoti pagal ją
  assert.equal(stored.length, 21);
  assert.equal(rebuilt(), 1);
  // Penktojo (seno) albumo puslapio nesiunčiame – tik pažymime
  assert.ok(!asked.some((u) => u.endsWith('/senas')));
  assert.equal(db.prepare('SELECT COUNT(*) n FROM jkc_albumai').get().n, 5);
});

test('JKC importas: vėliau – kiekvienas naujas albumas; kartą per dieną', async () => {
  const { db, run, rebuilt, addAlbum, nextDay } = setup([['a', 'A', '2026-12-10', 6]]);
  await run();
  assert.equal(db.prepare('SELECT COUNT(*) n FROM nuotraukos').get().n, 6);
  addAlbum(['naujas', 'Naujas albumas', '2026-12-18', 12]);
  await run(); // ta pati diena – neina
  assert.equal(db.prepare('SELECT COUNT(*) n FROM nuotraukos').get().n, 6);
  nextDay('2026-12-19');
  await run();
  assert.equal(db.prepare('SELECT COUNT(*) n FROM nuotraukos').get().n, 12);
  assert.equal(rebuilt(), 2);
});

test('JKC importas: anksčiau paimtos (sulietos) JKC nuotraukos vieną kartą pakeičiamos – kitos nuotraukos neliečiamos', async () => {
  const { db, run, removed, stored } = setup([['a', 'A', '2026-12-10', 6]]);
  const theme = db.prepare('SELECT id FROM temos LIMIT 1').get().id;
  const add = db.prepare("INSERT INTO nuotraukos (tema_id, autorius, busena, raktas, plotis, aukstis, saltinis) VALUES (?, ?, 'rodoma', ?, 1, 1, ?)");
  add.run(theme, 'Jonavos kultūros centras', 'senas-jkc', 'jkc');
  add.run(theme, 'Vidmantas Kalita', 'vidmanto', 'panele');
  db.exec("CREATE TABLE IF NOT EXISTS jkc_albumai (nuoroda TEXT PRIMARY KEY, pavadinimas TEXT NOT NULL DEFAULT '', data TEXT NOT NULL DEFAULT '', nuotrauku INTEGER NOT NULL DEFAULT 0, sukurta TEXT NOT NULL DEFAULT '')");
  db.prepare('INSERT INTO jkc_albumai (nuoroda, nuotrauku) VALUES (?, 6)').run('https://www.jkc.lt/nuotrauku-galerija/a');
  await run();
  assert.deepEqual(removed, ['senas-jkc']);
  const rows = db.prepare('SELECT raktas, saltinis FROM nuotraukos ORDER BY id').all();
  assert.ok(rows.some((r) => r.raktas === 'vidmanto'));
  assert.ok(!rows.some((r) => r.raktas === 'senas-jkc'));
  assert.equal(rows.filter((r) => r.saltinis === 'jkc').length, 6); // albumas paimtas iš naujo
  assert.equal(stored.length, 6);
  // Tik vieną kartą
  db.prepare("DELETE FROM nustatymai WHERE raktas = 'jkc_galerijos'").run();
  await run();
  assert.deepEqual(removed, ['senas-jkc']);
});

test('JKC importas: panelėje ištrintos nuotraukos negrįžta (net jei ištrintos visos), nauji albumai – imami', async () => {
  const { db, run, addAlbum, nextDay } = setup([['a', 'A', '2026-12-10', 6], ['b', 'B', '2026-12-01', 6]]);
  await run();
  assert.equal(db.prepare('SELECT COUNT(*) n FROM nuotraukos').get().n, 12);
  // Žmogus panelėje ištrina kelias, vėliau – visas likusias
  db.prepare("DELETE FROM nuotraukos WHERE id IN (SELECT id FROM nuotraukos LIMIT 5)").run();
  nextDay('2026-12-19');
  await run();
  assert.equal(db.prepare('SELECT COUNT(*) n FROM nuotraukos').get().n, 7);
  db.prepare('DELETE FROM nuotraukos').run();
  for (const d of ['2026-12-20', '2026-12-21', '2026-12-22']) { nextDay(d); await run(); }
  assert.equal(db.prepare('SELECT COUNT(*) n FROM nuotraukos').get().n, 0, 'ištrintos negrįžo');
  // Naujas JKC albumas – paimamas kaip įprasta
  addAlbum(['naujas', 'Naujas', '2026-12-22', 6]);
  nextDay('2026-12-23');
  await run();
  assert.equal(db.prepare('SELECT COUNT(*) n FROM nuotraukos').get().n, 6);
});

test('nuotraukoms be datos (be EXIF) data atkuriama iš aprašymo: tiksli diena arba mėnuo (1 d.); be datos aprašyme – lieka tuščia', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jkc-'));
  let db = openDb(dir);
  const t = db.prepare('SELECT id FROM temos LIMIT 1').get().id;
  const add = db.prepare("INSERT INTO nuotraukos (tema_id, autorius, aprasymas, busena, raktas, plotis, aukstis, saltinis) VALUES (?, 'X', ?, 'rodoma', ?, 1, 1, ?)");
  add.run(t, 'Kalėdų eglės įžiebimas, 2026 m. gruodžio 5 d.', 'a', 'jkc');
  add.run(t, 'Lietuvos triatlono taurės III etapo varžybos, vykusios 2021 m. liepos 17 d. prie Joninių tvenkinio.', 'b', 'panele');
  add.run(t, 'Gulbė su jaunikliais plaukioja Jonavos tvenkinyje, 2020 m. gegužė', 'c', 'panele');
  add.run(t, 'Jonavos miesto panorama iš viršaus 2020 m. gegužė', 'd', 'lankytojas');
  add.run(t, 'Naktinė Jonavos gatvė, 2019 m. gruodis', 'e', 'panele');
  add.run(t, 'Policijos automobilis naktį', 'f', 'panele');
  db.prepare("UPDATE nuotraukos SET fotografuota = ''").run();
  db.prepare("UPDATE nuotraukos SET fotografuota = '2018-03-02T10:00:00' WHERE raktas = 'e'").run(); // jau žinoma – nekeičiama
  db.close();
  db = openDb(dir);
  assert.deepEqual(db.prepare('SELECT fotografuota f FROM nuotraukos ORDER BY raktas').all().map((r) => r.f),
    ['2026-12-05', '2021-07-17', '2020-05-01', '2020-05-01', '2018-03-02T10:00:00', '']);
  assert.equal(db.datesRestored, 4, 'kiek atkurta – kad panelė iš naujo išsiųstų galeriją');
  db.close();
  assert.equal(openDb(dir).datesRestored, 0, 'antrą kartą – nieko');
});

test('vienkartinė pataisa: „su Nemuno upe“ → „su Neries upe“ (Jonava – prie Neries); antrą kartą neliečiama', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jkc-'));
  let db = openDb(dir);
  const t = db.prepare('SELECT id FROM temos LIMIT 1').get().id;
  db.prepare("INSERT INTO nuotraukos (tema_id, autorius, aprasymas, busena, raktas, plotis, aukstis, saltinis, fotografuota) VALUES (?, 'X', ?, 'rodoma', 'a', 1, 1, 'panele', '2020-04-01')")
    .run(t, 'Jonavos krantinė su Nemuno upe, žaluma, dviratininkais ir pastatais, 2020 m. balandis');
  db.prepare("DELETE FROM nustatymai WHERE raktas = 'pataisa_nemunas'").run();
  db.close();
  db = openDb(dir);
  assert.equal(db.prepare("SELECT aprasymas FROM nuotraukos WHERE raktas = 'a'").get().aprasymas, 'Jonavos krantinė su Neries upe, žaluma, dviratininkais ir pastatais, 2020 m. balandis');
  assert.equal(db.datesRestored, 1, 'galerija išsiunčiama iš naujo');
  // Vėliau žmogaus parašytas tekstas nebeliečiamas
  db.prepare("UPDATE nuotraukos SET aprasymas = 'Plaukiame su Nemuno upe' WHERE raktas = 'a'").run();
  db.close();
  db = openDb(dir);
  assert.equal(db.prepare("SELECT aprasymas FROM nuotraukos WHERE raktas = 'a'").get().aprasymas, 'Plaukiame su Nemuno upe');
});
