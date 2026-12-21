import express from 'express';
import multer from 'multer';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, slugify, ltDate } from './db.js';
import { hashPassword, checkPassword, randomPassword, createSession, readSession, endSession, sameToken, limiter, COOKIE } from './auth.js';
import { processPhoto, PhotoError, MAX_BYTES, blurAreas, cleanAreas, encodePhoto } from './images.js';
import { seedIllustrations } from './seed.js';
import { BY_TAKEN } from './gallery.js';
import { jkcImporter, fetchText, fetchBuffer } from './jkcgalerija.js';
import { r2Storage, localStorage } from './storage.js';
import { publish, rebuilder } from './gallery.js';
import * as v from './views.js';
import { foodKey } from '../../src/util.js';
import { captioner, MAX, readExif } from './aprasymas.js';
import { pushRoutes } from './pranesimai.js';
import { eventRoutes, eventFinder } from './renginiai.js';
import { TOPIC_SLUGS, keywordList, pickIllustration } from '../../src/temos.js';

const HERE = fileURLToPath(new URL('.', import.meta.url));

export function createApp(cfg, { verifyTurnstile = turnstileCheck, fetchAi = fetch, findEvents, now } = {}) {
  const db = cfg.db ?? openDb(cfg.dataDir);
  v.setSite(cfg.siteUrl);
  const pendingDir = join(cfg.dataDir, 'laukia');
  const localDir = join(cfg.dataDir, 'viesa');
  mkdirSync(pendingDir, { recursive: true });
  const storage = cfg.storage ?? (cfg.r2 ? r2Storage(cfg.r2) : localStorage(localDir, `${cfg.publicUrl}/viesa`));
  const rebuild = rebuilder(cfg.rebuildCmd, cfg.rebuildCwd);
  const changed = async () => { await publish(db, storage); rebuild(); };
  // Atkūrus nuotraukų datas iš aprašymų – galerija išsiunčiama iš naujo (nauja tvarka svetainėje)
  if (db.datesRestored) setTimeout(() => changed().catch((e) => console.error('Galerija:', e.message)), 5e3).unref?.();
  // Svetainės lankytinos vietos (pavadinimas + koordinatės) – aprašymui pagal nuotraukos vietą
  let sights = [], sightList = [];
  try {
    const all = JSON.parse(readFileSync(cfg.placesFile ?? join(HERE, '../../content/vietos.json'), 'utf8'));
    sights = all.filter((x) => Number.isFinite(x?.lat)).map(({ name, lat, lon }) => ({ name, lat, lon }));
    // Lankytinos vietos panelėje: nuotrauką galima priskirti (raktas – vietos slug)
    sightList = all.filter((x) => /^[a-z0-9-]{1,80}$/.test(x?.slug ?? '') && x.name)
      .map((x) => ({ key: x.slug, name: String(x.name), type: String(x.category ?? ''), kind: 'lankytina', image: x.image?.file ? { file: x.image.file, author: String(x.image.author ?? ''), license: String(x.image.license ?? '') } : null }));
  } catch { /* be vietų */ }
  const describe = captioner({ ...(cfg.gemini ?? {}), places: sights, fetch: fetchAi });
  // Ko autorius nenurodė (aprašymo ar temos), parenka DI arba nuotraukos duomenys. Jei viskas nurodyta – DI nekviečiamas.
  const fill = async (text, theme, p) => {
    const caption = clean(text, MAX);
    if (caption && theme) return { caption, themeId: theme.id };
    const auto = await describe({ ...p, themes: themes() });
    return { caption: caption || clean(auto.caption, MAX), themeId: theme?.id ?? auto.themeId };
  };

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback'); // Caddy tame pačiame serveryje

  // ---------- Saugumo antraštės ----------
  // Paveikslėliai: panelė, saugykla (R2) ir svetainė (lankytinų vietų nuotraukos skyriuje „Vietos“)
  const origin = (url) => { try { return new URL(url).origin; } catch { return ''; } };
  const imgSrc = ["'self'", 'data:', 'blob:', origin(cfg.r2?.publicUrl), origin(cfg.siteUrl)].filter(Boolean).join(' ');
  const csp = [
    "default-src 'self'", `img-src ${imgSrc}`, "style-src 'self'",
    "script-src 'self' https://challenges.cloudflare.com", 'frame-src https://challenges.cloudflare.com',
    "connect-src 'self'", "form-action 'self'", "frame-ancestors 'none'", "base-uri 'none'", "object-src 'none'",
  ].join('; ');
  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy': csp,
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Cross-Origin-Opener-Policy': 'same-origin',
    });
    if (req.secure) res.set('Strict-Transport-Security', 'max-age=31536000');
    next();
  });

  // ---------- Statiniai failai ----------
  app.use('/valdymas/static/fonts', express.static(join(HERE, '../../public/fonts'), { maxAge: '365d', immutable: true }));
  app.use('/valdymas/static', express.static(join(HERE, '../public'), { maxAge: '1h' }));
  if (!cfg.r2) app.use('/viesa', express.static(localDir, { maxAge: '1h' }));

  // ---------- Bendros dalys ----------
  const form = express.urlencoded({ extended: false, limit: '20kb' });
  const cookies = (req) => Object.fromEntries((req.headers.cookie ?? '').split(';').map((c) => c.trim().split('=')).filter(([k]) => k).map(([k, ...r]) => [k, decodeURIComponent(r.join('='))]));
  const html = (res, page, status = 200) => res.status(status).type('html').set('Cache-Control', 'no-store').send(page);
  const ip = (req) => req.ip ?? 'nežinomas';

  // Formos siunčiamos tik iš to paties adreso (apsauga nuo svetimų svetainių)
  app.use((req, res, next) => {
    if (req.method !== 'POST') return next();
    const origin = req.get('origin');
    if (origin && origin !== 'null' && origin !== `${req.protocol}://${req.get('host')}`) return html(res, v.plain({ title: 'Užklausa atmesta', text: 'Forma atsiųsta iš kito adreso. Atnaujinkite puslapį ir bandykite dar kartą.' }), 403);
    next();
  });

  const upload = (field, max) => multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES, files: max, fields: 20, fieldSize: 2000 } }).array(field, max);
  const tooBig = (err) => (err?.code === 'LIMIT_FILE_SIZE' ? 'Failas per didelis. Didžiausias leistinas dydis – 15 MB.'
    : err?.code === 'LIMIT_FILE_COUNT' ? 'Per daug failų vienu kartu. Galima iki 10.' : null);

  const themes = () => db.prepare('SELECT * FROM temos ORDER BY eile, pavadinimas').all();
  const themeById = (id) => db.prepare('SELECT * FROM temos WHERE id = ?').get(Number(id));
  // Kavinės iš svetainės duomenų (skaitoma kaskart, nes svetainė jas atnaujina pati). Nėra failo – sąrašas tuščias.
  // Visos vietos, kurioms galima priskirti nuotrauką: lankytinos + kavinės ir restoranai
  const places = () => [...sightList, ...foods().filter((f) => !sightList.some((s) => s.key === f.key))];
  const foods = () => {
    let list = [];
    try { list = JSON.parse(readFileSync(cfg.foodFile, 'utf8')); } catch { /* dar neatsisiųsta */ }
    const seen = new Map();
    for (const f of Array.isArray(list) ? list : []) {
      const key = foodKey(f?.name);
      if (key && !seen.has(key)) seen.set(key, { key, name: String(f.name), type: String(f.type ?? ''), kind: 'maistas' });
    }
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name, 'lt'));
  };
  const clean = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  const newsTopic = (v) => (TOPIC_SLUGS.has(v) ? v : '');
  const authors = (user) => [...new Set([user.vardas, ...db.prepare('SELECT autorius, COUNT(*) n FROM nuotraukos GROUP BY autorius ORDER BY n DESC, autorius LIMIT 60').all().map((r) => r.autorius)])];
  const lastAuthor = (user) => db.prepare('SELECT reiksme FROM nustatymai WHERE raktas = ?').get(`autorius:${user.id}`)?.reiksme ?? '';
  const rememberAuthor = (user, name) => db.prepare('INSERT INTO nustatymai (raktas, reiksme) VALUES (?, ?) ON CONFLICT(raktas) DO UPDATE SET reiksme = excluded.reiksme').run(`autorius:${user.id}`, name);
  const newKey = () => `${Date.now().toString(36)}-${randomBytes(5).toString('hex')}`;

  // ---------- Vieša forma ----------
  const submitLimit = limiter(5, 3600e3);
  const siteUrl = cfg.siteUrl;
  app.get('/', (req, res) => res.redirect(cfg.publicForm ? '/siusti/' : '/valdymas/'));
  // Vieša forma veikia tik su PUBLIC_FORM=1; kitaip /siusti/ – „Puslapis nerastas“
  if (cfg.publicForm) {
    app.get('/siusti', (req, res, next) => (req.originalUrl === '/siusti' ? res.redirect(301, '/siusti/') : next()));
    app.get('/siusti/', (req, res) => html(res, v.submit({ themes: themes(), turnstile: cfg.turnstile, siteUrl })));
    app.get('/siusti/aciu', (req, res) => html(res, v.thanks({ siteUrl })));
    app.post('/siusti/', (req, res, next) => {
      upload('nuotrauka', 1)(req, res, async (err) => {
        const values = req.body ?? {};
        const fail = (msg, status = 400) => html(res, v.submit({ themes: themes(), turnstile: cfg.turnstile, siteUrl, error: msg, values }), status);
        try {
          if (err) return fail(tooBig(err) ?? 'Nepavyko gauti failo. Bandykite dar kartą.');
          if (values.svetaine) return res.redirect(303, '/siusti/aciu'); // robotas užpildė paslėptą lauką
          if (!submitLimit.ok(ip(req))) return fail('Per daug nuotraukų per trumpą laiką. Pabandykite po valandos.', 429);
          if (cfg.turnstile && !(await verifyTurnstile(cfg.turnstile.secret, values['cf-turnstile-response'], ip(req)))) return fail('Nepavyko patvirtinti, kad esate žmogus. Pažymėkite patikrą ir siųskite dar kartą.');
          const file = req.files?.[0];
          if (!file) return fail('Pasirinkite nuotrauką.');
          const theme = themeById(values.tema_id);
          if (!theme) return fail('Pasirinkite temą.');
          const author = clean(values.autorius, 60);
          if (!author) return fail('Įrašykite vardą arba slapyvardį.');
          if (values.sutikimas !== '1') return fail('Pažymėkite, kad nuotrauka jūsų ir leidžiate ją rodyti.');
          submitLimit.hit(ip(req));
          const p = await processPhoto(file.buffer);
          const key = newKey();
          writeFileSync(join(pendingDir, `${key}.webp`), p.full);
          writeFileSync(join(pendingDir, `${key}-maza.webp`), p.thumb);
          const caption = (await fill(values.aprasymas, theme, p)).caption;
          db.prepare(`INSERT INTO nuotraukos (tema_id, autorius, aprasymas, busena, raktas, plotis, aukstis, veidai, saltinis, dydis_pries, dydis_po, fotografuota)
            VALUES (?, ?, ?, 'laukia', ?, ?, ?, ?, 'lankytojas', ?, ?, ?)`).run(theme.id, author, caption, key, p.width, p.height, p.faces, file.buffer.length, p.full.length, readExif(p.exif).taken ?? ltDate(caption));
          res.redirect(303, '/siusti/aciu');
        } catch (e) {
          if (e instanceof PhotoError) return fail(e.message);
          next(e);
        }
      });
    });
  }

  // ---------- Prisijungimas ----------
  const loginLimit = limiter(10, 15 * 60e3);
  const insecure = (req) => cfg.production && !req.secure;
  const setCookie = (req, res, value, maxAge) => res.append('Set-Cookie', `${COOKIE}=${value}; Path=/valdymas; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${req.secure ? '; Secure' : ''}`);

  app.get('/valdymas', (req, res, next) => (req.originalUrl === '/valdymas' ? res.redirect('/valdymas/') : next()));
  app.get('/valdymas/prisijungti', (req, res) => html(res, v.login({ insecure: insecure(req), production: cfg.production })));
  app.post('/valdymas/prisijungti', form, (req, res) => {
    const fail = (msg, status = 401) => html(res, v.login({ error: msg, insecure: insecure(req), production: cfg.production }), status);
    if (insecure(req)) return fail('', 403);
    if (!loginLimit.ok(ip(req))) return fail('Per daug bandymų. Palaukite 15 minučių.', 429);
    const user = db.prepare('SELECT * FROM vartotojai WHERE prisijungimas = ?').get(clean(req.body.prisijungimas, 40).toLowerCase());
    if (!user || !checkPassword(req.body.slaptazodis ?? '', user.slaptazodis)) {
      loginLimit.hit(ip(req)); // skaičiuojami tik nesėkmingi bandymai
      return fail('Neteisingas prisijungimo vardas arba slaptažodis. Patikrinkite ir bandykite dar kartą.');
    }
    setCookie(req, res, createSession(db, user.id), 7 * 86400);
    // Žyma svetainei: šiame įrenginyje rodyti ⚙ „Valdymo skydas“. Joje nėra jokios paslapties – tik „1“; lieka ir atsijungus
    res.append('Set-Cookie', `valdytojas=1; Path=/; SameSite=Lax; Max-Age=31536000${req.secure ? '; Secure' : ''}`);
    res.redirect(303, '/valdymas/');
  });

  // Toliau – tik prisijungusiems
  app.use('/valdymas', (req, res, next) => {
    req.user = readSession(db, cookies(req)[COOKIE]);
    if (!req.user) return req.method === 'GET' ? res.redirect('/valdymas/prisijungti') : html(res, v.plain({ title: 'Reikia prisijungti', text: 'Sesija baigėsi. Prisijunkite iš naujo.' }), 401);
    next();
  });
  // CSRF: kiekvienoje formoje paslėptas žetonas. Multipart formos tikrinamos po failų priėmimo.
  const csrfOk = (req) => sameToken(req.body?._csrf, req.user.csrf);
  app.use('/valdymas', (req, res, next) => {
    if (req.method !== 'POST' || req.is('multipart/form-data')) return next();
    form(req, res, () => (csrfOk(req) ? next() : html(res, v.plain({ title: 'Užklausa atmesta', text: 'Puslapis paseno. Grįžkite, atnaujinkite jį ir bandykite dar kartą.' }), 403)));
  });
  const owner = (req, res, next) => (req.user.role === 'savininkas' ? next() : html(res, v.plain({ title: 'Nėra teisių', text: 'Šis skyrius skirtas tik savininkui.' }), 403));

  app.post('/valdymas/atsijungti', (req, res) => {
    endSession(db, req.user.zetonas);
    setCookie(req, res, '', 0);
    res.redirect(303, '/valdymas/prisijungti');
  });

  // ---------- Nuotraukos ----------
  const MSG = {
    ikelta: 'Nuotraukos įkeltos ir jau rodomos svetainėje. Svetainė atsinaujins per kelias minutes.',
    rodoma: 'Nuotrauka patvirtinta ir rodoma svetainėje.',
    atmesta: 'Nuotrauka atmesta ir ištrinta.',
    istrinta: 'Nuotrauka ištrinta.',
    issaugota: 'Išsaugota.',
    sulieta: 'Sritis sulieta. Svetainėje pasikeis per kelias minutes.',
    pradzia: 'Pradžios nuotrauka pakeista. Svetainėje ji atsiras per kelias minutes.',
    numatyta: 'Pradžioje vėl rodoma numatytoji nuotrauka.',
    slaptazodis: 'Slaptažodis pakeistas.',
  };
  const ok = (req) => {
    // Po įkėlimo – kiek nuotraukos sumažėjo: „Įkelta 3 nuotraukos: 12,4 MB → 0,9 MB (sutaupyta 93 %).“
    const [n, before, after] = ['n', 'pries', 'po'].map((k) => (/^\d{1,12}$/.test(req.query[k] ?? '') ? Number(req.query[k]) : 0));
    if (req.query.ok === 'ikelta' && n > 0 && before > 0 && after > 0) {
      const pct = Math.round((1 - after / before) * 100);
      const word = n % 10 === 1 && n % 100 !== 11 ? 'nuotrauka' : n % 10 >= 2 && (n % 100 < 10 || n % 100 > 20) ? 'nuotraukos' : 'nuotraukų';
      return `Įkelta ${n} ${word}: ${v.bytes(before)} → ${v.bytes(after)} (${pct > 0 ? `sutaupyta ${pct} %` : 'dydis nepakito'}). Nuotraukos jau rodomos svetainėje. Svetainė atsinaujins per kelias minutes.`;
    }
    return MSG[req.query.ok];
  };
  const ERR = { saugykla: 'Nepavyko išsiųsti nuotraukos į saugyklą (Cloudflare). Bandykite dar kartą po minutės.', autorius: 'Įrašykite autoriaus vardą.' };
  const heroId = () => Number(db.prepare("SELECT reiksme FROM nustatymai WHERE raktas = 'pradzios_nuotrauka'").get()?.reiksme);

  // Iliustracija – nuotrauka tik prie naujienų (su naujienų tema): ji ne galerijoje ir ne pradžioje
  const NOT_ILL = "NOT (n.tik_naujienoms = 1 AND n.naujienu_tema != '')";
  const isIllustration = (p) => p.tik_naujienoms === 1 && p.naujienu_tema !== '';
  const list = (status) => db.prepare(`SELECT n.*, t.pavadinimas AS tema FROM nuotraukos n JOIN temos t ON t.id = n.tema_id WHERE busena = ? AND ${NOT_ILL} ORDER BY ${BY_TAKEN}`).all(status);
  const thumb = (k) => storage.url(`nuotraukos/${k}-maza.webp`);

  app.get('/valdymas/', (req, res) => {
    const n = (sql, ...a) => db.prepare(sql).get(...a).n;
    const hero = db.prepare(`SELECT n.* FROM nuotraukos n WHERE n.id = ? AND n.busena = 'rodoma'`).get(heroId() || 0);
    html(res, v.startView({
      user: req.user, hero, heroThumb: hero && thumb(hero.raktas), ok: ok(req),
      counts: {
        photos: n(`SELECT COUNT(*) n FROM nuotraukos n WHERE busena = 'rodoma' AND ${NOT_ILL}`),
        pending: n("SELECT COUNT(*) n FROM nuotraukos WHERE busena = 'laukia'"),
        illustrations: n(`SELECT COUNT(*) n FROM nuotraukos n WHERE busena = 'rodoma' AND NOT ${NOT_ILL}`),
        events: n("SELECT COUNT(*) n FROM renginiai WHERE busena = 'laukia' AND data >= ?", new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Vilnius' })),
        ...(({ sights, foods: f }) => ({ places: sights.length + f.length, noPhotos: [...sights, ...f].filter((x) => !x.photos.length).length }))(placeCards()),
      },
    }));
  });

  // Vietos: kiekviena su savo nuotraukomis (pirma – ta, kurią rodo svetainė), be nuotraukų – viršuje
  const placeCards = () => {
    const photos = db.prepare(`SELECT n.* FROM nuotraukos n WHERE n.busena = 'rodoma' AND n.vieta != '' AND ${NOT_ILL} ORDER BY ${BY_TAKEN}`).all();
    const site = String(cfg.siteUrl ?? '').replace(/\/$/, '');
    const card = (pl) => {
      const own = pl.image ? [{ src: `${site}/img/vietos/${pl.image.file}`, author: pl.image.author, note: pl.image.license ? `sava nuotrauka · ${pl.image.license}` : 'sava nuotrauka' }] : [];
      const list = [...own, ...photos.filter((p) => p.vieta === pl.key).map((p) => ({ src: thumb(p.raktas), author: p.autorius, note: p.aprasymas, id: p.id, gallery: true }))];
      return { ...pl, photos: list };
    };
    const sort = (a, b) => (a.photos.length > 0) - (b.photos.length > 0) || a.name.localeCompare(b.name, 'lt');
    return { sights: sightList.map(card).sort(sort), foods: foods().filter((f) => !sightList.some((s) => s.key === f.key)).map(card).sort(sort) };
  };
  app.get('/valdymas/vietos', (req, res) => html(res, v.placesView({ user: req.user, ...placeCards(), ok: ok(req) })));

  app.get('/valdymas/pradzia', (req, res) => {
    const id = heroId();
    const shown = list('rodoma');
    const hero = shown.find((p) => p.id === id);
    const candidates = shown.filter((p) => p.id !== id).sort((a, b) => (b.plotis > b.aukstis) - (a.plotis > a.aukstis));
    html(res, v.heroView({ user: req.user, hero, candidates, fullUrl: (k) => storage.url(`nuotraukos/${k}.webp`), thumbUrl: thumb, ok: ok(req) }));
  });

  app.get('/valdymas/nuotraukos', (req, res) => {
    html(res, v.photos({
      publicForm: cfg.publicForm,
      user: req.user, pending: list('laukia'), shown: list('rodoma'), heroId: heroId(), themes: themes(), places: places(), ok: ok(req), error: ERR[req.query.klaida], authors: authors(req.user),
      pendingUrl: (k) => `/valdymas/laukia/${k}.webp`, shownUrl: (k) => storage.url(`nuotraukos/${k}.webp`),
    }));
  });

  app.get('/valdymas/laukia/:file', (req, res) => {
    if (!/^[a-z0-9]+-[a-f0-9]+(-maza)?\.webp$/.test(req.params.file)) return res.sendStatus(404);
    const file = join(pendingDir, req.params.file);
    if (!existsSync(file)) return res.sendStatus(404);
    res.set('Cache-Control', 'private, max-age=3600').type('image/webp').send(readFileSync(file));
  });

  const photo = (id) => db.prepare('SELECT * FROM nuotraukos WHERE id = ?').get(Number(id));
  const validDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d) && d >= '1850' && d <= new Date().toISOString().slice(0, 10);
  const putPhoto = async (key, full, thumb) => {
    await storage.put(`nuotraukos/${key}.webp`, full, 'image/webp');
    await storage.put(`nuotraukos/${key}-maza.webp`, thumb, 'image/webp');
  };

  app.post('/valdymas/nuotraukos/:id/rodyti', async (req, res, next) => {
    try {
      const p = photo(req.params.id);
      if (!p || p.busena !== 'laukia') return res.redirect(303, '/valdymas/');
      const theme = themeById(req.body.tema_id) ?? themeById(p.tema_id);
      const files = [`${p.raktas}.webp`, `${p.raktas}-maza.webp`].map((f) => join(pendingDir, f));
      try {
        await putPhoto(p.raktas, readFileSync(files[0]), readFileSync(files[1]));
      } catch (e) {
        console.error(e);
        return res.redirect(303, '/valdymas/nuotraukos?klaida=saugykla');
      }
      db.prepare("UPDATE nuotraukos SET busena = 'rodoma', tema_id = ? WHERE id = ?").run(theme.id, p.id);
      files.forEach((f) => rmSync(f, { force: true }));
      await changed();
      res.redirect(303, '/valdymas/nuotraukos?ok=rodoma');
    } catch (e) { next(e); }
  });

  app.post('/valdymas/nuotraukos/:id/atmesti', (req, res) => {
    const p = photo(req.params.id);
    if (p?.busena === 'laukia') {
      for (const f of [`${p.raktas}.webp`, `${p.raktas}-maza.webp`]) rmSync(join(pendingDir, f), { force: true });
      db.prepare('DELETE FROM nuotraukos WHERE id = ?').run(p.id);
    }
    res.redirect(303, '/valdymas/nuotraukos?ok=atmesta');
  });

  app.post('/valdymas/nuotraukos/:id/istrinti', async (req, res, next) => {
    try {
      const p = photo(req.params.id);
      if (p?.busena === 'rodoma') {
        db.prepare('DELETE FROM nuotraukos WHERE id = ?').run(p.id);
        await changed();
        await storage.remove(`nuotraukos/${p.raktas}.webp`);
        await storage.remove(`nuotraukos/${p.raktas}-maza.webp`);
      }
      res.redirect(303, '/valdymas/nuotraukos?ok=istrinta');
    } catch (e) { next(e); }
  });

  app.post('/valdymas/nuotraukos/:id/taisyti', async (req, res, next) => {
    try {
      const p = photo(req.params.id);
      if (p?.busena !== 'rodoma') return res.redirect(303, '/valdymas/');
      const author = clean(req.body.autorius, 60);
      if (!author) return res.redirect(303, '/valdymas/nuotraukos?klaida=autorius');
      const theme = themeById(req.body.tema_id) ?? themeById(p.tema_id);
      const place = places().find((x) => x.key === req.body.vieta)?.key ?? '';
      // Kada fotografuota: ta pati diena – paliekamas ir laikas; tuščia – nežinoma; netinkama – nekeičiama
      const day = String(req.body.fotografuota ?? p.fotografuota.slice(0, 10));
      const taken = day === p.fotografuota.slice(0, 10) ? p.fotografuota : day === '' ? '' : validDay(day) ? day : p.fotografuota;
      db.prepare('UPDATE nuotraukos SET autorius = ?, aprasymas = ?, tema_id = ?, vieta = ?, naujienu_tema = ?, tik_naujienoms = ?, fotografuota = ? WHERE id = ?').run(author, clean(req.body.aprasymas, MAX), theme.id, place, newsTopic(req.body.naujienu_tema), req.body.tik_naujienoms === '1' ? 1 : 0, taken, p.id);
      await changed();
      res.redirect(303, '/valdymas/nuotraukos?ok=issaugota');
    } catch (e) { next(e); }
  });

  // Pradžios nuotrauka: keisti gali visi prisijungę (savininkas ir redaktoriai)
  app.post('/valdymas/nuotraukos/:id/pradzioje', async (req, res, next) => {
    try {
      const p = photo(req.params.id);
      if (p?.busena !== 'rodoma' || isIllustration(p)) return res.redirect(303, '/valdymas/pradzia');
      db.prepare("INSERT INTO nustatymai (raktas, reiksme) VALUES ('pradzios_nuotrauka', ?) ON CONFLICT(raktas) DO UPDATE SET reiksme = excluded.reiksme").run(String(p.id));
      await changed();
      res.redirect(303, '/valdymas/pradzia?ok=pradzia');
    } catch (e) { next(e); }
  });
  app.post('/valdymas/pradzia/numatyta', async (req, res, next) => {
    try {
      db.prepare("DELETE FROM nustatymai WHERE raktas = 'pradzios_nuotrauka'").run();
      await changed();
      res.redirect(303, '/valdymas/pradzia?ok=numatyta');
    } catch (e) { next(e); }
  });

  const placeKey = (k) => places().find((x) => x.key === k)?.key ?? '';
  app.get('/valdymas/ikelti', (req, res) => html(res, v.upload({ user: req.user, themes: themes(), places: places(), ok: ok(req), authors: authors(req.user), lastAuthor: lastAuthor(req.user), values: { vieta: placeKey(String(req.query.vieta ?? '')) } })));
  app.post('/valdymas/ikelti', (req, res, next) => {
    upload('nuotraukos', 10)(req, res, async (err) => {
      const values = req.body ?? {};
      const fail = (msg, status = 400) => html(res, v.upload({ user: req.user, themes: themes(), places: places(), error: msg, values, authors: authors(req.user) }), status);
      try {
        if (!csrfOk(req)) return fail('Puslapis paseno. Atnaujinkite jį ir bandykite dar kartą.', 403);
        if (err) return fail(tooBig(err) ?? 'Nepavyko gauti failų. Bandykite dar kartą.');
        if (!req.files?.length) return fail('Pasirinkite bent vieną nuotrauką.');
        // Tema nebūtina: nepasirinkus ją parenka DI arba metų laikas
        const theme = values.tema_id ? themeById(values.tema_id) : null;
        if (values.tema_id && !theme) return fail('Tokios temos nėra. Pasirinkite kitą.');
        const author = clean(values.autorius, 60) || req.user.vardas;
        rememberAuthor(req.user, author);
        const errors = [];
        let done = 0, before = 0, after = 0;
        for (const file of req.files) {
          try {
            const p = await processPhoto(file.buffer);
            const key = newKey();
            await putPhoto(key, p.full, p.thumb);
            const f = await fill(values.aprasymas, theme, p);
            db.prepare(`INSERT INTO nuotraukos (tema_id, autorius, aprasymas, busena, raktas, plotis, aukstis, veidai, saltinis, dydis_pries, dydis_po, naujienu_tema, tik_naujienoms, fotografuota, vieta)
              VALUES (?, ?, ?, 'rodoma', ?, ?, ?, ?, 'panele', ?, ?, ?, ?, ?, ?)`).run(f.themeId, author, f.caption, key, p.width, p.height, p.faces, file.buffer.length, p.full.length, newsTopic(values.naujienu_tema), values.tik_naujienoms === '1' ? 1 : 0, readExif(p.exif).taken ?? ltDate(f.caption), placeKey(values.vieta));
            done++;
            before += file.buffer.length;
            after += p.full.length;
          } catch (e) {
            if (!(e instanceof PhotoError)) console.error(e);
            errors.push(`${file.originalname}: ${e instanceof PhotoError ? e.message : 'nepavyko įkelti, bandykite dar kartą.'}`);
          }
        }
        if (done) await changed();
        if (errors.length) return fail(`${done ? `Įkelta: ${done}. ` : ''}Neįkelta: ${errors.join(' ')}`);
        const place = placeKey(values.vieta);
        res.redirect(303, `/valdymas/${place ? 'vietos' : 'nuotraukos'}?ok=ikelta&n=${done}&pries=${before}&po=${after}${place ? `#v-${place}` : ''}`);
      } catch (e) { next(e); }
    });
  });

  // ---------- Iliustracijos naujienoms ----------
  const illustrations = () => db.prepare("SELECT * FROM nuotraukos WHERE busena = 'rodoma' AND naujienu_tema != '' AND tik_naujienoms = 1 ORDER BY id DESC").all();
  const keywordsText = (s) => keywordList(s).join(', ');
  const illView = (req, extra = {}) => {
    const items = illustrations();
    const text = clean(req.query?.antraste, 200);
    const check = text ? { text, pick: pickIllustration(text, items.map((p) => ({ ...p, keywords: keywordList(p.raktazodziai) })), text) } : null;
    return v.illustrationsView({ user: req.user, items, thumbUrl: (k) => storage.url(`nuotraukos/${k}-maza.webp`), fullUrl: (k) => storage.url(`nuotraukos/${k}.webp`), authors: authors(req.user), lastAuthor: lastAuthor(req.user), check, ok: ok(req), ...extra });
  };
  app.get('/valdymas/iliustracijos', (req, res) => {
    // „+ Pridėti“ prie tuščios temos: įkėlimo langelis atidarytas, tema pažymėta
    const tema = newsTopic(String(req.query.tema ?? ''));
    html(res, illView(req, tema ? { values: { naujienu_tema: tema }, open: true } : {}));
  });
  app.post('/valdymas/iliustracijos', (req, res, next) => {
    upload('nuotraukos', 10)(req, res, async (err) => {
      const values = req.body ?? {};
      const fail = (msg, status = 400) => html(res, illView(req, { error: msg, values }), status);
      try {
        if (!csrfOk(req)) return fail('Puslapis paseno. Atnaujinkite jį ir bandykite dar kartą.', 403);
        if (err) return fail(tooBig(err) ?? 'Nepavyko gauti failų. Bandykite dar kartą.');
        const topic = newsTopic(values.naujienu_tema);
        if (!topic) return fail('Pasirinkite naujienų temą.');
        if (!req.files?.length) return fail('Pasirinkite bent vieną nuotrauką.');
        const author = clean(values.autorius, 60) || req.user.vardas;
        rememberAuthor(req.user, author);
        // Galerijos tema privaloma duomenų bazėje, bet iliustracijos galerijoje nerodomos – imame pirmąją
        const themeId = themes()[0].id;
        const errors = [];
        let done = 0;
        for (const file of req.files) {
          try {
            const p = await processPhoto(file.buffer);
            const key = newKey();
            await putPhoto(key, p.full, p.thumb);
            db.prepare(`INSERT INTO nuotraukos (tema_id, autorius, aprasymas, busena, raktas, plotis, aukstis, veidai, saltinis, dydis_pries, dydis_po, naujienu_tema, tik_naujienoms, raktazodziai)
              VALUES (?, ?, '', 'rodoma', ?, ?, ?, ?, 'panele', ?, ?, ?, 1, ?)`).run(themeId, author, key, p.width, p.height, p.faces, file.buffer.length, p.full.length, topic, keywordsText(values.raktazodziai));
            done++;
          } catch (e) {
            if (!(e instanceof PhotoError)) console.error(e);
            errors.push(`${file.originalname}: ${e instanceof PhotoError ? e.message : 'nepavyko įkelti, bandykite dar kartą.'}`);
          }
        }
        if (done) await changed();
        if (errors.length) return fail(`${done ? `Įkelta: ${done}. ` : ''}Neįkelta: ${errors.join(' ')}`);
        res.redirect(303, '/valdymas/iliustracijos?ok=issaugota');
      } catch (e) { next(e); }
    });
  });
  // Rankinis suliejimas: sritys (dalimis 0–1) → nauja nuotrauka nauju raktu (sena – ištrinama; naujas adresas apeina podėlius)
  app.post('/valdymas/nuotraukos/:id/sulieti', async (req, res, next) => {
    try {
      const p = photo(req.params.id);
      if (p?.busena !== 'rodoma') return res.redirect(303, '/valdymas/');
      let areas = [];
      try { areas = cleanAreas(JSON.parse(String(req.body.sritys ?? ''))); } catch { /* blogi duomenys */ }
      if (!areas.length) return res.status(400).type('text').send('Pažymėkite bent vieną sritį.');
      const e = await encodePhoto(await blurAreas(await storage.read(`nuotraukos/${p.raktas}.webp`), areas));
      const key = newKey();
      await putPhoto(key, e.full, e.thumb);
      db.prepare('UPDATE nuotraukos SET raktas = ?, plotis = ?, aukstis = ?, dydis_po = ? WHERE id = ?').run(key, e.width, e.height, e.full.length, p.id);
      await changed();
      await storage.remove(`nuotraukos/${p.raktas}.webp`);
      await storage.remove(`nuotraukos/${p.raktas}-maza.webp`);
      res.redirect(303, p.tik_naujienoms && p.naujienu_tema ? '/valdymas/iliustracijos?ok=sulieta' : '/valdymas/nuotraukos?ok=sulieta');
    } catch (e) { next(e); }
  });
  app.post('/valdymas/iliustracijos/:id', async (req, res, next) => {
    try {
      const p = photo(req.params.id);
      const topic = newsTopic(req.body.naujienu_tema);
      if (p?.busena === 'rodoma' && topic) {
        db.prepare('UPDATE nuotraukos SET naujienu_tema = ?, raktazodziai = ? WHERE id = ?').run(topic, keywordsText(req.body.raktazodziai), p.id);
        await changed();
      }
      res.redirect(303, '/valdymas/iliustracijos?ok=issaugota');
    } catch (e) { next(e); }
  });

  // ---------- Temos ----------
  // Temos su galerijos nuotraukų skaičiumi (iliustracijos naujienoms – neskaičiuojamos) ir keliomis miniatiūromis
  const themesWithCount = () => db.prepare('SELECT * FROM temos ORDER BY eile, pavadinimas').all().map((t) => {
    const photos = db.prepare(`SELECT n.raktas FROM nuotraukos n WHERE n.tema_id = ? AND n.busena = 'rodoma' AND ${NOT_ILL} ORDER BY ${BY_TAKEN}`).all(t.id);
    return { ...t, kiek: photos.length, thumbs: photos.slice(0, 4).map((p) => thumb(p.raktas)) };
  });
  const uniqueSlug = (name, id = 0) => {
    const base = slugify(name);
    let s = base;
    for (let i = 2; db.prepare('SELECT 1 FROM temos WHERE slug = ? AND id != ?').get(s, id); i++) s = `${base}-${i}`;
    return s;
  };
  app.get('/valdymas/temos', (req, res) => html(res, v.themesView({ user: req.user, themes: themesWithCount(), ok: ok(req) })));
  app.post('/valdymas/temos', async (req, res, next) => {
    try {
      const name = clean(req.body.pavadinimas, 40);
      if (!name) return html(res, v.themesView({ user: req.user, themes: themesWithCount(), error: 'Įrašykite temos pavadinimą.' }), 400);
      const last = db.prepare('SELECT COALESCE(MAX(eile), 0) m FROM temos').get().m;
      db.prepare('INSERT INTO temos (pavadinimas, slug, eile) VALUES (?, ?, ?)').run(name, uniqueSlug(name), last + 10);
      await changed();
      res.redirect(303, '/valdymas/temos?ok=issaugota');
    } catch (e) { next(e); }
  });
  app.post('/valdymas/temos/:id', async (req, res, next) => {
    try {
      const t = themeById(req.params.id);
      const name = clean(req.body.pavadinimas, 40);
      if (!t || !name) return res.redirect(303, '/valdymas/temos');
      const order = Number.parseInt(req.body.eile ?? '', 10);
      // Adresas (slug) keičiamas kartu su pavadinimu, kad atitiktų naują pavadinimą
      db.prepare('UPDATE temos SET pavadinimas = ?, slug = ?, eile = ? WHERE id = ?').run(name, uniqueSlug(name, t.id), Number.isFinite(order) ? order : t.eile, t.id);
      await changed();
      res.redirect(303, `/valdymas/temos?ok=issaugota#t-${themeById(t.id).slug}`);
    } catch (e) { next(e); }
  });
  // Tvarka: rodyklės ▲ ▼ – tema sukeičiama su kaimyne
  app.post('/valdymas/temos/:id/perkelti', async (req, res, next) => {
    try {
      const list = themes();
      const i = list.findIndex((t) => t.id === Number(req.params.id));
      const j = i + (req.body.kryptis === 'aukstyn' ? -1 : req.body.kryptis === 'zemyn' ? 1 : 0);
      if (i >= 0 && j !== i && list[j]) {
        [list[i], list[j]] = [list[j], list[i]];
        const set = db.prepare('UPDATE temos SET eile = ? WHERE id = ?');
        list.forEach((t, k) => set.run((k + 1) * 10, t.id));
        await changed();
      }
      res.redirect(303, `/valdymas/temos#t-${list[j]?.slug ?? ''}`);
    } catch (e) { next(e); }
  });
  app.post('/valdymas/temos/:id/istrinti', async (req, res, next) => {
    try {
      const t = themeById(req.params.id);
      const other = themes().find((x) => x.id !== t?.id);
      // Ištrinti galima, kai galerijos nuotraukų nėra; laukiančios ir iliustracijos perkeliamos į kitą temą
      if (t && other && !db.prepare(`SELECT 1 FROM nuotraukos n WHERE n.tema_id = ? AND n.busena = 'rodoma' AND ${NOT_ILL}`).get(t.id)) {
        db.prepare('UPDATE nuotraukos SET tema_id = ? WHERE tema_id = ?').run(other.id, t.id);
        db.prepare('DELETE FROM temos WHERE id = ?').run(t.id);
        await changed();
      }
      res.redirect(303, '/valdymas/temos?ok=issaugota');
    } catch (e) { next(e); }
  });

  // ---------- Vartotojai (tik savininkui) ----------
  const users = () => db.prepare('SELECT id, prisijungimas, vardas, role FROM vartotojai ORDER BY vardas').all();
  const usersPage = (req, res, extra = {}, status = 200) => html(res, v.usersView({ user: req.user, users: users(), ok: ok(req), ...extra }), status);
  app.get('/valdymas/vartotojai', owner, (req, res) => usersPage(req, res));
  app.post('/valdymas/vartotojai', owner, (req, res) => {
    const login = clean(req.body.prisijungimas, 40).toLowerCase();
    const name = clean(req.body.vardas, 60);
    const role = req.body.role === 'savininkas' ? 'savininkas' : 'redaktorius';
    if (!/^[a-z0-9._-]{3,40}$/.test(login) || !name) return usersPage(req, res, { error: 'Įrašykite vardą ir prisijungimo vardą (3–40 ženklų: mažosios raidės, skaičiai, taškas, brūkšnelis).' }, 400);
    if (db.prepare('SELECT 1 FROM vartotojai WHERE prisijungimas = ?').get(login)) return usersPage(req, res, { error: 'Toks prisijungimo vardas jau yra.' }, 400);
    const pass = randomPassword();
    db.prepare('INSERT INTO vartotojai (prisijungimas, vardas, slaptazodis, role) VALUES (?, ?, ?, ?)').run(login, name, hashPassword(pass), role);
    usersPage(req, res, { password: { login, value: pass } });
  });
  app.post('/valdymas/vartotojai/:id/slaptazodis', owner, (req, res) => {
    const u = db.prepare('SELECT * FROM vartotojai WHERE id = ?').get(Number(req.params.id));
    if (!u || u.id === req.user.id) return res.redirect(303, '/valdymas/vartotojai');
    const pass = randomPassword();
    db.prepare('UPDATE vartotojai SET slaptazodis = ? WHERE id = ?').run(hashPassword(pass), u.id);
    db.prepare('DELETE FROM sesijos WHERE vartotojas_id = ?').run(u.id);
    usersPage(req, res, { password: { login: u.prisijungimas, value: pass } });
  });
  app.post('/valdymas/vartotojai/:id/istrinti', owner, (req, res) => {
    const id = Number(req.params.id);
    if (id !== req.user.id) db.prepare('DELETE FROM vartotojai WHERE id = ?').run(id);
    res.redirect(303, '/valdymas/vartotojai?ok=issaugota');
  });

  // ---------- Savas slaptažodis ----------
  app.get('/valdymas/slaptazodis', (req, res) => html(res, v.passwordView({ user: req.user, ok: ok(req) })));
  app.post('/valdymas/slaptazodis', (req, res) => {
    const fail = (msg) => html(res, v.passwordView({ user: req.user, error: msg }), 400);
    const me = db.prepare('SELECT * FROM vartotojai WHERE id = ?').get(req.user.id);
    if (!checkPassword(req.body.dabartinis ?? '', me.slaptazodis)) return fail('Neteisingas dabartinis slaptažodis.');
    if (String(req.body.naujas ?? '').length < 10) return fail('Naujas slaptažodis turi būti bent 10 ženklų.');
    db.prepare('UPDATE vartotojai SET slaptazodis = ? WHERE id = ?').run(hashPassword(req.body.naujas), me.id);
    db.prepare('DELETE FROM sesijos WHERE vartotojas_id = ? AND zetonas != ?').run(me.id, req.user.zetonas);
    res.redirect(303, '/valdymas/slaptazodis?ok=slaptazodis');
  });

  // ---------- Kiti renginiai (DI paieška + patvirtinimas) ----------
  const find = findEvents ?? eventFinder({ ...(cfg.gemini ?? {}), fetch: fetchAi });
  const events = eventRoutes(app, { db, cfg: { eventsFile: cfg.eventsFile ?? join(cfg.dataDir, 'renginiai-panele.json'), siteDataDir: cfg.siteDataDir ?? cfg.dataDir }, v, rebuild, findEvents: find, ...(now && { now }) });

  // ---------- Pranešimai į telefonus ----------
  pushRoutes(app, { db, cfg, ip });

  // ---------- Klaidos ----------
  app.use((req, res) => html(res, v.plain({ title: 'Puslapis nerastas', text: 'Tokio puslapio nėra.' }), 404));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(err);
    html(res, v.plain({ title: 'Įvyko klaida', text: 'Kažkas nepavyko. Bandykite dar kartą po minutės.' }), 500);
  });

  // JKC renginių nuotraukos – kasdien automatiškai (WebP, saugykla; veidai nesuliejami – vieši renginiai)
  const jkcPhotos = jkcImporter({
    db, get: fetchText, getBuffer: fetchBuffer, put: putPhoto, newKey, changed,
    process: (buf) => processPhoto(buf, { blur: false }), // vieši renginiai – be suliejimo
    remove: async (key) => { await storage.remove(`nuotraukos/${key}.webp`); await storage.remove(`nuotraukos/${key}-maza.webp`); },
  });
  // Iliustracijos, atkeliavusios su projektu (admin/seed/) – įkeliamos vieną kartą
  const seedDir = join(HERE, '../seed');
  const seedPhotos = () => seedIllustrations({ db, dir: join(seedDir, 'iliustracijos'), list: (() => { try { return JSON.parse(readFileSync(join(seedDir, 'iliustracijos.json'), 'utf8')); } catch { return []; } })(), process: processPhoto, put: putPhoto, newKey, changed })
    .catch((e) => console.error('Iliustracijos:', e.message));
  return { app, db, storage, events, findEvents: find, jkcPhotos, seedPhotos };
}

async function turnstileCheck(secret, response, remoteip) {
  if (!response) return false;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret, response, remoteip }),
      signal: AbortSignal.timeout(10e3),
    });
    return (await res.json()).success === true;
  } catch {
    return false;
  }
}
