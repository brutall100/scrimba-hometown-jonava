import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app.js';
import { createDispatcher } from '../src/pranesimai.js';
import { generateVapidKeys } from '../src/webpush.js';

const vapid = { ...generateVapidKeys(), subject: 'https://jonava.eu' };
const KEYS = { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' };
const sub = (id, host = 'fcm.googleapis.com') => ({ endpoint: `https://${host}/fcm/send/${id}`, keys: KEYS });
let server, base, db, dataDir, plain;

before(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'pran-'));
  const cfg = { dataDir, publicUrl: 'http://panele.test', siteUrl: 'https://svetaine.test', production: false, rebuildCmd: '' };
  ({ db } = createApp({ ...cfg, vapid, dataDir: join(dataDir, 'a') }));
  const made = createApp({ ...cfg, vapid, db });
  server = made.app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
  plain = createApp({ ...cfg, dataDir: join(dataDir, 'b') }).app.listen(0);
});
after(() => { server.close(); plain.close(); rmSync(dataDir, { recursive: true, force: true }); });

const post = (path, data, headers = {}) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(data) });
const rows = () => db.prepare('SELECT endpoint, temos FROM prenumeratos ORDER BY endpoint').all().map((r) => ({ ...r }));

test('pranešimai: viešas raktas – tik kai raktai nustatyti', async () => {
  const r = await fetch(`${base}/pranesimai/raktas`);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { key: vapid.publicKey });
  assert.equal((await fetch(`http://127.0.0.1:${plain.address().port}/pranesimai/raktas`)).status, 404);
});

test('pranešimai: užsisakyti, pakeisti temas, atsisakyti', async () => {
  db.exec('DELETE FROM prenumeratos');
  let r = await post('/pranesimai/prenumerata', { subscription: sub('a'), topics: ['renginiai', 'orai', 'nesamone'] });
  assert.equal(r.status, 200);
  assert.deepEqual(rows(), [{ endpoint: 'https://fcm.googleapis.com/fcm/send/a', temos: 'renginiai,orai' }]);
  r = await post('/pranesimai/prenumerata', { subscription: sub('a'), topics: ['pulsas'] });
  assert.deepEqual(rows(), [{ endpoint: 'https://fcm.googleapis.com/fcm/send/a', temos: 'pulsas' }]);
  r = await post('/pranesimai/atsisakyti', { endpoint: sub('a').endpoint });
  assert.equal(r.status, 200);
  assert.deepEqual(rows(), []);
});

test('pranešimai: priimami tik tikrų pranešimų tarnybų adresai ir tinkami raktai', async () => {
  db.exec('DELETE FROM prenumeratos');
  for (const bad of [
    { subscription: sub('x', 'evil.example.com'), topics: ['orai'] },
    { subscription: { ...sub('x'), endpoint: 'http://fcm.googleapis.com/x' }, topics: ['orai'] },
    { subscription: sub('x', '169.254.169.254'), topics: ['orai'] },
    { subscription: { ...sub('x'), keys: { p256dh: 'abc', auth: KEYS.auth } }, topics: ['orai'] },
    { subscription: sub('x'), topics: [] },
    { subscription: 'labas', topics: ['orai'] },
  ]) assert.equal((await post('/pranesimai/prenumerata', bad)).status, 400, JSON.stringify(bad).slice(0, 80));
  for (const host of ['updates.push.services.mozilla.com', 'web.push.apple.com', 'wns2-db5p.notify.windows.com']) {
    assert.equal((await post('/pranesimai/prenumerata', { subscription: sub('ok', host), topics: ['orai'] })).status, 200, host);
  }
  // Iš svetimos svetainės – atmetama
  assert.equal((await post('/pranesimai/prenumerata', { subscription: sub('y'), topics: ['orai'] }, { Origin: 'https://evil.example.com' })).status, 403);
});

// ---------- Siuntėjas ----------
function setup(items, subs) {
  db.exec('DELETE FROM prenumeratos; DELETE FROM issiusta;');
  const file = join(dataDir, `plan-${Math.random()}.json`);
  writeFileSync(file, JSON.stringify({ generated: '2026-12-14T08:00:00Z', items }));
  const add = db.prepare('INSERT INTO prenumeratos (endpoint, p256dh, auth, temos) VALUES (?, ?, ?, ?)');
  for (const [id, topics] of subs) add.run(`https://fcm.googleapis.com/fcm/send/${id}`, KEYS.p256dh, KEYS.auth, topics);
  const sent = [];
  let status = 201, clock = new Date('2026-12-14T09:00:00Z');
  const tick = createDispatcher({ db, vapid, planFile: file, now: () => clock, log: () => {}, send: async (s, data) => { sent.push([s.endpoint.split('/').pop(), data.tag]); return typeof status === 'function' ? status(s) : status; } });
  return { sent, tick, at: (iso) => { clock = new Date(iso); }, setStatus: (s) => { status = s; } };
}
const item = (topic, after, date = '2026-12-14') => ({ id: `${topic}-${date}`, topic, date, after, title: `T ${topic}`, body: 'B', url: '/renginiai/' });

test('siuntėjas: siunčia tik nuo nurodyto laiko, tik pasirinkusiems temą ir tik vieną kartą', async () => {
  const s = setup([item('renginiai', '18:00')], [['jonas', 'renginiai,orai'], ['ona', 'pulsas']]);
  await s.tick(); // 11:00 Vilniuje – per anksti
  assert.deepEqual(s.sent, []);
  s.at('2026-12-14T16:05:00Z'); // 18:05
  await s.tick();
  assert.deepEqual(s.sent, [['jonas', 'renginiai-2026-12-14']]);
  await s.tick();
  assert.equal(s.sent.length, 1);
});

test('siuntėjas: ne daugiau kaip 1 per dieną, bet orų perspėjimas – visada; naktį tyla', async () => {
  const s = setup([item('sventes', '10:00'), item('pulsas', '12:00'), item('orai', '18:00')], [['jonas', 'sventes,pulsas,orai']]);
  s.at('2026-12-14T16:30:00Z'); // 18:30
  await s.tick();
  assert.deepEqual(s.sent.map((x) => x[1]).sort(), ['orai-2026-12-14', 'sventes-2026-12-14']);
  const q = setup([item('orai', '18:00')], [['ona', 'orai']]);
  q.at('2026-12-14T20:00:00Z'); // 22:00 – per vėlu
  await q.tick();
  assert.deepEqual(q.sent, []);
  const old = setup([item('orai', '18:00', '2026-12-13')], [['ona', 'orai']]);
  old.at('2026-12-14T16:30:00Z');
  await old.tick();
  assert.deepEqual(old.sent, []);
});

test('siuntėjas: nebegaliojanti prenumerata (404/410) ištrinama, laikina klaida – bandoma vėliau', async () => {
  const s = setup([item('orai', '18:00')], [['dingo', 'orai'], ['lauk', 'orai']]);
  s.at('2026-12-14T16:30:00Z');
  s.setStatus((x) => (x.endpoint.endsWith('dingo') ? 410 : 503));
  await s.tick();
  assert.deepEqual(rows().map((r) => r.endpoint.split('/').pop()), ['lauk']);
  s.setStatus(201);
  await s.tick();
  assert.deepEqual(s.sent.map((x) => x[0]), ['dingo', 'lauk', 'lauk']);
});

test('siuntėjas: nėra plano failo – nieko nedaro ir nelūžta', async () => {
  const tick = createDispatcher({ db, vapid, planFile: join(dataDir, 'nera.json'), log: () => {}, send: async () => { throw new Error('nesiųsti'); } });
  await tick();
});
