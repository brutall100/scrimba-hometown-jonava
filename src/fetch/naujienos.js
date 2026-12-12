import { get, text, clip } from '../util.js';

export const SOURCES = [
  { name: 'Jonavos žinios', url: 'https://www.jonavoszinios.lt/rss' },
  { name: 'Jonavos naujienos', url: 'https://www.jonavosnaujienos.lt/feed/' },
];
const MAX_NEW = 8; // tiek straipsnių per kartą parsiunčiama nuotraukai rasti

const tag = (item, name) => {
  const m = item.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
  return m ? m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1') : '';
};

export function parse(xml, source) {
  return xml.split('<item>').slice(1).map((item) => {
    const raw = tag(item, 'description');
    const desc = raw.split(/<p>The post /)[0];
    const summary = clip(text(desc).replace(/\s*\[…\]\s*$/, '…'), 220);
    const image = raw.match(/<img[^>]+src="(https:\/\/[^"]+)"/)?.[1];
    return {
      title: text(tag(item, 'title')),
      url: text(tag(item, 'link')),
      date: new Date(text(tag(item, 'pubDate'))).toISOString(),
      summary,
      source,
      ...(image ? { image } : {}),
    };
  }).filter((n) => n.title && n.url);
}

// Naujienoms be nuotraukos ji imama iš straipsnio (og:image). Jau žinomos – iš ankstesnių duomenų.
// image: '' reiškia „ieškota, nerasta“ – daugiau neklausiama.
export async function addImages(list, prev, load) {
  const known = new Map(prev.filter((n) => typeof n.image === 'string').map((n) => [n.url, n.image]));
  let fetched = 0;
  const out = [];
  for (const n of list) {
    let image = n.image ?? known.get(n.url);
    if (image === undefined && fetched < MAX_NEW) {
      fetched++;
      try { image = (await load(n.url)).match(/<meta property="og:image" content="(https:\/\/[^"]+)"/)?.[1] ?? ''; } catch { /* bandysim kitą kartą */ }
    }
    out.push(image === undefined ? n : { ...n, image });
  }
  return out;
}

export async function fetchData(prev) {
  const results = await Promise.allSettled(SOURCES.map(async (s) => parse(await get(s.url), s.name)));
  const ok = results.filter((r) => r.status === 'fulfilled').flatMap((r) => r.value);
  if (!ok.length) throw results.find((r) => r.reason)?.reason ?? new Error('naujienų nėra');
  const list = ok.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40);
  return addImages(list, Array.isArray(prev) ? prev : [], (u) => get(u));
}
