// OpenStreetMap opening_hours: paprasčiausi atvejai. Veikia ir Node, ir naršyklėje.
// Dienos: 0 = sekmadienis … 6 = šeštadienis (kaip Date.getDay()).
const DAYS = { Su: 0, Mo: 1, Tu: 2, We: 3, Th: 4, Fr: 5, Sa: 6 };
const ROMAN = ['VII', 'I', 'II', 'III', 'IV', 'V', 'VI'];
const ALL = [0, 1, 2, 3, 4, 5, 6];
const min = (t) => +t.slice(0, 2) * 60 + +t.slice(3);
const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

function days(spec) {
  const out = [];
  for (const part of spec.split(',')) {
    const [a, b] = part.split('-').map((d) => DAYS[d]);
    if (a === undefined || (part.includes('-') && b === undefined)) return null;
    for (let d = a; ; d = (d + 1) % 7) { out.push(d); if (b === undefined || d === b) break; }
  }
  return out;
}

export function parseHours(str) {
  if (!str) return null;
  if (str.trim() === '24/7') return [{ days: ALL, from: 0, to: 1440 }];
  const rules = [];
  for (const raw of str.split(';').map((s) => s.trim()).filter(Boolean)) {
    const m = raw.match(/^(?:([A-Za-z,-]+)\s+)?(\d{2}:\d{2})-(\d{2}:\d{2})$/);
    if (!m) return null;
    const d = m[1] ? days(m[1]) : ALL;
    if (!d) return null;
    rules.push({ days: d, from: min(m[2]), to: min(m[3]) });
  }
  return rules.length ? rules : null;
}

export function isOpen(rules, { day, minutes }) {
  return rules.some((r) => (r.to > r.from
    ? r.days.includes(day) && minutes >= r.from && minutes < r.to
    : (r.days.includes(day) && minutes >= r.from) || (r.days.includes((day + 6) % 7) && minutes < r.to)));
}

const dayLabel = (d) => {
  if (d.length === 7) return 'Kasdien';
  const order = d.map((x) => (x + 6) % 7).sort((a, b) => a - b); // pirmadienis pirmas
  const contiguous = order.every((x, i) => i === 0 || x === order[i - 1] + 1);
  const r = (x) => ROMAN[(x + 1) % 7];
  return contiguous && order.length > 1 ? `${r(order[0])}–${r(order.at(-1))}` : order.map(r).join(', ');
};

export function formatHours(rules) {
  if (rules.length === 1 && rules[0].days.length === 7 && rules[0].from === 0 && rules[0].to === 1440) return 'Visą parą';
  return rules.map((r) => `${dayLabel(r.days)} ${hm(r.from)}–${hm(r.to)}`).join(', ');
}
