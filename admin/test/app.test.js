import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/auth.js';

const CREW = readFileSync(new URL('./fixtures/igula.jpg', import.meta.url));
let server, base, db, dataDir, turnstileAnswer = true;
const aiCalls = [];

before(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'panele-'));
  writeFileSync(join(dataDir, 'maistas.json'), JSON.stringify([{ name: 'Kavinė „Upė“', type: 'Kavinė' }, { name: 'Alaus savanoriai', type: 'Baras' }]));
  const made = createApp({ dataDir, foodFile: join(dataDir, 'maistas.json'), publicUrl: 'http://panele.test', siteUrl: 'https://svetaine.test', production: false, rebuildCmd: '', publicForm: true, turnstile: { siteKey: 'raktas', secret: 'paslaptis' }, gemini: { key: 'testas', model: 'modelis' } },
    { verifyTurnstile: async () => turnstileAnswer, fetchAi: async (url, opt) => { aiCalls.push(JSON.parse(opt.body)); return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ aprasymas: 'Žmonės prie upės', tema: 'Gamta ir Neris' }) }] } }] }); } });
  db = made.db;
  const add = db.prepare('INSERT INTO vartotojai (prisijungimas, vardas, slaptazodis, role) VALUES (?, ?, ?, ?)');
  add.run('savininkas', 'Aldas', hashPassword('labai-slaptas-1'), 'savininkas');
  add.run('ruta', 'Rūta', hashPassword('labai-slaptas-2'), 'redaktorius');
  server = made.app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); rmSync(dataDir, { recursive: true, force: true }); });

const get = (path, cookie) => fetch(base + path, { redirect: 'manual', headers: cookie ? { cookie } : {} });
const post = (path, body, cookie, headers = {}) => fetch(base + path, { method: 'POST', body, redirect: 'manual', headers: { ...(cookie ? { cookie } : {}), ...headers } });

async function login(user, pass) {
  const res = await post('/valdymas/prisijungti', new URLSearchParams({ prisijungimas: user, slaptazodis: pass }));
  assert.equal(res.status, 303);
  const cookie = res.headers.get('set-cookie').split(';')[0];
  const page = await (await get('/valdymas/', cookie)).text();
  const csrf = page.match(/name="_csrf" value="([^"]+)"/)[1];
  return { cookie, csrf };
}

const theme = (slug) => db.prepare('SELECT id FROM temos WHERE slug = ?').get(slug).id;
const manifest = () => (existsSync(join(dataDir, 'viesa/galerija.json')) ? JSON.parse(readFileSync(join(dataDir, 'viesa/galerija.json'), 'utf8')) : { themes: [], photos: [] });

test('pradinės 8 temos sukurtos', () => {
  assert.equal(db.prepare('SELECT COUNT(*) n FROM temos').get().n, 8);
  assert.ok(theme('gamta-ir-neris'));
});

test('vieša forma atsidaro, adresas be „/“ nukreipia į ją', async () => {
  const res = await get('/siusti/');
  assert.equal(res.status, 200);
  assert.match(await res.text(), /Atsiųskite nuotrauką/);
  assert.equal((await get('/siusti')).headers.get('location'), '/siusti/');
  assert.equal((await get('/valdymas')).headers.get('location'), '/valdymas/');
  assert.equal((await get('/valdymas/prisijungti')).status, 200);
});

test('be prisijungimo panelė nukreipia į prisijungimą', async () => {
  const res = await get('/valdymas/');
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), '/valdymas/prisijungti');
  assert.equal((await post('/valdymas/temos', new URLSearchParams({ pavadinimas: 'X' }))).status, 401);
});

test('neteisingas slaptažodis neįleidžia', async () => {
  const res = await post('/valdymas/prisijungti', new URLSearchParams({ prisijungimas: 'savininkas', slaptazodis: 'blogas' }));
  assert.equal(res.status, 401);
  assert.match(await res.text(), /Neteisingas/);
});

test('saugumo antraštės ir sesijos slapukas', async () => {
  const res = await post('/valdymas/prisijungti', new URLSearchParams({ prisijungimas: 'savininkas', slaptazodis: 'labai-slaptas-1' }));
  assert.match(res.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/);
  const page = await get('/siusti/');
  assert.match(page.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal(page.headers.get('x-frame-options'), 'DENY');
});

test('prisijungus paliekama žyma „valdytojas“: svetainė parodo ⚙ mygtuką (žymoje – jokios paslapties)', async () => {
  const res = await post('/valdymas/prisijungti', new URLSearchParams({ prisijungimas: 'savininkas', slaptazodis: 'labai-slaptas-1' }));
  const all = res.headers.getSetCookie();
  assert.match(all[0], /^sesija=/);
  const mark = all.find((c) => c.startsWith('valdytojas='));
  assert.match(mark, /^valdytojas=1; Path=\/; SameSite=Lax; Max-Age=31536000/);
  assert.doesNotMatch(mark, /HttpOnly/);
  // Neteisingas slaptažodis – žymos nėra
  const bad = await post('/valdymas/prisijungti', new URLSearchParams({ prisijungimas: 'savininkas', slaptazodis: 'netinka-visai' }));
  assert.ok(!bad.headers.getSetCookie().some((c) => c.startsWith('valdytojas=')));
});

test('panelės viršuje – mygtukas „Į svetainę“ (be atsijungimo) visuose puslapiuose', async () => {
  const { cookie } = await login('ruta', 'labai-slaptas-2');
  for (const path of ['/valdymas/', '/valdymas/ikelti', '/valdymas/renginiai', '/valdymas/temos']) {
    const page = await (await get(path, cookie)).text();
    assert.match(page, /<a class="bar__site" href="https:\/\/svetaine\.test\/">← Į svetainę<\/a>/, path);
  }
});

test('be CSRF žetono forma atmetama', async () => {
  const { cookie } = await login('savininkas', 'labai-slaptas-1');
  const res = await post('/valdymas/temos', new URLSearchParams({ pavadinimas: 'Sportas' }), cookie);
  assert.equal(res.status, 403);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM temos WHERE pavadinimas = 'Sportas'").get().n, 0);
});

test('svetimo adreso forma atmetama', async () => {
  const { cookie, csrf } = await login('savininkas', 'labai-slaptas-1');
  const res = await post('/valdymas/temos', new URLSearchParams({ pavadinimas: 'Sportas', _csrf: csrf }), cookie, { origin: 'https://blogas.test' });
  assert.equal(res.status, 403);
});

test('savininkas prideda, pervadina ir ištrina temą; galerija.json atsinaujina', async () => {
  const { cookie, csrf } = await login('savininkas', 'labai-slaptas-1');
  assert.equal((await post('/valdymas/temos', new URLSearchParams({ pavadinimas: 'Sportas', _csrf: csrf }), cookie)).status, 303);
  const id = theme('sportas');
  assert.ok(manifest().themes.some((t) => t.slug === 'sportas'));
  await post(`/valdymas/temos/${id}`, new URLSearchParams({ pavadinimas: 'Sportas ir žaidimai', eile: '5', _csrf: csrf }), cookie);
  assert.equal(manifest().themes[0].name, 'Sportas ir žaidimai');
  await post(`/valdymas/temos/${id}/istrinti`, new URLSearchParams({ _csrf: csrf }), cookie);
  assert.ok(!manifest().themes.some((t) => t.slug.startsWith('sportas')));
});

test('redaktorius nemato vartotojų skyriaus', async () => {
  const { cookie, csrf } = await login('ruta', 'labai-slaptas-2');
  assert.equal((await get('/valdymas/vartotojai', cookie)).status, 403);
  assert.equal((await post('/valdymas/vartotojai', new URLSearchParams({ prisijungimas: 'naujas', vardas: 'N', _csrf: csrf }), cookie)).status, 403);
});

test('savininkas sukuria vartotoją ir mato slaptažodį vieną kartą', async () => {
  const { cookie, csrf } = await login('savininkas', 'labai-slaptas-1');
  const page = await (await post('/valdymas/vartotojai', new URLSearchParams({ prisijungimas: 'jonas', vardas: 'Jonas', role: 'redaktorius', _csrf: csrf }), cookie)).text();
  const pass = page.match(/<code class="secret">([^<]+)<\/code>/)[1];
  await login('jonas', pass);
});

function photoForm(fields, file = CREW) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  if (file) fd.append(fields._csrf ? 'nuotraukos' : 'nuotrauka', new Blob([file], { type: 'image/jpeg' }), 'igula.jpg');
  return fd;
}

