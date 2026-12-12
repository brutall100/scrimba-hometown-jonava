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

