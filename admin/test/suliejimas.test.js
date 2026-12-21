import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { blurAreas, cleanAreas, encodePhoto } from '../src/images.js';
import { localStorage } from '../src/storage.js';
import { openDb } from '../src/db.js';
import { seedIllustrations } from '../src/seed.js';

// Margas paveikslėlis: languotas, kad suliejimas būtų matomas (dispersija sumažėja)
const checker = async (w = 400, h = 300) => {
  const raw = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = ((x >> 3) + (y >> 3)) % 2 ? 255 : 0; raw.fill(v, (y * w + x) * 3, (y * w + x) * 3 + 3); }
  return sharp(raw, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
};
const spread = async (buf, left, top, width, height) => {
  const { data } = await sharp(buf).extract({ left, top, width, height }).greyscale().raw().toBuffer({ resolveWithObject: true });
  const m = data.reduce((s, v) => s + v, 0) / data.length;
  return data.reduce((s, v) => s + (v - m) ** 2, 0) / data.length;
};

test('sritys: tik skaičiai 0–1, ne per mažos, iki 20; blogos išmetamos', () => {
  assert.deepEqual(cleanAreas([{ x: 0.5, y: 0.5, w: 0.2, h: 0.1 }, { x: -1, y: 0, w: 0.5, h: 0.5 }, { x: 0.9, y: 0.9, w: 0.5, h: 0.5 }, { x: 0, y: 0, w: 0.001, h: 0.5 }, 'blogas', null]),
    [{ x: 0.5, y: 0.5, w: 0.2, h: 0.1 }, { x: 0, y: 0, w: 0.5, h: 0.5 }, { x: 0.9, y: 0.9, w: 0.1, h: 0.1 }]);
  assert.equal(cleanAreas(Array.from({ length: 30 }, () => ({ x: 0, y: 0, w: 0.1, h: 0.1 }))).length, 20);
  assert.deepEqual(cleanAreas('ne masyvas'), []);
});

test('suliejimas: pažymėta sritis sulieta, kita vieta – nepakitusi', async () => {
  const img = await checker();
  const out = await blurAreas(img, [{ x: 0.5, y: 0.5, w: 0.25, h: 0.3 }]);
  assert.ok(await spread(out, 210, 160, 80, 70) < (await spread(img, 210, 160, 80, 70)) / 4, 'sritis sulieta');
  assert.ok(Math.abs((await spread(out, 10, 10, 80, 80)) - (await spread(img, 10, 10, 80, 80))) < 1, 'kita vieta nepakito');
  const e = await encodePhoto(out);
  assert.equal((await sharp(e.full).metadata()).format, 'webp');
  assert.deepEqual([e.width, e.height], [400, 300]);
});

test('saugykla: failą galima perskaityti (suliejimui po įkėlimo)', async () => {
  const s = localStorage(mkdtempSync(join(tmpdir(), 'st-')), 'http://x');
  await s.put('nuotraukos/a.webp', Buffer.from('abc'));
  assert.equal(String(await s.read('nuotraukos/a.webp')), 'abc');
});

test('iliustracijos iš projekto: įkeliamos vieną kartą, su tema, raktažodžiais, autoriumi ir sulietomis sritimis', async () => {
  const db = openDb(mkdtempSync(join(tmpdir(), 'seed-')));
  const dir = mkdtempSync(join(tmpdir(), 'seedimg-'));
  writeFileSync(join(dir, 'a.jpg'), await checker());
  writeFileSync(join(dir, 'b.jpg'), await checker());
  const list = [
    { file: 'a.jpg', tema: 'ivykiai', raktazodziai: 'Policija, pareigūnai', autorius: 'El Artography' },
    { file: 'b.jpg', tema: 'savivalda', raktazodziai: 'gatvių tvarkymas', autorius: 'El Artography', sulieti: [{ x: 0.5, y: 0.5, w: 0.25, h: 0.3 }] },
    { file: 'nera.jpg', tema: 'keliai', raktazodziai: 'x', autorius: 'El Artography' },
  ];
  const seen = [];
  let rebuilt = 0;
  const run = () => seedIllustrations({ db, dir, list, process: async (buf) => { seen.push(buf); return { full: buf, thumb: buf, width: 400, height: 300, faces: 0 }; }, put: async () => {}, changed: async () => { rebuilt++; }, log: () => {} });
  await run();
  const rows = db.prepare('SELECT * FROM nuotraukos ORDER BY id').all();
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((r) => [r.autorius, r.naujienu_tema, r.raktazodziai, r.tik_naujienoms]),
    [['El Artography', 'ivykiai', 'policija, pareigūnai', 1], ['El Artography', 'savivalda', 'gatvių tvarkymas', 1]]);
  // Antroji – sulieta prieš apdorojant
  assert.ok(await spread(seen[1], 210, 160, 80, 70) < (await spread(seen[0], 210, 160, 80, 70)) / 4);
  assert.equal(rebuilt, 1);
  // Antrą kartą – nieko (net jei panelėje ištrinta – nebegrąžinama)
  db.prepare('DELETE FROM nuotraukos').run();
  await run();
  assert.equal(db.prepare('SELECT COUNT(*) n FROM nuotraukos').get().n, 0);
  assert.equal(rebuilt, 1);
});
