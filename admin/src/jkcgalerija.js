// JKC renginių nuotraukos (Jonavos kultūros centras leido 2026-12-18: „nuotraukas imkite iš mūsų“).
// Kartą per dieną: pirmą kartą – 4 naujausi albumai, vėliau – kiekvienas naujas (jkc.lt/nuotrauku-galerijos) → po 6 nuotraukas tolygiai iš albumo,
// WebP ir saugykla kaip įkeliant ranka, bet BE veidų suliejimo (vieši renginiai – rodome kaip paskelbta jkc.lt; Aldas ir JKC 2026-12-19),
// autorius – „Jonavos kultūros centras“.

const BASE = 'https://www.jkc.lt';
const ALBUM = /^https:\/\/www\.jkc\.lt\/nuotrauku-galerija\/[a-z0-9-]+$/;
const PHOTO = /^https:\/\/www\.jkc\.lt\/storage\/\d+\/conversions\/[A-Za-z0-9]+-item-1280\.jpg$/;
export const AUTHOR = 'Jonavos kultūros centras';
const PER_ALBUM = 6;
const FIRST = 4; // pirmą kartą – tiek naujausių albumų (kitaip galeriją užtvindytų šimtai senų nuotraukų)
const MONTHS = ['sausio', 'vasario', 'kovo', 'balandžio', 'gegužės', 'birželio', 'liepos', 'rugpjūčio', 'rugsėjo', 'spalio', 'lapkričio', 'gruodžio'];

