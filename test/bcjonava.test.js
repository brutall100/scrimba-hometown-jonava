import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseClub, CLUB } from '../src/fetch/naujienos.js';
import { relative } from '../src/html.js';
import { newsTopic } from '../src/temos.js';

const fx = readFileSync(new URL('./fixtures/bcjonava-naujienos.html', import.meta.url), 'utf8');

test('BC Jonava Hipocredit: antraštė, data, ištrauka ir nuoroda (be nuotraukų)', () => {
  const list = parseClub(fx);
  assert.equal(list.length, 3);
  assert.deepEqual(list[0], {
    title: 'Ketvirtame kėlinyje sustoję jonaviečiai patyrė pralaimėjimą Gargžduose',
    url: 'https://www.bcjonavahipocredit.lt/naujienos/ketvirtame-kelinyje-sustoje-jonavieciai-patyre-pralaimejima-gargzduose',
    date: '2026-12-13T10:00:00.000Z',
    dateOnly: true,
    summary: 'Jonavos „Hipocredit“ (3-10) išvykoje 76:88 (13:17, 26:23, 20:16, 17:32) patyrė pralaimėjimą prieš Gargždų „Gargžd…',
    source: CLUB,
  });
  assert.ok(list.every((n) => !('image' in n)));
  // Svetimos nuorodos atmetamos
  assert.deepEqual(parseClub('<div class="news-list-post"><h4><a href="https://blogas.lt/x">X</a></h4><li><i class="fas fa-calendar-alt"></i> 2026-12-13</li></div>'), []);
});

test('BC Jonava: be laiko – „Šiandien“/„Vakar“ be valandos; tema visada „Sportas“', () => {
  const now = new Date('2026-12-13T15:00:00Z');
  assert.equal(relative('2026-12-13T10:00:00.000Z', now, { dateOnly: true }), 'Šiandien');
  assert.equal(relative('2026-12-12T10:00:00.000Z', now, { dateOnly: true }), 'Vakar');
  assert.equal(relative('2026-12-13T10:00:00.000Z', now), 'Šiandien 12:00');
  assert.equal(newsTopic({ title: 'Nicholas Johnsonas palieka Jonavos „Hipocredit“', source: CLUB }).label, 'Sportas');
  assert.equal(newsTopic({ title: 'X', source: CLUB }).emoji, '🏀');
});

test('naujienų šaltiniai: dažnai rašantis portalas neišstumia kitų – kiekvienam bent 6 naujausios', async () => {
  const { mergeSources } = await import('../src/fetch/naujienos.js');
  const make = (source, n, startDay) => Array.from({ length: n }, (_, i) => ({ title: `${source} ${i}`, url: `https://x.lt/${source}/${i}`, date: new Date(Date.UTC(2026, 11, startDay, 23 - (i % 24), 0) - Math.floor(i / 24) * 864e5).toISOString(), source }));
  const list = mergeSources([make('Žinios', 60, 17), make('Naujienos', 10, 10), make('Klubas', 10, 5)]);
  const count = (s) => list.filter((n) => n.source === s).length;
  assert.equal(count('Naujienos'), 6);
  assert.equal(count('Klubas'), 6);
  assert.ok(count('Žinios') >= 40);
  assert.ok(list.every((n, i) => !i || list[i - 1].date >= n.date), 'surikiuota nuo naujausių');
});
