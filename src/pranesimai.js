// Ką šiandien verta pranešti programėlės naudotojams. Svetainė tai apskaičiuoja kas valandą
// ir įrašo į dist/pranesimai.json, o panelė išsiunčia (ne anksčiau nei „after“ Vilniaus laiku,
// kiekvienam ne daugiau kaip 1 per dieną, išskyrus orų perspėjimus).
import { vilnius, pulse, plural, daysUntil, deg, STORMY } from './gyvai.js';

const cleanTitle = (t) => String(t).replace(/\s*\|\s*Jonava\s*$/i, '').replace(/''(.+?)''/g, '„$1“').replace(/''/g, '"').trim();

export function plan({ now = new Date(), events = [], holidays = [], news = [], weather = null } = {}) {
  const today = vilnius(now).iso;
  const tomorrow = vilnius(new Date(+now + 864e5)).iso;
  const items = [];
  const add = (topic, key, after, title, body, url) => items.push({ id: `${topic}-${key}`, topic, date: today, after, title, body, url });

  // 🎭 Rytojaus renginiai – vakare
  const tm = events.filter((e) => e.date === tomorrow).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  if (tm.length) {
    const [e] = tm;
    const name = cleanTitle(e.title);
    const first = `${/[„“"]/.test(name) ? name : `„${name}“`}${e.time ? ` ${e.time.slice(0, 5)}` : ''}`;
    const body = tm.length === 1
      ? `${first}${e.venue ? `, ${e.venue}` : ''}.`
      : `${first} ir dar ${tm.length - 1} ${plural(tm.length - 1, 'renginys', 'renginiai', 'renginių')}. Pažiūrėkite, kas vyks.`;
    add('renginiai', tomorrow, '18:00', '🎭 Rytoj Jonavoje', body, '/renginiai/');
  }

  // 🎉 Šventė – likus lygiai 3 dienoms
  const h = holidays.find((x) => daysUntil(today, x) === 3);
  if (h) add('sventes', vilnius(new Date(+now + 3 * 864e5)).iso, '10:00', `${h.emoji} Iki ${h.iki} – 3 dienos!`, 'Pažiūrėkite, kas tomis dienomis vyks Jonavoje.', '/renginiai/');

  // ⚠️ Orai rytoj – tik ypatingais atvejais
  const d = weather?.days?.find((x) => x.date === tomorrow);
  if (d) {
    const warn = d.min <= -20 ? `Spaudžia šaltis – iki ${deg(d.min)}. Rengiamės šilčiau!`
      : d.max >= 30 ? `Karšta – iki ${deg(d.max)}. Gerkite daug vandens ir saugokitės saulės.`
      : STORMY.has(d.code) ? 'Perkūnija. Saugokitės ir neslėpkite po medžiais.'
      : d.code === 'freezing-rain' ? 'Lijundra – keliai ir šaligatviai bus slidūs.'
      : d.code === 'heavy-snow' ? 'Smarkiai snigs – planuokite kelionę iš anksto.'
      : '';
    if (warn) add('orai', tomorrow, '18:00', '⚠️ Orai Jonavoje rytoj', warn, '/');
  }

  // ♥ Pulso šuolis – vidurdienį
  const { bpm, parts } = pulse({ now, events, holidays, news, weather });
  if (bpm >= 85) {
    const why = parts.filter((p) => p.value > 0).sort((a, b) => b.value - a.value).slice(0, 3).map((p) => p.text).join(', ');
    add('pulsas', today, '12:00', `♥ Jonavos pulsas šiandien ${bpm}`, `Miestas verda! ${why}.`, '/');
  }
  return items;
}
