// Savaitgalio planas pradžios puslapyje:
// laikrodis iki savaitgalio; B – savaitgalio laikraštis (kiekvienai dienai vieta, pietūs, renginys);
// C – „Pritaikyti man“: 3 klausimai; D – rezultatas dienos juostoje (kompiuteryje gulsčia, telefone stati).
import { makePlan, weekend, untilWeekend, countdown, prefs, weekendPaper } from './planas.js';

const box = document.getElementById('planas');
const data = JSON.parse(document.getElementById('plan-data').textContent);
const paper = document.getElementById('plan-paper');
const go = document.getElementById('plan-go');
const ask = document.getElementById('plan-ask');
const out = document.getElementById('plan-out');
const clock = document.getElementById('plan-count');
const deg = (t) => `${Math.round(t) || 0}°`.replace('-', '−');
const toMin = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
const isoToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Vilnius' });
const WD = ['Sekmadienis', 'Pirmadienis', 'Antradienis', 'Trečiadienis', 'Ketvirtadienis', 'Penktadienis', 'Šeštadienis'];
const MON = ['sausio', 'vasario', 'kovo', 'balandžio', 'gegužės', 'birželio', 'liepos', 'rugpjūčio', 'rugsėjo', 'spalio', 'lapkričio', 'gruodžio'];
const dayName = (iso) => WD[new Date(`${iso}T12:00:00Z`).getUTCDay()];
const longDate = (iso) => `${dayName(iso)}, ${MON[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)} d.`;
const WX = { clear: '☀️', 'partly-cloudy': '⛅', 'cloudy-with-sunny-intervals': '⛅', cloudy: '☁️', 'light-rain': '🌦️', rain: '🌧️', 'heavy-rain': '🌧️', thunder: '⛈️', 'isolated-thunderstorms': '⛈️', thunderstorms: '⛈️', 'heavy-rain-with-thunderstorms': '⛈️', 'light-sleet': '🌨️', sleet: '🌨️', 'freezing-rain': '🧊', hail: '🧊', 'light-snow': '🌨️', snow: '❄️', 'heavy-snow': '❄️', fog: '🌫️' };
const wxOf = (date) => data.days.find((d) => d.date === date);
const wxText = (d) => (d ? `${WX[d.code] ?? '🌡️'} ${deg(d.max)} / ${deg(d.min)}` : '');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const img = (src, cls) => { const i = el('img', cls); i.src = src; i.alt = ''; i.loading = 'lazy'; i.decoding = 'async'; i.referrerPolicy = 'no-referrer'; i.onerror = () => i.remove(); return i; };
const link = (s, cls) => { const a = el('a', cls); a.href = s.href; if (s.kind === 'eat') { a.target = '_blank'; a.rel = 'noopener'; } return a; };
const what = (s) => (s.kind === 'walk' ? 'Pasivaikščiojimas' : s.kind === 'eat' ? (toMin(s.time) >= 17 * 60 ? 'Vakarienė' : 'Pietūs') : 'Renginys');
const EMOJI = { walk: '📍', eat: '🍽️', event: '🎟️' };

// ---------- Laikrodis iki savaitgalio ----------
function buildClock() {
  if (untilWeekend() === 0) { clock.replaceChildren(el('p', 'plan__now', '🎉 Savaitgalis jau prasidėjo!')); return null; }
  const row = el('div', 'plan__clock');
  row.setAttribute('role', 'timer');
  const cells = Object.fromEntries([['d', 'd.'], ['h', 'val.'], ['m', 'min.'], ['s', 's']].map(([k, label]) => {
    const c = el('span', `plan__cell plan__cell--${k}`); const b = el('b'); c.append(b, el('span', '', label)); row.append(c); return [k, b];
  }));
  clock.replaceChildren(el('p', 'plan__until', 'Iki savaitgalio liko'), row);
  return cells;
}
let cells = buildClock();
function tick() {
  const ms = untilWeekend();
  if (!ms) { if (cells) cells = buildClock(); return; }
  if (!cells) cells = buildClock();
  const t = countdown(ms);
  for (const k of Object.keys(t)) if (cells[k].textContent !== t[k]) cells[k].textContent = t[k];
  clock.querySelector('.plan__clock').setAttribute('aria-label', `Iki savaitgalio liko ${t.d} d. ${t.h} val. ${t.m} min.`);
}
tick();
let timer = 0;
new IntersectionObserver(([e]) => { clearInterval(timer); if (e.isIntersecting) { tick(); timer = setInterval(tick, 1000); } }).observe(clock);

