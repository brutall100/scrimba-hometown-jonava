import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from '../src/fetch/ticketmarket.js';

const fx = readFileSync(new URL('./fixtures/ticketmarket-jonava.html', import.meta.url), 'utf8');

test('ticketmarket.lt: Jonavos renginiai be JKC (juos imame iš jkc.lt), su vieta, data, kaina ir bilietų nuoroda', () => {
  const list = parse(fx);
  assert.equal(list.length, 2); // dvi sporto arenos rungtynės; JKC renginiai praleisti
  const [a] = list;
  assert.deepEqual(a, {
    date: '2026-12-19',
    time: '17:00',
    venue: '',
    title: 'Jonavos Hipocredit - KK Lietkabelis',
    url: 'https://www.ticketmarket.lt/lt/e/renginys/bc-hipocredit-jonava-rungtynes-bilietai-20261219',
    source: 'ticketmarket',
    place: 'Jonavos sporto arena',
    // Plakato nerodome – leidimo neturime
    details: { image: '', about: [], price: 'Nuo 8 €', tickets: 'https://www.ticketmarket.lt/lt/e/renginys/bc-hipocredit-jonava-rungtynes-bilietai-20261219' },
  });
  assert.ok(list.every((e) => e.place === 'Jonavos sporto arena'));
});

test('ticketmarket.lt: svetimos nuorodos ir blogos datos atmetamos', () => {
  const bad = '<a class="event-item" href="javascript:alert(1)"><div class="title"><span>X</span></div><div class="location">Vieta, Jonava</div><div class="date"><b>2026-12-19</b> 17:00</div></a>'
    + '<a class="event-item" href="/lt/e/renginys/a"><div class="title"><span>Y</span></div><div class="location">Vieta, Jonava</div><div class="date"><b>vakar</b></div></a>';
  assert.deepEqual(parse(bad), []);
});
