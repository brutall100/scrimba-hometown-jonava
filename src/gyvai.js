// „Gyva“ pradžia: Lietuvos laikas, miesto pulsas, paros laikas, „prieš kiek laiko“.
// Veikia ir Node (kepant svetainę), ir naršyklėje; nukopijuojamas kaip /js/gyvai.js.

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Vilnius', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

// Data ir laikas Vilniuje: iso „2026-12-12“, stamp „2026-12-12T16:15“ (palyginimui su renginių laiku)
export function vilnius(date = new Date()) {
  const p = Object.fromEntries(fmt.formatToParts(date).map((x) => [x.type, x.value]));
  const iso = `${p.year}-${p.month}-${p.day}`;
  return { iso, stamp: `${iso}T${p.hour}:${p.minute}`, day: WD.indexOf(p.weekday), minutes: +p.hour * 60 + +p.minute, hour: +p.hour };
}

// Lietuviška skaičiaus forma: 1 renginys, 3 renginiai, 11 renginių
export const plural = (n, one, few, many) => (n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && (n % 100 < 10 || n % 100 > 20) ? few : many);

const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
// Kiek dienų iki šventės: „MM-DD“ kartojasi kasmet, „YYYY-MM-DD“ – vienkartinė (praėjusi – neigiamas skaičius)
export function daysUntil(today, h) {
  if (h.date.length !== 5) return days(today, h.date);
  const date = `${today.slice(0, 4)}-${h.date}`;
  return days(today, date < today ? `${+today.slice(0, 4) + 1}-${h.date}` : date);
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// Naujienos „apie Jonavą“ – jei antraštėje ar santraukoje minimas miestas ar rajono vietovė
const LOCAL = /jonav|rukl|upnink|žeimi|kulv|bukon|šveicar|užusal|dumsi|batėgal/i;
const BAD = /avarij|promil|girt|gaisr|ugniagesi|vagys|vagi[sš]\b|pavog|sulaiky|nusikal|smurt|žuv[oę]|žuvus|mirt|sužalo|sužeis|apiplėš|narkot|sukči|nelaim|užpuol|incident/i;
const GOOD = /atidar|apdovanoj|laimėj|parod|festival|koncert|pergal|medal|nugalėt|čempion|rekord|padėk|savanor|įvertin|pretend|švent|džiaug|gimė/i;
export const SUNNY = new Set(['clear', 'partly-cloudy']);
export const RAINY = new Set(['light-rain', 'rain', 'heavy-rain', 'freezing-rain', 'light-sleet', 'sleet', 'hail']);
export const STORMY = new Set(['thunder', 'isolated-thunderstorms', 'thunderstorms', 'heavy-rain-with-thunderstorms']);
export const deg = (t) => `${Math.round(t) < 0 ? '−' : ''}${Math.abs(Math.round(t))}°`;

// Miesto pulsas (50–100 k./min.): ramus miestas – 60, o renginiai, šventės, naujienos, orai ir savaitgalis jį keičia.
// Grąžina skaičių ir priežastis (parts), kurias lankytojas mato paspaudęs ženkliuką.
export function pulse({ now = new Date(), events = [], holidays = [], news = [], weather = null } = {}) {
  const { iso: today, day } = vilnius(now);
  const weekEnd = vilnius(new Date(+now + 6 * 864e5)).iso;
  const parts = [];
  const add = (emoji, text, value) => { if (value !== null) parts.push({ emoji, text, value }); };

  const week = events.filter((e) => e.date >= today && e.date <= weekEnd).length;
  if (week) add('🎭', `${week} ${plural(week, 'renginys', 'renginiai', 'renginių')} šią savaitę`, Math.min(15, Math.round(week * 1.5)));
  const todayN = events.filter((e) => e.date === today).length;
  if (todayN) add('🎟️', `Šiandien ${todayN} ${plural(todayN, 'renginys', 'renginiai', 'renginių')}`, Math.min(9, todayN * 3));

  // Artimiausia šventė per 2 savaites: kuo arčiau, tuo daugiau (šventės dieną +15)
  const next = holidays.map((h) => {
    const d = daysUntil(today, h);
    return { ...h, d, value: d >= 0 && d < 14 ? Math.round(15 * (1 - d / 14)) : 0 };
  }).filter((h) => h.value > 0).sort((a, b) => b.value - a.value)[0];
  if (next) add(next.emoji, next.d === 0 ? `Šiandien – ${next.name}!` : next.d === 1 ? `Rytoj – ${next.name}!` : `Iki ${next.iki} ${next.d} d.`, next.value);

  // Jonavos naujienos per 2 paras (ta pati antraštė iš kelių portalų – vieną kartą)
  const seen = new Set();
  const local = news.filter((n) => {
    const key = (n.title || '').trim().toLowerCase();
    const fresh = +now - Date.parse(n.date) <= 48 * 3600e3;
    if (!fresh || seen.has(key) || !LOCAL.test(`${n.title} ${n.summary || ''}`)) return false;
    seen.add(key);
    return true;
  });
  if (local.length) {
    const bad = local.filter((n) => BAD.test(n.title)).length;
    const good = local.filter((n) => !BAD.test(n.title) && GOOD.test(n.title)).length;
    add('📰', `Naujienos: ${good} ${plural(good, 'gera', 'geros', 'gerų')}, ${bad} ${plural(bad, 'liūdna', 'liūdnos', 'liūdnų')}`, Math.min(5, good) - Math.min(6, bad));
  }

  const w = weather?.now;
  if (w && typeof w.temp === 'number') {
    const v = clamp(Math.round((w.temp - 5) * 0.4), -8, 8);
    const label = w.temp <= 0 ? 'Šalta' : w.temp < 15 ? 'Vėsu' : w.temp < 25 ? 'Šilta' : 'Karšta';
    if (v) add(w.temp <= 0 ? '🥶' : '🌡️', `${label}, ${deg(w.temp)}`, v);
    if (SUNNY.has(w.code)) add('☀️', 'Saulėta', 3);
    else if (STORMY.has(w.code)) add('⛈️', 'Perkūnija', -3);
    else if (RAINY.has(w.code)) add('🌧️', 'Lyja', -3);
  }

  if (day === 5 || day === 6) add('🎉', day === 5 ? 'Penktadienis' : 'Šeštadienis', 4);

  return { bpm: clamp(60 + parts.reduce((s, p) => s + p.value, 0), 50, 100), parts };
}

export const phase = (hour) => (hour >= 5 && hour < 10 ? 'rytas' : hour >= 10 && hour < 17 ? 'diena' : hour >= 17 && hour < 21 ? 'vakaras' : 'naktis');

export function agoText(ms) {
  const m = Math.floor(ms / 60e3);
  if (m < 1) return 'ką tik';
  if (m < 60) return `prieš ${m} min.`;
  if (m < 1440) return `prieš ${Math.floor(m / 60)} val.`;
  return `prieš ${Math.floor(m / 1440)} d.`;
}

