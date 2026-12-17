// Savaitgalio planas pradžios puslapyje: laikrodis iki savaitgalio, trys užverstos kortos ir mygtukas.
// „Atversti kortas“ – sudėlioja dieną (src/planas.js), kortos apsiverčia, žemiau – išsamus planas; „Kitas variantas“ – kitą.
import { makePlan, weekend, untilWeekend, countdown } from './planas.js';

const box = document.getElementById('planas');
const data = JSON.parse(document.getElementById('plan-data').textContent);
const out = document.getElementById('plan-out');
const go = document.getElementById('plan-go');
const deck = document.getElementById('plan-deck');
const clock = document.getElementById('plan-count');
const KIND = { walk: ['Pasivaikščiokite', 'i-route'], eat: ['Pavalgykite', 'i-pin'], event: ['Renginys', 'i-cal'] };
const FACE = { walk: 'Vieta', eat: 'Pietūs', event: 'Renginys' };
const deg = (t) => `${Math.round(t) || 0}°`.replace('-', '−');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let last = '', plan = null;

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const icon = (id) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'icon'); s.setAttribute('aria-hidden', 'true'); const u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', `#${id}`); s.append(u); return s; };
const img = (src, cls, eager) => { const i = el('img', cls); i.src = src; i.alt = ''; i.loading = eager ? 'eager' : 'lazy'; i.decoding = 'async'; i.referrerPolicy = 'no-referrer'; i.onerror = () => i.remove(); return i; };

// ---------- Laikrodis iki savaitgalio + šeštadienio orai ----------
const WD = ['Sekmadienį', 'Pirmadienį', 'Antradienį', 'Trečiadienį', 'Ketvirtadienį', 'Penktadienį', 'Šeštadienį'];
function weatherPill() {
  const date = weekend(new Date())[0];
  const d = data.days.find((x) => x.date === date);
  if (!d) return null;
  const wd = WD[new Date(`${date}T12:00:00Z`).getUTCDay()];
  return el('p', 'plan__wx', `${wd}: ${d.text.toLowerCase()}, ${deg(d.max)} / ${deg(d.min)}`);
}
function buildClock() {
  if (untilWeekend() === 0) {
    clock.replaceChildren(el('p', 'plan__now', '🎉 Savaitgalis jau prasidėjo!'), ...[weatherPill()].filter(Boolean));
    return null;
  }
  const units = [['d', 'd.'], ['h', 'val.'], ['m', 'min.'], ['s', 's']];
  const row = el('div', 'plan__clock');
  row.setAttribute('role', 'timer');
  const cells = Object.fromEntries(units.map(([k, label]) => { const c = el('span', `plan__cell plan__cell--${k}`); const b = el('b'); c.append(b, el('span', '', label)); row.append(c); return [k, b]; }));
  clock.replaceChildren(el('p', 'plan__until', 'Iki savaitgalio liko'), row, ...[weatherPill()].filter(Boolean));
  return cells;
}
let cells = buildClock();
function tick() {
  const ms = untilWeekend();
  if (!ms) { if (cells) cells = buildClock(); return; }
  if (!cells) cells = buildClock();
  const t = countdown(ms);
  for (const k of Object.keys(t)) if (cells[k].textContent !== t[k]) cells[k].textContent = t[k];
  row().setAttribute('aria-label', `Iki savaitgalio liko ${t.d} d. ${t.h} val. ${t.m} min.`);
}
const row = () => clock.querySelector('.plan__clock');
tick();
// Laikrodis tiksi tik tada, kai skiltis matoma
let timer = 0;
new IntersectionObserver(([e]) => {
  clearInterval(timer);
  if (e.isIntersecting) { tick(); timer = setInterval(tick, 1000); }
}).observe(clock);

