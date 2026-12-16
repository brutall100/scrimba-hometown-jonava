import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/fetch/galerija.js';

const good = {
  updated: '2026-12-11T10:00:00Z',
  themes: [{ slug: 'ziema', name: 'Žiema' }, { slug: 'vasara', name: 'Vasara' }],
  photos: [
    { id: 2, theme: 'ziema', author: 'Jonas', caption: 'Neris sausį', w: 2000, h: 1333, src: 'https://r2.test/nuotraukos/a.webp', thumb: 'https://r2.test/nuotraukos/a-maza.webp', date: '2026-12-11' },
    { id: 1, theme: 'ziema', author: 'Rūta', caption: '', w: 1333, h: 2000, src: 'https://r2.test/nuotraukos/b.webp', thumb: 'https://r2.test/nuotraukos/b-maza.webp', date: '2026-12-10' },
  ],
};

test('galerija: geros nuotraukos paliekamos, temos be nuotraukų – ne', () => {
  const g = parse(good);
  assert.equal(g.photos.length, 2);
  assert.deepEqual(g.themes, [{ slug: 'ziema', name: 'Žiema' }]);
});

test('galerija: nuotraukos su ne http(s) nuorodomis, be matmenų ar nežinoma tema išmetamos', () => {
  const bad = structuredClone(good);
  bad.photos.push({ ...good.photos[0], id: 3, src: 'javascript:alert(1)' });
  bad.photos.push({ ...good.photos[0], id: 4, w: 'daug' });
  bad.photos.push({ ...good.photos[0], id: 5, theme: 'nera' });
  assert.deepEqual(parse(bad).photos.map((p) => p.id), [2, 1]);
});

test('galerija: netinkamas failas – klaida (lieka seni duomenys)', () => {
  assert.throws(() => parse({ photos: 'ne sąrašas' }));
  assert.throws(() => parse(null));
});

test('galerija: pradžios nuotrauka paliekama tik su http(s) nuoroda ir matmenimis', () => {
  const hero = { id: 2, author: 'Jonas', caption: 'Neris', w: 2000, h: 1333, src: 'https://r2.test/nuotraukos/a.webp' };
  assert.deepEqual(parse({ ...good, hero }).hero, hero);
  assert.equal(parse({ ...good, hero: { ...hero, src: 'javascript:alert(1)' } }).hero, undefined);
  assert.equal(parse({ ...good, hero: { ...hero, h: 0 } }).hero, undefined);
  assert.equal(parse(good).hero, undefined);
});

test('galerija: nuotraukos vieta (kavinė) paliekama tik tvarkinga', () => {
  const g = parse({ ...good, photos: [
    { ...good.photos[0], place: 'testine-kavine' },
    { ...good.photos[1], place: '"><script>' },
  ] });
  assert.equal(g.photos[0].place, 'testine-kavine');
  assert.equal(g.photos[1].place, undefined);
});

test('galerija: aprašymas iki 200 ženklų (konkretus renginys su data ir vieta) nenukerpamas', () => {
  const caption = 'Lietuvos triatlono taurės III etapo varžybos („Jonavos triatlonas“), vykusios 2021 m. liepos 17 d. prie Joninių (Varnutės I) tvenkinio';
  const photo = { id: 1, theme: 'vasara', author: 'Aidas U.', caption, w: 2000, h: 1333, src: 'https://r2.test/a.webp', thumb: 'https://r2.test/a-maza.webp', date: '2021-07-17' };
  const out = parse({ themes: [{ slug: 'vasara', name: 'Vasara' }], photos: [photo] });
  assert.equal(out.photos[0].caption, caption);
  assert.equal(parse({ themes: [{ slug: 'vasara', name: 'Vasara' }], photos: [{ ...photo, caption: 'x'.repeat(250) }] }).photos[0].caption.length, 200);
});

test('galerija: naujienų tema perduodama tik žinoma (sveikata, pinigai…)', () => {
  const base = { id: 1, theme: 'ziema', author: 'A', caption: '', w: 10, h: 10, src: 'https://r2.test/a.webp', thumb: 'https://r2.test/a-m.webp', date: '' };
  const g = parse({ themes: [{ slug: 'ziema', name: 'Žiema' }], photos: [{ ...base, news: 'sveikata' }, { ...base, id: 2, news: 'nesamone' }, { ...base, id: 3 }] });
  assert.deepEqual(g.photos.map((p) => p.news), ['sveikata', undefined, undefined]);
});

test('galerija: newsOnly perduodamas tik kartu su naujienų tema', () => {
  const base = { id: 1, theme: 'ziema', author: 'A', caption: '', w: 10, h: 10, src: 'https://r2.test/a.webp', thumb: 'https://r2.test/a-m.webp', date: '' };
  const g = parse({ themes: [{ slug: 'ziema', name: 'Žiema' }], photos: [{ ...base, news: 'pinigai', newsOnly: true }, { ...base, id: 2, newsOnly: true }, { ...base, id: 3, news: 'gamta', newsOnly: 'taip' }] });
  assert.deepEqual(g.photos.map((p) => p.newsOnly), [true, undefined, undefined]);
});
