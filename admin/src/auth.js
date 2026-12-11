// Slaptažodžiai (scrypt), sesijos slapuke ir CSRF žetonai.
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export function hashPassword(password) {
  const salt = randomBytes(16);
  return `scrypt:${salt.toString('base64')}:${scryptSync(password, salt, 64).toString('base64')}`;
}

export function checkPassword(password, stored) {
  const [kind, salt, hash] = String(stored).split(':');
  if (kind !== 'scrypt' || !salt || !hash) return false;
  const want = Buffer.from(hash, 'base64');
  const got = scryptSync(String(password), Buffer.from(salt, 'base64'), want.length);
  return timingSafeEqual(want, got);
}

// Lengvai perskaitomas atsitiktinis slaptažodis naujam vartotojui
export const randomPassword = () => randomBytes(12).toString('base64url');
export const token = () => randomBytes(32).toString('base64url');

const WEEK = 7 * 864e5;
export const COOKIE = 'sesija';

export function createSession(db, userId) {
  const t = token();
  db.prepare('DELETE FROM sesijos WHERE galioja < ?').run(Date.now());
  db.prepare('INSERT INTO sesijos (zetonas, vartotojas_id, csrf, galioja) VALUES (?, ?, ?, ?)').run(t, userId, token(), Date.now() + WEEK);
  return t;
}

export function readSession(db, t) {
  if (!t) return null;
  return db.prepare(`SELECT s.zetonas, s.csrf, v.id, v.prisijungimas, v.vardas, v.role
    FROM sesijos s JOIN vartotojai v ON v.id = s.vartotojas_id WHERE s.zetonas = ? AND s.galioja > ?`).get(t, Date.now()) ?? null;
}

export const endSession = (db, t) => db.prepare('DELETE FROM sesijos WHERE zetonas = ?').run(t);

export function sameToken(a, b) {
  const x = Buffer.from(String(a ?? '')), y = Buffer.from(String(b ?? ''));
  return x.length > 0 && x.length === y.length && timingSafeEqual(x, y);
}

// Paprastas ribotuvas atmintyje: ne daugiau kaip `max` įvykių per `ms` iš vieno rakto (IP).
// ok() tik patikrina, hit() užskaito įvykį.
export function limiter(max, ms) {
  const hits = new Map();
  const recent = (key) => (hits.get(key) ?? []).filter((t) => Date.now() - t < ms);
  return {
    ok: (key) => recent(key).length < max,
    hit(key) {
      if (hits.size > 5000) hits.clear();
      hits.set(key, [...recent(key), Date.now()]);
    },
  };
}