test('vieša forma: be sutikimo neleidžia', async () => {
  const res = await post('/siusti/', photoForm({ tema_id: theme('vasara'), autorius: 'Jonas' }));
  assert.equal(res.status, 400);
  assert.match(await res.text(), /Pažymėkite, kad nuotrauka jūsų/);
});

test('vieša forma: robotas (paslėptas laukas) gauna „ačiū“, bet niekas neišsaugoma', async () => {
  const res = await post('/siusti/', photoForm({ tema_id: theme('vasara'), autorius: 'Botas', sutikimas: '1', svetaine: 'http://spam' }));
  assert.equal(res.status, 303);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM nuotraukos WHERE autorius = 'Botas'").get().n, 0);
});

test('vieša forma: nepraėjus Turnstile atmetama', async () => {
  turnstileAnswer = false;
  const res = await post('/siusti/', photoForm({ tema_id: theme('vasara'), autorius: 'Jonas', sutikimas: '1' }));
  turnstileAnswer = true;
  assert.equal(res.status, 400);
  assert.match(await res.text(), /esate žmogus/);
});

test('lankytojo nuotrauka: laukia → patvirtinama → galerijoje, veidai sulieti', async () => {
  const res = await post('/siusti/', photoForm({ tema_id: theme('vasara'), autorius: 'Jonas <b>', aprasymas: 'Prie Neries', sutikimas: '1' }));
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), '/siusti/aciu');
  const p = db.prepare("SELECT * FROM nuotraukos WHERE autorius = 'Jonas <b>'").get();
  assert.equal(p.busena, 'laukia');
  assert.equal(p.veidai, 6);
  assert.ok(existsSync(join(dataDir, 'laukia', `${p.raktas}.webp`)));
  assert.ok(!manifest().photos?.some((x) => x.id === p.id), 'laukianti nerodoma');

  // Laukiančios nuotraukos be prisijungimo nepasiekiamos
  assert.equal((await get(`/valdymas/laukia/${p.raktas}.webp`)).status, 302);
  const { cookie, csrf } = await login('ruta', 'labai-slaptas-2');
  const list = await (await get('/valdymas/nuotraukos', cookie)).text();
  assert.match(list, /Jonas &lt;b&gt;/, 'vardas užkoduotas');
  assert.equal((await get(`/valdymas/laukia/${p.raktas}-maza.webp`, cookie)).headers.get('content-type'), 'image/webp');

  await post(`/valdymas/nuotraukos/${p.id}/rodyti`, new URLSearchParams({ tema_id: theme('gamta-ir-neris'), _csrf: csrf }), cookie);
  const m = manifest();
  const shown = m.photos.find((x) => x.id === p.id);
  assert.equal(shown.theme, 'gamta-ir-neris');
  assert.equal(shown.caption, 'Prie Neries');
  assert.equal(shown.src, `http://panele.test/viesa/nuotraukos/${p.raktas}.webp`);
  assert.equal(shown.thumb, `http://panele.test/viesa/nuotraukos/${p.raktas}-maza.webp`);
  // Abu adresai tikrai veikia (programa juos rodo, kai R2 nenustatytas)
  for (const url of [shown.src, shown.thumb]) assert.equal((await get(new URL(url).pathname)).status, 200, url);
  // Panelės sąraše – tie patys veikiantys adresai
  assert.match(await (await get('/valdymas/nuotraukos', cookie)).text(), new RegExp(`src="http://panele\\.test/viesa/nuotraukos/${p.raktas}-maza\\.webp"`));
  assert.equal(readdirSync(join(dataDir, 'laukia')).length, 0, 'laukiančių aplankas išvalytas');
  const file = readFileSync(join(dataDir, 'viesa/nuotraukos', `${p.raktas}.webp`));
  assert.equal((await sharp(file).metadata()).format, 'webp');

  // Ištrynus dingsta iš galerijos ir saugyklos
  await post(`/valdymas/nuotraukos/${p.id}/istrinti`, new URLSearchParams({ _csrf: csrf }), cookie);
  assert.ok(!manifest().photos.some((x) => x.id === p.id));
  assert.ok(!existsSync(join(dataDir, 'viesa/nuotraukos', `${p.raktas}.webp`)));
});

test('atmesta lankytojo nuotrauka ištrinama', async () => {
  await post('/siusti/', photoForm({ tema_id: theme('ziema'), autorius: 'Atmestas', sutikimas: '1' }));
  const p = db.prepare("SELECT * FROM nuotraukos WHERE autorius = 'Atmestas'").get();
  const { cookie, csrf } = await login('ruta', 'labai-slaptas-2');
  await post(`/valdymas/nuotraukos/${p.id}/atmesti`, new URLSearchParams({ _csrf: csrf }), cookie);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM nuotraukos WHERE id = ?').get(p.id).n, 0);
  assert.ok(!existsSync(join(dataDir, 'laukia', `${p.raktas}.webp`)));
});

test('panelėje įkeltos nuotraukos rodomos iš karto; blogas failas – aiški klaida', async () => {
  const { cookie, csrf } = await login('savininkas', 'labai-slaptas-1');
  const fd = photoForm({ _csrf: csrf, tema_id: theme('ziema'), autorius: 'Aldas' });
  fd.append('nuotraukos', new Blob([Buffer.from('ne nuotrauka')], { type: 'image/jpeg' }), 'blogas.jpg');
  const res = await post('/valdymas/ikelti', fd, cookie);
  assert.equal(res.status, 400);
  assert.match(await res.text(), /Įkelta: 1\. Neįkelta: blogas\.jpg/);
  assert.ok(manifest().photos.some((x) => x.theme === 'ziema' && x.author === 'Aldas'));
});

