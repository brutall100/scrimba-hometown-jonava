// Gyva pradžia: „Jonava dabar“ skaičiai atsinaujina patys, pasirodę ekrane „suskaičiuoja“,
// pradžios ekrano šviesa keičiasi pagal paros laiką. Duomenys – iš #gyvai-duomenys (įrašomi kepant svetainę).
import { vilnius, plural, openCount, todayCount, nextEvent, untilText, phase, agoText, newsToday } from './gyvai.js';

const $ = (s, el = document) => el.querySelector(s);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const data = JSON.parse($('#gyvai-duomenys').textContent);
const hero = $('.hero');
const item = (k) => $(`[data-live="${k}"]`);

// Skaičius pasikeitė – trumpai „blyksteli“
function put(el, text) {
  if (!el || el.textContent === text) return;
  el.textContent = text;
  if (!still) { el.classList.remove('is-bump'); void el.offsetWidth; el.classList.add('is-bump'); }
}

function tick() {
  const now = new Date();
  const open = openCount(data.hours, now);
  put($('.live__num', item('open')), String(open.open));

  const today = todayCount(data.events, now);
  put($('.live__num', item('today')), String(today));
  $('.live__label', item('today')).textContent = `${plural(today, ['renginys', 'renginiai', 'renginių'])} šiandien`;

  const next = nextEvent(data.events, now), el = item('next');
  put($('.live__num', el), next ? untilText(next.ms) : '–');
  $('.live__label', el).textContent = next ? `iki „${next.event.title}“` : 'artimiausių renginių nėra';
  if (next && el.tagName === 'A') el.href = next.event.url;

  const news = newsToday(data.news, now);
  put($('.live__num', item('news')), String(news));
  $('.live__label', item('news')).textContent = `${plural(news, ['naujiena', 'naujienos', 'naujienų'])} šiandien`;

  const ago = $('[data-ago]');
  if (ago) ago.textContent = agoText(now - Date.parse(ago.dateTime));
  if (hero) hero.dataset.phase = phase(vilnius(now).hour);
}

// Pasirodę ekrane skaičiai greitai suskaičiuoja nuo 0 (ir „Jonava skaičiais“ juostoje)
function countUp(el) {
  const m = el.textContent.trim().match(/^([+−]?)([\d  ]+)$/);
  if (!m) return;
  const target = Number(m[2].replace(/\D/g, ''));
  const t0 = performance.now(), dur = 1200;
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur), v = Math.round(target * (1 - (1 - k) ** 3));
    el.textContent = m[1] + v.toLocaleString('lt-LT').replace(/\s/g, ' ');
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
if (!still) {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { io.unobserve(e.target); e.target.querySelectorAll('.live__num:not(.live__num--text), .stat__value').forEach(countUp); }
  }, { threshold: 0.4 });
  for (const el of document.querySelectorAll('.live, .stats')) io.observe(el);
}

tick();
setInterval(tick, 30e3);