// ---------- Kortos ----------
const backs = data.places.filter((p) => p.img).sort(() => Math.random() - .5).slice(0, 3);
const cards = backs.map((p, i) => {
  const card = el('div', 'pcard');
  card.style.setProperty('--i', i);
  const inner = el('div', 'pcard__in');
  const back = el('div', 'pcard__back');
  back.append(img(p.img), el('b', '', '?'));
  const front = el('div', 'pcard__front');
  inner.append(back, front);
  card.append(inner);
  deck.append(card);
  return { card, front };
});
function fill(c, s) {
  const face = [];
  // Kortos priekis apverstas – „lazy“ paveikslėlis jame neužsikrautų
  if (s.img) face.push(img(s.img, 'pcard__img', true));
  else face.push(el('span', 'pcard__emoji', s.kind === 'eat' ? '🍽️' : '📍'));
  const cap = el('span', 'pcard__cap');
  cap.append(el('small', '', `${s.time} · ${FACE[s.kind]}`), el('b', '', s.title));
  c.front.className = `pcard__front pcard__front--${s.kind}`;
  c.front.replaceChildren(...face, cap);
}
function flip(p) {
  cards.forEach((c, i) => { const s = p.steps[i]; c.card.hidden = !s; if (s) fill(c, s); });
  deck.classList.add('is-open');
}

// ---------- Išsamus planas ----------
function render(p) {
  const card = el('div', 'plan__card');
  const head = el('p', 'plan__day');
  head.append(el('b', '', p.label));
  if (p.weather) head.append(` · ${p.weather.text}, ${deg(p.weather.max)} / ${deg(p.weather.min)}${p.weather.wet ? ' – pasiimkite skėtį' : ''}`);
  card.append(head);
  if (p.noEvent) card.append(el('p', 'plan__note', 'Šį savaitgalį renginių sąraše nėra – planas pasivaikščiojimui ir pietums.'));
  const ol = el('ol', 'plan__steps');
  p.steps.forEach((s, i) => {
    const li = el('li', `plan__step plan__step--${s.kind}`);
    li.style.setProperty('--i', i);
    const [what, ico] = KIND[s.kind];
    const time = el('span', 'plan__time', s.time);
    const dot = el('span', 'plan__dot'); dot.append(icon(ico));
    const text = el('div', 'plan__text');
    text.append(el('span', 'plan__what', what));
    const a = el('a', 'plan__title', s.title); a.href = s.href;
    if (s.kind === 'eat') { a.target = '_blank'; a.rel = 'noopener'; }
    text.append(a, el('span', 'plan__sub', s.sub));
    li.append(time, dot, text);
    if (s.img) li.append(img(s.img, 'plan__img'));
    ol.append(li);
  });
  card.append(ol);
  out.replaceChildren(card);
}

function next() {
  // Kitas variantas turi skirtis nuo ankstesnio
  for (let i = 0; i < 8; i++) {
    plan = makePlan(data);
    const key = plan.steps.map((s) => s.title).join('|');
    if (key !== last || i === 7) { last = key; break; }
  }
  const show = () => { flip(plan); render(plan); };
  // Jau atverstos – pirma užsiverčia, tada atsiverčia su nauju planu
  if (deck.classList.contains('is-open') && !calm) { deck.classList.remove('is-open'); setTimeout(show, 450); } else show();
  go.textContent = 'Kitas variantas';
  share.hidden = false;
}

const share = el('button', 'btn btn--line', 'Pasidalinti');
share.type = 'button'; share.hidden = true;
go.after(share);
share.addEventListener('click', async () => {
  const text = [`Savaitgalio planas Jonavoje – ${plan.label.toLowerCase()}:`, ...plan.steps.map((s) => `${s.time} ${s.title}`)].join('\n');
  const url = new URL('/#planas', location.href).href;
  try {
    if (navigator.share) await navigator.share({ title: 'Savaitgalio planas', text, url });
    else { await navigator.clipboard.writeText(`${text}\n${url}`); share.textContent = 'Nukopijuota'; setTimeout(() => { share.textContent = 'Pasidalinti'; }, 2000); }
  } catch { /* lankytojas atšaukė */ }
});

go.addEventListener('click', next);
box.hidden = false;
