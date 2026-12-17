import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/auth.js';
import { eventFinder } from '../src/renginiai.js';

const NOW = new Date('2026-12-17T08:00:00Z');
const answer = (arr) => async (url, opt) => {
  answer.sent = JSON.parse(opt.body);
  return Response.json({ candidates: [{ content: { parts: [{ text: `Radau:\n\`\`\`json\n${JSON.stringify(arr)}\n\`\`\`` }] } }] });
};
// Renginio vieta (kur vyks) ir organizatorius – skirtingi dalykai
const ok = (extra = {}) => ({ pavadinimas: 'KD Legacy kalėdinis šokių koncertas', data: '2026-12-22', laikas: '18:00', vieta: 'Jonavos kultūros centras, Mažoji salė', adresas: 'Žeimių g. 15, Jonava', organizatorius: 'KD Legacy šokių studija', kaina: 'Nemokamai', nuoroda: 'https://kdlegacy.lt/renginiai', ...extra });

test('DI paieška: Gemini su Google paieška; priimami tik tikri, būsimi, su šaltiniu', async () => {
  const find = eventFinder({ key: 'k', model: 'm', now: () => NOW, fetch: answer([
    ok(),
    ok({ pavadinimas: 'Praėjęs', data: '2026-12-01' }),
    ok({ pavadinimas: 'Per toli', data: '2027-06-01' }),
    ok({ pavadinimas: 'Be šaltinio', nuoroda: '' }),
    ok({ pavadinimas: 'Blogas šaltinis', nuoroda: 'javascript:alert(1)' }),
    ok({ pavadinimas: 'Bloga data', data: '22 gruodžio' }),
    ok({ pavadinimas: 'X', laikas: 'vakare' }),
  ]) });
  const list = await find();
  assert.deepEqual(list.map((e) => e.title), ['KD Legacy kalėdinis šokių koncertas', 'X']);
  assert.deepEqual(list[0], { title: 'KD Legacy kalėdinis šokių koncertas', date: '2026-12-22', time: '18:00', place: 'Jonavos kultūros centras, Mažoji salė', address: 'Žeimių g. 15, Jonava', organizer: 'KD Legacy šokių studija', price: 'Nemokamai', url: 'https://kdlegacy.lt/renginiai' });
  assert.equal(list[1].time, ''); // neaiškus laikas – be laiko
  assert.deepEqual(answer.sent.tools, [{ google_search: {} }]);
  const prompt = JSON.stringify(answer.sent);
  assert.match(prompt, /2026-12-17/);
  assert.match(prompt, /Jonavos kultūros centr/); // JKC renginių neieškoti – juos jau turime
  assert.match(prompt, /kur vyks renginys, ne organizatoriaus/); // vieta ≠ organizatoriaus adresas
  // Be rakto – nieko neieško
  assert.deepEqual(await eventFinder({ key: '', model: 'm', fetch: async () => { throw new Error('ne'); } })(), []);
});

// ---------- Panelė ----------
let server, base, db, dir, cookie, csrf, found = [];
const eventsFile = () => join(dir, 'svetaine', 'data', 'renginiai-panele.json');
const published = () => (existsSync(eventsFile()) ? JSON.parse(readFileSync(eventsFile(), 'utf8')) : []);
before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'reng-'));
  mkdirSync(join(dir, 'svetaine', 'data'), { recursive: true });
  // Svetainė jau turi JKC renginį – DI radinys apie tą patį neturi dubliuotis
  writeFileSync(join(dir, 'svetaine', 'data', 'renginiai.json'), JSON.stringify([{ date: '2026-12-28', time: '18:00', title: 'Česlovas Gabalis ir Pelenai. Bryan Adams – Jonavoje', url: 'https://www.jkc.lt/renginys/x' }]));
  const made = createApp({ dataDir: join(dir, 'p'), publicUrl: 'http://p.test', siteUrl: 'https://s.test', production: false, rebuildCmd: '', eventsFile: eventsFile(), siteDataDir: join(dir, 'svetaine', 'data') }, { findEvents: async () => found, now: () => NOW });
  db = made.db;
  db.prepare('INSERT INTO vartotojai (prisijungimas, vardas, slaptazodis, role) VALUES (?, ?, ?, ?)').run('aldas', 'Aldas', hashPassword('labai-slaptas-1'), 'savininkas');
  server = made.app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
  const res = await fetch(`${base}/valdymas/prisijungti`, { method: 'POST', body: new URLSearchParams({ prisijungimas: 'aldas', slaptazodis: 'labai-slaptas-1' }), redirect: 'manual' });
  cookie = res.headers.get('set-cookie').split(';')[0];
  csrf = (await (await fetch(`${base}/valdymas/renginiai`, { headers: { cookie } })).text()).match(/name="_csrf" value="([^"]+)"/)[1];
});
after(() => { server.close(); rmSync(dir, { recursive: true, force: true }); });
const post = (path, f = {}) => fetch(base + path, { method: 'POST', body: new URLSearchParams({ _csrf: csrf, ...f }), headers: { cookie }, redirect: 'manual' });
const page = async () => (await fetch(`${base}/valdymas/renginiai`, { headers: { cookie } })).text();
const row = (title) => db.prepare('SELECT * FROM renginiai WHERE pavadinimas = ?').get(title);

