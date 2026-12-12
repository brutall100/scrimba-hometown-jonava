// Savaitgalio planas pradžios puslapyje: mygtukas sudėlioja dieną (src/planas.js), „Kitas variantas“ – kitą, „Pasidalinti“ – išsiunčia draugams.
import { makePlan } from './planas.js';

const box = document.getElementById('planas');
const data = JSON.parse(document.getElementById('plan-data').textContent);
const out = document.getElementById('plan-out');
const go = document.getElementById('plan-go');
const KIND = { walk: ['Pasivaikščiokite', 'i-route'], eat: ['Pavalgykite', 'i-pin'], event: ['Renginys', 'i-cal'] };
const deg = (t) => `${Math.round(t) || 0}°`.replace('-', '−');
let last = '', plan = null;

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const icon = (id) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'icon'); s.setAttribute('aria-hidden', 'true'); const u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', `#${id}`); s.append(u); return s; };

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
    if (s.img) { const img = el('img', 'plan__img'); img.src = s.img; img.alt = ''; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer'; img.onerror = () => img.remove(); li.append(img); }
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
  render(plan);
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
