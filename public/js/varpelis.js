// Varpelis viršuje: gauti pranešimai (variklis juos įsimena – src/dezute.js). Ant varpelio – skaičiukas,
// paspaudus – sąrašas. Atidarius sąrašą visi perskaityti: dingsta ir skaičiukas ant programėlės ikonos,
// ir pranešimai telefono juostoje. Dėžutė tuščia – varpelis veda į pranešimų nustatymus, kaip anksčiau.
import { DEZUTE, unread, markAllRead } from './dezute.js';

const bell = document.querySelector('.bell');
const badge = bell?.querySelector('.bell__n');
const reg = await navigator.serviceWorker.ready;
const key = `${reg.scope}__dezute.json`;
let list = [];
let box = null;

const read = async () => {
  try { const r = await (await caches.open(DEZUTE)).match(key); return r ? await r.json() : []; } catch { return []; }
};
const save = async () => {
  try { await (await caches.open(DEZUTE)).put(key, new Response(JSON.stringify(list), { headers: { 'content-type': 'application/json' } })); } catch {}
};
const show = () => {
  const n = unread(list);
  badge.hidden = !n;
  badge.textContent = n > 9 ? '9+' : String(n);
  bell.setAttribute('aria-label', n ? `Pranešimai: ${n} ${n === 1 ? 'naujas' : 'nauji'}` : 'Pranešimai');
};
const refresh = async () => { list = await read(); show(); if (box) fill(); };

const when = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(+d)) return '';
  const day = (x) => x.toLocaleDateString('sv-SE', { timeZone: 'Europe/Vilnius' });
  const time = d.toLocaleTimeString('lt-LT', { timeZone: 'Europe/Vilnius', hour: '2-digit', minute: '2-digit' });
  const now = new Date(), y = new Date(now - 864e5);
  if (day(d) === day(now)) return `Šiandien ${time}`;
  if (day(d) === day(y)) return `Vakar ${time}`;
  return `${d.toLocaleDateString('lt-LT', { timeZone: 'Europe/Vilnius', month: 'long', day: 'numeric' })} ${time}`;
};
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

function fill() {
  const ul = el('ul', 'dezute__list');
  for (const it of list) {
    const li = el('li', it.read ? 'dezute__item' : 'dezute__item is-new');
    const a = el('a');
    a.href = new URL(it.url || '/', location.origin).href;
    a.append(el('b', '', it.title), ...(it.body ? [el('span', '', it.body)] : []), el('time', '', when(it.at)));
    li.append(a);
    ul.append(li);
  }
  const more = el('a', 'dezute__set', 'Pranešimų nustatymai');
  more.href = bell.href;
  box.replaceChildren(el('p', 'dezute__h', 'Pranešimai'), ul, more);
}

async function open() {
  box = el('div', 'dezute');
  box.id = 'dezute';
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', 'Pranešimai');
  fill();
  bell.after(box);
  bell.setAttribute('aria-expanded', 'true');
  // Perskaityta: skaičiukas dingsta ir ant ikonos, ir telefono pranešimų juostoje
  list = markAllRead(list);
  show();
  await save();
  navigator.clearAppBadge?.().catch(() => {});
  try { for (const n of await reg.getNotifications()) n.close(); } catch {}
}
function close() {
  box?.remove();
  box = null;
  bell.setAttribute('aria-expanded', 'false');
}

if (bell && badge) {
  bell.setAttribute('aria-controls', 'dezute');
  bell.addEventListener('click', (e) => {
    if (!list.length) return; // tuščia – į nustatymus
    e.preventDefault();
    box ? close() : open();
  });
  document.addEventListener('click', (e) => { if (box && !box.contains(e.target) && !bell.contains(e.target)) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && box) { close(); bell.focus(); } });
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.type === 'dezute') refresh(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  refresh();
}
