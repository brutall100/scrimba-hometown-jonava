// BC Jonava Hipocredit namų rungtynės (Jonavos sporto arena) – iš klubo tvarkaraščio.
// Imame tik faktus: data, laikas, varžovas, lyga, bilietų nuoroda. Prie rungtynių – klubo ir varžovo logotipai (laikomi pas mus).
import { existsSync } from 'node:fs';
import { get, decode, text } from '../util.js';

export const CLUB = 'BC Jonava Hipocredit';
export const CLUB_URL = 'https://www.bcjonavahipocredit.lt/tvarkarastis';
export const CLUB_LOGO = '/img/renginiai/bc-jonava-hipocredit.webp';

const MONTHS = ['sausio', 'vasario', 'kovo', 'balandžio', 'gegužės', 'birželio', 'liepos', 'rugpjūčio', 'rugsėjo', 'spalio', 'lapkričio', 'gruodžio'];
const LEAGUES = { LKL: 'Lietuvos krepšinio lyga (LKL)', ENBL: 'Europos šiaurės krepšinio lyga (ENBL)', KMT: 'Karaliaus Mindaugo taurė' };
const LT = { ą: 'a', č: 'c', ę: 'e', ė: 'e', į: 'i', š: 's', ų: 'u', ū: 'u', ž: 'z' };
// Varžovų logotipai – public/img/klubai/<pavadinimas>.webp (naujam varžovui failą įdėti ranka; kol nėra – be logotipo)
const opponentLogo = (slug) => (existsSync(new URL(`../../public/img/klubai/${slug}.webp`, import.meta.url)) ? `/img/klubai/${slug}.webp` : '');
const slugify = (s) => s.toLowerCase().replace(/[ąčęėįšųūž]/g, (c) => LT[c]).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Tvarkaraštyje metų nėra – imame tuos, kuriais data arčiausiai šiandienos
function nearestDate(month, dayNum, now) {
  const y = now.getUTCFullYear();
  const pad = (n) => String(n).padStart(2, '0');
  return [y - 1, y, y + 1].map((yy) => `${yy}-${pad(month)}-${pad(dayNum)}`)
    .sort((a, b) => Math.abs(Date.parse(a) - now) - Math.abs(Date.parse(b) - now))[0];
}

export function parse(html, now = new Date()) {
  return String(html).split('next-match-fixtures').slice(1).map((block) => {
    const ul = block.match(/<ul class="match-teams-vs">([\s\S]*?)<\/ul>/)?.[1] ?? '';
    const teams = [...ul.matchAll(/<li class="team-logo">([\s\S]*?)<\/li>/g)].map((m) => decode(text(m[1].match(/<strong>([\s\S]*?)<\/strong>/)?.[1] ?? '')));
    const when = text(ul.match(/<li class="mvs">\s*<p>([\s\S]*?)<\/p>/)?.[1] ?? '');
    const m = when.match(/^(?:(\S+)\s+)?(\p{L}+)\s+(\d{1,2})\s+(\d{1,2}):(\d{2})$/u);
    const place = text(block.match(/fa-location-arrow"><\/i>([^<]*)/)?.[1] ?? '');
    const month = m ? MONTHS.indexOf(m[2].toLowerCase()) + 1 : 0;
    if (teams.length !== 2 || !month || !/jonav/i.test(teams[0]) || !/jonav/i.test(place)) return null;
    const href = block.match(/<a href="([^"]+)"[^>]*>\s*<i class="fas fa-ticket/)?.[1] ?? '';
    const date = nearestDate(month, Number(m[3]), now);
    const league = m[1] ?? '';
    return {
      date,
      time: `${m[4].padStart(2, '0')}:${m[5]}`,
      venue: '',
      title: `${teams[0]} – ${teams[1]}`,
      url: CLUB_URL,
      slug: `krepsinis-${date}-${slugify(teams[1])}`,
      source: 'krepsinis',
      place,
      organizer: CLUB,
      league,
      details: {
        image: CLUB_LOGO,
        imageKind: 'logo',
        imageCredit: CLUB,
        opponent: teams[1],
        opponentLogo: opponentLogo(slugify(teams[1])),
        about: [league ? `Krepšinio rungtynės – ${LEAGUES[league] ?? league}.` : 'Krepšinio rungtynės.'],
        price: '',
        tickets: /^https:\/\//i.test(href) ? decode(href) : '',
      },
    };
  }).filter(Boolean);
}

export async function fetchData() {
  return parse(await get(CLUB_URL));
}
