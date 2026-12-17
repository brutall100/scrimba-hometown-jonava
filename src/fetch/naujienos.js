import { get, text, decode, clip } from '../util.js';
import { tzOffset } from '../html.js';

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

// Krepšinio klubas „Jonava Hipocredit“ (žaidžia Jonavos sporto arenoje): RSS neturi, imame naujienų puslapį.
// Tik antraštė, data, trumpa ištrauka ir nuoroda – jų nuotraukų nerodome.
export const CLUB = 'BC Jonava Hipocredit';
const CLUB_URL = 'https://www.bcjonavahipocredit.lt/naujienos';
export function parseClub(html) {
  return String(html).split('<div class="news-list-post">').slice(1).map((block) => {
    const link = block.match(/<h4><a href="([^"]+)">([\s\S]*?)<\/a><\/h4>/);
    const day = block.match(/fa-calendar-alt"><\/i>\s*(\d{4}-\d{2}-\d{2})/)?.[1];
    if (!link || !day || !link[1].startsWith(`${CLUB_URL}/`)) return null;
    const summary = text(decode(block.match(/<p class="text-justify">([\s\S]*?)<\/p>/)?.[1] ?? '')).replace(/\s*\.\.\.$/, '…');
    return {
      title: text(decode(link[2])),
      url: link[1],
      // Laiko svetainė nerodo – vidurdienis, o rodome tik dieną („Šiandien“, „Vakar“)
      date: new Date(`${day}T12:00:00${tzOffset(day)}`).toISOString(),
      dateOnly: true,
      summary: clip(summary, 220),
      source: CLUB,
    };
  // Išvykos rungtynės vyksta ne Jonavoje – tai ne Jonavos naujiena (ir ne Jonavos pulsas)
  }).filter((n) => n && n.title && !/\bišvyk/i.test(`${n.title} ${n.summary}`));
}

export async function fetchData() {
  const results = await Promise.allSettled([
    ...SOURCES.map(async (s) => parse(await get(s.url), s.name)),
    (async () => parseClub(await get(CLUB_URL)))(),
  ]);
  const lists = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
  if (!lists.flat().length) throw results.find((r) => r.reason)?.reason ?? new Error('naujienų nėra');
  return mergeSources(lists);
}

// 40 naujausių iš visų šaltinių, bet kiekvienam šaltiniui – bent 6 jo naujausios
// (kitaip dažnai rašantis portalas išstumia retesnius: klubą, kitą portalą)
export function mergeSources(lists, { total = 40, each = 6 } = {}) {
  const byDate = (a, b) => b.date.localeCompare(a.date);
  const keep = new Set(lists.flat().sort(byDate).slice(0, total));
  for (const l of lists) for (const n of [...l].sort(byDate).slice(0, each)) keep.add(n);
  return [...keep].sort(byDate);
}
