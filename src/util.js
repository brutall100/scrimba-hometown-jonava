const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '—', laquo: '«', raquo: '»', bdquo: '„', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', euro: '€',
  // Lietuviškos raidės (didžiosios ir mažosios skiriasi, todėl ieškoma pirma tiksliai)
  aogon: 'ą', Aogon: 'Ą', ccaron: 'č', Ccaron: 'Č', eogon: 'ę', Eogon: 'Ę', edot: 'ė', Edot: 'Ė', iogon: 'į', Iogon: 'Į',
  scaron: 'š', Scaron: 'Š', uogon: 'ų', Uogon: 'Ų', umacr: 'ū', Umacr: 'Ū', zcaron: 'ž', Zcaron: 'Ž' };

export const decode = (s = '') =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1));
    return NAMED[e] ?? NAMED[e.toLowerCase()] ?? m;
  });

export const text = (html = '') => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

// Kavinės raktas pagal pavadinimą (tas pats svetainėje ir valdymo panelėje): „Kavinė „Upė““ → kavine-upe
const LT = { ą: 'a', č: 'c', ę: 'e', ė: 'e', į: 'i', š: 's', ų: 'u', ū: 'u', ž: 'z' };
export const foodKey = (name = '') => name.toLowerCase().replace(/[ąčęėįšųūž]/g, (c) => LT[c]).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const clip = (s, n) => (s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n - 1)).replace(/[\s,.;:–-]+$/, '') + '…');

export async function get(url, { timeout = 15000, type = 'text' } = {}) {
  const res = await fetch(url, { headers: { 'User-Agent': 'VisitJonavaBot/1.0' }, signal: AbortSignal.timeout(timeout) });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return type === 'json' ? res.json() : res.text();
}

// Ar tai tas pats renginys: ta pati diena ir panašus pavadinimas (bent 60 % ilgesnių žodžių sutampa)
const eventWords = (t) => new Set(String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter((w) => w.length >= 4));
export function sameEvent(a, b) {
  if (!a || !b || a.date !== b.date) return false;
  const x = eventWords(a.title), y = eventWords(b.title);
  const common = [...x].filter((w) => y.has(w)).length;
  return common > 0 && common >= Math.min(x.size, y.size) * 0.6;
}
