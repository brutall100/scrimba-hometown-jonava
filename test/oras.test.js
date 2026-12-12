import { test } from 'node:test';
import assert from 'node:assert/strict';
import { preview } from '../public/js/oras-perziura.js';

test('peržiūra: ?oras= su lietuviškais žodžiais, su raidėmis ar be jų', () => {
  assert.deepEqual(preview('?oras=kruša'), { kind: 'hail', frost: false, wind: 0, label: 'kruša' });
  assert.deepEqual(preview('?oras=krusa'), { kind: 'hail', frost: false, wind: 0, label: 'krusa' });
  assert.deepEqual(preview('?oras=dulksna'), { kind: 'drizzle', frost: false, wind: 0, label: 'dulksna' });
  assert.deepEqual(preview('?oras=Perkūnija'), { kind: 'storm', frost: false, wind: 0, label: 'Perkūnija' });
});

test('peržiūra: galima derinti (sniegas+šaltis+vėjas), pūga – sniegas su vėju', () => {
  assert.deepEqual(preview('?oras=sniegas+šaltis+vėjas'), { kind: 'snow', frost: true, wind: 14, label: 'sniegas šaltis vėjas' });
  assert.equal(preview('?oras=sniegas%2B%C5%A1altis').frost, true);
  assert.deepEqual(preview('?oras=pūga'), { kind: 'snow', frost: false, wind: 14, label: 'pūga' });
  assert.deepEqual(preview('?oras=šaltis'), { kind: 'sun', frost: true, wind: 0, label: 'šaltis' });
});

test('peržiūra: be ?oras= ar su nežinomu žodžiu – nėra', () => {
  assert.equal(preview(''), null);
  assert.equal(preview('?kitas=1'), null);
  assert.equal(preview('?oras=<script>'), null);
});
