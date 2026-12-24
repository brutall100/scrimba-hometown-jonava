import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const readJson = (file, fallback) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : fallback);
const isEmpty = (d) => d == null || (Array.isArray(d) && d.length === 0);

export async function run(sources, dir) {
  mkdirSync(dir, { recursive: true });
  const statusFile = join(dir, 'status.json');
  const status = readJson(statusFile, {});
  for (const src of sources) {
    const file = join(dir, `${src.name}.json`);
    const last = status[src.name]?.lastSuccess;
    if (src.everyHours && last && Date.now() - Date.parse(last) < src.everyHours * 3600e3) continue;
    try {
      const data = await src.fetchData(readJson(file, null));
      if (isEmpty(data) && !isEmpty(readJson(file, null))) throw new Error('gautas tuščias sąrašas');
      writeFileSync(file, JSON.stringify(data, null, 1));
      status[src.name] = { ok: true, lastSuccess: new Date().toISOString(), count: Array.isArray(data) ? data.length : 1 };
      console.log(`✓ ${src.name}`);
    } catch (e) {
      status[src.name] = { ...status[src.name], ok: false, error: String(e.message ?? e), lastTry: new Date().toISOString() };
      console.warn(`✗ ${src.name}: ${e.message ?? e} (paliekami seni duomenys)`);
    }
  }
  writeFileSync(statusFile, JSON.stringify(status, null, 1));
  return status;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const load = async (name) => (await import(`./fetch/${name}.js`)).fetchData;
  const DATA = process.env.DATA_DIR ?? new URL('../data', import.meta.url).pathname;
  await run([
    { name: 'renginiai', fetchData: await load('renginiai') },
    // Kiti Jonavos renginiai (pvz., sporto arena) – iš ticketmarket.lt
    { name: 'ticketmarket', fetchData: await load('ticketmarket') },
    // BC Jonava Hipocredit namų rungtynės – iš klubo tvarkaraščio
    { name: 'krepsinis', fetchData: await load('krepsinis') },
    { name: 'naujienos', fetchData: await load('naujienos') },
    { name: 'orai', fetchData: await load('orai') },
    { name: 'neris', fetchData: await load('neris') },
    { name: 'maistas', fetchData: await load('maistas'), everyHours: 24 },
    { name: 'statistika', fetchData: await load('statistika'), everyHours: 24 },
    // Nuotraukos iš valdymo panelės – tik kai nurodytas galerija.json adresas
    ...(process.env.GALLERY_URL ? [{ name: 'galerija', fetchData: await load('galerija') }] : []),
  ], DATA);
  // Naujų krepšinio varžovų logotipai (sharp – iš panelės; jei jo nėra, praleidžiama)
  try {
    const sharp = createRequire(new URL('../admin/package.json', import.meta.url))('sharp');
    const { fetchLogos, downloadImage, webpWith } = await import('./klubai.js');
    await fetchLogos(readJson(join(DATA, 'krepsinis.json'), []), { dataDir: DATA, publicDir: new URL('../public', import.meta.url).pathname, download: downloadImage, toWebp: webpWith(sharp) });
  } catch (e) {
    console.warn(`✗ klubų logotipai: ${e.message ?? e}`);
  }
}
