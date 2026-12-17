import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fetchLogos } from '../src/klubai.js';

const game = (slug, src) => ({ details: { opponent: slug, opponentSlug: slug, opponentLogoSrc: src } });

test('klubų logotipai: trūkstamas parsiunčiamas ir paverčiamas WebP į data/klubai/; esami – ne', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'vj-kl-'));
  const publicDir = mkdtempSync(join(tmpdir(), 'vj-pub-'));
  mkdirSync(join(publicDir, 'img/klubai'), { recursive: true });
  writeFileSync(join(publicDir, 'img/klubai/zalgiris.webp'), 'x');
  const asked = [];
  const download = async (url) => { asked.push(url); return Buffer.from(`PNG:${url}`); };
  const toWebp = async (buf) => Buffer.from(`WEBP<${buf}>`);
  const added = await fetchLogos([
    game('zalgiris', 'https://www.bcjonava.lt/storage/1/z.png'),
    game('naujokai', 'https://www.bcjonava.lt/storage/9/n.png'),
    game('naujokai', 'https://www.bcjonava.lt/storage/9/n.png'),
    game('be-adreso', ''),
    game('../blogas', 'https://www.bcjonava.lt/storage/9/b.png'),
  ], { dataDir, publicDir, download, toWebp });
  assert.deepEqual(added, ['naujokai']);
  assert.deepEqual(asked, ['https://www.bcjonava.lt/storage/9/n.png']);
  assert.equal(readFileSync(join(dataDir, 'klubai/naujokai.webp'), 'utf8'), 'WEBP<PNG:https://www.bcjonava.lt/storage/9/n.png>');
  // Antrą kartą – nieko naujo
  assert.deepEqual(await fetchLogos([game('naujokai', 'https://www.bcjonava.lt/storage/9/n.png')], { dataDir, publicDir, download, toWebp }), []);
});

test('klubų logotipai: nepavykęs parsiuntimas netrukdo kitiems', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'vj-kl-'));
  const publicDir = mkdtempSync(join(tmpdir(), 'vj-pub-'));
  const download = async (url) => { if (url.includes('blogas')) throw new Error('HTTP 404'); return Buffer.from('x'); };
  const added = await fetchLogos([game('a', 'https://www.bcjonava.lt/blogas.png'), game('b', 'https://www.bcjonava.lt/b.png')],
    { dataDir, publicDir, download, toWebp: async (b) => b, log: () => {} });
  assert.deepEqual(added, ['b']);
  assert.ok(!existsSync(join(dataDir, 'klubai/a.webp')));
});
