import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rebuilder } from '../src/gallery.js';

test('perkepimas negauna panelės DATA_DIR (svetainė naudoja savo data/ aplanką)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'perkepimas-'));
  const old = process.env.DATA_DIR;
  process.env.DATA_DIR = '/panelės/duomenys';
  try {
    rebuilder(`node -e "require('fs').writeFileSync('env.txt', process.env.DATA_DIR ?? 'nėra')"`, dir, 1)();
    const file = join(dir, 'env.txt');
    for (let i = 0; i < 100 && !existsSync(file); i++) await new Promise((r) => setTimeout(r, 50));
    assert.equal(readFileSync(file, 'utf8'), 'nėra');
  } finally {
    if (old === undefined) delete process.env.DATA_DIR; else process.env.DATA_DIR = old;
  }
});
