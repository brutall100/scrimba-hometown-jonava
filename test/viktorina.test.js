import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeQuiz } from '../src/viktorina.js';

const facts = JSON.parse(readFileSync(new URL('../content/viktorina.json', import.meta.url), 'utf8'));
const places = JSON.parse(readFileSync(new URL('../content/vietos.json', import.meta.url), 'utf8'));
const data = {
  facts: facts.map((f) => ({ ...f, href: `/lankytinos-vietos/${f.place}/` })),
  places: places.map((p) => ({ n: p.name, img: p.image ? `/img/vietos/${p.image.file}` : '', href: `/lankytinos-vietos/${p.slug}/`, lead: p.lead })),
  people: { year: 2026, value: 26319 },
};

test('viktorina: 10 skirtingų klausimų, kiekvienas su 4 skirtingais atsakymais, tarp jų – teisingas', () => {
  for (let k = 0; k < 30; k++) {
    const quiz = makeQuiz(data);
    assert.equal(quiz.length, 10);
    assert.equal(new Set(quiz.map((q) => q.q + (q.img ?? ''))).size, 10);
    for (const q of quiz) {
      assert.equal(q.options.length, 4, q.q);
      assert.equal(new Set(q.options).size, 4, q.q);
      assert.ok(q.answer >= 0 && q.answer < 4);
      assert.ok(q.more.href.startsWith('/lankytinos-vietos/') || q.kind === 'stats');
    }
  }
});

test('viktorina: nuotraukos klausimas – vietos nuotrauka, atsakymas – jos pavadinimas; būna ir faktų, ir statistikos', () => {
  const kinds = new Set();
  for (let k = 0; k < 20; k++) {
    for (const q of makeQuiz(data)) {
      kinds.add(q.kind);
      if (q.kind === 'photo') {
        const p = data.places.find((x) => x.img === q.img);
        assert.equal(q.options[q.answer], p.n);
      }
      if (q.kind === 'stats') assert.equal(q.options[q.answer], 'Apie 26 tūkst.');
    }
  }
  assert.deepEqual([...kinds].sort(), ['fact', 'photo', 'stats']);
});

test('viktorina: atsakymų vieta atsitiktinė (ne visada pirmas)', () => {
  const pos = new Set(makeQuiz(data).map((q) => q.answer));
  assert.ok(pos.size > 1);
});