// ---------- B: savaitgalio laikraštis ----------
function paperRow(s) {
  const a = link(s, 'slot2');
  const pic = s.img ? img(s.img, 'slot2__img') : el('span', 'slot2__img slot2__ic', s.em || EMOJI[s.kind]);
  const text = el('span', 'slot2__text');
  text.append(el('em', '', `${s.time} · ${what(s)}`), el('b', '', s.title), el('small', '', s.sub));
  a.append(pic, text);
  return a;
}
function renderPaper() {
  paper.replaceChildren(...weekendPaper(data).map((p) => {
    const day = el('article', 'pday');
    const h = el('h3', '', p.date === isoToday() ? `Šiandien, ${dayName(p.date).toLowerCase()}` : dayName(p.date));
    h.append(el('small', '', wxText(wxOf(p.date))));
    day.append(h, ...p.steps.map(paperRow));
    if (p.noEvent) day.append(el('p', 'pday__note', 'Renginių šią dieną nėra – pasivaikščiojimas ir pietūs.'));
    return day;
  }));
}
renderPaper();

// ---------- C: trys klausimai ----------
const days = weekend(new Date());
const QUESTIONS = [
  { key: 'date', q: 'Kurią dieną?', opts: days.map((d) => [d, `${d === isoToday() ? 'Šiandien' : dayName(d)} ${wxText(wxOf(d))}`.trim()]) },
  { key: 'who', q: 'Su kuo leisi laiką?', opts: [['solo', '🙋 Vienas'], ['pair', '💑 Dviese'], ['kids', '👨‍👩‍👧 Su vaikais'], ['friends', '🍻 Su draugais']] },
  { key: 'mood', q: 'Ko norisi?', opts: [['calm', '🌿 Ramiai'], ['culture', '🏛️ Kultūros'], ['fun', '🎉 Linksmai']] },
].filter((x) => x.opts.length > 1); // vienintelė diena – nėra ko klausti
let answers = {}, step = 0, plan = null, last = '';

function renderAsk() {
  const q = QUESTIONS[step];
  const card = el('div', 'ask');
  card.append(el('span', 'ask__step', `Klausimas ${step + 1} iš ${QUESTIONS.length}`), el('h3', 'ask__q', q.q));
  const opts = el('div', 'ask__opts');
  for (const [value, label] of q.opts) {
    const b = el('button', 'ask__opt', label);
    b.type = 'button';
    b.setAttribute('aria-pressed', answers[q.key] === value);
    b.addEventListener('click', () => { answers[q.key] = value; if (step < QUESTIONS.length - 1) { step++; renderAsk(); } else finish(); });
    opts.append(b);
  }
  const bar = el('div', 'ask__bar');
  QUESTIONS.forEach((_, i) => bar.append(el('i', i <= step ? 'on' : '')));
  card.append(opts, bar);
  if (step > 0) { const back = el('button', 'ask__back', '← Atgal'); back.type = 'button'; back.addEventListener('click', () => { step--; renderAsk(); }); card.append(back); }
  ask.replaceChildren(card);
  ask.hidden = false;
  card.querySelector('.ask__opt')?.focus({ preventScroll: true });
}

function summary() {
  const s = el('p', 'ask__sum');
  for (const q of QUESTIONS) s.append(el('span', 'ask__chip', q.opts.find(([v]) => v === answers[q.key])?.[1] ?? ''));
  const again = el('button', 'ask__back', 'Keisti atsakymus');
  again.type = 'button';
  again.addEventListener('click', () => { step = 0; renderAsk(); });
  s.append(again);
  ask.replaceChildren(s);
}