test('be aprašymo jį parašo DI (nuotrauka su sulietais veidais); parašytas aprašymas nekeičiamas', async () => {
  const { cookie, csrf } = await login('savininkas', 'labai-slaptas-1');
  aiCalls.length = 0;
  assert.equal((await post('/valdymas/ikelti', photoForm({ _csrf: csrf, tema_id: theme('vasara'), autorius: 'DI testas' }), cookie)).status, 303);
  assert.equal(db.prepare("SELECT aprasymas FROM nuotraukos WHERE autorius = 'DI testas'").get().aprasymas, 'Žmonės prie upės');
  assert.equal(aiCalls.length, 1);
  const img = Buffer.from(aiCalls[0].contents[0].parts[0].inline_data.data, 'base64');
  const meta = await sharp(img).metadata();
  assert.equal(meta.format, 'jpeg');
  assert.ok(Math.max(meta.width, meta.height) <= 1024 && !meta.exif, 'DI gauna mažą JPEG be EXIF');

  assert.equal((await post('/valdymas/ikelti', photoForm({ _csrf: csrf, tema_id: theme('vasara'), autorius: 'Savas', aprasymas: 'Mano tekstas' }), cookie)).status, 303);
  assert.equal(db.prepare("SELECT aprasymas FROM nuotraukos WHERE autorius = 'Savas'").get().aprasymas, 'Mano tekstas');
  assert.equal(aiCalls.length, 1);
  const form = await (await get('/valdymas/ikelti', cookie)).text();
  assert.match(form, /Jei paliksite tuščią/);
  assert.match(form, /<select name="tema_id"><option value="">Parinkti automatiškai<\/option>/);
  assert.match(form, /class="previews"/);

  // Be temos – temą parenka DI
  aiCalls.length = 0;
  assert.equal((await post('/valdymas/ikelti', photoForm({ _csrf: csrf, tema_id: '', autorius: 'Be temos', aprasymas: 'Savas tekstas' }), cookie)).status, 303);
  const row = db.prepare("SELECT n.aprasymas, t.slug FROM nuotraukos n JOIN temos t ON t.id = n.tema_id WHERE n.autorius = 'Be temos'").get();
  assert.deepEqual({ ...row }, { aprasymas: 'Savas tekstas', slug: 'gamta-ir-neris' });
  assert.equal(aiCalls.length, 1);
});

test('autorius: siūlomi anksčiau naudoti autoriai, prisimenamas paskutinis pasirinktas; aprašymas iki 200 ženklų', async () => {
  const { cookie, csrf } = await login('ruta', 'labai-slaptas-2');
  // Pirmą kartą – paties keliančiojo vardas
  let form = await (await get('/valdymas/ikelti', cookie)).text();
  assert.match(form, /<input name="autorius" maxlength="60" required value="Rūta" list="autoriai" autocomplete="off">/);
  assert.match(form, /<input name="aprasymas" maxlength="200"/);
  // Įkelia kito žmogaus nuotrauką – kitą kartą autorius jau įrašytas, o sąraše siūlomas
  const long = 'Lietuvos triatlono taurės III etapo varžybos („Jonavos triatlonas“), vykusios 2021 m. liepos 17 d. prie Joninių (Varnutės I) tvenkinio';
  assert.equal((await post('/valdymas/ikelti', photoForm({ _csrf: csrf, tema_id: theme('vasara'), autorius: 'Aidas U.', aprasymas: long }), cookie)).status, 303);
  assert.equal(db.prepare("SELECT aprasymas FROM nuotraukos WHERE autorius = 'Aidas U.' ORDER BY id DESC").get().aprasymas, long);
  form = await (await get('/valdymas/ikelti', cookie)).text();
  assert.match(form, /<input name="autorius" maxlength="60" required value="Aidas U\." list="autoriai"/);
  const list = form.match(/<datalist id="autoriai">([\s\S]*?)<\/datalist>/)[1];
  assert.match(list, /<option value="Aidas U\.">/);
  assert.match(list, /<option value="Rūta">/); // savo vardas visada sąraše
  // Kitas vartotojas prisimena savo pasirinkimą, ne Rūtos
  const own = await login('savininkas', 'labai-slaptas-1');
  assert.doesNotMatch(await (await get('/valdymas/ikelti', own.cookie)).text(), /required value="Aidas U\."/);
  // Taisant rodomą nuotrauką – irgi siūlomi autoriai
  assert.match(await (await get('/valdymas/nuotraukos', cookie)).text(), /<datalist id="autoriai">[\s\S]*?<option value="Aidas U\.">/);
});

test('suspaudimas: po įkėlimo matyti, kiek sumažėjo (bendrai ir prie kiekvienos nuotraukos)', async () => {
  const { cookie, csrf } = await login('savininkas', 'labai-slaptas-1');
  const res = await post('/valdymas/ikelti', photoForm({ _csrf: csrf, tema_id: theme('vasara'), autorius: 'Dydžio testas', aprasymas: 'x' }), cookie);
  assert.equal(res.status, 303);
  const row = db.prepare("SELECT id, dydis_pries, dydis_po FROM nuotraukos WHERE autorius = 'Dydžio testas'").get();
  assert.equal(row.dydis_pries, CREW.length);
  assert.ok(row.dydis_po > 0);
  const loc = res.headers.get('location');
  assert.match(loc, new RegExp(`^/valdymas/nuotraukos\\?ok=ikelta&n=1&pries=${CREW.length}&po=${row.dydis_po}$`));
  const page = await (await get(loc, cookie)).text();
  assert.match(page, /Įkelta 1 nuotrauka: [\d,]+ (KB|MB) → [\d,]+ (KB|MB)( \(sutaupyta \d+ %\)| \(dydis nepakito\))\. Nuotraukos jau rodomos svetainėje/);
  assert.match(page, new RegExp(`<p class="ph__size" title="Originalas → svetainėje \\(WebP\\)">[\\d,]+ (KB|MB) → [\\d,]+ (KB|MB)`));
  // Netinkami skaičiai adrese – tik įprastas pranešimas
  assert.match(await (await get('/valdymas/nuotraukos?ok=ikelta&n=x&pries=-5&po=1', cookie)).text(), /Nuotraukos įkeltos ir jau rodomos svetainėje/);
});

