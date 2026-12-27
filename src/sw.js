// Jonavos programėlės „variklis“ (service worker). Kepant svetainę nukopijuojamas į /sw.js,
// o pradžioje įrašoma BASE – svetainės kelias (jonava.eu – tuščias).
// Puslapiai: pirma iš interneto (kad renginiai visada švieži), be interneto – paskutinė matyta kopija.
// Stiliai, scenarijai, šriftai, paveikslėliai: iš karto iš atmintinės, o fone atnaujinami.

const PAGES = 'jonava-puslapiai-v1';
const STATIC = 'jonava-failai-v1';
const OFFLINE = `${BASE}/neprisijungus.html`;
const KEEP = { [PAGES]: 40, [STATIC]: 120 };

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(PAGES).then((c) => c.add(OFFLINE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('jonava-') && !(k in KEEP)).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Atmintinė neauga be galo: seniausi įrašai išmetami
async function trim(name) {
  const c = await caches.open(name);
  const keys = await c.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - KEEP[name]))) await c.delete(k);
}

async function page(req) {
  const c = await caches.open(PAGES);
  try {
    const res = await fetch(req);
    if (res.ok) { c.put(req, res.clone()).then(() => trim(PAGES)); }
    return res;
  } catch {
    return (await c.match(req, { ignoreSearch: true })) || (await c.match(OFFLINE)) || Response.error();
  }
}

async function file(req, e) {
  const c = await caches.open(STATIC);
  const hit = await c.match(req);
  const fresh = fetch(req).then((res) => {
    if (res.ok) c.put(req, res.clone()).then(() => trim(STATIC));
    return res;
  });
  if (hit) { e.waitUntil(fresh.catch(() => {})); return hit; }
  return fresh;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // Tik savo svetainės GET užklausos; pranešimų nustatymai ir kiti adresai – tiesiai į internetą
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/pranesimai') || url.pathname.startsWith('/valdymas')) return;
  if (req.mode === 'navigate') e.respondWith(page(req));
  else if (/\.(css|js|woff2|png|jpe?g|webp|svg|ico)$/.test(url.pathname)) e.respondWith(file(req, e));
});

// ---------- Pranešimai ----------
// Dėžutė: pranešimai įsimenami, kad juos būtų galima pamatyti ir programėlėje (varpelis viršuje)
const boxKey = () => `${self.registration.scope}__dezute.json`;
async function readBox() {
  try { const r = await (await caches.open(DEZUTE)).match(boxKey()); return r ? await r.json() : []; } catch { return []; }
}
async function saveBox(list) {
  await (await caches.open(DEZUTE)).put(boxKey(), new Response(JSON.stringify(list), { headers: { 'content-type': 'application/json' } }));
  // Skaičiuką ant ikonos Android rodo pats – pagal pranešimus juostoje (ženkliuko API variklyje nulaužia Chromium – išmatuota)
  for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) c.postMessage({ type: 'dezute' });
}

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data?.text() }; }
  const remember = readBox().then((list) => saveBox(addItem(list, { ...d, url: d.url || `${BASE}/` }, new Date().toISOString()))).catch(() => {});
  e.waitUntil(Promise.all([remember, self.registration.showNotification(d.title || 'Jonava', {
    body: d.body || '',
    icon: `${BASE}/img/icons/icon-192.png`,
    badge: `${BASE}/img/icons/badge-96.png`,
    tag: d.tag || undefined,
    lang: 'lt',
    data: { url: d.url || `${BASE}/` },
    actions: [{ action: 'atidaryti', title: 'Atidaryti' }, { action: 'isjungti', title: 'Išjungti pranešimus' }],
  })]));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  // Paspaustas pranešimas – perskaitytas ir dėžutėje
  const id = e.notification.tag || `${e.notification.title}|${e.notification.body}`;
  e.waitUntil(readBox().then((list) => saveBox(markRead(list, id))).catch(() => {}));
  const target = new URL(e.action === 'isjungti' ? `${BASE}/programele/#pranesimai` : e.notification.data?.url || `${BASE}/`, location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) if (c.url === target && 'focus' in c) return c.focus();
    return self.clients.openWindow(target);
  }));
});
