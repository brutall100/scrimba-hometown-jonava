// Gyva pradžia: „atnaujinta prieš …“ ir paros laikas atsinaujina patys,
// „Jonava skaičiais“ pasirodę ekrane greitai suskaičiuoja nuo 0.
import { vilnius, phase, agoText } from './gyvai.js';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const hero = document.querySelector('.hero');
const ago = document.querySelector('[data-ago]');

function tick() {
  if (ago) ago.textContent = agoText(Date.now() - Date.parse(ago.dateTime));
  if (hero) hero.dataset.phase = phase(vilnius().hour);
}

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
const stats = document.querySelector('.stats');
if (stats && !still) {
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); stats.querySelectorAll('.stat__value').forEach(countUp); } }, { threshold: 0.4 });
  io.observe(stats);
}

tick();
setInterval(tick, 30e3);
