// Pranešimų siuntimas į telefonus (Web Push) be papildomų paketų – tik node:crypto.
// Šifravimas pagal RFC 8291 (aes128gcm), tapatybė – VAPID (RFC 8292, ES256 parašas).
import { createECDH, createHmac, createCipheriv, createPrivateKey, randomBytes, sign } from 'node:crypto';

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const unb64u = (s) => Buffer.from(String(s), 'base64url');
const hmac = (key, data) => createHmac('sha256', key).update(data).digest();
const pad32 = (b) => (b.length >= 32 ? b : Buffer.concat([Buffer.alloc(32 - b.length), b]));

// Užšifruoja vieną pranešimą konkrečiam telefonui (jo p256dh ir auth raktai – iš prenumeratos).
// salt ir asPrivate paduodami tik testuose; kitaip kiekvienam pranešimui – nauji atsitiktiniai.
export function encrypt(payload, { p256dh, auth }, { salt = randomBytes(16), asPrivate } = {}) {
  const ua = unb64u(p256dh);
  const secret = unb64u(auth);
  const ecdh = createECDH('prime256v1');
  if (asPrivate) ecdh.setPrivateKey(asPrivate); else ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const ikm = hmac(hmac(secret, ecdh.computeSecret(ua)), Buffer.concat([Buffer.from('WebPush: info\0'), ua, asPublic, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01')).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from('Content-Encoding: nonce\0\x01')).subarray(0, 12);
  const c = createCipheriv('aes-128-gcm', cek, nonce);
  const body = Buffer.concat([c.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const head = Buffer.alloc(21);
  salt.copy(head, 0);
  head.writeUInt32BE(4096, 16);
  head[20] = asPublic.length;
  return Buffer.concat([head, asPublic, body]);
}

// „Kas siunčia“: pasirašytas žetonas pranešimų tarnybai (Google, Apple, Mozilla). Galioja 12 val.
export function vapidHeader(endpoint, { publicKey, privateKey, subject }, now = Date.now()) {
  const enc = (o) => b64u(JSON.stringify(o));
  const unsigned = `${enc({ typ: 'JWT', alg: 'ES256' })}.${enc({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject })}`;
  const pub = unb64u(publicKey);
  const key = createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: b64u(pad32(unb64u(privateKey))), x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) }, format: 'jwk' });
  const sig = sign('sha256', Buffer.from(unsigned), { key, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${unsigned}.${b64u(sig)}, k=${publicKey}`;
}

export function generateVapidKeys() {
  const e = createECDH('prime256v1');
  e.generateKeys();
  return { publicKey: b64u(e.getPublicKey()), privateKey: b64u(pad32(e.getPrivateKey())) };
}

// Išsiunčia pranešimą; grąžina tarnybos atsakymo kodą (201 – gerai, 404/410 – prenumerata nebegalioja)
export async function send(sub, data, vapid, { fetch: f = fetch, ttl = 12 * 3600, urgency = 'normal' } = {}) {
  const res = await f(sub.endpoint, {
    method: 'POST',
    headers: {
      TTL: String(ttl),
      Urgency: urgency,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      Authorization: vapidHeader(sub.endpoint, vapid),
    },
    body: encrypt(JSON.stringify(data), sub.keys),
    signal: AbortSignal.timeout(15e3),
  });
  return res.status;
}
