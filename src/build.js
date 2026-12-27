import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync, cpSync, renameSync, readdirSync, statSync, utimesSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import cfg from './site.config.js';
import { ltDate, ltTime } from './html.js';
import { sameEvent } from './util.js';
import * as pages from './pages.js';
import { routes } from './marsrutai.js';
import { plan } from './pranesimai.js';
import { riverNow } from './fetch/neris.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// Versijos žymė ?v= – dizaino ir naršyklės JS turinio „piršto atspaudas“: keičiasi tik pasikeitus failams,
// ne kas valandą (kitaip kas valandą pasikeistų visi puslapiai ir jų ETag)
function assetVersion() {
  const h = createHash('sha1');
  const files = [join(ROOT, 'public/css/site.css'), ...readdirSync(join(ROOT, 'public/js')).filter((f) => f.endsWith('.js')).sort().map((f) => join(ROOT, 'public/js', f)),
    ...['hours', 'gyvai', 'planas', 'viktorina', 'sw', 'dezute'].map((f) => join(ROOT, `src/${f}.js`))];
  for (const f of files) if (existsSync(f)) h.update(readFileSync(f));
  return BigInt(`0x${h.digest('hex').slice(0, 12)}`).toString(36).padStart(8, '0').slice(-8);
}

// Nepasikeitusiems failams grąžinama sena data: tada ir ETag/Last-Modified nesikeičia, o naršyklė gauna 304, ne visą failą
const walk = (dir, base = dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name), base) : [join(dir, d.name).slice(base.length + 1)]));
export function keepTimes(oldDir, newDir) {
  if (!existsSync(oldDir)) return 0;
  let kept = 0;
  for (const rel of walk(newDir)) {
    const before = join(oldDir, rel), after = join(newDir, rel);
    if (!existsSync(before)) continue;
    const s = statSync(before);
    if (!s.isFile() || s.size !== statSync(after).size || !readFileSync(before).equals(readFileSync(after))) continue;
    utimesSync(after, s.atime, s.mtime);
    kept++;
  }
  return kept;
}
const readJson = (file, fallback) => {
  try { return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : fallback; } catch { return fallback; }
};

// Galerija: pirma nuotraukos iš panelės, po jų – svetainės pačios (content/galerija.json, failai public/img/galerija/).
// Renginiai: JKC + kiti šaltiniai. Tas pats renginys (ta pati diena, panašus pavadinimas) rodomas vieną kartą – iš JKC.
// Tas pats renginys iš kelių šaltinių – lieka pirmasis; trūkstamą kainą ir bilietų nuorodą paima iš dublikato
function allEvents(jkc, others) {
  const list = Array.isArray(jkc) ? [...jkc] : [];
  for (const e of Array.isArray(others) ? others : []) {
    if (!e?.date || !e?.title) continue;
    const i = list.findIndex((x) => sameEvent(x, e));
    if (i < 0) { list.push(e); continue; }
    const d = list[i].details ?? {};
    const fill = Object.fromEntries(['price', 'tickets'].filter((k) => !d[k] && e.details?.[k]).map((k) => [k, e.details[k]]));
    if (Object.keys(fill).length) list[i] = { ...list[i], details: { ...d, ...fill } };
  }
  return list;
}

function mergeGallery(panel, local) {
  const photos = [...(panel?.photos ?? []), ...(local?.photos ?? [])];
  if (!photos.length) return null;
  const themes = [...(panel?.themes ?? []), ...(local?.themes ?? [])].filter((t, i, all) => all.findIndex((x) => x.slug === t.slug) === i);
  return { themes, photos };
}

