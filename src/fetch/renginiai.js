import { get, decode, text, clip } from '../util.js';

const BASE = 'https://www.jkc.lt/renginiai';
const MAX_NEW = 8; // tiek naujų renginių puslapių parsiunčiama per vieną kartą – jkc.lt neapkraunam

export function parse(html) {
  return html.split('class="blog__post-two').slice(1).map((block) => {
    const link = block.match(/<h2 class="title"><a href="([^"]+)">([\s\S]*?)<\/a>/);
    const date = block.match(/fa-calendar-alt"><\/i>\s*(\d{4}-\d{2}-\d{2})/);
    if (!link || !date) return null;
    const time = block.match(/fa-clock"><\/i>([\s\S]*?)<\/(?:li|ul)>/);
    const venue = block.match(/<div class="pt-1">([\s\S]*?)<\/div>/);
    return {
      date: date[1],
      time: time ? text(time[1]).replace(/\s*-\s*/, '–') : '',
      venue: venue ? text(venue[1]) : '',
      title: decode(text(link[2])),
      url: link[1],
    };
  }).filter(Boolean);
}

// Vieno renginio puslapis: nuotrauka, trumpas aprašymas (tik sakiniai, ne aktorių sąrašai), kaina, bilietų nuoroda
export function parseDetails(html) {
  const info = (label) => html.match(new RegExp(`<span>${label}:</span>([\\s\\S]*?)</li>`))?.[1] ?? '';
  const image = html.match(/<meta property="og:image" content="(https:\/\/[^"]+)"/)?.[1] ?? '';
  const body = html.match(/<hr class="hr" \/>([\s\S]*?)<div class="blog__details-inner"/)?.[1] ?? '';
  const about = [];
  for (const line of body.split(/<\/p>|<br\s*\/?>/i).map(text)) {
    const total = about.join(' ').length;
    if (about.length === 3 || total >= 500) break;
    const sentence = line.length >= 60 && /[.!?…“”"»]$/.test(line);
    if (sentence && !/^Daugiau informacijos/i.test(line) && !/^[A-ZĄČĘĖĮŠŲŪŽ ]+:/.test(line)) about.push(clip(line, Math.max(120, 650 - total)));
  }
  return {
    image,
    about,
    price: text(info('Kaina')).replace(/\s*Eur\.?$/i, ' €'),
    tickets: info('Bilietai').match(/href="(https?:\/\/[^"]+)"/)?.[1] ?? '',
  };
}

// Prie sąrašo prideda smulkmenas. Per kartą parsiunčiama ne daugiau MAX_NEW puslapių: pirma nauji renginiai,
// tada seniausiai tikrinti (JKC keičia plakatus, kainas – jų prašymu informacija turi būti aktuali).
const STALE = 6 * 3600e3;
export async function addDetails(list, prev, load, now = new Date()) {
  const known = new Map(prev.filter((e) => e.details).map((e) => [e.url, e.details]));
  const urls = [...new Set(list.map((e) => e.url))];
  const fresh = urls.filter((u) => !known.has(u));
  const stale = urls.filter((u) => known.has(u) && !(now - Date.parse(known.get(u).checked ?? '') < STALE))
    .sort((x, y) => (known.get(x).checked ?? '').localeCompare(known.get(y).checked ?? ''));
  for (const url of [...fresh, ...stale].slice(0, MAX_NEW)) {
    try { known.set(url, { ...parseDetails(await load(url)), checked: now.toISOString() }); } catch { /* bandysim kitą kartą, lieka seni duomenys */ }
  }
  return list.map((e) => (known.has(e.url) ? { ...e, details: known.get(e.url) } : e));
}

export async function fetchData(prev) {
  const pages = await Promise.all([BASE, `${BASE}?page=2`].map((u) => get(u)));
  const seen = new Set();
  const list = pages.flatMap(parse).filter((e) => !seen.has(e.url + e.date) && seen.add(e.url + e.date));
  return addDetails(list, Array.isArray(prev) ? prev : [], (u) => get(u));
}
