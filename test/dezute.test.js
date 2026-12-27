import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addItem, unread, markAllRead, MAX_ITEMS } from '../src/dezute.js';

const at = (h) => `2026-12-27T${String(h).padStart(2, '0')}:00:00.000Z`;

test('dėžutė: naujas pranešimas – priekyje, neperskaitytas; tas pats (pagal tag) – neužsikartoja', () => {
  let list = addItem([], { title: '🎭 Rytoj Jonavoje', body: 'Koncertas', url: '/renginiai/', tag: 'renginiai-1' }, at(18));
  list = addItem(list, { title: '🌨 Orai', body: 'Snigs', url: '/', tag: 'orai-1' }, at(19));
  assert.deepEqual(list.map((x) => x.id), ['orai-1', 'renginiai-1']);
  assert.equal(list[0].read, false);
  assert.equal(list[0].at, at(19));
  list = addItem(list, { title: '🎭 Rytoj Jonavoje', body: 'Koncertas ir kinas', tag: 'renginiai-1' }, at(20));
  assert.deepEqual(list.map((x) => x.id), ['renginiai-1', 'orai-1']);
  assert.equal(list[0].body, 'Koncertas ir kinas');
  assert.equal(list[0].url, '/');
  assert.equal(unread(list), 2);
});

test('dėžutė: be tag – id iš antraštės ir teksto; tušti ir blogi įrašai atmetami; ilgis ribojamas', () => {
  let list = addItem([], { title: 'A', body: 'B' }, at(1));
  assert.equal(list[0].id, 'A|B');
  assert.deepEqual(addItem(list, {}, at(2)), list);
  assert.deepEqual(addItem(list, null, at(2)), list);
  assert.deepEqual(addItem('blogas', { title: 'X' }, at(2)).map((x) => x.id), ['X|']);
  for (let i = 0; i < 25; i++) list = addItem(list, { title: `T${i}`, tag: `t${i}` }, at(3));
  assert.equal(list.length, MAX_ITEMS);
  assert.equal(list[0].id, 't24');
});

test('dėžutė: atidarius – visi perskaityti', () => {
  let list = addItem([], { title: 'A', tag: 'a' }, at(1));
  list = addItem(list, { title: 'B', tag: 'b' }, at(2));
  const read = markAllRead(list);
  assert.equal(unread(read), 0);
  assert.equal(unread(list), 2, 'senas sąrašas nepakeistas');
  assert.equal(unread(null), 0);
});