export async function build({ dataDir = join(ROOT, 'data'), outDir = join(ROOT, 'dist'), localGallery = join(ROOT, 'content/galerija.json'), contentEvents = join(ROOT, 'content/renginiai.json'), now = new Date() } = {}) {
  const d = (f, fb) => readJson(join(dataDir, f), fb);
  const today = ltDate(now);
  const status = d('status.json', {});
  // Šiandienos renginys slepiamas, kai nuo jo pradžios praėjo 3 valandos
  const threeAgo = new Date(+now - 3 * 3600e3);
  const cutoff = ltDate(threeAgo) < today ? '00:00' : ltTime(threeAgo);
  const lastOk = Object.values(status).map((s) => s.lastSuccess).filter(Boolean).sort().at(-1);
  const ctx = {
    now,
    today,
    tomorrow: ltDate(new Date(+now + 864e5)),
    weekEnd: ltDate(new Date(+now + 6 * 864e5)),
    version: assetVersion(),
    updated: lastOk ? new Date(lastOk) : null,
    weather: d('orai.json', null),
    river: riverNow(d('neris.json', null), now),
    events: allEvents(d('renginiai.json', []), [...d('krepsinis.json', []), ...d('ticketmarket.json', []), ...d('renginiai-panele.json', []), ...readJson(contentEvents, [])])
      .filter((e) => e.date > today || (e.date === today && (!e.time || e.time.slice(0, 5) >= cutoff))).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)),
    news: d('naujienos.json', []),
    // Jei OpenStreetMap dar nė karto neatsakė, rodoma atsarginė kopija iš content/
    food: d('maistas.json', null) ?? readJson(join(ROOT, 'content/maistas-atsarginis.json'), []),
    stats: d('statistika.json', null) ?? readJson(join(ROOT, 'content/statistika-atsarginis.json'), null),
    places: readJson(join(ROOT, 'content/vietos.json'), []),
    // Jonavos vieta tarp Lietuvos miestų pagal gyventojų skaičių (atnaujinama ranka kartą per metus)
    cityRank: readJson(join(ROOT, 'content/miestai.json'), null),
    holidays: readJson(join(ROOT, 'content/sventes.json'), []),
    gallery: mergeGallery(d('galerija.json', null), readJson(localGallery, null)),
    hero: d('galerija.json', null)?.hero ?? null,
    status,
  };
  // Kiekvienas renginys gauna adresą pagal jkc.lt nuorodą; tas pats renginys kitą dieną – su data gale
  // Krepšinio varžovo logotipas: turimas (public/img/klubai) arba atnaujinimo parsiųstas (data/klubai); nėra – tik mūsų
  const clubLogo = (slug) => (/^[a-z0-9-]+$/.test(slug ?? '') && [join(ROOT, 'public/img/klubai'), join(dataDir, 'klubai')].some((dir) => existsSync(join(dir, `${slug}.webp`))) ? `/img/klubai/${slug}.webp` : '');
  const used = new Set();
  ctx.events = ctx.events.map((e) => {
    if (e.source === 'krepsinis') e = { ...e, details: { ...e.details, opponentLogo: clubLogo(e.details?.opponentSlug) } };
    const base = e.slug || ((e.url.split('/').filter(Boolean).pop() || 'renginys').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'renginys');
    const slug = used.has(base) ? `${base}-${e.date}` : base;
    used.add(slug);
    return { ...e, slug };
  });
  // Nuotraukos su naujienų tema – prie naujienų; „tik prie naujienų“ – ne galerijoje, ne kavinių kortelėse
  ctx.newsPhotos = (ctx.gallery?.photos ?? []).filter((p) => p.news);
  if (ctx.gallery) {
    const shown = ctx.gallery.photos.filter((p) => !p.newsOnly);
    ctx.gallery = shown.length ? { ...ctx.gallery, photos: shown, themes: ctx.gallery.themes.filter((t) => shown.some((p) => p.theme === t.slug)) } : null;
  }
  // Lankytinai vietai be savos nuotraukos – naujausia panelėje jai priskirta (vietos slug)
  const placePhoto = new Map();
  for (const p of ctx.gallery?.photos ?? []) if (p.place && !placePhoto.has(p.place)) placePhoto.set(p.place, p);
  ctx.places = ctx.places.map((pl) => {
    const ph = !pl.image && placePhoto.get(pl.slug);
    return ph ? { ...pl, image: { src: ph.src, thumb: ph.thumb, w: ph.w, h: ph.h, author: ph.author } } : pl;
  });
  ctx.facts = readJson(join(ROOT, 'content/viktorina.json'), []);
  ctx.routes = routes(readJson(join(ROOT, 'content/marsrutai.json'), []), ctx.places);
  // Orų prognozė be praėjusių dienų
  if (ctx.weather) ctx.weather = { ...ctx.weather, days: ctx.weather.days.filter((x) => x.date >= today) };

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  cpSync(join(ROOT, 'public'), outDir, { recursive: true });
  if (existsSync(join(dataDir, 'klubai'))) cpSync(join(dataDir, 'klubai'), join(outDir, 'img/klubai'), { recursive: true, filter: (f) => !/\.[^/]+$/.test(f) || f.endsWith('.webp') });
  mkdirSync(join(outDir, 'js'), { recursive: true });
  cpSync(join(ROOT, 'src/hours.js'), join(outDir, 'js/hours.js'));
  cpSync(join(ROOT, 'src/gyvai.js'), join(outDir, 'js/gyvai.js'));
  cpSync(join(ROOT, 'src/planas.js'), join(outDir, 'js/planas.js'));
  cpSync(join(ROOT, 'src/dezute.js'), join(outDir, 'js/dezute.js'));
  cpSync(join(ROOT, 'src/viktorina.js'), join(outDir, 'js/viktorina.js'));

  const write = (path, content) => {
    const file = join(outDir, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, String(content));
  };

  write('index.html', pages.home(ctx));
  write('renginiai/index.html', pages.eventsPage(ctx));
  write('renginiai/kalendorius.ics', pages.eventsIcs(ctx));
  for (const e of ctx.events) {
    write(`renginiai/${e.slug}/index.html`, pages.eventPage(e, ctx));
    write(`renginiai/${e.slug}/renginys.ics`, pages.eventIcs(e, ctx));
  }
  write('lankytinos-vietos/index.html', pages.placesPage(ctx));
  write('viktorina/index.html', pages.quizPage(ctx));
  if (ctx.routes.length) write('marsrutai/index.html', pages.routesPage(ctx));
  for (const r of ctx.routes) write(`marsrutai/${r.slug}/index.html`, pages.routePage(r, ctx));
  for (const p of ctx.places) write(`lankytinos-vietos/${p.slug}/index.html`, pages.placePage(p, ctx));
  write('kur-pavalgyti/index.html', pages.foodPage(ctx));
  write('naujienos/index.html', pages.newsPage(ctx));
  const hasGallery = Boolean(ctx.gallery?.photos?.length);
  if (hasGallery) write('galerija/index.html', pages.galleryPage(ctx));
  write('404.html', pages.notFound(ctx));
  // Programėlė: manifestas, „variklis“ (svetainės šaknyje – kad apimtų visus puslapius) ir puslapis be interneto
  write('manifest.webmanifest', pages.manifest());
  // Variklis – klasikinis scenarijus (be import): pranešimų dėžutės funkcijos įdedamos į jį
  const dezute = readFileSync(join(ROOT, 'src/dezute.js'), 'utf8').replace(/^export /gm, '');
  write('sw.js', `const BASE = '${cfg.basePath}';\n${dezute}\n${readFileSync(join(ROOT, 'src/sw.js'), 'utf8')}`);
  write('neprisijungus.html', pages.offlinePage(ctx));
  write('programele/index.html', pages.appPage(ctx));
  write('pranesimai.json', JSON.stringify({ generated: now.toISOString(), items: plan({ now, events: ctx.events, holidays: ctx.holidays, news: ctx.news, weather: ctx.weather }) }, null, 1));

  const urls = ['/', '/renginiai/', '/lankytinos-vietos/', '/kur-pavalgyti/', '/naujienos/', ...(hasGallery ? ['/galerija/'] : []), ...ctx.places.map((p) => `/lankytinos-vietos/${p.slug}/`), ...ctx.events.map((e) => `/renginiai/${e.slug}/`), '/viktorina/', '/programele/', ...(ctx.routes.length ? ['/marsrutai/', ...ctx.routes.map((r) => `/marsrutai/${r.slug}/`)] : [])];
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((p) => `  <url><loc>${cfg.siteUrl}${p}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${cfg.siteUrl}/sitemap.xml\n`);
  return { pages: urls.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Kepam į dist.new ir tik tada sukeičiam: lankytojai niekada nemato pusiau paruoštos svetainės.
  const dist = join(ROOT, 'dist');
  const r = await build({ outDir: `${dist}.new` });
  keepTimes(dist, `${dist}.new`);
  rmSync(`${dist}.old`, { recursive: true, force: true });
  if (existsSync(dist)) renameSync(dist, `${dist}.old`);
  renameSync(`${dist}.new`, dist);
  rmSync(`${dist}.old`, { recursive: true, force: true });
  console.log(`✓ sugeneruota ${r.pages} puslapių į dist/`);
}
