import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run } from '../src/update.js';

const tmp = () => mkdtempSync(join(tmpdir(), 'vj-'));
const read = (dir, f) => JSON.parse(readFileSync(join(dir, f), 'utf8'));

test('sėkmė: išsaugo duomenis ir būseną', async () => {
  const dir = tmp();
  await run([{ name: 'a', fetchData: async () => [1, 2] }], dir);
  assert.deepEqual(read(dir, 'a.json'), [1, 2]);
  assert.equal(read(dir, 'status.json').a.ok, true);
});

test('klaida: seni duomenys lieka, būsena rodo klaidą', async () => {
  const dir = tmp();
  writeFileSync(join(dir, 'a.json'), '[1]');
  await run([{ name: 'a', fetchData: async () => { throw new Error('neveikia'); } }], dir);
  assert.deepEqual(read(dir, 'a.json'), [1]);
  assert.equal(read(dir, 'status.json').a.ok, false);
  assert.match(read(dir, 'status.json').a.error, /neveikia/);
});

test('tuščias rezultatas, kai anksčiau buvo duomenų → laikoma klaida', async () => {
  const dir = tmp();
  writeFileSync(join(dir, 'a.json'), '[1]');
  await run([{ name: 'a', fetchData: async () => [] }], dir);
  assert.deepEqual(read(dir, 'a.json'), [1]);
  assert.equal(read(dir, 'status.json').a.ok, false);
});

test('retas šaltinis neklausiamas, jei duomenys dar švieži', async () => {
  const dir = tmp();
  let calls = 0;
  const src = { name: 'b', everyHours: 24, fetchData: async () => { calls++; return [1]; } };
  await run([src], dir);
  await run([src], dir);
  assert.equal(calls, 1);
});

test('šaltinis gauna ankstesnius duomenis (kad nereikėtų siųstis iš naujo)', async () => {
  const dir = tmp();
  writeFileSync(join(dir, 'a.json'), '[{"x":1}]');
  let got;
  await run([{ name: 'a', fetchData: async (prev) => { got = prev; return [{ x: 2 }]; } }], dir);
  assert.deepEqual(got, [{ x: 1 }]);
});
