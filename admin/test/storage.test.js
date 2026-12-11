import { test } from 'node:test';
import assert from 'node:assert/strict';
import { r2Storage } from '../src/storage.js';

test('R2: pasirašyta PUT užklausa į teisingą adresą, viešas adresas per R2_PUBLIC_URL', async () => {
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (req, init) => {
    const r = new Request(req, init);
    calls.push({ url: r.url, method: r.method, auth: r.headers.get('authorization'), type: r.headers.get('content-type'), cache: r.headers.get('cache-control') });
    return new Response('', { status: 200 });
  };
  try {
    const s = r2Storage({ accountId: 'acc123', accessKeyId: 'AKID', secretAccessKey: 'SECRET', bucket: 'jonava-nuotraukos', publicUrl: 'https://pub-x.r2.dev' });
    await s.put('nuotraukos/a b.webp', Buffer.from('x'), 'image/webp');
    await s.remove('nuotraukos/a b.webp');
    assert.equal(calls[0].url, 'https://acc123.r2.cloudflarestorage.com/jonava-nuotraukos/nuotraukos/a%20b.webp');
    assert.equal(calls[0].method, 'PUT');
    assert.match(calls[0].auth, /^AWS4-HMAC-SHA256 Credential=AKID\/\d{8}\/auto\/s3\/aws4_request/);
    assert.equal(calls[0].type, 'image/webp');
    assert.match(calls[0].cache, /immutable/);
    assert.equal(calls[1].method, 'DELETE');
    assert.equal(s.url('galerija.json'), 'https://pub-x.r2.dev/galerija.json');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('R2: klaida, jei saugykla atsako ne 2xx (bet ištrinto failo nebuvimas – ne klaida)', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (req, init) => new Response('', { status: new Request(req, init).method === 'PUT' ? 403 : 404 });
  try {
    const s = r2Storage({ accountId: 'a', accessKeyId: 'b', secretAccessKey: 'c', bucket: 'd', publicUrl: 'https://e' });
    await assert.rejects(s.put('x.webp', Buffer.from('x'), 'image/webp'), /403/);
    await s.remove('x.webp');
  } finally {
    globalThis.fetch = realFetch;
  }
});
