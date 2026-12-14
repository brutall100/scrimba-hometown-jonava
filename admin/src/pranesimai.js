// Pranešimai į telefonus: prenumeratos (užsisakyti / keisti temas / atsisakyti) ir siuntėjas.
// Ką siųsti, apskaičiuoja svetainė (dist/pranesimai.json), panelė tik išsiunčia laiku.
import express from 'express';
import { readFileSync } from 'node:fs';
import { vilnius } from '../../src/gyvai.js';
import { limiter } from './auth.js';
import { send as webpush } from './webpush.js';

export const TOPICS = ['renginiai', 'sventes', 'orai', 'pulsas'];
const QUIET = '21:30'; // vėliau nebesiunčiam – žmonės ilsisi
const MAX_SUBS = 50000;
// Tik tikros pranešimų tarnybos: Google (Android, Chrome), Mozilla, Apple, Microsoft.
// Kitaip svetimas galėtų priversti serverį siųsti užklausas bet kur.
const HOSTS = /^(fcm\.googleapis\.com|android\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;
const B64U = /^[A-Za-z0-9_-]+={0,2}$/;

export function validSubscription(s) {
  if (!s || typeof s !== 'object' || typeof s.endpoint !== 'string' || s.endpoint.length > 1000) return null;
  let url;
  try { url = new URL(s.endpoint); } catch { return null; }
  if (url.protocol !== 'https:' || url.port || url.username || url.password || !HOSTS.test(url.hostname)) return null;
  const { p256dh, auth } = s.keys ?? {};
  if (typeof p256dh !== 'string' || typeof auth !== 'string' || !B64U.test(p256dh) || !B64U.test(auth)) return null;
  const pub = Buffer.from(p256dh, 'base64url');
  if (pub.length !== 65 || pub[0] !== 4 || Buffer.from(auth, 'base64url').length !== 16) return null;
  return { endpoint: url.href, p256dh, auth };
}

export function pushRoutes(app, { db, cfg, ip }) {
  const parse = express.json({ limit: '4kb' });
  const json = (req, res, next) => parse(req, res, (err) => (err ? out(res, 400, { klaida: 'Netinkami duomenys' }) : next()));
  const out = (res, status, data) => res.status(status).set('Cache-Control', 'no-store').json(data);
  const limit = limiter(30, 3600e3);
  const ready = (req, res, next) => (cfg.vapid ? next() : out(res, 404, { klaida: 'Pranešimai dar neįjungti' }));
  const slow = (req, res, next) => {
    if (!limit.ok(ip(req))) return out(res, 429, { klaida: 'Per daug bandymų. Pabandykite po valandos.' });
    limit.hit(ip(req));
    next();
  };

  app.get('/pranesimai/raktas', ready, (req, res) => out(res, 200, { key: cfg.vapid.publicKey }));

  app.post('/pranesimai/prenumerata', ready, slow, json, (req, res) => {
    const s = validSubscription(req.body?.subscription);
    const topics = TOPICS.filter((t) => Array.isArray(req.body?.topics) && req.body.topics.includes(t));
    if (!s || !topics.length) return out(res, 400, { klaida: 'Netinkami duomenys' });
    const known = db.prepare('SELECT 1 FROM prenumeratos WHERE endpoint = ?').get(s.endpoint);
    if (!known && db.prepare('SELECT COUNT(*) n FROM prenumeratos').get().n >= MAX_SUBS) return out(res, 503, { klaida: 'Šiuo metu negalime priimti' });
    db.prepare(`INSERT INTO prenumeratos (endpoint, p256dh, auth, temos) VALUES (?, ?, ?, ?)
      ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, temos = excluded.temos`).run(s.endpoint, s.p256dh, s.auth, topics.join(','));
    out(res, 200, { ok: true, topics });
  });

  app.post('/pranesimai/atsisakyti', slow, json, (req, res) => {
    db.prepare('DELETE FROM prenumeratos WHERE endpoint = ?').run(String(req.body?.endpoint ?? ''));
    out(res, 200, { ok: true });
  });
}

// Siuntėjas: kviečiamas kas kelias minutes. Siunčia tai, kas šiandien numatyta ir kam jau atėjo laikas.
// Kiekvienam – ne daugiau kaip 1 pranešimas per dieną, išskyrus orų perspėjimus; tas pats niekada dukart.
export function createDispatcher({ db, vapid, planFile, send = webpush, now = () => new Date(), log = console.log }) {
  let busy = false;
  return async function tick() {
    if (busy) return;
    busy = true;
    try {
      let plan;
      try { plan = JSON.parse(readFileSync(planFile, 'utf8')); } catch { return; }
      const t = vilnius(now());
      const hhmm = t.stamp.slice(11);
      db.prepare('DELETE FROM issiusta WHERE diena < ?').run(vilnius(new Date(+now() - 40 * 864e5)).iso);
      if (hhmm >= QUIET) return;
      const due = (plan.items ?? []).filter((x) => x.date === t.iso && TOPICS.includes(x.topic) && typeof x.after === 'string' && hhmm >= x.after);
      let ok = 0, gone = 0, failed = 0;
      for (const it of due) {
        const daily = it.topic !== 'orai';
        const subs = db.prepare(`SELECT * FROM prenumeratos WHERE (',' || temos || ',') LIKE ?
          AND endpoint NOT IN (SELECT endpoint FROM issiusta WHERE pranesimas = ?) ${daily ? 'AND diena != ?' : ''} ORDER BY endpoint`)
          .all(`%,${it.topic},%`, it.id, ...(daily ? [t.iso] : []));
        for (const s of subs) {
          const status = await send({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, { title: it.title, body: it.body, url: it.url, tag: it.id }, vapid).catch(() => 0);
          if (status >= 200 && status < 300) {
            db.prepare('INSERT OR IGNORE INTO issiusta (endpoint, pranesimas, diena) VALUES (?, ?, ?)').run(s.endpoint, it.id, t.iso);
            if (daily) db.prepare('UPDATE prenumeratos SET diena = ? WHERE endpoint = ?').run(t.iso, s.endpoint);
            ok++;
          } else if (status === 404 || status === 410) {
            db.prepare('DELETE FROM prenumeratos WHERE endpoint = ?').run(s.endpoint);
            gone++;
          } else {
            failed++;
          }
        }
      }
      if (ok || gone || failed) log(`Pranešimai: išsiųsta ${ok}, nebegaliojančių ištrinta ${gone}, nepavyko ${failed} (bus bandoma vėl)`);
    } finally {
      busy = false;
    }
  };
}
