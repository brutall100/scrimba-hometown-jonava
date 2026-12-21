import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keywordList, keywordScore, pickIllustration } from '../src/temos.js';
import { parse as galleryParse } from '../src/fetch/galerija.js';

test('raktažodžiai: atskiriami kableliais, kabliataškiais ar eilutėmis; mažosiomis, be tuščių, iki 20', () => {
  assert.deepEqual(keywordList('Girtas, promilės ; alkotesteris\n , x, Kelių valymas'), ['girtas', 'promilės', 'alkotesteris', 'kelių valymas']);
  assert.equal(keywordList(Array.from({ length: 30 }, (_, i) => `žodis${i}`).join(',')).length, 20);
  assert.deepEqual(keywordList(''), []);
});

test('raktažodis atpažįstamas ir kitu linksniu, tik žodžio pradžioje; frazė – visi žodžiai', () => {
  assert.equal(keywordScore('policija sulaikė girtą vairuotoją', ['girtas']), 1);
  assert.equal(keywordScore('greitosios medikai skubėjo', ['greitoji', 'medikai']), 2);
  assert.equal(keywordScore('prasidėjo kelių valymas mieste', ['kelių valymas']), 2); // frazė – po tašką už žodį
  assert.equal(keywordScore('kelių remontas', ['kelių valymas']), 0);
  assert.equal(keywordScore('pakelės medžiai', ['kelias']), 0); // ne žodžio pradžioje
});

test('iliustracija: daugiausia atitinkančių raktažodžių laimi; nėra – null; lygiosios – pastovi pagal naujieną', () => {
  const ph = (id, keywords) => ({ id, keywords });
  const list = [ph(1, ['greitoji', 'medikai']), ph(2, ['girtas', 'promilės']), ph(3, ['policija'])];
  assert.equal(pickIllustration('Policija sulaikė girtą vairuotoją: 2,1 promilės', list, 'a').id, 2);
  assert.equal(pickIllustration('Mokykloje – nauji suolai', list, 'a'), null);
  const tie = [ph(1, ['policija']), ph(2, ['policija'])];
  assert.equal(pickIllustration('Policijos suvestinė', tie, 'x').id, pickIllustration('Policijos suvestinė', tie, 'x').id);
});

test('galerija.json: raktažodžiai priimami tik su naujienų tema, išvalomi', () => {
  const base = { id: 1, theme: 'z', author: 'A', caption: '', w: 10, h: 10, src: 'https://r2.test/1.webp', thumb: 'https://r2.test/1-m.webp', date: '2026-12-01' };
  const g = galleryParse({ themes: [{ slug: 'z', name: 'Z' }], photos: [
    { ...base, news: 'ivykiai', keywords: ['Policija', '', 5, 'x'.repeat(80), 'girtas'] },
    { ...base, id: 2, keywords: ['policija'] },
  ] });
  assert.deepEqual(g.photos[0].keywords, ['policija', 'girtas']);
  assert.equal(g.photos[1].keywords, undefined);
});

test('frazė (keli žodžiai) svarbesnė už vieną žodį: „sniego senis“ – ne valytuvas', () => {
  const photos = [{ src: 'valytuvas', keywords: ['sniegas', 'pūga'] }, { src: 'patranka', keywords: ['sniego senis'] }];
  for (const salt of ['a', 'b', 'c', 'd']) assert.equal(pickIllustration('Sniego senis aikštėje', photos, salt).src, 'patranka');
});
