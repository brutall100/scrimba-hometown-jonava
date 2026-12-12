import { get } from '../util.js';

const URL = 'https://api.meteo.lt/v1/places/jonava/forecasts/long-term';

export const CONDITIONS = {
  clear: ['Giedra', 'sun'],
  'partly-cloudy': ['Mažai debesuota', 'sun-cloud'],
  'cloudy-with-sunny-intervals': ['Debesuota su pragiedruliais', 'sun-cloud'],
  cloudy: ['Debesuota', 'cloud'],
  'light-rain': ['Nedidelis lietus', 'rain'],
  rain: ['Lietus', 'rain'],
  'heavy-rain': ['Smarkus lietus', 'rain'],
  thunder: ['Perkūnija', 'storm'],
  'isolated-thunderstorms': ['Trumpas lietus su perkūnija', 'storm'],
  thunderstorms: ['Lietus su perkūnija', 'storm'],
  'heavy-rain-with-thunderstorms': ['Smarkus lietus su perkūnija', 'storm'],
  'light-sleet': ['Nedidelė šlapdriba', 'sleet'],
  sleet: ['Šlapdriba', 'sleet'],
  'freezing-rain': ['Lijundra', 'rain'],
  hail: ['Kruša', 'sleet'],
  'light-snow': ['Nedidelis sniegas', 'sleet'],
  snow: ['Sniegas', 'snow'],
  'heavy-snow': ['Smarkus sniegas', 'snow'],
  fog: ['Rūkas', 'fog'],
};
const describe = (code) => CONDITIONS[code] ?? ['', 'cloud'];

// Fono efektas pradžios ekrane: [rūšis, stiprumas]. Šaltis ir vėjas pridedami atskirai (pagal temperatūrą ir vėją).
const EFFECTS = {
  clear: 'sun', 'partly-cloudy': 'partly', 'cloudy-with-sunny-intervals': 'partly', cloudy: 'cloud', fog: 'fog',
  'light-rain': 'drizzle', rain: 'rain', 'heavy-rain': 'rain 1.6', 'freezing-rain': 'freezing',
  'light-sleet': 'sleet .6', sleet: 'sleet', hail: 'hail',
  thunder: 'storm .6', 'isolated-thunderstorms': 'storm', thunderstorms: 'storm', 'heavy-rain-with-thunderstorms': 'storm 1.6',
  'light-snow': 'snow .6', snow: 'snow', 'heavy-snow': 'snow 1.6',
};
export const FROST = -5; // nuo kiek laipsnių rodomi ledo raštai
export const effect = (code) => { const [kind = '', power = '1'] = (EFFECTS[code] ?? '').split(' '); return [kind, Number(power)]; };

// LHMT laikas – UTC; dieną skaičiuojam pagal Lietuvos laiką
const ltDate = (d) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Vilnius' });

export function parse(json, now = new Date()) {
  const rows = (typeof json === 'string' ? JSON.parse(json) : json).forecastTimestamps
    .map((r) => ({ ...r, t: new Date(r.forecastTimeUtc.replace(' ', 'T') + 'Z') }));
  const cur = rows.find((r) => r.t > new Date(now - 3600e3)) ?? rows[0];
  const byDay = new Map();
  for (const r of rows) {
    const d = ltDate(r.t);
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d).push(r);
  }
  const days = [...byDay].filter(([d]) => d >= ltDate(now)).slice(0, 5).map(([date, rs]) => {
    const temps = rs.map((r) => r.airTemperature);
    const noon = rs.reduce((a, r) => (Math.abs(r.t.getUTCHours() - 11) < Math.abs(a.t.getUTCHours() - 11) ? r : a));
    const [text, icon] = describe(noon.conditionCode);
    return { date, min: Math.min(...temps), max: Math.max(...temps), code: noon.conditionCode, text, icon };
  });
  const [text, icon] = describe(cur.conditionCode);
  return {
    now: { temp: cur.airTemperature, feels: cur.feelsLikeTemperature, wind: cur.windSpeed, code: cur.conditionCode, text, icon },
    days,
  };
}

export async function fetchData() {
  return parse(await get(URL, { type: 'json' }));
}