test('naujienų tema: pasirenkama įkeliant ir taisant, patenka į galerija.json; netinkama – ignoruojama', async () => {
  const { cookie, csrf } = await login('savininkas', 'labai-slaptas-1');
  let form = await (await get('/valdymas/ikelti', cookie)).text();
  assert.match(form, /<select name="naujienu_tema"><option value="">Nenaudoti prie naujienų<\/option>[\s\S]*?<option value="sveikata">🩺 Sveikata<\/option>/);
  assert.equal((await post('/valdymas/ikelti', photoForm({ _csrf: csrf, tema_id: theme('vasara'), autorius: 'Temų testas', aprasymas: 'Ligoninė', naujienu_tema: 'sveikata' }), cookie)).status, 303);
  const row = db.prepare("SELECT id, naujienu_tema FROM nuotraukos WHERE autorius = 'Temų testas'").get();
  assert.equal(row.naujienu_tema, 'sveikata');
  assert.equal(manifest().photos.find((x) => x.id === row.id).news, 'sveikata');
  // Kortelėje matyti, prie kokių naujienų rodoma
  assert.match(await (await get('/valdymas/nuotraukos', cookie)).text(), /Prie naujienų: 🩺 Sveikata/);
  // Taisant – pakeičiama; netinkama reikšmė – tuščia
  const fix = (v) => post(`/valdymas/nuotraukos/${row.id}/taisyti`, new URLSearchParams({ _csrf: csrf, autorius: 'Temų testas', aprasymas: 'Ligoninė', tema_id: theme('vasara'), naujienu_tema: v }), cookie);
  assert.equal((await fix('pinigai')).status, 303);
  assert.equal(manifest().photos.find((x) => x.id === row.id).news, 'pinigai');
  await fix('<script>');
  assert.equal(db.prepare('SELECT naujienu_tema FROM nuotraukos WHERE id = ?').get(row.id).naujienu_tema, '');
  assert.equal(manifest().photos.find((x) => x.id === row.id).news, undefined);
});

test('„Tik prie naujienų“: pažymėta iš karto, galerija.json gauna newsOnly tik kai yra naujienų tema', async () => {
  const { cookie, csrf } = await login('savininkas', 'labai-slaptas-1');
  const form = await (await get('/valdymas/ikelti', cookie)).text();
  assert.match(form, /<input type="checkbox" name="tik_naujienoms" value="1" checked> Tik prie naujienų – nerodyti galerijoje/);
  await post('/valdymas/ikelti', photoForm({ _csrf: csrf, tema_id: theme('vasara'), autorius: 'Eurai', aprasymas: 'Eurai', naujienu_tema: 'pinigai', tik_naujienoms: '1' }), cookie);
  await post('/valdymas/ikelti', photoForm({ _csrf: csrf, tema_id: theme('vasara'), autorius: 'Neris', aprasymas: 'Neris', naujienu_tema: 'gamta' }), cookie);
  await post('/valdymas/ikelti', photoForm({ _csrf: csrf, tema_id: theme('vasara'), autorius: 'Be temos', aprasymas: 'x', tik_naujienoms: '1' }), cookie);
  const m = (author) => manifest().photos.find((x) => x.author === author);
  assert.equal(m('Eurai').newsOnly, true);
  assert.equal(m('Neris').newsOnly, undefined); // varnelė nuimta – rodoma ir galerijoje
  assert.equal(m('Be temos').newsOnly, undefined); // be naujienų temos varnelė nieko nereiškia
  // „Tik prie naujienų“ – tai iliustracija: rodoma skyriuje „Iliustracijos“, ne tarp galerijos nuotraukų
  assert.doesNotMatch(await (await get('/valdymas/nuotraukos', cookie)).text(), />Eurai</);
  assert.match(await (await get('/valdymas/iliustracijos', cookie)).text(), /<p class="ph__size">Eurai<\/p>/);
  // Taisant – varnelę galima nuimti
  const id = db.prepare("SELECT id FROM nuotraukos WHERE autorius = 'Eurai'").get().id;
  await post(`/valdymas/nuotraukos/${id}/taisyti`, new URLSearchParams({ _csrf: csrf, autorius: 'Eurai', aprasymas: 'Eurai', tema_id: theme('vasara'), naujienu_tema: 'pinigai' }), cookie);
  assert.equal(m('Eurai').newsOnly, undefined);
});

test('įkėlimas be CSRF žetono atmetamas', async () => {
  const { cookie } = await login('savininkas', 'labai-slaptas-1');
  const fd = photoForm({ tema_id: theme('ziema'), autorius: 'X' }, null);
  fd.append('nuotraukos', new Blob([CREW], { type: 'image/jpeg' }), 'a.jpg');
  assert.equal((await post('/valdymas/ikelti', fd, cookie)).status, 403);
});

test('gamyboje prisijungti per HTTP neleidžiama', async () => {
  const made = createApp({ dataDir: mkdtempSync(join(tmpdir(), 'panele-')), publicUrl: 'http://x', siteUrl: 'http://y', production: true });
  const s = made.app.listen(0);
  const res = await fetch(`http://127.0.0.1:${s.address().port}/valdymas/prisijungti`, { method: 'POST', body: new URLSearchParams({ prisijungimas: 'a', slaptazodis: 'b' }) });
  s.close();
  assert.equal(res.status, 403);
  assert.match(await res.text(), /tik per saugų ryšį/);
});

async function shownPhoto(author) {
  const { cookie, csrf } = await login('savininkas', 'labai-slaptas-1');
  const fd = photoForm({ _csrf: csrf, tema_id: theme('vasara'), autorius: author });
  assert.equal((await post('/valdymas/ikelti', fd, cookie)).status, 303);
  return db.prepare('SELECT * FROM nuotraukos WHERE autorius = ? ORDER BY id DESC').get(author);
}

