// Savaitgalio planas: renginys + ką pamatyti + kur pavalgyti (tuo metu atidaryta, netoli).
// Grynos funkcijos: veikia ir Node (testai), ir naršyklėje (nukopijuojama į dist/js/planas.js).
import { parseHours, isOpen } from './hours.js';

const TZ = 'Europe/Vilnius';
// Lyjant – tik vietos po stogu
const WET = ['rain', 'drizzle', 'sleet', 'freezing', 'hail', 'storm'];
const INDOOR = ['Kultūra', 'Architektūra'];
const WEEKDAY = ['Sekmadienis', 'Pirmadienis', 'Antradienis', 'Trečiadienis', 'Ketvirtadienis', 'Penktadienis', 'Šeštadienis'];

const isoDay = (d) => d.toLocaleDateString('sv-SE', { timeZone: TZ }); // 2026-12-12
const addDays = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const weekday = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay();
const toMin = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const km = ([a, b], [c, d]) => {
  const r = Math.PI / 180, x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
};
const pick = (list, rnd) => list[Math.floor(rnd() * list.length)];

const LATE = 20 * 60; // nuo 20 val. šiandienos plano nebesiūlom
const minutesNow = (now) => toMin(now.toLocaleTimeString('lt-LT', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }));

// Savaitgalio dienos: šeštadienį – šiandien ir rytoj, sekmadienį – tik šiandien, kitomis dienomis – artimiausias.
// Vakare šiandiena nebesiūloma: šeštadienį lieka rytojus, sekmadienį – kitas savaitgalis.
export function weekend(now) {
  const today = isoDay(now), wd = weekday(today), late = minutesNow(now) >= LATE;
  if (wd === 6) return late ? [addDays(today, 1)] : [today, addDays(today, 1)];
  if (wd === 0 && !late) return [today];
  const toSat = (6 - wd + 7) % 7 || 7;
  return [addDays(today, toSat), addDays(today, toSat + 1)];
}

// Kiek laiko iki savaitgalio (šeštadienio 00:00 Vilniaus laiku), ms. Šeštadienį ir sekmadienį dieną – 0.
const offsetMin = (date) => {
  const m = date.toLocaleString('en-US', { timeZone: TZ, timeZoneName: 'shortOffset' }).match(/GMT([+-]\d+)(?::(\d+))?/);
  return m ? Number(m[1]) * 60 + Math.sign(Number(m[1])) * Number(m[2] ?? 0) : 0;
};
export function untilWeekend(now = new Date()) {
  const wd = weekday(isoDay(now));
  if (wd === 6 || (wd === 0 && minutesNow(now) < LATE)) return 0;
  const sat = new Date(`${weekend(now)[0]}T00:00:00Z`);
  return Math.max(0, sat - now - offsetMin(sat) * 60e3);
}
// 1 d. 09 val. 42 min. 17 s
export function countdown(ms) {
  const t = Math.floor(Math.max(0, ms) / 1000), two = (n) => String(n).padStart(2, '0');
  return { d: String(Math.floor(t / 86400)), h: two(Math.floor(t / 3600) % 24), m: two(Math.floor(t / 60) % 60), s: two(t % 60) };
}

export function makePlan(data, now = new Date(), rnd = Math.random) {
  const days = weekend(now);
  const today = isoDay(now);
  const nowMin = minutesNow(now);
  // Šiandienos renginiai, kurie jau prasidėjo, netinka
  const events = data.events.filter((e) => days.includes(e.date) && !(e.date === today && e.time && toMin(e.time) <= nowMin));
  const event = events.length ? pick(events, rnd) : null;
  const date = event?.date ?? pick(days, rnd);
  const wx = data.days.find((d) => d.date === date) ?? null;
  const wet = WET.includes(wx?.code);

  // Laikai: renginys po pietų – pirma pasivaikščiojimas ir valgis; renginys anksti – po jo
  const start = event?.time ? toMin(event.time) : null;
  let walk, eat;
  if (start === null) { walk = 12 * 60; eat = 14 * 60; }
  else if (start >= 14 * 60) { walk = Math.max(10 * 60, start - 180); eat = start - 90; }
  else { eat = start + 150; walk = start + 240; }
  if (date === today) { walk = Math.max(walk, nowMin + 30); eat = Math.max(eat, nowMin + 30); }

  const placesOk = data.places.filter((p) => !wet || INDOOR.includes(p.cat));
  const place = pick(placesOk.length ? placesOk : data.places, rnd);

  // Valgis: atidaryta tuo metu ir netoli (iš 3 artimiausių – atsitiktinė). Be žinomo darbo laiko – tik jei kitų nėra.
  // Vieta toli už miesto – kavinės ieškom mieste (centre), ne šalia jos
  const near = place && km([place.lat, place.lon], data.center) < 3;
  const day = weekday(date), from = near ? [place.lat, place.lon] : data.center;
  const openAll = data.food.filter((f) => { const r = parseHours(f.hours); return r && isOpen(r, { day, minutes: eat }); });
  // Pietums – ne baras, jei yra kitų
  const meals = openAll.filter((f) => f.type !== 'Baras');
  const open = meals.length ? meals : openAll;
  const pool = (open.length ? open : data.food.filter((f) => !f.hours)).map((f) => ({ f, d: km(from, [f.lat, f.lon]) })).sort((a, b) => a.d - b.d).slice(0, 3);
  const food = pool.length ? pick(pool, rnd) : null;

  const steps = [
    place && { at: walk, kind: 'walk', title: place.n, href: place.href, img: place.img, sub: wet ? `${place.cat} · po stogu, kai lyja` : place.cat },
    food && { at: eat, kind: 'eat', title: food.f.n, href: food.f.map, sub: `${food.f.type} · ${food.d < 1 ? `${Math.round(food.d * 100) * 10} m` : `${food.d.toFixed(1).replace('.', ',')} km`} ${near ? 'nuo vietos' : 'nuo centro'}${open.length ? ' · tuo metu atidaryta' : ''}` },
    event && { at: start ?? 18 * 60, kind: 'event', title: event.t, href: event.href, img: event.img, sub: event.venue || 'Jonavos kultūros centras', time: event.time },
  ].filter(Boolean).sort((a, b) => a.at - b.at).map((s) => ({ ...s, time: s.time ?? hm(s.at) }));

  return {
    date,
    label: `${date === today ? 'Šiandien, ' : ''}${WEEKDAY[day].toLowerCase()}`.replace(/^./, (c) => c.toUpperCase()),
    weather: wx ? { text: wx.text, max: wx.max, min: wx.min, wet } : null,
    noEvent: !event,
    steps,
  };
}
