// Patvirtintos nuotraukos iš valdymo panelės (galerija.json Cloudflare R2 saugykloje).
import { get } from '../util.js';
import { TOPIC_SLUGS, keywordList } from '../temos.js';

const URL_OK = /^https?:\/\/[^\s"'<>]+$/i;
const str = (s, max) => (typeof s === 'string' ? s.slice(0, max) : '');

export function parse(json) {
  if (!json || !Array.isArray(json.photos) || !Array.isArray(json.themes)) throw new Error('netinkamas galerija.json');
  const themes = json.themes.filter((t) => typeof t?.slug === 'string' && typeof t?.name === 'string').map((t) => ({ slug: t.slug, name: str(t.name, 40) }));
  const known = new Set(themes.map((t) => t.slug));
  const photos = json.photos.filter((p) => p && known.has(p.theme) && URL_OK.test(p.src) && URL_OK.test(p.thumb) && Number.isInteger(p.w) && Number.isInteger(p.h) && p.w > 0 && p.h > 0)
    .map((p) => ({ id: p.id, theme: p.theme, author: str(p.author, 60), caption: str(p.caption, 200), w: p.w, h: p.h, src: p.src, thumb: p.thumb, date: str(p.date, 10),
      ...(typeof p.place === 'string' && /^[a-z0-9-]{1,80}$/.test(p.place) && { place: p.place }),
      ...(TOPIC_SLUGS.has(p.news) && { news: p.news }),
      ...(TOPIC_SLUGS.has(p.news) && p.newsOnly === true && { newsOnly: true }),
      ...(TOPIC_SLUGS.has(p.news) && Array.isArray(p.keywords) && keywordList(p.keywords).length && { keywords: keywordList(p.keywords) }) }));
  const used = new Set(photos.map((p) => p.theme));
  // Pradžios nuotrauka (pasirinkta panelėje). Netinkama – svetainė rodo numatytąją.
  const h = json.hero;
  const hero = h && URL_OK.test(h.src) && Number.isInteger(h.w) && Number.isInteger(h.h) && h.w > 0 && h.h > 0
    ? { id: h.id, author: str(h.author, 60), caption: str(h.caption, 200), w: h.w, h: h.h, src: h.src } : undefined;
  return { themes: themes.filter((t) => used.has(t.slug)), photos, ...(hero && { hero }) };
}

export async function fetchData() {
  const url = process.env.GALLERY_URL;
  // ?v= apeina talpyklas, kad naujos nuotraukos atsirastų greitai
  return parse(await get(`${url}${url.includes('?') ? '&' : '?'}v=${Date.now()}`, { type: 'json' }));
}
