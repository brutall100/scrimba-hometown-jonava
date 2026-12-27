import { get } from '../util.js';

// Neries vandens matuoklis Jonavoje (LHMT). Lygis – cm nuo matuoklio nulio, ne upės gylis.
const URL = 'https://api.meteo.lt/v1/hydro-stations/jonavos-vms/observations/measured/latest';
const HOURS = 6; // tiek valandų atgal lyginama kryptis; senesnis matavimas neberodomas
const STEP = 2; // mažesnis pokytis (cm) – „nesikeičia“

export function parse(json) {
  const rows = (json.observations ?? []).filter((o) => Number.isFinite(o.waterLevel))
    .map((o) => ({ t: new Date(o.observationTimeUtc.replace(' ', 'T') + 'Z'), level: o.waterLevel, temp: o.waterTemperature }))
    .sort((a, b) => a.t - b.t);
  const last = rows.at(-1);
  if (!last) throw new Error('nėra Neries vandens lygio');
  const before = rows.find((r) => r.t >= last.t - HOURS * 3600e3);
  const diff = last.level - before.level;
  return {
    time: last.t.toISOString(),
    level: Math.round(last.level),
    temp: Number.isFinite(last.temp) ? last.temp : null,
    trend: before === last ? null : diff >= STEP ? 'up' : diff <= -STEP ? 'down' : 'same',
  };
}

// Matuoklis nutilo – senų skaičių nerodom
export const riverNow = (d, now) => (d && now - new Date(d.time) < HOURS * 3600e3 ? d : null);

export async function fetchData() {
  return parse(await get(URL, { type: 'json' }));
}
