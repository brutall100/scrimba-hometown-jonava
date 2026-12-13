import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { readExif, metaCaption, captioner } from '../src/aprasymas.js';

const PLACES = [{ name: 'Joninių slėnis', lat: 55.0773, lon: 24.2686 }, { name: 'Sąjūdžio aikštė', lat: 55.0714, lon: 24.2805 }];
// 55°4'38.28" = 55.0773, 24°16'7.69" ≈ 24.2688 (prie Joninių slėnio)
const photo = (gps, date = '2026:01:15 14:00:00') => sharp({ create: { width: 400, height: 300, channels: 3, background: '#88a' } }).jpeg()
  .withExif({ IFD2: { DateTimeOriginal: date }, ...(gps && { IFD3: gps }) }).toBuffer();
const NEAR = { GPSLatitudeRef: 'N', GPSLatitude: '55/1 4/1 3828/100', GPSLongitudeRef: 'E', GPSLongitude: '24/1 16/1 769/100' };
const exifOf = async (buf) => (await sharp(buf).metadata()).exif;

test('iš EXIF perskaitoma vieta ir data', async () => {
  const e = readExif(await exifOf(await photo(NEAR)));
  assert.ok(Math.abs(e.lat - 55.0773) < 1e-4 && Math.abs(e.lon - 24.2688) < 1e-4, JSON.stringify(e));
  assert.equal(e.month, '2026-01');
  assert.deepEqual(readExif(undefined), {});
  assert.deepEqual(readExif(Buffer.from('šlamštas')), {});
});

test('aprašymas iš duomenų: artima vieta, Jonava arba nieko', () => {
  assert.equal(metaCaption({ lat: 55.0773, lon: 24.2688, month: '2026-01' }, PLACES), 'Joninių slėnis, 2026 m. sausis');
  assert.equal(metaCaption({ lat: 55.065, lon: 24.30, month: '2025-08' }, PLACES), 'Jonava, 2025 m. rugpjūtis');
  assert.equal(metaCaption({ lat: 54.687, lon: 25.279, month: '2025-08' }, PLACES), '2025 m. rugpjūtis'); // Vilnius – vietos nerodom
  assert.equal(metaCaption({}, PLACES), '');
});

test('DI aprašymas: naudoja Gemini, nepavykus – aprašymas iš duomenų', async () => {
  const buf = await photo(NEAR);
  const exif = await exifOf(buf);
  let sent;
  const ok = captioner({ key: 'raktas', model: 'modelis', places: PLACES, fetch: async (url, opt) => {
    sent = { url, opt, body: JSON.parse(opt.body) };
    return Response.json({ candidates: [{ content: { parts: [{ text: ' „Apsnigtas slėnis vakare.“\n' }] } }] });
  } });
  assert.equal(await ok({ exif, preview: buf }), 'Apsnigtas slėnis vakare, 2026 m. sausis');
  assert.match(sent.url, /models\/modelis:generateContent$/);
  assert.equal(sent.opt.headers['x-goog-api-key'], 'raktas');
  assert.match(JSON.stringify(sent.body), /Joninių slėnis/);
  assert.equal(sent.body.contents[0].parts[0].inline_data.mime_type, 'image/jpeg');

  const broken = captioner({ key: 'raktas', model: 'm', places: PLACES, fetch: async () => { throw new Error('nėra ryšio'); } });
  assert.equal(await broken({ exif, preview: buf }), 'Joninių slėnis, 2026 m. sausis');

  let called = false;
  const noKey = captioner({ key: '', model: 'm', places: PLACES, fetch: async () => { called = true; } });
  assert.equal(await noKey({ exif, preview: buf }), 'Joninių slėnis, 2026 m. sausis');
  assert.equal(called, false);
});

test('raktas tinka ir GEMINI_API, ir GEMINI_API_KEY pavadinimu', async () => {
  const { default: config } = await import('../src/config.js');
  const old = { ...process.env };
  try {
    delete process.env.GEMINI_API_KEY; process.env.GEMINI_API = 'AQ.vienas';
    assert.equal(config().gemini.key, 'AQ.vienas');
    process.env.GEMINI_API_KEY = 'AQ.du';
    assert.equal(config().gemini.key, 'AQ.du');
  } finally { process.env = old; }
});
