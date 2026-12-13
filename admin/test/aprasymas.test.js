import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { readExif, metaCaption, captioner, seasonTheme } from '../src/aprasymas.js';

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

const THEMES = [{ id: 1, slug: 'ziema', pavadinimas: 'Žiema' }, { id: 2, slug: 'vasara', pavadinimas: 'Vasara' }, { id: 3, slug: 'miestas-ir-architektura', pavadinimas: 'Miestas ir architektūra' }];
const gemini = (obj) => async (url, opt) => { gemini.sent = { url, opt, body: JSON.parse(opt.body) }; return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] }); };

test('DI aprašymas ir tema: naudoja Gemini, nepavykus – iš duomenų', async () => {
  const buf = await photo(NEAR);
  const exif = await exifOf(buf);
  const ok = captioner({ key: 'raktas', model: 'modelis', places: PLACES, fetch: gemini({ aprasymas: ' „Apsnigtas slėnis vakare.“\n', tema: 'Žiema' }) });
  assert.deepEqual(await ok({ exif, preview: buf, themes: THEMES }), { caption: 'Apsnigtas slėnis vakare, 2026 m. sausis', themeId: 1 });
  const { url, opt, body } = gemini.sent;
  assert.match(url, /models\/modelis:generateContent$/);
  assert.equal(opt.headers['x-goog-api-key'], 'raktas');
  assert.match(JSON.stringify(body), /Joninių slėnis/);
  assert.match(JSON.stringify(body), /Miestas ir architektūra/); // temų sąrašas DI
  assert.equal(body.contents[0].parts[0].inline_data.mime_type, 'image/jpeg');
  assert.equal(body.generationConfig.responseMimeType, 'application/json');

  // DI sugalvota tema, kurios nėra – tema pagal mėnesį (sausis → Žiema)
  const odd = captioner({ key: 'raktas', model: 'm', places: PLACES, fetch: gemini({ aprasymas: 'Tiltas', tema: 'Kosmosas' }) });
  assert.deepEqual(await odd({ exif, preview: buf, themes: THEMES }), { caption: 'Tiltas, 2026 m. sausis', themeId: 1 });

  const broken = captioner({ key: 'raktas', model: 'm', places: PLACES, fetch: async () => { throw new Error('nėra ryšio'); } });
  assert.deepEqual(await broken({ exif, preview: buf, themes: THEMES }), { caption: 'Joninių slėnis, 2026 m. sausis', themeId: 1 });

  let called = false;
  const noKey = captioner({ key: '', model: 'm', places: PLACES, fetch: async () => { called = true; } });
  assert.deepEqual(await noKey({ exif, preview: buf, themes: THEMES }), { caption: 'Joninių slėnis, 2026 m. sausis', themeId: 1 });
  assert.equal(called, false);
});

test('tema pagal metų laiką; be datos – miestas', () => {
  assert.equal(seasonTheme('2025-07', THEMES), 2);
  assert.equal(seasonTheme('2025-12', THEMES), 1);
  assert.equal(seasonTheme('2025-04', THEMES), 3); // pavasario temos nėra
  assert.equal(seasonTheme(undefined, THEMES), 3);
  assert.equal(seasonTheme(undefined, [{ id: 9, slug: 'kita' }]), 9);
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
