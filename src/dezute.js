// Pranešimų dėžutė: gauti pranešimai įsimenami, kad juos būtų galima pamatyti ir pačioje programėlėje
// (varpelis viršuje), ne tik telefono pranešimų juostoje. Grynas modulis: naudoja variklis (kepant įdedamas
// į sw.js, be „export“) ir varpelis (public/js/varpelis.js, kopija dist/js/dezute.js).
export const MAX_ITEMS = 10;
export const DEZUTE = 'pranesimai-dezute';

const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');

// Naujas pranešimas – priekyje ir neperskaitytas; tas pats (pagal tag) pakeičia senąjį
export function addItem(list, d, at) {
  const prev = Array.isArray(list) ? list : [];
  if (!d || typeof d !== 'object') return prev;
  const title = str(d.title, 120), body = str(d.body, 300);
  if (!title && !body) return prev;
  const id = str(d.tag, 120) || `${title}|${body}`;
  return [{ id, title, body, url: str(d.url, 300) || '/', at, read: false }, ...prev.filter((x) => x.id !== id)].slice(0, MAX_ITEMS);
}

export const unread = (list) => (Array.isArray(list) ? list.filter((x) => !x.read).length : 0);
export const markAllRead = (list) => (Array.isArray(list) ? list.map((x) => ({ ...x, read: true })) : []);
export const markRead = (list, id) => (Array.isArray(list) ? list.map((x) => (x.id === id ? { ...x, read: true } : x)) : []);
