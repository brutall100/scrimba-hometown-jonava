// Saugūs HTML šablonai: viskas, kas įterpiama per ${}, užkoduojama, nebent pažymėta raw().
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Raw(String(s));

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

const value = (v) => (v == null || v === false ? '' : v instanceof Raw ? v.s : Array.isArray(v) ? v.map(value).join('') : esc(v));
export const html = (strings, ...vals) => raw(strings.reduce((out, s, i) => out + s + (i < vals.length ? value(vals[i]) : ''), ''));

// Tik http(s) nuorodos iš išorinių šaltinių.
export const safeUrl = (u) => (/^https?:\/\//i.test(u ?? '') ? u : '#');

// JSON į <script type="application/ld+json"> – be „</script>“ pavojaus.
export const jsonLd = (obj) => raw(`<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`);

const tz = 'Europe/Vilnius';
const MONTHS = ['sausio', 'vasario', 'kovo', 'balandžio', 'gegužės', 'birželio', 'liepos', 'rugpjūčio', 'rugsėjo', 'spalio', 'lapkričio', 'gruodžio'];
const MONTHS_SHORT = ['sau', 'vas', 'kov', 'bal', 'geg', 'bir', 'lie', 'rgp', 'rgs', 'spa', 'lap', 'gru'];
const MONTHS_NOM = ['Sausis', 'Vasaris', 'Kovas', 'Balandis', 'Gegužė', 'Birželis', 'Liepa', 'Rugpjūtis', 'Rugsėjis', 'Spalis', 'Lapkritis', 'Gruodis'];
const WEEKDAYS = ['sekmadienis', 'pirmadienis', 'antradienis', 'trečiadienis', 'ketvirtadienis', 'penktadienis', 'šeštadienis'];
const WEEKDAYS_SHORT = ['Sk', 'Pr', 'An', 'Tr', 'Kt', 'Pn', 'Št'];

export const ltDate = (d) => d.toLocaleDateString('sv-SE', { timeZone: tz }); // 2026-12-09
export const ltTime = (d) => d.toLocaleTimeString('lt-LT', { timeZone: tz, hour: '2-digit', minute: '2-digit' });
const parts = (iso) => { const [y, m, d] = iso.split('-').map(Number); return { y, m: m - 1, d, wd: new Date(Date.UTC(y, m - 1, d)).getUTCDay() }; };
export const day = {
  long: (iso) => { const p = parts(iso); return `${MONTHS[p.m]} ${p.d} d.`; },
  weekday: (iso) => WEEKDAYS[parts(iso).wd],
  weekdayShort: (iso) => WEEKDAYS_SHORT[parts(iso).wd],
  monthShort: (iso) => MONTHS_SHORT[parts(iso).m],
  month: (iso) => MONTHS_NOM[parts(iso).m],
  monthName: (iso) => `${MONTHS_NOM[parts(iso).m]} ${parts(iso).y}`,
  num: (iso) => parts(iso).d,
};
export const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Laiko juostos poslinkis tai dienai (+02:00 žiemą, +03:00 vasarą).
export function tzOffset(iso) {
  const s = new Intl.DateTimeFormat('en', { timeZone: tz, timeZoneName: 'longOffset' }).format(new Date(`${iso}T12:00:00Z`));
  return s.match(/GMT([+-]\d{2}:\d{2})/)?.[1] ?? '+02:00';
}

// dateOnly – kai šaltinis laiko nenurodo: „Šiandien“, „Vakar“ be valandos
export function relative(isoDateTime, now, { dateOnly = false } = {}) {
  const d = new Date(isoDateTime);
  const today = ltDate(now);
  const yesterday = ltDate(new Date(now - 864e5));
  const date = ltDate(d);
  if (date === today) return dateOnly ? 'Šiandien' : `Šiandien ${ltTime(d)}`;
  if (date === yesterday) return dateOnly ? 'Vakar' : `Vakar ${ltTime(d)}`;
  return capitalize(day.long(date));
}

export function distanceKm([lat1, lon1], [lat2, lon2]) {
  const r = (x) => (x * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lon2 - lon1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}
export const fmtKm = (km) => (km < 1 ? `${Math.round(km * 1000 / 10) * 10} m` : `${km.toFixed(1).replace('.', ',')} km`);
export const fmtTemp = (t) => `${Math.round(t) === 0 ? 0 : Math.round(t)}°`.replace('-', '−');
