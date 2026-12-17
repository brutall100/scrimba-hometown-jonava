// Varžovų logotipai krepšinio rungtynėms. Jau turimi – public/img/klubai/ (git'e).
// Naujam varžovui logotipas parsiunčiamas iš klubo tvarkaraščio, paverčiamas 200 px WebP ir įrašomas į <DATA_DIR>/klubai/.
// build.js jį nukopijuoja į dist/img/klubai/. Paveikslėlių keitimui reikia sharp – jį imame iš panelės (admin/node_modules).
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SLUG = /^[a-z0-9-]+$/;
export const LOGO_HOST = /^https:\/\/(www\.)?(bcjonava|bcjonavahipocredit)\.lt\//i;

export async function fetchLogos(games, { dataDir, publicDir, download, toWebp, log = console.log }) {
  const added = [];
  const seen = new Set();
  for (const g of Array.isArray(games) ? games : []) {
    const { opponentSlug: slug, opponentLogoSrc: src } = g?.details ?? {};
    if (!SLUG.test(slug ?? '') || !LOGO_HOST.test(src ?? '') || seen.has(slug)) continue;
    seen.add(slug);
    if (existsSync(join(publicDir, 'img/klubai', `${slug}.webp`)) || existsSync(join(dataDir, 'klubai', `${slug}.webp`))) continue;
    try {
      const webp = await toWebp(await download(src));
      mkdirSync(join(dataDir, 'klubai'), { recursive: true });
      writeFileSync(join(dataDir, 'klubai', `${slug}.webp`), webp);
      added.push(slug);
      log(`✓ naujas varžovo logotipas: ${slug}`);
    } catch (e) {
      log(`✗ logotipas ${slug}: ${e.message ?? e}`);
    }
  }
  return added;
}

// Parsiuntimas: iki 6 MB, tik paveikslėliai
export async function downloadImage(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'VisitJonavaBot/1.0' }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (!/^image\//i.test(res.headers.get('content-type') ?? '')) throw new Error('ne paveikslėlis');
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > 6e6) throw new Error('per didelis failas');
  return buf;
}

// Kaip ir turimi logotipai: be tuščių kraštų, 200×200, permatomas fonas
export const webpWith = (sharp) => (buf) => sharp(buf, { density: 300 }).trim({ threshold: 10 })
  .resize(200, 200, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 86, alphaQuality: 90 }).toBuffer();
