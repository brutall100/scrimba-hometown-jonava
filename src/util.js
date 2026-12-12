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

export const clip = (s, n) => (s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n - 1)).replace(/[\s,.;:–-]+$/, '') + '…');

export async function get(url, { timeout = 15000, type = 'text' } = {}) {
  const res = await fetch(url, { headers: { 'User-Agent': 'VisitJonavaBot/1.0' }, signal: AbortSignal.timeout(timeout) });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return type === 'json' ? res.json() : res.text();
}
