// Kiti Jonavos renginiai (ne JKC): DI kasdien paieško Google, radinius patvirtina žmogus panelėje.
// Patvirtinti renginiai įrašomi į svetainės failą (data/renginiai-panele.json) – svetainė juos rodo kartu su JKC.
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { vilnius } from '../../src/gyvai.js';
import { sameEvent } from '../../src/util.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{1,2}:\d{2}$/;
const clean = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const addDays = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const httpUrl = (u) => {
  try { const x = new URL(String(u ?? '').trim()); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; }
};
export const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

// Vienas renginys iš DI arba formos → tvarkingas įrašas arba null (netinkamas)
export function normalizeEvent(raw, { today, until, needUrl = false }) {
  const title = clean(raw?.title ?? raw?.pavadinimas, 150);
  const date = clean(raw?.date ?? raw?.data, 10);
  const time = clean(raw?.time ?? raw?.laikas, 5);
  const rawUrl = clean(raw?.url ?? raw?.nuoroda, 500);
  const url = httpUrl(rawUrl);
  if (!title || !DATE.test(date) || Number.isNaN(Date.parse(date)) || date < today || (until && date > until)) return null;
  if ((rawUrl && !url) || (needUrl && !url)) return null;
  return {
    title, date,
    time: TIME.test(time) ? time.padStart(5, '0') : '',
    place: clean(raw?.place ?? raw?.vieta, 100),
    address: clean(raw?.address ?? raw?.adresas, 120),
    organizer: clean(raw?.organizer ?? raw?.organizatorius, 100),
    price: clean(raw?.price ?? raw?.kaina, 40),
    url,
  };
}

// DI paieška: Gemini su Google paieška. Grąžina tik būsimus (iki 60 d.) renginius su šaltinio nuoroda.
export function eventFinder({ key, model, fetch = globalThis.fetch, now = () => new Date(), days = 21, timeout = 60000 }) {
  return async () => {
    if (!key) return [];
    const today = vilnius(now()).iso;
    const prompt = `Rask viešus renginius, kurie vyks Jonavoje (Lietuva) nuo ${today} iki ${addDays(today, days)}: koncertus, sporto varžybas, šventes, parodas, mugės, šokių studijų, bibliotekos, kavinių, bendruomenių renginius. `
      + 'NEĮTRAUK Jonavos kultūros centro (jkc.lt) renginių – juos jau turime. Ieškok Google, organizatorių svetainėse ir socialiniuose tinkluose. '
      + 'Įtrauk tik renginius, kuriuos tikrai radai paskelbtus internete; nieko neišgalvok ir nespėk datų. '
      + '„vieta“ ir „adresas“ – kur vyks renginys, ne organizatoriaus būstinė ar biuras (jei nežinai, kur vyks – palik tuščią). „organizatorius“ – kas rengia. '
      + 'Atsakyk TIK JSON masyvu: [{"pavadinimas": "…", "data": "YYYY-MM-DD", "laikas": "HH:MM arba tuščia", "vieta": "kur vyks", "adresas": "kur vyks", "organizatorius": "…", "kaina": "…", "nuoroda": "puslapio, kuriame radai, adresas"}]. Jei neradai – [].';
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], tools: [{ google_search: {} }], generationConfig: { temperature: 0.2, maxOutputTokens: 4000 } }),
      signal: AbortSignal.timeout(timeout),
    });
    if (!res.ok) throw new Error(`Gemini atsakė ${res.status}: ${(await res.text().catch(() => '')).slice(0, 300)}`);
    const data = await res.json();
    const raw = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join(' ');
    const m = raw.match(/\[[\s\S]*\]/);
    let list = [];
    try { list = JSON.parse(m ? m[0] : '[]'); } catch { list = []; }
    const until = addDays(today, 60);
    return (Array.isArray(list) ? list : []).map((x) => normalizeEvent(x, { today, until, needUrl: true })).filter(Boolean);
  };
}

const readList = (file) => { try { const v = JSON.parse(readFileSync(file, 'utf8')); return Array.isArray(v) ? v : []; } catch { return []; } };

