import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { detectFaces, blurFaces } from '../src/faces.js';
import { processPhoto, PhotoError } from '../src/images.js';

const CREW = new URL('./fixtures/igula.jpg', import.meta.url).pathname; // NASA, vieša nuosavybė, 6 žmonės
const LANDSCAPE = new URL('../../public/img/hero.webp', import.meta.url).pathname;

const png = (file) => sharp(file).png().toBuffer();
// Detalumas: kiek skiriasi kaimyniniai taškai (sulieta sritis – beveik vienoda)
async function detail(buf, { x, y, w, h }) {
  const { data } = await sharp(buf).extract({ left: Math.round(x), top: Math.round(y), width: Math.round(w), height: Math.round(h) }).greyscale().raw().toBuffer({ resolveWithObject: true });
  let sum = 0;
  for (let i = 1; i < data.length; i++) sum += Math.abs(data[i] - data[i - 1]);
  return sum / data.length;
}

test('randa visus 6 veidus įgulos nuotraukoje', async () => {
  const faces = await detectFaces(await png(CREW));
  assert.equal(faces.length, 6);
});

test('randa mažus veidus dideliame vaizde (plytelės)', async () => {
  // Ta pati nuotrauka mažame kampe didelėje drobėje: veidai ~20 taškų pločio
  const small = await sharp(CREW).resize(400).toBuffer();
  const big = await sharp({ create: { width: 2000, height: 1500, channels: 3, background: '#556655' } })
    .composite([{ input: small, left: 1500, top: 900 }]).png().toBuffer();
  const faces = await detectFaces(big);
  assert.ok(faces.length >= 5, `rasta ${faces.length}`);
});

test('kraštovaizdyje be žmonių veidų neranda', async () => {
  assert.equal((await detectFaces(await png(LANDSCAPE))).length, 0);
});

test('suliejus veido vietoje detalių beveik nelieka', async () => {
  const buf = await png(CREW);
  const [f] = await detectFaces(buf);
  const face = { x: f.x + f.w * 0.2, y: f.y + f.h * 0.2, w: f.w * 0.6, h: f.h * 0.6 }; // veido vidurys: akys, nosis, burna
  const before = await detail(buf, face);
  const after = await detail(await sharp(await blurFaces(buf, [f])).png().toBuffer(), face);
  assert.ok(after < before / 3, `prieš ${before.toFixed(1)}, po ${after.toFixed(1)}`);
});

test('švelnus liejimas: šalia veido (plaukai, ausys) vaizdas nepakinta', async () => {
  const buf = await png(CREW);
  const [f] = await detectFaces(buf);
  const side = { x: f.x - f.w * 0.3, y: f.y + f.h * 0.3, w: f.w * 0.1, h: f.h * 0.4 }; // juostelė kairiau veido
  const before = await sharp(buf).extract({ left: Math.round(side.x), top: Math.round(side.y), width: Math.round(side.w), height: Math.round(side.h) }).raw().toBuffer();
  const after = await sharp(await blurFaces(buf, [f])).extract({ left: Math.round(side.x), top: Math.round(side.y), width: Math.round(side.w), height: Math.round(side.h) }).raw().toBuffer();
  assert.ok(before.equals(after));
});

test('processPhoto: WebP, be EXIF, sumažinta, veidai suskaičiuoti', async () => {
  const withExif = await sharp(CREW).withExif({ IFD0: { Make: 'Telefonas', Model: 'Slaptas modelis' } }).jpeg().toBuffer();
  const p = await processPhoto(withExif);
  assert.equal(p.faces, 6);
  const meta = await sharp(p.full).metadata();
  assert.equal(meta.format, 'webp');
  assert.equal(meta.exif, undefined);
  assert.deepEqual([meta.width, meta.height], [p.width, p.height]);
  assert.ok((await sharp(p.thumb).metadata()).width <= 640);
});

test('processPhoto be suliejimo (JKC renginiai): veidai neieškomi ir neliečiami, EXIF vis tiek išmetamas', async () => {
  const withExif = await sharp(CREW).withExif({ IFD0: { Make: 'Telefonas' } }).jpeg().toBuffer();
  const p = await processPhoto(withExif, { blur: false });
  assert.equal(p.faces, 0);
  assert.equal((await sharp(p.full).metadata()).exif, undefined);
  // Ta pati nuotrauka su suliejimu – kitokia (veidai sulieti)
  const b = await processPhoto(withExif);
  assert.ok(!p.full.equals(b.full));
});

test('processPhoto atmeta ne nuotraukas ir per mažas', async () => {
  await assert.rejects(processPhoto(Buffer.from('<svg></svg> ne nuotrauka')), PhotoError);
  const tiny = await sharp({ create: { width: 100, height: 100, channels: 3, background: '#fff' } }).jpeg().toBuffer();
  await assert.rejects(processPhoto(tiny), /per maža/);
});
