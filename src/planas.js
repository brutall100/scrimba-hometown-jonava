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

// Atsakymai „Su kuo?“ ir „Ko norisi?“ → ko ieškoti: vietų kategorijos, renginių temos, kur valgyti
const KIDS = /vaik|šeim|animacin|kalėd|eglut|senel|pasak|lėlių/i;
export function prefs(who = '', mood = '') {
  const p = {
    calm: { cats: ['Gamta', 'Miestas'], kinds: ['Koncertas', 'Paroda'] },
    culture: { cats: ['Istorija', 'Architektūra', 'Baltų paveldas', 'Kultūra'], kinds: ['Teatras', 'Koncertas', 'Paroda', 'Kinas'] },
    fun: { cats: ['Laisvalaikis', 'Miestas', 'Gamta'], kinds: ['Sportas', 'Humoras', 'Koncertas', 'Šokiai'] },
  }[mood] ?? {};
  const food = { pair: ['Restoranas', 'Kavinė'], kids: ['Greitas maistas', 'Kavinė'], friends: ['Baras', 'Restoranas', 'Greitas maistas'], solo: ['Kavinė'] }[who] ?? [];
  return { cats: p.cats ?? [], kinds: p.kinds ?? [], foodTypes: food, kids: who === 'kids', adults: Boolean(who) && who !== 'kids', noBar: who === 'kids' };
}
// Atsitiktinumas, kuris tą pačią dieną visiems vienodas (laikraščio pasiūlymas)
export function seeded(str) {
  let h = 2166136261;
  for (const c of String(str)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6D2B79F5) | 0;
    let t = Math.imul(h ^ (h >>> 15), h | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Tinkantys iš sąrašo – jei tokių yra; kitaip visas sąrašas
const prefer = (list, ok) => { const good = list.filter(ok); return good.length ? good : list; };

export function makePlan(data, now = new Date(), rnd = Math.random, opts = {}) {
  const days = opts.date ? [opts.date] : weekend(now);
  const today = isoDay(now);
  const nowMin = minutesNow(now);
  // Šiandienos renginiai, kurie jau prasidėjo, netinka
  const all = data.events.filter((e) => days.includes(e.date) && !(e.date === today && e.time && toMin(e.time) <= nowMin));
  let events = opts.kids ? prefer(all, (e) => KIDS.test(e.t)) : opts.kinds?.length ? prefer(all, (e) => opts.kinds.includes(e.k)) : all;
  // Suaugusiems vaikiški renginiai – tik jei kitų nėra
  if (opts.adults) events = prefer(events, (e) => !KIDS.test(e.t));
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

  const avoid = opts.avoid ?? new Set();
  let placesOk = data.places.filter((p) => !wet || INDOOR.includes(p.cat));
  if (!placesOk.length) placesOk = data.places;
  if (opts.cats?.length) placesOk = prefer(placesOk, (p) => opts.cats.includes(p.cat));
  const place = pick(prefer(placesOk, (p) => !avoid.has(p.n)), rnd);

  // Valgis: atidaryta tuo metu ir netoli (iš 3 artimiausių – atsitiktinė). Be žinomo darbo laiko – tik jei kitų nėra.
  // Vieta toli už miesto – kavinės ieškom mieste (centre), ne šalia jos
  const near = place && km([place.lat, place.lon], data.center) < 3;
  const day = weekday(date), from = near ? [place.lat, place.lon] : data.center;
  const openAll = data.food.filter((f) => { const r = parseHours(f.hours); return r && isOpen(r, { day, minutes: eat }); });
  // Pietums – ne baras, jei yra kitų
  const meals = openAll.filter((f) => f.type !== 'Baras');
  // Draugų kompanijai tinka ir baras
  let open = opts.foodTypes?.includes('Baras') ? openAll : meals.length ? meals : openAll;
  if (opts.noBar) open = open.filter((f) => f.type !== 'Baras');
  if (opts.foodTypes?.length) open = prefer(open, (f) => opts.foodTypes.includes(f.type));
  open = prefer(open, (f) => !avoid.has(f.n));
  const pool = (open.length ? open : data.food.filter((f) => !f.hours)).map((f) => ({ f, d: km(from, [f.lat, f.lon]) })).sort((a, b) => a.d - b.d).slice(0, 3);
  const food = pool.length ? pick(pool, rnd) : null;

  const steps = [
    place && { at: walk, kind: 'walk', title: place.n, href: place.href, img: place.img, sub: wet ? `${place.cat} · po stogu, kai lyja` : place.cat },
    food && { at: eat, kind: 'eat', title: food.f.n, href: food.f.map, ...(food.f.img && { img: food.f.img }), sub: `${food.f.type} · ${food.d < 1 ? `${Math.round(food.d * 100) * 10} m` : `${food.d.toFixed(1).replace('.', ',')} km`} ${near ? 'nuo vietos' : 'nuo centro'}${open.length ? ' · tuo metu atidaryta' : ''}` },
    event && { at: start ?? 18 * 60, kind: 'event', title: event.t, href: event.href, img: event.img, em: event.em, sub: event.venue || 'Jonavos kultūros centras', time: event.time },
  ].filter(Boolean).sort((a, b) => a.at - b.at).map((s) => ({ ...s, time: s.time ?? hm(s.at) }));

  return {
    date,
    label: `${date === today ? 'Šiandien, ' : ''}${WEEKDAY[day].toLowerCase()}`.replace(/^./, (c) => c.toUpperCase()),
    weather: wx ? { text: wx.text, max: wx.max, min: wx.min, wet } : null,
    noEvent: !event,
    steps,
  };
}

// Savaitgalio laikraštis: kiekvienai savaitgalio dienai – planas (tą dieną visiems vienodas), vietos ir kavinės nesikartoja
export function weekendPaper(data, now = new Date()) {
  const used = new Set();
  return weekend(now).map((date) => {
    const p = makePlan(data, now, seeded(date), { date, avoid: used });
    p.steps.forEach((x) => used.add(x.title));
    return p;
  });
}
