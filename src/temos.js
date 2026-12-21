// Naujienų temos: pagal žodžius antraštėje (santraukose per daug pašalinių žodžių – tema dažnai klysdavo).
// Naudoja svetainė (temos kortelė ir temos nuotrauka prie naujienos) ir panelė (laukelis „Naujienų tema“).
export const NEWS_TOPICS = [
  { slug: 'ivykiai', label: 'Įvykiai', emoji: '🚒', color: '#b4483a', re: /ugniages|gaisr|policij|pareigūn|avarij|promil|girt|vagys|vagi[sš]|pavog|sulaiky|nusikal|smurt|žuvo|sužeist|nelaim|gelbėtoj|eismo įvyk/ },
  { slug: 'sportas', label: 'Sportas', emoji: '⚽', color: '#2f7d55', re: /\bfk\b|krepšin|futbol|sport|trenir|čempion|varžyb|triatl|bėgim|rungtyn|turnyr|olimpin/ },
  { slug: 'sveikata', label: 'Sveikata', emoji: '🩺', color: '#2a7f95', re: /gydytoj|ligonin|sveikat|pacient|vaist|poliklinik|medicin|slaug/ },
  { slug: 'svietimas', label: 'Švietimas', emoji: '🎒', color: '#5a7d2f', re: /mokykl|gimnazij|mokin|mokytoj|švietim|darželi|studen|olimpiad/ },
  { slug: 'kultura', label: 'Kultūra', emoji: '🎭', color: '#7d55b4', re: /parod[aoų]|koncert|spektakl|kultūr|menin|knyg|festival|muziej|teatr|kino\b|film/ },
  { slug: 'keliai', label: 'Keliai', emoji: '🚗', color: '#5d6f86', re: /regitr|vairuot|padang|automobil|autobus|eism|gatv|kel(io|ių|iai|yje|ias)\b|tilt/ },
  { slug: 'pinigai', label: 'Pinigai', emoji: '💶', color: '#a8781f', re: /kain[aoų]|pinig|\beur|mokesč|pensij|bank|draudim|atlyginim|įmon|prekyb|krepšel|išmok/ },
  { slug: 'savivalda', label: 'Savivalda', emoji: '🏛️', color: '#3b6ea5', re: /taryb|savivald|\bmer(as|o|ui|ą)\b|seniūn|administracij|rinkim/ },
  { slug: 'gamta', label: 'Gamta', emoji: '🌳', color: '#4f7f3a', re: /miškų|miškin|miške|gamt|\bneri[sesųj]|upė|parke\b|medži|paukšč|gyvūn|orai\b|plikled/ },
];
export const OTHER_TOPIC = { slug: 'jonava', label: 'Jonava', emoji: '📰', color: '#4f6b6e' };
// Visos temos, kurias galima pasirinkti panelėje (su „Jonava“ – bendros miesto nuotraukos)
export const ALL_TOPICS = [...NEWS_TOPICS, OTHER_TOPIC];
export const TOPIC_SLUGS = new Set(ALL_TOPICS.map((t) => t.slug));

export function newsTopic(n) {
  // Krepšinio klubo naujienos – visada sportas (antraštėse dažnai tik žaidėjų pavardės)
  if (n?.source === 'BC Jonava Hipocredit') return { ...pick(NEWS_TOPICS.find((t) => t.slug === 'sportas')), emoji: '🏀' };
  const low = String(n?.title ?? '').toLowerCase();
  return pick(NEWS_TOPICS.find((t) => t.re.test(low)) ?? OTHER_TOPIC);
}
const pick = ({ slug, label, emoji, color }) => ({ slug, label, emoji, color });

// ---------- Iliustracijos pagal raktažodžius (panelė: „Iliustracijos naujienoms“) ----------
// „Girtas, promilės; alkotesteris“ → ['girtas', 'promilės', 'alkotesteris'] (mažosiomis, ne trumpesni nei 3 ženklai, iki 20)
export const keywordList = (s) => (Array.isArray(s) ? s : String(s ?? '').split(/[,;\n]+/))
  .filter((x) => typeof x === 'string').map((x) => x.trim().toLowerCase().replace(/\s+/g, ' ')).filter((x) => x.length >= 3 && x.length <= 40).slice(0, 20);
// Šaknis, kad tiktų ir kiti linksniai: „girtas“ → „girt“ (girtą, girto), „policija“ → „polici“ (policijos)
const kwStem = (w) => w.slice(0, Math.max(4, w.length - 2));
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordStart = (text, stem) => new RegExp(`(^|[^\\p{L}])${escRe(stem)}`, 'u').test(text);
// Kiek raktažodžių yra tekste (frazėje – visi jos žodžiai, žodžio pradžioje)
export const keywordScore = (text, keywords) => {
  const low = String(text).toLowerCase();
  // Frazė iš kelių žodžių – tikslesnė, todėl verta tiek, kiek joje žodžių
  return keywords.reduce((s, k) => {
    const ws = k.split(' ');
    return ws.every((w) => wordStart(low, kwStem(w))) ? s + ws.length : s;
  }, 0);
};
const hashOf = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
// Iliustracija su daugiausia atitinkančių raktažodžių; lygiosios – pastovi pagal naujieną (salt); nėra – null
export function pickIllustration(text, photos, salt = '') {
  let best = 0, top = [];
  for (const ph of photos) {
    const sc = ph.keywords?.length ? keywordScore(text, ph.keywords) : 0;
    if (sc > best) { best = sc; top = [ph]; } else if (sc && sc === best) top.push(ph);
  }
  return top.length ? top[hashOf(salt) % top.length] : null;
}
