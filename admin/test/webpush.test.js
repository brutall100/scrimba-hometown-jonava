import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createECDH, createHmac, createDecipheriv, createPublicKey, verify } from 'node:crypto';
import { encrypt, vapidHeader, generateVapidKeys, send } from '../src/webpush.js';

const u = (s) => Buffer.from(s, 'base64url');
const hmac = (k, d) => createHmac('sha256', k).update(d).digest();

// RFC 8291, A priedas: oficialus pavyzdys
const RFC = {
  plaintext: 'When I grow up, I want to be a watermelon',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  uaPrivate: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',
  uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  body: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
};

test('šifravimas: lygiai kaip oficialiame RFC 8291 pavyzdyje', () => {
  const out = encrypt(RFC.plaintext, { p256dh: RFC.uaPublic, auth: RFC.auth }, { salt: u(RFC.salt), asPrivate: u(RFC.asPrivate) });
  assert.equal(out.toString('base64url'), RFC.body);
});

// Telefono pusė: iššifruoja taip, kaip aprašyta standarte (nepriklausomai nuo mūsų kodo)
function decrypt(body, uaPrivate, auth) {
  const salt = body.subarray(0, 16), idlen = body[20], asPub = body.subarray(21, 21 + idlen), ct = body.subarray(21 + idlen);
  const ua = createECDH('prime256v1'); ua.setPrivateKey(uaPrivate);
  const ikm = hmac(hmac(auth, ua.computeSecret(asPub)), Buffer.concat([Buffer.from('WebPush: info\0'), ua.getPublicKey(), asPub, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const d = createDecipheriv('aes-128-gcm', hmac(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01')).subarray(0, 16), hmac(prk, Buffer.from('Content-Encoding: nonce\0\x01')).subarray(0, 12));
  d.setAuthTag(ct.subarray(-16));
  const plain = Buffer.concat([d.update(ct.subarray(0, -16)), d.final()]);
  assert.equal(plain.at(-1), 2); // paskutinio įrašo žymė
  return plain.subarray(0, -1).toString();
}

test('šifravimas: kiekvieną kartą kitas, bet telefonas iššifruoja (ir lietuviškas raides)', () => {
  const ua = createECDH('prime256v1'); ua.generateKeys();
  const keys = { p256dh: ua.getPublicKey().toString('base64url'), auth: Buffer.from('0123456789abcdef').toString('base64url') };
  const text = JSON.stringify({ title: '🎭 Rytoj Jonavoje', body: '„Ąžuolas“ – ūkininkų šventė' });
  const a = encrypt(text, keys), b = encrypt(text, keys);
  assert.notDeepEqual(a, b);
  assert.equal(decrypt(a, ua.getPrivateKey(), Buffer.from('0123456789abcdef')), text);
});

test('VAPID: parašas tinkamas, adresatas – pranešimų tarnybos šaknis, galioja 12 val.', () => {
  const keys = generateVapidKeys();
  assert.equal(u(keys.publicKey).length, 65);
  assert.equal(u(keys.privateKey).length, 32);
  const now = Date.parse('2026-12-14T10:00:00Z');
  const h = vapidHeader('https://fcm.googleapis.com/fcm/send/abc', { ...keys, subject: 'https://jonava.eu' }, now);
  const [, jwt, k] = h.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.equal(k, keys.publicKey);
  const [head, claims, sig] = jwt.split('.');
  assert.deepEqual(JSON.parse(u(head)), { typ: 'JWT', alg: 'ES256' });
  assert.deepEqual(JSON.parse(u(claims)), { aud: 'https://fcm.googleapis.com', exp: now / 1000 + 12 * 3600, sub: 'https://jonava.eu' });
  const pub = u(keys.publicKey);
  const key = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') }, format: 'jwk' });
  assert.ok(verify('sha256', Buffer.from(`${head}.${claims}`), { key, dsaEncoding: 'ieee-p1363' }, u(sig)));
});

test('siuntimas: teisingos antraštės ir užšifruotas turinys; grąžina atsakymo kodą', async () => {
  const ua = createECDH('prime256v1'); ua.generateKeys();
  const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/xyz', keys: { p256dh: ua.getPublicKey().toString('base64url'), auth: 'BTBZMqHH6r4Tts7J_aSIgg' } };
  let seen;
  const status = await send(sub, { title: 'Labas' }, { ...generateVapidKeys(), subject: 'https://jonava.eu' }, { fetch: async (url, opt) => { seen = { url, opt }; return new Response(null, { status: 201 }); } });
  assert.equal(status, 201);
  assert.equal(seen.url, sub.endpoint);
  assert.equal(seen.opt.method, 'POST');
  assert.equal(seen.opt.headers['Content-Encoding'], 'aes128gcm');
  assert.equal(seen.opt.headers.TTL, String(12 * 3600));
  assert.match(seen.opt.headers.Authorization, /^vapid t=/);
  assert.equal(decrypt(Buffer.from(seen.opt.body), ua.getPrivateKey(), u('BTBZMqHH6r4Tts7J_aSIgg')), '{"title":"Labas"}');
});
