// „Gyvi“ skaičiai pradžios puslapiui. Veikia ir Node (kepant svetainę), ir naršyklėje (kas minutę).
// Į svetainę nukopijuojamas kaip /js/gyvai.js kartu su hours.js.
import { parseHours, isOpen } from './hours.js';

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Vilnius', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

// Data ir laikas Vilniuje: iso „2026-12-12“, stamp „2026-12-12T16:15“ (palyginimui su renginių laiku)
export function vilnius(date = new Date()) {
  const p = Object.fromEntries(fmt.formatToParts(date).map((x) => [x.type, x.value]));
  const iso = `${p.year}-${p.month}-${p.day}`;
  return { iso, stamp: `${iso}T${p.hour}:${p.minute}`, day: WD.indexOf(p.weekday), minutes: +p.hour * 60 + +p.minute, hour: +p.hour };
}

// 1 renginys, 2 renginiai, 10 renginių, 21 renginys…
export function plural(n, [one, few, many]) {
  const a = Math.abs(n), d = a % 10, dd = a % 100;
  if (d === 1 && dd !== 11) return one;
  if (d >= 2 && (dd < 10 || dd > 20)) return few;
  return many;
}

export function openCount(hoursList, date = new Date()) {
  const now = vilnius(date);
  const rules = hoursList.map(parseHours).filter(Boolean);
  return { open: rules.filter((r) => isOpen(r, now)).length, total: rules.length };
}

export const todayCount = (events, date = new Date()) => { const d = vilnius(date).iso; return events.filter((e) => e.date === d).length; };

// Artimiausias dar neprasidėjęs renginys su laiku ir kiek liko (ms)
export function nextEvent(events, date = new Date()) {
  const now = vilnius(date).stamp;
  const event = events.filter((e) => e.time && `${e.date}T${e.time.slice(0, 5)}` > now)
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))[0];
  if (!event) return null;
  // Abu laikai Vilniaus „sieninis“ laikas, todėl skirtumą galima skaičiuoti kaip UTC
  const wall = (s) => Date.parse(`${s}:00Z`);
  const seconds = date.getUTCSeconds() * 1e3 + date.getUTCMilliseconds();
  return { event, ms: wall(`${event.date}T${event.time.slice(0, 5)}`) - wall(now) - seconds };
}

export function untilText(ms) {
  const m = Math.floor(ms / 60e3);
  if (m < 1) return 'prasideda dabar';
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), min = m % 60;
  if (d) return `${d} d.${h ? ` ${h} val.` : ''}`;
  if (h) return `${h} val.${min ? ` ${min} min.` : ''}`;
  return `${min} min.`;
}

// Miesto pulsas: kuo daugiau renginių šią savaitę, tuo dažniau „plaka“ (55–90 k./min.)
export const beat = (weekEvents) => Math.min(90, 55 + weekEvents * 2);

export const phase = (hour) => (hour >= 5 && hour < 10 ? 'rytas' : hour >= 10 && hour < 17 ? 'diena' : hour >= 17 && hour < 21 ? 'vakaras' : 'naktis');

export function agoText(ms) {
  const m = Math.floor(ms / 60e3);
  if (m < 1) return 'ką tik';
  if (m < 60) return `prieš ${m} min.`;
  if (m < 1440) return `prieš ${Math.floor(m / 60)} val.`;
  return `prieš ${Math.floor(m / 1440)} d.`;
}

export function newsToday(dates, date = new Date()) {
  const today = vilnius(date).iso;
  return dates.filter((d) => !Number.isNaN(Date.parse(d)) && vilnius(new Date(d)).iso === today).length;
}
