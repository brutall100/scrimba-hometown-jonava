// Nuotraukos paruošimas: patikra, pasukimas, sumažinimas, veidų liejimas, WebP be EXIF.
import sharp from 'sharp';
import { detectFaces, blurFaces } from './faces.js';

sharp.cache(false);
sharp.concurrency(1);

export const MAX_BYTES = 15 * 1024 * 1024;
const FORMATS = new Set(['jpeg', 'png', 'webp']);
const FULL = 2000;
const THUMB = 640;

export class PhotoError extends Error {}

// Nuotraukos apdorojamos po vieną, kad serveris neužimtų daug atminties.
let queue = Promise.resolve();
// blur: false – veidai neieškomi (JKC viešų renginių nuotraukos, rodomos kaip paskelbtos pas juos)
export const processPhoto = (buf, { blur = true } = {}) => {
  const job = queue.then(() => run(buf, blur));
  queue = job.catch(() => {});
  return job;
};

async function run(buf, blur = true) {
  let meta;
  try {
    meta = await sharp(buf, { limitInputPixels: 60e6 }).metadata();
  } catch {
    throw new PhotoError('Šio failo nepavyko atidaryti. Įkelkite JPG, PNG arba WebP nuotrauką.');
  }
  if (!FORMATS.has(meta.format)) throw new PhotoError('Tinka tik JPG, PNG arba WebP nuotraukos.');
  if (Math.min(meta.width, meta.height) < 300) throw new PhotoError('Nuotrauka per maža. Reikia bent 300 taškų pločio ir aukščio.');

  // Pasukam pagal EXIF ir sumažinam. PNG be suspaudimo – greitas tarpinis formatas.
  const base = await sharp(buf, { limitInputPixels: 60e6 }).rotate()
    .resize(FULL, FULL, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' }).png({ compressionLevel: 0 }).toBuffer();
  const faces = blur ? await detectFaces(base) : [];
  const blurred = faces.length ? await blurFaces(base, faces) : base;
  // sharp pagal nutylėjimą neperkelia EXIF (GPS, telefono modelio ir pan.)
  const img = sharp(blurred);
  const { width, height } = await img.metadata();
  const full = await img.clone().webp({ quality: 80 }).toBuffer();
  const thumb = await img.clone().resize(THUMB, THUMB, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 72 }).toBuffer();
  // Mažas JPEG aprašymui su DI – jau su sulietais veidais ir be EXIF
  const preview = await img.clone().resize(1024, 1024, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 75 }).toBuffer();
  return { full, thumb, width, height, faces: faces.length, preview, exif: meta.exif };
}

// ---------- Rankinis suliejimas (pvz., privataus automobilio numeris) ----------
// Sritis – dalimis nuo nuotraukos dydžio: { x, y, w, h } (0–1). Netinkamos išmetamos, išeinančios už krašto – apkerpamos.
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
export function cleanAreas(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const a of list) {
    if (!a || typeof a !== 'object') continue;
    let [x, y, w, h] = [num(a.x), num(a.y), num(a.w), num(a.h)];
    if ([x, y, w, h].some(Number.isNaN)) continue;
    x = Math.max(0, x); y = Math.max(0, y);
    w = Math.min(w, 1 - x); h = Math.min(h, 1 - y);
    if (x >= 1 || y >= 1 || w < 0.005 || h < 0.005) continue;
    const r = (v) => Math.round(v * 1e4) / 1e4;
    out.push({ x: r(x), y: r(y), w: r(w), h: r(h) });
    if (out.length === 20) break;
  }
  return out;
}

// Sulieja sritis stipriai (numerio neperskaitysi); grąžina PNG be EXIF
export async function blurAreas(buf, areas) {
  const img = sharp(buf, { limitInputPixels: 60e6 }).rotate();
  const { data: base, info } = await img.png({ compressionLevel: 0 }).toBuffer({ resolveWithObject: true });
  const layers = [];
  for (const a of cleanAreas(areas)) {
    const left = Math.floor(a.x * info.width), top = Math.floor(a.y * info.height);
    const width = Math.max(2, Math.min(info.width - left, Math.ceil(a.w * info.width)));
    const height = Math.max(2, Math.min(info.height - top, Math.ceil(a.h * info.height)));
    const sigma = Math.max(4, Math.min(width, height) / 3);
    layers.push({ input: await sharp(base).extract({ left, top, width, height }).blur(sigma).png().toBuffer(), left, top });
  }
  return sharp(base).composite(layers).png().toBuffer();
}

// Galutinis WebP: didelė ir maža nuotrauka (kaip įkeliant)
export async function encodePhoto(buf) {
  const img = sharp(buf);
  const { width, height } = await img.metadata();
  const full = await img.clone().webp({ quality: 80 }).toBuffer();
  const thumb = await img.clone().resize(THUMB, THUMB, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 72 }).toBuffer();
  return { full, thumb, width, height };
}