export function eventRoutes(app, { db, cfg, v, html, rebuild, findEvents, now = () => new Date() }) {
  const today = () => vilnius(now()).iso;
  const rows = (status) => db.prepare('SELECT * FROM renginiai WHERE busena = ? AND data >= ? ORDER BY data, laikas, id').all(status, today());
  const row = (id) => db.prepare('SELECT * FROM renginiai WHERE id = ?').get(Number(id));
  const asEvent = (r) => ({ title: r.pavadinimas, date: r.data });

  // Svetainės failas: visi rodomi būsimi renginiai (rašoma per laikiną failą, kad svetainė niekada nepagautų pusės)
  const publish = () => {
    const list = rows('rodoma').map((r) => ({
      date: r.data, time: r.laikas, venue: '', title: r.pavadinimas, url: r.nuoroda, source: 'panele', place: r.vieta, address: r.adresas, organizer: r.organizatorius,
      details: { image: '', about: [], price: r.kaina, tickets: '' },
    }));
    mkdirSync(dirname(cfg.eventsFile), { recursive: true });
    writeFileSync(`${cfg.eventsFile}.tmp`, JSON.stringify(list, null, 1));
    renameSync(`${cfg.eventsFile}.tmp`, cfg.eventsFile);
    rebuild();
  };

  // DI radiniai → „laukia“. Praleidžiami jau žinomi: svetainės (JKC, ticketmarket) ir panelės (taip pat atmesti).
  const addFound = (found) => {
    const site = [...['renginiai.json', 'ticketmarket.json'].map((f) => join(cfg.siteDataDir, f)), join(cfg.siteDataDir, '..', 'content', 'renginiai.json')].flatMap(readList);
    const known = db.prepare('SELECT pavadinimas, data FROM renginiai').all().map(asEvent);
    let n = 0;
    for (const e of found) {
      if ([...site, ...known].some((x) => sameEvent(x, e))) continue;
      db.prepare(`INSERT INTO renginiai (pavadinimas, data, laikas, vieta, adresas, organizatorius, kaina, nuoroda, busena, saltinis)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'laukia', 'di')`).run(e.title, e.date, e.time ?? '', e.place ?? '', e.address ?? '', e.organizer ?? '', e.price ?? '', e.url ?? '');
      known.push(e);
      n++;
    }
    return n;
  };

  const page = (req, res, extra = {}, status = 200) => res.status(status).type('html').set('Cache-Control', 'no-store')
    .send(v.eventsView({ user: req.user, pending: rows('laukia'), shown: rows('rodoma'), ok: MSG(req), ...extra }));
  const MSG = (req) => ({
    rasta: `DI paieška baigta. Naujų renginių: ${Number(req.query.n) || 0}.`,
    rodoma: 'Renginys rodomas svetainėje. Svetainė atsinaujins per kelias minutes.',
    atmesta: 'Renginys atmestas – daugiau nebus siūlomas.',
    istrinta: 'Renginys pašalintas iš svetainės.',
    prideta: 'Renginys pridėtas ir rodomas svetainėje.',
    klaida: 'Ieškoti nepavyko. Bandykite vėliau.',
  }[req.query.ok]);
  const fromForm = (b) => normalizeEvent(b, { today: today() });

  app.get('/valdymas/renginiai', (req, res) => page(req, res));

  app.post('/valdymas/renginiai/ieskoti', async (req, res) => {
    try {
      const n = addFound(await findEvents());
      db.prepare("INSERT INTO nustatymai (raktas, reiksme) VALUES ('renginiu_paieska', ?) ON CONFLICT(raktas) DO UPDATE SET reiksme = excluded.reiksme").run(today());
      res.redirect(303, `/valdymas/renginiai?ok=rasta&n=${n}`);
    } catch (e) {
      console.error('Renginių paieška:', e.message);
      res.redirect(303, '/valdymas/renginiai?ok=klaida');
    }
  });

  app.post('/valdymas/renginiai/:id/rodyti', (req, res) => {
    const r = row(req.params.id);
    const e = r && fromForm(req.body);
    if (!e) return page(req, res, { error: 'Patikrinkite pavadinimą, datą (ne praeityje) ir nuorodą.' }, 400);
    db.prepare("UPDATE renginiai SET pavadinimas = ?, data = ?, laikas = ?, vieta = ?, adresas = ?, organizatorius = ?, kaina = ?, nuoroda = ?, busena = 'rodoma' WHERE id = ?")
      .run(e.title, e.date, e.time, e.place, e.address, e.organizer, e.price, e.url, r.id);
    publish();
    res.redirect(303, '/valdymas/renginiai?ok=rodoma');
  });

  app.post('/valdymas/renginiai/:id/atmesti', (req, res) => {
    db.prepare("UPDATE renginiai SET busena = 'atmesta' WHERE id = ?").run(Number(req.params.id));
    res.redirect(303, '/valdymas/renginiai?ok=atmesta');
  });

  // Ištrintas nebesiūlomas iš naujo (lieka kaip „atmestas“)
  app.post('/valdymas/renginiai/:id/istrinti', (req, res) => {
    db.prepare("UPDATE renginiai SET busena = 'atmesta' WHERE id = ?").run(Number(req.params.id));
    publish();
    res.redirect(303, '/valdymas/renginiai?ok=istrinta');
  });

  app.post('/valdymas/renginiai/prideti', (req, res) => {
    const e = fromForm(req.body);
    if (!e) return page(req, res, { error: 'Įrašykite pavadinimą ir datą (ne praeityje). Nuoroda turi prasidėti https://', values: req.body }, 400);
    db.prepare(`INSERT INTO renginiai (pavadinimas, data, laikas, vieta, adresas, organizatorius, kaina, nuoroda, busena, saltinis)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'rodoma', 'ranka')`).run(e.title, e.date, e.time, e.place, e.address, e.organizer, e.price, e.url);
    publish();
    res.redirect(303, '/valdymas/renginiai?ok=prideta');
  });

  return { addFound, publish };
}

// Kasdien apie 7 val. (Vilniaus laiku) – viena paieška per dieną
export function dailySearch({ db, find, addFound, now = () => new Date(), hour = 7, log = console.log }) {
  let busy = false;
  return async () => {
    const t = vilnius(now());
    const last = db.prepare("SELECT reiksme FROM nustatymai WHERE raktas = 'renginiu_paieska'").get()?.reiksme;
    if (busy || t.hour < hour || last === t.iso) return;
    busy = true;
    try {
      const n = addFound(await find());
      db.prepare("INSERT INTO nustatymai (raktas, reiksme) VALUES ('renginiu_paieska', ?) ON CONFLICT(raktas) DO UPDATE SET reiksme = excluded.reiksme").run(t.iso);
      log(`Renginių paieška: naujų ${n}`);
    } catch (e) {
      log(`Renginių paieška nepavyko: ${e.message}`);
    } finally {
      busy = false;
    }
  };
}