const decode = (s) => String(s).replace(/&quot;/g, '"').replace(/&#039;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ');
const clean = (s) => decode(String(s).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

// Galerijų sąrašas (jkc.lt rikiuoja nuo naujausio)
export function parseAlbums(html) {
  const seen = new Set();
  return [...String(html).matchAll(/<h2 class="title"[^>]*><a href="([^"]+)">([\s\S]*?)<\/a>/g)]
    .map(([, url, title]) => ({ url, title: clean(title) }))
    .filter((a) => ALBUM.test(a.url) && a.title && !seen.has(a.url) && seen.add(a.url));
}

export function parseAlbum(html) {
  const t = String(html);
  const photos = [...new Set([...t.matchAll(/href="([^"]+-item-1280\.jpg)"/g)].map((m) => m[1]))].filter((u) => PHOTO.test(u));
  return {
    // Albumo pavadinimas – antraštė prieš datą (pirmoji puslapyje – „Nuotraukų galerijos 2026“)
    title: clean(t.match(/<h2[^>]*>([^<]*)<\/h2>\s*<div class="blog-post-meta">/)?.[1] ?? t.match(/<meta property="og:title" content="([^"|]+)/)?.[1] ?? ''),
    date: t.match(/fa-calendar-alt"><\/i>\s*(\d{4}-\d{2}-\d{2})/)?.[1] ?? '',
    photos,
  };
}

// n elementų tolygiai iš sąrašo: pirmas, paskutinis ir tarp jų
export const pickEven = (list, n) => (list.length <= n ? [...list] : Array.from({ length: n }, (_, i) => list[Math.round((i * (list.length - 1)) / (n - 1))]));

const ltLong = (iso) => `${iso.slice(0, 4)} m. ${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)} d.`;
const vilniusDay = (d) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Vilnius' });

export function jkcImporter({ db, get, getBuffer, process, put, remove = async () => {}, newKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`, changed, now = () => new Date(), hour = 8, log = console.log }) {
  db.exec(`CREATE TABLE IF NOT EXISTS jkc_albumai (
    nuoroda TEXT PRIMARY KEY, pavadinimas TEXT NOT NULL DEFAULT '', data TEXT NOT NULL DEFAULT '', nuotrauku INTEGER NOT NULL DEFAULT 0,
    sukurta TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')))`);
  const theme = () => db.prepare("SELECT id FROM temos WHERE slug = 'sventes-ir-renginiai'").get()?.id ?? db.prepare('SELECT id FROM temos ORDER BY eile LIMIT 1').get()?.id;
  const known = (url) => Boolean(db.prepare('SELECT 1 FROM jkc_albumai WHERE nuoroda = ?').get(url));
  const remember = (url, title, date, n) => db.prepare('INSERT OR IGNORE INTO jkc_albumai (nuoroda, pavadinimas, data, nuotrauku) VALUES (?, ?, ?, ?)').run(url, title, date, n);
  let busy = false;

  return async () => {
    const t = now();
    const today = vilniusDay(t);
    const last = db.prepare("SELECT reiksme FROM nustatymai WHERE raktas = 'jkc_galerijos'").get()?.reiksme;
    const hourNow = Number(t.toLocaleString('en-GB', { timeZone: 'Europe/Vilnius', hour: '2-digit', hour12: false }));
    if (busy || last === today || hourNow < hour) return;
    busy = true;
    let added = 0;
    try {
      // Vieną kartą: anksčiau paimtos (su sulietais veidais) JKC nuotraukos ištrinamos ir paimamos iš naujo be suliejimo.
      // Liečiamos tik JKC nuotraukos (saltinis = 'jkc'), kitos – ne.
      if (db.prepare("SELECT reiksme FROM nustatymai WHERE raktas = 'jkc_be_suliejimo'").get()?.reiksme !== '1') {
        for (const { id, raktas } of db.prepare("SELECT id, raktas FROM nuotraukos WHERE saltinis = 'jkc'").all()) {
          await remove(raktas);
          db.prepare('DELETE FROM nuotraukos WHERE id = ?').run(id);
        }
        db.prepare('DELETE FROM jkc_albumai').run();
        db.prepare("INSERT INTO nustatymai (raktas, reiksme) VALUES ('jkc_be_suliejimo', '1') ON CONFLICT(raktas) DO UPDATE SET reiksme = '1'").run();
      }
      const year = +today.slice(0, 4);
      const albums = [];
      for (const y of [year, year - 1]) albums.push(...parseAlbums(await get(`${BASE}/nuotrauku-galerijos/${y}`).catch(() => '')));
      // Sąrašas – nuo naujausio. Pirmą kartą imame FIRST naujausių, likusius tik pažymime (jų puslapių nesiunčiame);
      // vėliau – kiekvieną dar nematytą (nauji atsiranda sąrašo viršuje)
      const first = !db.prepare('SELECT COUNT(*) n FROM jkc_albumai').get().n;
      let taken = 0;
      for (const a of albums) {
        if (known(a.url)) continue;
        if (first && taken >= FIRST) { remember(a.url, a.title, '', 0); continue; }
        taken++;
        const album = parseAlbum(await get(a.url));
        if (!album.date || !album.photos.length) { remember(a.url, a.title, album.date, 0); continue; }
        const title = album.title || a.title;
        let n = 0;
        for (const url of pickEven(album.photos, PER_ALBUM)) {
          try {
            const p = await process(await getBuffer(url));
            const key = newKey();
            await put(key, p.full, p.thumb);
            db.prepare(`INSERT INTO nuotraukos (tema_id, autorius, aprasymas, busena, raktas, plotis, aukstis, veidai, saltinis, dydis_pries, dydis_po, fotografuota)
              VALUES (?, ?, ?, 'rodoma', ?, ?, ?, ?, 'jkc', ?, ?, ?)`).run(theme(), AUTHOR, `${title}, ${ltLong(album.date)}`.slice(0, 200), key, p.width, p.height, p.faces ?? 0, 0, p.full.length, album.date);
            n++;
          } catch (e) {
            log(`JKC nuotrauka ${url}: ${e.message}`);
          }
        }
        remember(a.url, title, album.date, n);
        added += n;
      }
      db.prepare("INSERT INTO nustatymai (raktas, reiksme) VALUES ('jkc_galerijos', ?) ON CONFLICT(raktas) DO UPDATE SET reiksme = excluded.reiksme").run(today);
      if (added) await changed();
      log(`JKC galerijos: naujų nuotraukų ${added}`);
    } catch (e) {
      log(`JKC galerijos nepavyko: ${e.message}`);
    } finally {
      busy = false;
    }
  };
}

// Tikras parsiuntimas (serveryje): tekstas ir paveikslėlis iš jkc.lt
export const fetchText = async (url) => {
  const res = await fetch(url, { headers: { 'User-Agent': 'JonavosGidas/1.0' }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
};
export const fetchBuffer = async (url) => {
  const res = await fetch(url, { headers: { 'User-Agent': 'JonavosGidas/1.0' }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > 15 * 1024 * 1024) throw new Error('per didelis failas');
  return buf;
};