test('pradžios nuotrauką keičia ir redaktorius; galima grąžinti numatytąją; ištrynus nuotrauką grįžta numatytoji', async () => {
  const p = await shownPhoto('Pradžios Autorius');
  const { cookie, csrf } = await login('ruta', 'labai-slaptas-2');
  // Galerijos sąraše mygtuko nebėra – keičiama tik puslapyje „Pradžios nuotrauka“, su patvirtinimu
  assert.doesNotMatch(await (await get('/valdymas/nuotraukos', cookie)).text(), /Rodyti pradžioje/);
  let hero = await (await get('/valdymas/pradzia', cookie)).text();
  assert.match(hero, /Dabar rodoma numatytoji/);
  assert.match(hero, new RegExp(`action="/valdymas/nuotraukos/${p.id}/pradzioje"[\\s\\S]*?data-confirm="Rodyti šią nuotrauką svetainės pradžioje\\?`));
  assert.equal((await post(`/valdymas/nuotraukos/${p.id}/pradzioje`, new URLSearchParams({}), cookie)).status, 403); // be CSRF
  const set = await post(`/valdymas/nuotraukos/${p.id}/pradzioje`, new URLSearchParams({ _csrf: csrf }), cookie);
  assert.equal(set.status, 303);
  assert.equal(set.headers.get('location'), '/valdymas/pradzia?ok=pradzia');
  const h = manifest().hero;
  assert.equal(h.id, p.id);
  assert.equal(h.author, 'Pradžios Autorius');
  assert.match(h.src, new RegExp(`nuotraukos/${p.raktas}\\.webp$`));
  assert.equal(h.w, p.plotis);
  hero = await (await get('/valdymas/pradzia', cookie)).text();
  assert.match(hero, new RegExp(`<figure class="hero-now">[\\s\\S]*?${p.raktas}\\.webp`), 'dabartinė – didelė, viršuje');
  assert.match(hero, /data-confirm="Grąžinti numatytąją pradžios nuotrauką \(tvenkinys\)\?"/);
  assert.match(await (await get('/valdymas/nuotraukos', cookie)).text(), /Rodoma pradžioje/);
  // Trinant pradžios nuotrauką – perspėjama
  assert.match(await (await get('/valdymas/nuotraukos', cookie)).text(), /data-confirm="Ši nuotrauka rodoma svetainės pradžioje\. Ištrinti\?/);

  assert.equal((await post('/valdymas/pradzia/numatyta', new URLSearchParams({ _csrf: csrf }), cookie)).status, 303);
  assert.equal(manifest().hero, undefined);

  await post(`/valdymas/nuotraukos/${p.id}/pradzioje`, new URLSearchParams({ _csrf: csrf }), cookie);
  await post(`/valdymas/nuotraukos/${p.id}/istrinti`, new URLSearchParams({ _csrf: csrf }), cookie);
  assert.equal(manifest().hero, undefined);
});

test('redaktorius priskiria nuotrauką kavinei ar barui; nežinoma vieta neišsaugoma; galima nuimti', async () => {
  const p = await shownPhoto('Kavinės Autorius');
  const { cookie, csrf } = await login('ruta', 'labai-slaptas-2');
  const page = await (await get('/valdymas/nuotraukos', cookie)).text();
  assert.match(page, /<select name="vieta"/);
  assert.match(page, /<option value="kavine-upe">Kavinė „Upė“ \(Kavinė\)<\/option>/);
  const fix = (vieta) => post(`/valdymas/nuotraukos/${p.id}/taisyti`, new URLSearchParams({ _csrf: csrf, autorius: 'Kavinės Autorius', tema_id: theme('vasara'), vieta }), cookie);
  const placeOf = () => manifest().photos.find((x) => x.id === p.id).place;
  assert.equal((await fix('alaus-savanoriai')).status, 303);
  assert.equal(placeOf(), 'alaus-savanoriai');
  assert.match(await (await get('/valdymas/nuotraukos', cookie)).text(), /Rodoma kortelėje: Alaus savanoriai/);
  await fix('nera-tokios');
  assert.equal(placeOf(), undefined);
  await fix('alaus-savanoriai');
  await fix('');
  assert.equal(placeOf(), undefined);
});

test('redaktorius pataiso rodomos nuotraukos autorių, aprašymą ir temą; tuščias autorius neleidžiamas', async () => {
  const p = await shownPhoto('Senas Autorius');
  const { cookie, csrf } = await login('ruta', 'labai-slaptas-2');
  const fix = (f) => post(`/valdymas/nuotraukos/${p.id}/taisyti`, new URLSearchParams({ _csrf: csrf, ...f }), cookie);
  assert.equal((await fix({ autorius: 'Naujas Autorius', aprasymas: 'Neris rudenį', tema_id: theme('ruduo') })).status, 303);
  const m = manifest().photos.find((x) => x.id === p.id);
  assert.deepEqual([m.author, m.caption, m.theme], ['Naujas Autorius', 'Neris rudenį', 'ruduo']);
  // Aprašymas taisomas keliose eilutėse
  assert.match(await (await get('/valdymas/nuotraukos', cookie)).text(), /<textarea name="aprasymas" maxlength="200" rows="4">Neris rudenį<\/textarea>/);

  const bad = await fix({ autorius: '  ', aprasymas: 'x', tema_id: theme('ruduo') });
  assert.equal(bad.status, 303);
  assert.match(bad.headers.get('location'), /klaida=autorius/);
  assert.equal(manifest().photos.find((x) => x.id === p.id).author, 'Naujas Autorius');
});

test('Iliustracijos naujienoms: įkeliamos su tema ir raktažodžiais (tik prie naujienų), taisomos, patikra pagal antraštę', async () => {
  const { cookie, csrf } = await login('ruta', 'labai-slaptas-2');
  const page = await (await get('/valdymas/iliustracijos', cookie)).text();
  assert.match(page, /<h1>Iliustracijos naujienoms<\/h1>/);
  assert.match(page, /<a href="\/valdymas\/iliustracijos" aria-current="page">Iliustracijos<\/a>/);
  assert.match(page, /name="raktazodziai"/);
  // Be naujienų temos – neleidžiama
  const noTopic = await post('/valdymas/iliustracijos', photoForm({ _csrf: csrf, autorius: 'EMotography', raktazodziai: 'girtas' }), cookie);
  assert.equal(noTopic.status, 400);
  assert.match(await noTopic.text(), /Pasirinkite naujienų temą/);
  // Įkeliama: tema, raktažodžiai, autorius; visada „tik prie naujienų“, veidai sulieti
  assert.equal((await post('/valdymas/iliustracijos', photoForm({ _csrf: csrf, autorius: 'EMotography', naujienu_tema: 'ivykiai', raktazodziai: 'Girtas, promilės' }), cookie)).status, 303);
  const row = db.prepare("SELECT * FROM nuotraukos WHERE autorius = 'EMotography'").get();
  assert.equal(row.naujienu_tema, 'ivykiai');
  assert.equal(row.tik_naujienoms, 1);
  assert.equal(row.raktazodziai, 'girtas, promilės');
  assert.ok(row.veidai > 0);
  const m = () => manifest().photos.find((x) => x.id === row.id);
  assert.deepEqual(m().keywords, ['girtas', 'promilės']);
  assert.equal(m().newsOnly, true);
  // Sąraše – su raktažodžiais
  assert.match(await (await get('/valdymas/iliustracijos', cookie)).text(), /value="girtas, promilės"/);
  // Taisoma
  assert.equal((await post(`/valdymas/iliustracijos/${row.id}`, new URLSearchParams({ _csrf: csrf, naujienu_tema: 'ivykiai', raktazodziai: 'alkotesteris; neblaivus' }), cookie)).status, 303);
  assert.deepEqual(m().keywords, ['alkotesteris', 'neblaivus']);
  // Patikra: antraštė → kuri nuotrauka bus parinkta
  const check = await (await get(`/valdymas/iliustracijos?antraste=${encodeURIComponent('Sulaikytas neblaivus vairuotojas')}`, cookie)).text();
  assert.match(check, new RegExp(`Bus rodoma:[\\s\\S]*?data-id="${row.id}"`));
  const none = await (await get(`/valdymas/iliustracijos?antraste=${encodeURIComponent('Mokykloje nauji suolai')}`, cookie)).text();
  assert.match(none, /Raktažodžių nėra – bus rodoma temos nuotrauka arba kortelė/);
});

test('sulieti sritį: nauja nuotrauka (naujas raktas), sena ištrinama, galerija.json atnaujinama; blogi duomenys – klaida', async () => {
  const { cookie, csrf } = await login('ruta', 'labai-slaptas-2');
  await post('/valdymas/iliustracijos', photoForm({ _csrf: csrf, autorius: 'Numeriai', naujienu_tema: 'keliai', raktazodziai: 'eismas' }), cookie);
  const row = db.prepare("SELECT * FROM nuotraukos WHERE autorius = 'Numeriai'").get();
  const old = join(dataDir, 'viesa/nuotraukos', `${row.raktas}.webp`);
  assert.ok(existsSync(old));
  // Iliustracijų puslapyje – mygtukas su nuotraukos adresu
  assert.match(await (await get('/valdymas/iliustracijos', cookie)).text(), new RegExp(`data-blur="/valdymas/nuotraukos/${row.id}/sulieti" data-src="[^"]*${row.raktas}\\.webp"`));
  const blur = (areas, c = csrf) => post(`/valdymas/nuotraukos/${row.id}/sulieti`, new URLSearchParams({ _csrf: c, sritys: JSON.stringify(areas) }), cookie);
  assert.equal((await blur([])).status, 400);
  assert.equal((await blur([{ x: 0.1, y: 0.1, w: 0.2, h: 0.2 }], 'blogas')).status, 403);
  const res = await blur([{ x: 0.1, y: 0.1, w: 0.2, h: 0.2 }]);
  assert.equal(res.status, 303);
  const after = db.prepare('SELECT raktas FROM nuotraukos WHERE id = ?').get(row.id).raktas;
  assert.notEqual(after, row.raktas);
  assert.ok(!existsSync(old));
  assert.ok(existsSync(join(dataDir, 'viesa/nuotraukos', `${after}.webp`)));
  assert.ok(existsSync(join(dataDir, 'viesa/nuotraukos', `${after}-maza.webp`)));
  assert.ok(manifest().photos.find((x) => x.id === row.id).src.includes(after));
});

test('pradžios ekranas: plytelės (pirma – „Įkelti nuotraukas“), skaičiai; meniu telpa telefone', async () => {
  const { cookie } = await login('ruta', 'labai-slaptas-2');
  const page = await (await get('/valdymas/', cookie)).text();
  const tiles = page.match(/<ul class="tiles">([\s\S]*?)<\/ul>/)?.[1] ?? '';
  const hrefs = [...tiles.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(hrefs, ['/valdymas/ikelti', '/valdymas/pradzia', '/valdymas/nuotraukos', '/valdymas/iliustracijos', '/valdymas/vietos', '/valdymas/renginiai']);
  assert.match(tiles, /Įkelti nuotraukas/);
  assert.match(tiles, /class="tile__n">\d+</, 'rodomas kiekis');
  // Meniu: telefone – mygtukas „Meniu“, kompiuteryje – visas sąrašas
  assert.match(page, /<button class="bar__menu" type="button" aria-expanded="false" aria-controls="meniu">Meniu<\/button>/);
  assert.match(page, /<nav id="meniu"/);
  // Retesni puslapiai – po plytelėmis
  assert.match(page, /href="\/valdymas\/temos"[\s\S]*href="\/valdymas\/slaptazodis"/);
});

test('iliustracijos ir galerija atskirai: įkelta per „Iliustracijos“ nerodoma „Nuotraukose“ ir negali būti pradžioje', async () => {
  const { cookie, csrf } = await login('savininkas', 'labai-slaptas-1');
  const fd = photoForm({ _csrf: csrf, naujienu_tema: 'ivykiai', autorius: 'Atskiras Autorius' });
  assert.equal((await post('/valdymas/iliustracijos', fd, cookie)).status, 303);
  const il = db.prepare("SELECT * FROM nuotraukos WHERE autorius = 'Atskiras Autorius'").get();
  assert.doesNotMatch(await (await get('/valdymas/nuotraukos', cookie)).text(), new RegExp(il.raktas));
  assert.doesNotMatch(await (await get('/valdymas/pradzia', cookie)).text(), new RegExp(il.raktas));
  assert.equal((await post(`/valdymas/nuotraukos/${il.id}/pradzioje`, new URLSearchParams({ _csrf: csrf }), cookie)).headers.get('location'), '/valdymas/pradzia');
  assert.notEqual(manifest().hero?.id, il.id);
});

test('panelės CSS ir JS – su turinio atspaudu (?v=), kad po atnaujinimo nebūtų rodomas senas dizainas', async () => {
  const page = await (await get('/valdymas/prisijungti')).text();
  assert.match(page, /href="\/valdymas\/static\/panele\.css\?v=[0-9a-f]{10}"/);
  assert.match(page, /src="\/valdymas\/static\/panele\.js\?v=[0-9a-f]{10}"/);
});

test('nuotraukos rikiuojamos pagal fotografavimo datą (EXIF): naujausios priekyje, seniausios gale; be datos – pagal įkėlimą; datą galima pataisyti', async () => {
  const { cookie, csrf } = await login('savininkas', 'labai-slaptas-1');
  const shot = (date) => sharp(CREW).withExif({ IFD2: { DateTimeOriginal: date } }).jpeg().toBuffer();
  const up = async (author, file) => assert.equal((await post('/valdymas/ikelti', photoForm({ _csrf: csrf, tema_id: theme('vasara'), autorius: author, aprasymas: author }, file), cookie)).status, 303);
  await up('Seniausia 2019', await shot('2019:05:01 12:00:00'));
  await up('Naujausia 2026', await shot('2026:11:30 18:30:00'));
  await up('Be datos', CREW);
  const row = (a) => db.prepare('SELECT * FROM nuotraukos WHERE autorius = ?').get(a);
  assert.equal(row('Seniausia 2019').fotografuota, '2019-05-01T12:00:00');
  assert.equal(row('Be datos').fotografuota, '');
  // Be EXIF, bet aprašyme yra data – imama iš aprašymo
  await post('/valdymas/ikelti', photoForm({ _csrf: csrf, tema_id: theme('vasara'), autorius: 'Iš aprašymo', aprasymas: 'Neris, 2020 m. gegužė' }), cookie);
  assert.equal(row('Iš aprašymo').fotografuota, '2020-05-01');
  // Svetainė (galerija.json) ir panelė – ta pati tvarka
  const order = manifest().photos.map((p) => p.author);
  assert.ok(order.indexOf('Be datos') < order.indexOf('Naujausia 2026') && order.indexOf('Naujausia 2026') < order.indexOf('Seniausia 2019'), order.join(' | '));
  assert.equal(manifest().photos.find((p) => p.author === 'Seniausia 2019').date, '2019-05-01');
  const page = await (await get('/valdymas/nuotraukos', cookie)).text();
  assert.ok(page.indexOf('Naujausia 2026') < page.indexOf('Seniausia 2019'));
  assert.match(page, /<input type="date" name="fotografuota" value="2019-05-01"/);
  // Taisant: ta pati diena – laikas išlieka; kita diena – pakeičiama; netinkama – nekeičiama; tuščia – išvaloma
  const fix = (a, f) => post(`/valdymas/nuotraukos/${row(a).id}/taisyti`, new URLSearchParams({ _csrf: csrf, autorius: a, tema_id: theme('vasara'), fotografuota: f }), cookie);
  await fix('Seniausia 2019', '2019-05-01');
  assert.equal(row('Seniausia 2019').fotografuota, '2019-05-01T12:00:00');
  await fix('Seniausia 2019', '2018-03-02');
  assert.equal(row('Seniausia 2019').fotografuota, '2018-03-02');
  await fix('Seniausia 2019', 'vakar');
  assert.equal(row('Seniausia 2019').fotografuota, '2018-03-02');
  await fix('Seniausia 2019', '');
  assert.equal(row('Seniausia 2019').fotografuota, '');
});

test('vietos: kiekviena vieta su nuotraukomis ir skaičiumi, kas rodoma svetainėje; pridėti – vieta jau pažymėta; nuotrauką galima priskirti ir lankytinai vietai', async () => {
  const { cookie, csrf } = await login('ruta', 'labai-slaptas-2');
  let page = await (await get('/valdymas/vietos', cookie)).text();
  const card = (key) => page.match(new RegExp(`<li class="vt[^"]*" id="v-${key}">[\\s\\S]*?</li>\\s*(?=<li class="vt[ "]|</ul>)`))?.[0] ?? '';
  assert.match(page, /<h2[^>]*>Lankytinos vietos/);
  assert.match(page, /<h2[^>]*>Kavinės ir restoranai/);
  assert.match(page, /Be nuotraukų: \d+ iš \d+/);
  // Be nuotraukos: ženkliukas ir mygtukas su pažymėta vieta
  assert.match(card('ramybes-skveras'), /class="vt__n">0</);
  assert.match(card('ramybes-skveras'), /class="vt__ic"[^>]*>📍</); // kaip svetainėje – ženkliukas
  assert.match(page, /<li class="vt vt--empty" id="v-ramybes-skveras">/);
  assert.match(page, /Be nuotraukos svetainėje rodomas ženkliukas 📍/); // paaiškinimas – vieną kartą
  assert.match(card('ramybes-skveras'), /href="\/valdymas\/ikelti\?vieta=ramybes-skveras"/);
  assert.match(card('kavine-upe'), /class="vt__ic"[^>]*>🍽️</);
  // Sava (svetainės) nuotrauka – rodoma
  assert.match(card('joniniu-slenis'), /src="https:\/\/svetaine\.test\/img\/vietos\/joniniu-slenis\.webp"/);
  assert.match(card('joniniu-slenis'), /class="vt__n">1</);
  assert.match(card('joniniu-slenis'), /<li class="is-shown">[\s\S]*?Rodoma prie vietos/);
  assert.doesNotMatch(card('joniniu-slenis'), /Galerijoje/); // sava (Wikimedia) nuotrauka galerijoje nerodoma
  // Svetainės nuotraukas panelė gali rodyti (saugumo taisyklė leidžia svetainės adresą)
  assert.match((await get('/valdymas/vietos', cookie)).headers.get('content-security-policy'), /img-src [^;]*https:\/\/svetaine\.test/);
  // Be nuotraukų – sąrašo viršuje
  assert.ok(page.indexOf('id="v-ramybes-skveras"') < page.indexOf('id="v-joniniu-slenis"'));

  // Įkėlimo forma: vieta jau pažymėta
  const form = await (await get('/valdymas/ikelti?vieta=ramybes-skveras', cookie)).text();
  assert.match(form, /<option value="ramybes-skveras" selected>Ramybės skveras/);
  assert.match(form, /<optgroup label="Kavinės ir restoranai">/);
  const res = await post('/valdymas/ikelti', photoForm({ _csrf: csrf, tema_id: theme('vasara'), autorius: 'Vietų Autorius', aprasymas: 'Skveras', vieta: 'ramybes-skveras' }), cookie);
  assert.equal(res.status, 303);
  assert.match(res.headers.get('location'), /^\/valdymas\/vietos\?ok=ikelta&n=1&[^#]*#v-ramybes-skveras$/);
  const row = db.prepare("SELECT * FROM nuotraukos WHERE autorius = 'Vietų Autorius'").get();
  assert.equal(row.vieta, 'ramybes-skveras');
  assert.equal(manifest().photos.find((x) => x.id === row.id).place, 'ramybes-skveras');
  page = await (await get('/valdymas/vietos', cookie)).text();
  assert.match(card('ramybes-skveras'), /class="vt__n">1</);
  assert.match(card('ramybes-skveras'), new RegExp(`src="http://panele\\.test/viesa/nuotraukos/${row.raktas}-maza\\.webp"`));
  assert.match(card('ramybes-skveras'), /<li class="is-shown">[\s\S]*?Rodoma prie vietos/);
  assert.match(card('ramybes-skveras'), /Galerijoje/); // panelės nuotrauka – ir galerijoje
  // Antra nuotrauka: pirmoji lieka pažymėta, antroji – tik galerijoje
  await post('/valdymas/ikelti', photoForm({ _csrf: csrf, tema_id: theme('vasara'), autorius: 'Antra Vieta', aprasymas: 'Skveras 2', vieta: 'joniniu-slenis' }), cookie);
  page = await (await get('/valdymas/vietos', cookie)).text();
  assert.match(card('joniniu-slenis'), /class="vt__n">2</);
  assert.equal((card('joniniu-slenis').match(/Rodoma prie vietos/g) ?? []).length, 1);
  assert.match(card('joniniu-slenis'), /<li>[\s\S]*?Galerijoje[\s\S]*?Antra Vieta/);
  // Nežinoma vieta – neišsaugoma
  await post('/valdymas/ikelti', photoForm({ _csrf: csrf, tema_id: theme('vasara'), autorius: 'Blogos Vietos', aprasymas: 'x', vieta: 'nera-tokios' }), cookie);
  assert.equal(db.prepare("SELECT vieta FROM nuotraukos WHERE autorius = 'Blogos Vietos'").get().vieta, '');
  // Taisant – lankytina vieta taip pat siūloma
  assert.match(await (await get('/valdymas/nuotraukos', cookie)).text(), /<option value="joniniu-slenis">Joninių slėnis/);
});

test('temos: skaičiuojamos tik galerijos nuotraukos; tvarka – rodyklėmis; pervadinti; ištrinti – kai galerijos nuotraukų nėra (iliustracijos perkeliamos)', async () => {
  const { cookie, csrf } = await login('savininkas', 'labai-slaptas-1');
  // Iliustracija patenka į pirmą temą, bet jos skaičiuje neturi būti
  assert.equal((await post('/valdymas/iliustracijos', photoForm({ _csrf: csrf, naujienu_tema: 'keliai', autorius: 'Temų Iliustracija' }), cookie)).status, 303);
  const ill = db.prepare("SELECT * FROM nuotraukos WHERE autorius = 'Temų Iliustracija'").get();
  const first = db.prepare('SELECT * FROM temos ORDER BY eile, pavadinimas LIMIT 1').get();
  assert.equal(ill.tema_id, first.id);
  const gallery = db.prepare("SELECT COUNT(*) n FROM nuotraukos n WHERE tema_id = ? AND busena = 'rodoma' AND NOT (n.tik_naujienoms = 1 AND n.naujienu_tema != '')").get(first.id).n;
  let page = await (await get('/valdymas/temos', cookie)).text();
  const row = (slug) => page.match(new RegExp(`<li class="th" id="t-${slug}">[\\s\\S]*?</li>\\s*(?=<li class="th"|</ol>)`))?.[0] ?? '';
  assert.match(row(first.slug), new RegExp(`class="th__n">${gallery} nuotr\\.<`));
  assert.doesNotMatch(page, /name="eile"/, 'skaičių „Eilė“ nebėra');
  assert.match(page, /<form method="post" action="\/valdymas\/temos" class="[^"]*"[\s\S]*?Pridėti temą/);
  // Pirma tema – be „▲“, paskutinė – be „▼“
  assert.doesNotMatch(row(first.slug), /value="aukstyn"/);
  assert.match(row(first.slug), /value="zemyn"/);
  // Nauja tema – pabaigoje; pakeliama aukštyn
  await post('/valdymas/temos', new URLSearchParams({ pavadinimas: 'Bandomoji', _csrf: csrf }), cookie);
  const id = theme('bandomoji');
  const order = () => db.prepare('SELECT slug FROM temos ORDER BY eile, pavadinimas').all().map((t) => t.slug);
  assert.equal(order().at(-1), 'bandomoji');
  const before = order().at(-2);
  assert.equal((await post(`/valdymas/temos/${id}/perkelti`, new URLSearchParams({ _csrf: csrf, kryptis: 'aukstyn' }), cookie)).status, 303);
  assert.deepEqual(order().slice(-2), ['bandomoji', before]);
  await post(`/valdymas/temos/${id}/perkelti`, new URLSearchParams({ _csrf: csrf, kryptis: 'zemyn' }), cookie);
  assert.equal(order().at(-1), 'bandomoji');
  // Tuščia tema – „Ištrinti“ yra ir svetainėje nerodoma; tema su galerijos nuotraukomis – „Ištrinti“ nėra
  page = await (await get('/valdymas/temos', cookie)).text();
  assert.match(row('bandomoji'), /Ištrinti/);
  assert.match(row('bandomoji'), /Svetainėje nerodoma – tuščia/);
  assert.doesNotMatch(row('vasara'), />Ištrinti</);
  // Tema, kurioje tik iliustracija: ištrinama, iliustracija perkeliama į kitą temą
  db.prepare('UPDATE nuotraukos SET tema_id = ? WHERE id = ?').run(id, ill.id);
  await post(`/valdymas/temos/${id}/istrinti`, new URLSearchParams({ _csrf: csrf }), cookie);
  assert.equal(db.prepare('SELECT 1 FROM temos WHERE id = ?').get(id), undefined);
  const moved = db.prepare('SELECT tema_id FROM nuotraukos WHERE id = ?').get(ill.id);
  assert.ok(moved && moved.tema_id !== id, 'iliustracija liko, tik kitoje temoje');
  // Su galerijos nuotraukomis – neištrinama
  await post(`/valdymas/temos/${theme('vasara')}/istrinti`, new URLSearchParams({ _csrf: csrf }), cookie);
  assert.ok(theme('vasara'));
});

test('iliustracijų puslapis tvarkingas: įkėlimas – sutraukiamas; kiekviena tema – kortelė su skaičiumi ir nuotraukų juosta; „Taisyti“ – išskleidžiamas; tuščia tema – „+ Pridėti“', async () => {
  const { cookie, csrf } = await login('ruta', 'labai-slaptas-2');
  await post('/valdymas/iliustracijos', photoForm({ _csrf: csrf, autorius: 'Tvarkinga', naujienu_tema: 'sportas', raktazodziai: 'stadionas, varžybos' }), cookie);
  let page = await (await get('/valdymas/iliustracijos', cookie)).text();
  assert.match(page, /<details class="card ill__add" id="ikelti">\s*<summary>\+ Įkelti iliustraciją<\/summary>/);
  const topic = (slug) => page.match(new RegExp(`<li class="th" id="it-${slug}">[\\s\\S]*?(?=<li class="th" id="it-|</ol>)`))?.[0] ?? '';
  const n = db.prepare("SELECT COUNT(*) n FROM nuotraukos WHERE naujienu_tema = 'sportas' AND tik_naujienoms = 1 AND busena = 'rodoma'").get().n;
  assert.match(topic('sportas'), new RegExp(`class="th__n">${n} iliustr\\.<`));
  assert.match(topic('sportas'), /<ul class="vt__ph">/);
  assert.match(topic('sportas'), /stadionas, varžybos/);
  assert.match(topic('sportas'), /<details class="ill__edit"><summary>Taisyti<\/summary>/);
  // Tema be iliustracijų – paaiškinimas ir „+ Pridėti“ su pažymėta tema
  const empty = ['svietimas', 'kultura', 'pinigai', 'gamta', 'savivalda', 'jonava'].find((s) => !db.prepare("SELECT 1 FROM nuotraukos WHERE naujienu_tema = ? AND tik_naujienoms = 1").get(s));
  assert.match(topic(empty), /Nėra – prie šios temos naujienų rodoma temos kortelė/);
  assert.match(topic(empty), new RegExp(`href="/valdymas/iliustracijos\\?tema=${empty}#ikelti"`));
  page = await (await get(`/valdymas/iliustracijos?tema=${empty}`, cookie)).text();
  assert.match(page, /<details class="card ill__add" id="ikelti" open>/);
  assert.match(page, new RegExp(`<option value="${empty}" selected>`));
});

test('pradžios nuotrauka: dabar rodoma – su geltonu (oranžiniu) rėmeliu, kaip „Vietose“', () => {
  const css = readFileSync(new URL('../public/panele.css', import.meta.url), 'utf8');
  assert.match(css, /\.hero-now img \{[^}]*border: 4px solid var\(--amber\)/);
});

test('po 10 nesėkmingų bandymų prisijungti blokuojama', async () => {
  for (let i = 0; i < 10; i++) await post('/valdymas/prisijungti', new URLSearchParams({ prisijungimas: 'savininkas', slaptazodis: `blogas${i}` }));
  const res = await post('/valdymas/prisijungti', new URLSearchParams({ prisijungimas: 'savininkas', slaptazodis: 'labai-slaptas-1' }));
  assert.equal(res.status, 429);
});

test('vieša forma numatytai išjungta: /siusti/ nerandama, panelėje nėra laukiančiųjų skilties', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'panele-'));
  const made = createApp({ dataDir: dir, publicUrl: 'http://x', siteUrl: 'http://y', production: false });
  made.db.prepare('INSERT INTO vartotojai (prisijungimas, vardas, slaptazodis, role) VALUES (?, ?, ?, ?)').run('a', 'A', hashPassword('slaptazodis-1'), 'savininkas');
  const s = made.app.listen(0);
  const b = `http://127.0.0.1:${s.address().port}`;
  try {
    assert.equal((await fetch(`${b}/siusti/`)).status, 404);
    assert.equal((await fetch(`${b}/siusti/`, { method: 'POST', body: new FormData() })).status, 404);
    assert.equal((await fetch(`${b}/`, { redirect: 'manual' })).headers.get('location'), '/valdymas/');
    const login = await fetch(`${b}/valdymas/prisijungti`, { method: 'POST', body: new URLSearchParams({ prisijungimas: 'a', slaptazodis: 'slaptazodis-1' }), redirect: 'manual' });
    const page = await (await fetch(`${b}/valdymas/nuotraukos`, { headers: { cookie: login.headers.get('set-cookie').split(';')[0] } })).text();
    assert.doesNotMatch(page, /Laukia patvirtinimo/);
    assert.match(page, /Rodomos svetainėje/);
  } finally {
    s.close();
    rmSync(dir, { recursive: true, force: true });
  }
});