function finish() {
  const date = answers.date ?? days[0];
  for (let i = 0; i < 8; i++) {
    plan = makePlan(data, new Date(), Math.random, { date, ...prefs(answers.who, answers.mood) });
    const key = plan.steps.map((s) => s.title).join('|');
    if (key !== last || i === 7) { last = key; break; }
  }
  summary();
  renderStrip(plan);
  go.textContent = 'Kitas variantas';
  share.hidden = false;
  out.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'nearest' });
}

// ---------- D: dienos juosta ----------
const DUR = { walk: 90, eat: 60, event: 120 };
function renderStrip(p) {
  const blocks = p.steps.map((s) => ({ s, from: toMin(s.time), to: toMin(s.time) + DUR[s.kind] }));
  const start = Math.floor(Math.min(...blocks.map((b) => b.from)) / 60) * 60 - 60;
  const end = Math.ceil(Math.max(...blocks.map((b) => b.to)) / 60) * 60 + 60;
  const frac = (m) => (m - start) / (end - start);
  const card = el('div', 'strip');
  const top = el('p', 'strip__top');
  top.append(el('b', '', longDate(p.date)), el('span', '', wxText(wxOf(p.date))));
  const lane = el('div', 'strip__lane');
  for (let m = start; m <= end; m += 60) {
    const mark = el('i', 'strip__hour', `${String(m / 60).padStart(2, '0')}:00`);
    mark.style.setProperty('--a', frac(m));
    lane.append(mark);
  }
  blocks.forEach(({ s, from, to }, i) => {
    const a = link(s, `blk blk--${s.kind}`);
    a.style.setProperty('--a', frac(from));
    a.style.setProperty('--w', frac(to) - frac(from));
    a.style.setProperty('--i', i);
    if (s.img) a.append(img(s.img, 'blk__img'));
    else a.append(el('i', 'blk__em', s.em || EMOJI[s.kind]));
    a.append(el('small', '', `${s.time} · ${what(s)}`), el('b', '', s.title), el('span', '', s.sub));
    lane.append(a);
  });
  if (p.date === isoToday()) {
    const now = new Date().toLocaleTimeString('lt-LT', { timeZone: 'Europe/Vilnius', hour: '2-digit', minute: '2-digit' });
    const f = frac(toMin(now));
    if (f > 0 && f < 1) { const line = el('span', 'strip__now'); line.style.setProperty('--a', f); lane.append(line); }
  }
  card.append(top, lane);
  if (p.noEvent) card.append(el('p', 'plan__note', 'Renginių šią dieną nėra – planas pasivaikščiojimui ir pietums.'));
  const parts = [card];
  // Vienam – pasiūlymas rasti kompaniją (savininko programėlė Pasitūsinam)
  if (answers.who === 'solo' && data.buddy) {
    const b = el('a', 'buddy'); b.href = data.buddy.url; b.dataset.jump = data.buddy.jump;
    const t = el('span'); t.append(el('b', '', 'Vienam nuobodu?'), el('small', '', 'Pasitūsinam programėlėje rasi kompaniją šiam vakarui · 20+'));
    b.append(img(data.buddy.img), t);
    parts.push(b);
  }
  out.replaceChildren(...parts);
}

// ---------- Mygtukai ----------
const share = el('button', 'btn btn--line', 'Pasidalinti');
share.type = 'button'; share.hidden = true;
go.after(share);
share.addEventListener('click', async () => {
  const text = [`Mano savaitgalis Jonavoje – ${longDate(plan.date).toLowerCase()}:`, ...plan.steps.map((s) => `${s.time} ${s.title}`)].join('\n');
  const url = new URL('/#planas', location.href).href;
  try {
    if (navigator.share) await navigator.share({ title: 'Savaitgalio planas', text, url });
    else { await navigator.clipboard.writeText(`${text}\n${url}`); share.textContent = 'Nukopijuota'; setTimeout(() => { share.textContent = 'Pasidalinti'; }, 2000); }
  } catch { /* lankytojas atšaukė */ }
});
go.addEventListener('click', () => {
  if (plan) finish();
  else { step = 0; renderAsk(); ask.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'nearest' }); }
});
box.hidden = false;
