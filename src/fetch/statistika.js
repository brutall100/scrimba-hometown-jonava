import { get } from '../util.js';

// Lietuvos statistikos departamento atviri duomenys (SDMX JSON). Metiniai skaičiai, atnaujinami kartą per metus.
const BASE = 'https://osp-rs.stat.gov.lt/rest_json/data';
export const FLOWS = {
  gyventojai: 'S3R167_M3010214', // nuolatiniai gyventojai metų pradžioje
  gimusieji: 'S3R180_M3010501_1',
  mirusieji: 'S3R304_M3010601_1',
  santuokos: 'S3R430_M3010306_1',
  migracija: 'S3R847_M3020101', // neto migracija
};
const MUNICIPALITY = 'Jonavos r. sav.';
const TOTALS = ['Miestas ir kaimas', 'Vyrai ir moterys'];

// Grąžina { metai: reikšmė } Jonavai. pick – kurią reikšmę imti kitoms dimensijoms (numatytai „iš viso“).
export function series(json, pick = {}) {
  const dims = json.structure.dimensions.observation;
  const want = dims.map((d) => {
    if (d.id === 'LAIKOTARPIS') return null;
    const names = d.values.map((v) => v.name);
    const name = d.id === 'savivaldybesRegdb' ? MUNICIPALITY : pick[d.id] ?? (names.length === 1 ? names[0] : TOTALS.find((t) => names.includes(t)));
    const i = names.indexOf(name);
    if (i < 0) throw new Error(`nerasta „${name}“ dimensijoje ${d.id}`);
    return i;
  });
  const period = dims.findIndex((d) => d.id === 'LAIKOTARPIS');
  const out = {};
  for (const [key, [value]] of Object.entries(json.dataSets[0].observations)) {
    const k = key.split(':').map(Number);
    if (value != null && want.every((w, i) => w === null || k[i] === w)) out[dims[period].values[k[period]].id] = value;
  }
  return out;
}

const latest = (s) => {
  const years = Object.keys(s).map(Number).sort((a, b) => a - b);
  const year = years.at(-1);
  return year ? { year, value: s[year], prev: s[year - 1] ?? null } : null;
};

export const combine = (all) => Object.fromEntries(Object.entries(all).map(([k, s]) => [k, latest(s)]));

export async function fetchData() {
  const start = new Date().getFullYear() - 3;
  const load = async (flow) => get(`${BASE}/${flow}/?startPeriod=${start}`, { type: 'json', timeout: 60000 });
  const [pop, ...rest] = await Promise.all(Object.values(FLOWS).map(load));
  const [gimusieji, mirusieji, santuokos, migracija] = rest.map((j) => series(j));
  const result = combine({
    gyventojai: series(pop),
    gyventojaiMieste: series(pop, { Vietove: 'Miestas' }),
    gimusieji, mirusieji, santuokos, migracija,
  });
  if (Object.values(result).some((v) => !v)) throw new Error('trūksta duomenų');
  return result;
}