test('renginiai: DI radiniai laukia patvirtinimo; JKC dublikatai ir jau atmesti – praleidžiami', async () => {
  found = [
    { title: 'KD Legacy kalėdinis šokių koncertas', date: '2026-12-22', time: '18:00', place: 'Jonavos kultūros centras, Mažoji salė', address: 'Žeimių g. 15, Jonava', organizer: 'KD Legacy šokių studija', price: 'Nemokamai', url: 'https://kdlegacy.lt/renginiai' },
    { title: 'Česlovas Gabalis ir Pelenai – Bryan Adams Jonavoje', date: '2026-12-28', time: '18:00', place: 'JKC', address: '', price: '', url: 'https://x.lt/a' },
  ];
  assert.equal((await post('/valdymas/renginiai/ieskoti')).status, 303);
  assert.equal(row('KD Legacy kalėdinis šokių koncertas').busena, 'laukia');
  assert.equal(row('Česlovas Gabalis ir Pelenai – Bryan Adams Jonavoje'), undefined);
  const html = await page();
  assert.match(html, /Laukia patvirtinimo <span class="count">1<\/span>/);
  assert.match(html, /KD Legacy kalėdinis šokių koncertas[\s\S]*?<a href="https:\/\/kdlegacy\.lt\/renginiai"[^>]*>Kur rasta: kdlegacy\.lt<\/a>/);
  assert.deepEqual(published(), []); // dar nerodoma
  // Pakartotinė paieška – to paties nededa antrą kartą
  await post('/valdymas/renginiai/ieskoti');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM renginiai').get().n, 1);
});

test('renginiai: patvirtinus – svetainės faile (su pataisymais), atmestas daugiau nesiūlomas, ištrintas dingsta', async () => {
  const id = row('KD Legacy kalėdinis šokių koncertas').id;
  // Laukeliai aiškūs: kur vyks ≠ organizatorius
  const html = await page();
  assert.match(html, /Renginio vieta <span class="opt">\(kur vyks\)<\/span>/);
  assert.match(html, /Organizatorius <span class="opt">\(nebūtina\)<\/span><input name="organizatorius"[^>]*value="KD Legacy šokių studija"/);
  assert.equal((await post(`/valdymas/renginiai/${id}/rodyti`, { pavadinimas: 'KD Legacy kalėdinis koncertas', data: '2026-12-22', laikas: '18:30', vieta: 'Jonavos kultūros centras, Mažoji salė', adresas: 'Žeimių g. 15, Jonava', organizatorius: 'KD Legacy šokių studija', kaina: 'Nemokamai', nuoroda: 'https://kdlegacy.lt/renginiai' })).status, 303);
  assert.deepEqual(published(), [{ date: '2026-12-22', time: '18:30', venue: '', title: 'KD Legacy kalėdinis koncertas', url: 'https://kdlegacy.lt/renginiai', source: 'panele', place: 'Jonavos kultūros centras, Mažoji salė', address: 'Žeimių g. 15, Jonava', organizer: 'KD Legacy šokių studija', details: { image: '', about: [], price: 'Nemokamai', tickets: '' } }]);
  // Atmetamas kitas radinys – kitą kartą nebesiūlomas
  found = [{ title: 'Kavinės vakaras', date: '2026-12-23', time: '', place: 'Kavinė', address: '', price: '', url: 'https://kavine.lt' }];
  await post('/valdymas/renginiai/ieskoti');
  await post(`/valdymas/renginiai/${row('Kavinės vakaras').id}/atmesti`);
  await post('/valdymas/renginiai/ieskoti');
  assert.equal(row('Kavinės vakaras').busena, 'atmesta');
  assert.doesNotMatch(await page(), /Kavinės vakaras/);
  // Ištrynus rodomą – dingsta iš svetainės
  await post(`/valdymas/renginiai/${id}/istrinti`);
  assert.deepEqual(published(), []);
});

test('renginiai: pridėti ranka – iškart rodomas; blogi duomenys atmetami', async () => {
  assert.equal((await post('/valdymas/renginiai/prideti', { pavadinimas: 'Bibliotekos knygų mugė', data: '2026-12-29', laikas: '12:00', vieta: 'Jonavos viešoji biblioteka', adresas: 'Žeimių g. 9, Jonava', kaina: '', nuoroda: '' })).status, 303);
  assert.deepEqual(published().map((e) => [e.title, e.place, e.url]), [['Bibliotekos knygų mugė', 'Jonavos viešoji biblioteka', '']]);
  for (const bad of [{ pavadinimas: '', data: '2026-12-29' }, { pavadinimas: 'X', data: 'rytoj' }, { pavadinimas: 'Y', data: '2026-12-29', nuoroda: 'javascript:alert(1)' }]) {
    const r = await post('/valdymas/renginiai/prideti', { laikas: '', vieta: '', adresas: '', kaina: '', nuoroda: '', ...bad });
    assert.equal(r.status, 400, JSON.stringify(bad));
  }
  assert.match(await page(), /Rodomi svetainėje <span class="count">1<\/span>/);
});
