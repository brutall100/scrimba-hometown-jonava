import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { parse, CLUB_URL, CLUB_LOGO } from '../src/fetch/krepsinis.js';

const fx = readFileSync(new URL('./fixtures/bcjonava-tvarkarastis.html', import.meta.url), 'utf8');
const now = new Date('2026-12-17T10:00:00Z');

test('krepšinis: iš klubo tvarkaraščio imamos tik namų rungtynės Jonavos sporto arenoje', () => {
  const list = parse(fx, now);
  assert.equal(list.length, 12);
  assert.ok(list.every((e) => e.place === 'Jonavos sporto arena'));
  assert.deepEqual(list[0], {
    date: '2026-12-19',
    time: '17:00',
    venue: '',
    title: 'Jonavos „Hipocredit“ – Lietkabelis',
    url: CLUB_URL,
    slug: 'krepsinis-2026-12-19-lietkabelis',
    source: 'krepsinis',
    place: 'Jonavos sporto arena',
    organizer: 'BC Jonava Hipocredit',
    league: 'LKL',
    details: {
      image: CLUB_LOGO,
      imageKind: 'logo',
      imageCredit: 'BC Jonava Hipocredit',
      opponent: 'Lietkabelis',
      opponentSlug: 'lietkabelis',
      opponentLogoSrc: 'https://www.bcjonava.lt/storage/427/T5zZbk6ub8Hc6SDeguAhz4RbmsSVzEmXltbSE4V1.svg',
      about: ['Krepšinio rungtynės – Lietuvos krepšinio lyga (LKL).'],
      price: '',
      tickets: 'https://www.ticketmarket.lt/lt/e/renginys/bc-hipocredit-jonava-rungtynes-bilietai-20261219',
    },
  });
  // Klubo laikas svarbesnis nei ticketmarket.lt (12-26 – 16:30)
  assert.equal(list[1].time, '16:30');
  assert.equal(list[1].title, 'Jonavos „Hipocredit“ – Žalgiris');
  // Po Naujųjų – kiti metai; ENBL – kita lyga; be bilietų nuorodos
  const liepaja = list[2];
  assert.equal(liepaja.date, '2027-01-13');
  assert.equal(liepaja.league, 'ENBL');
  assert.equal(liepaja.slug, 'krepsinis-2027-01-13-bk-liepaja');
  assert.match(liepaja.details.about[0], /ENBL/);
  assert.equal(liepaja.details.tickets, '');
  assert.equal(list.at(-1).date, '2027-05-11');
  // Visų namų rungtynių varžovų logotipai jau laikomi pas mus (public/img/klubai/)
  assert.ok(list.every((e) => existsSync(new URL(`../public/img/klubai/${e.details.opponentSlug}.webp`, import.meta.url))), list.map((e) => e.details.opponent).join(', '));
});

test('krepšinis: metai – artimiausi dabarčiai (pavasarį gruodžio rungtynės – praėję metai)', () => {
  const list = parse(fx, new Date('2027-04-01T10:00:00Z'));
  assert.equal(list[0].date, '2026-12-19');
  assert.equal(list.at(-1).date, '2027-05-11');
});

test('krepšinis: blogos nuorodos ir išvykos rungtynės atmetamos', () => {
  const game = (home, away, loc, href) => `<div class="next-match-fixtures light"><ul class="match-teams-vs">
    <li class="team-logo"><img src="x.png" alt="a"> <strong>${home}</strong> </li>
    <li class="mvs"><p> <strong>LKL</strong> Gruodžio 19<br> 17:00 </p><strong class="vs">SU</strong></li>
    <li class="team-logo"><img src="y.png" alt="b"> <strong>${away}</strong> </li></ul>
    <ul class="nmf-loc"><li><i class="fas fa-location-arrow"></i> ${loc}</li>${href ? `<li><a href="${href}" target="_blank"><i class="fas fa-ticket-alt"></i> Pirkti bilietus</a></li>` : ''}</ul></div>`;
  const list = parse(game('Jonavos „Hipocredit“', 'Rytas', 'Jonavos sporto arena', 'javascript:alert(1)')
    + game('Rytas', 'Jonavos „Hipocredit“', 'Active Vilnius arena', ''), now);
  assert.equal(list.length, 1);
  assert.equal(list[0].details.tickets, '');
  // Logotipo adresas – tik https iš klubo svetainių
  assert.equal(list[0].details.opponentSlug, 'rytas');
  assert.equal(list[0].details.opponentLogoSrc, '');
  const ok = game('Jonavos „Hipocredit“', 'Naujokai BC', 'Jonavos sporto arena', '').replace('y.png', 'https://www.bcjonava.lt/storage/9/naujokai.png');
  assert.equal(parse(ok, now)[0].details.opponentLogoSrc, 'https://www.bcjonava.lt/storage/9/naujokai.png');
  const evil = game('Jonavos „Hipocredit“', 'Naujokai BC', 'Jonavos sporto arena', '').replace('y.png', 'https://blogas.example/x.png');
  assert.equal(parse(evil, now)[0].details.opponentLogoSrc, '');
});
