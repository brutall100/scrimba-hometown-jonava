import { get, text, clip } from '../util.js';

export const SOURCES = [
  { name: 'Jonavos žinios', url: 'https://www.jonavoszinios.lt/rss' },
  { name: 'Jonavos naujienos', url: 'https://www.jonavosnaujienos.lt/feed/' },
];

const tag = (item, name) => {
  const m = item.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
  return m ? m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1') : '';
};

// Imame tik antraštę, trumpą ištrauką ir nuorodą. Portalų nuotraukų neimame – tai žurnalistų darbas.
export function parse(xml, source) {
  return xml.split('<item>').slice(1).map((item) => {
    const raw = tag(item, 'description');
    const desc = raw.split(/<p>The post /)[0];
    const summary = clip(text(desc).replace(/\s*\[…\]\s*$/, '…'), 220);
    return {
      title: text(tag(item, 'title')),
      url: text(tag(item, 'link')),
      date: new Date(text(tag(item, 'pubDate'))).toISOString(),
      summary,
      source,
    };
  }).filter((n) => n.title && n.url);
}

export async function fetchData() {
  const results = await Promise.allSettled(SOURCES.map(async (s) => parse(await get(s.url), s.name)));
  const ok = results.filter((r) => r.status === 'fulfilled').flatMap((r) => r.value);
  if (!ok.length) throw results.find((r) => r.reason)?.reason ?? new Error('naujienų nėra');
  return ok.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40);
}
