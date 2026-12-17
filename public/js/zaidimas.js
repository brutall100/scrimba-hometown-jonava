// Viktorina „Ar pažįsti Jonavą?“: klausimas po klausimo, iškart parodoma, ar teisingai, pabaigoje – taškai ir kvietimas žaisti gyvai.
import { makeQuiz } from './viktorina.js';

const root = document.getElementById('quiz');
const box = document.getElementById('quiz-box');
const start = root.querySelector('.quiz__start');
const data = JSON.parse(document.getElementById('quiz-data').textContent);
const live = root.dataset.live;
const BEST = 'viktorinaGeriausias';
let quiz = [], at = 0, score = 0;

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const link = (href, text, cls = '', out = false) => { const a = el('a', cls, text); a.href = href; if (out) { a.target = '_blank'; a.rel = 'noopener'; } return a; };
const best = () => { try { return Number(localStorage.getItem(BEST)) || 0; } catch { return 0; } };

function question() {
  const q = quiz[at];
  const card = el('div', 'quiz__card');
  const top = el('p', 'quiz__progress');
  top.append(el('span', '', `Klausimas ${at + 1} iš ${quiz.length}`), el('span', 'quiz__score', `Taškai: ${score}`));
  const bar = el('div', 'quiz__bar'); bar.style.setProperty('--p', at / quiz.length);
  card.append(top, bar);
  if (q.img) { const img = el('img', 'quiz__img'); img.src = q.img; img.alt = 'Kuri tai vieta?'; card.append(img); }
  card.append(el('h2', 'quiz__q', q.q));
  const opts = el('div', 'quiz__opts');
  q.options.forEach((o, i) => {
    const b = el('button', 'quiz__opt', o); b.type = 'button';
    b.addEventListener('click', () => answer(i, opts, card));
    opts.append(b);
  });
  card.append(opts);
  box.replaceChildren(card);
  opts.firstChild.focus({ preventScroll: true });
  card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function answer(i, opts, card) {
  const q = quiz[at], ok = i === q.answer;
  if (ok) score++;
  [...opts.children].forEach((b, j) => {
    b.disabled = true;
    if (j === q.answer) b.classList.add('is-right');
    else if (j === i) b.classList.add('is-wrong');
  });
  card.querySelector('.quiz__score').textContent = `Taškai: ${score}`;
  const fb = el('div', `quiz__fb ${ok ? 'is-ok' : 'is-bad'}`);
  fb.append(el('p', 'quiz__verdict', ok ? 'Teisingai!' : `Ne visai. Teisingas atsakymas – ${q.options[q.answer]}.`));
  if (q.more?.text) fb.append(el('p', 'quiz__more', q.more.text));
  const row = el('p', 'quiz__row');
  const next = el('button', 'btn btn--primary', at + 1 < quiz.length ? 'Toliau' : 'Rezultatas'); next.type = 'button';
  next.addEventListener('click', () => { at++; at < quiz.length ? question() : result(); });
  row.append(next);
  if (q.more?.href) row.append(link(q.more.href, 'Plačiau apie vietą', 'chiplink', true));
  fb.append(row);
  card.append(fb);
  next.focus({ preventScroll: true });
}

const VERDICT = [
  [10, 'Tikras jonavietis! Visi atsakymai teisingi.'],
  [7, 'Puikiai pažįstate Jonavą.'],
  [4, 'Neblogai – bet dar yra ką atrasti.'],
  [0, 'Laikas pasivaikščioti po Jonavą!'],
];

function result() {
  const prev = best();
  if (score > prev) try { localStorage.setItem(BEST, score); } catch {}
  const card = el('div', 'quiz__card quiz__result');
  card.append(el('p', 'quiz__big', `${score} / ${quiz.length}`), el('h2', 'quiz__q', VERDICT.find(([min]) => score >= min)[1]));
  if (prev) card.append(el('p', 'quiz__more', score > prev ? `Naujas jūsų rekordas! Anksčiau – ${prev}.` : `Jūsų geriausias rezultatas – ${Math.max(prev, score)}.`));
  const row = el('p', 'quiz__row');
  const again = el('button', 'btn btn--primary', 'Bandyti dar kartą'); again.type = 'button';
  again.addEventListener('click', begin);
  const share = el('button', 'btn btn--line', 'Pasidalinti'); share.type = 'button';
  share.addEventListener('click', async () => {
    const text = `Ar pažįsti Jonavą? Mano rezultatas – ${score} iš ${quiz.length}. Pabandyk ir tu!`;
    const url = location.href.split('#')[0];
    try {
      if (navigator.share) await navigator.share({ title: 'Ar pažįsti Jonavą?', text, url });
      else { await navigator.clipboard.writeText(`${text} ${url}`); share.textContent = 'Nukopijuota'; }
    } catch { /* atšaukė */ }
  });
  row.append(again, share);
  if (score < 7) row.append(link('/marsrutai/', 'Pasivaikščiojimo maršrutai', 'chiplink'));
  card.append(row);
  if (live) {
    const cta = el('div', 'quiz__live');
    cta.append(el('p', 'quiz__livetitle', 'Žaiskite gyvai su draugais'), el('p', 'quiz__more', 'Daugiau klausimų ir varžybos realiu laiku.'));
    const go = link(live, `Atidaryti ${live.replace(/^https?:\/\//, '')}`, 'btn btn--primary');
    go.dataset.jump = live.replace(/^https?:\/\//, ''); // širdelės šuolis (site.js)
    cta.append(go);
    card.append(cta);
  }
  box.replaceChildren(card);
  card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function begin() {
  quiz = makeQuiz(data); at = 0; score = 0;
  start.hidden = true;
  question();
}

document.getElementById('quiz-go').addEventListener('click', begin);
