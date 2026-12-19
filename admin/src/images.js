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
