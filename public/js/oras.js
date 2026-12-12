// Oras pradžios ekrano fone: sniegas, lietus, saulė ar debesys (naktį vietoj saulės – žvaigždės).
// Paspaudus dieną orų kortelėje, rodoma ta diena ir jos oras.
const hero = document.querySelector('.hero[data-fx]');
const canvas = hero?.querySelector('.hero__fx');
const card = hero?.querySelector('.wx');

if (hero && canvas && card) {
  const ctx = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const R = Math.random;
  let w = 0, h = 0, kind = '', parts = [], t = 0, push = 0, visible = true, frame = 0;
  let off = false, selected = null;
  try { off = localStorage.getItem('oroEfektas') === 'ne'; } catch {}

  // Ar Jonavoje šviečia saulė (apytiksliai, pagal saulės aukštį)
  const sunUp = (d = new Date()) => {
    const rad = Math.PI / 180, lat = 55.08 * rad;
    const dayOfYear = (d - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5;
    const decl = 23.44 * rad * Math.sin(rad * (360 / 365) * (dayOfYear - 81));
    const hourAngle = ((d.getUTCHours() + d.getUTCMinutes() / 60 + 24.28 / 15 - 12) * 15) * rad;
    return Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(hourAngle) > -0.014;
  };

  const set = (k, power = 1) => {
    kind = k;
    hero.dataset.fxNow = off ? '' : k;
    const area = (w * h) / 9000 * power;
    const n = { snow: area * 1.5, rain: area * 1.7, sun: area * 0.3, stars: area * 0.6, cloud: 6 }[k] ?? 0;
    parts = Array.from({ length: Math.round(n) }, () => ({ x: R() * w, y: R() * h, r: R(), s: R(), p: R() * 6.28 }));
    draw();
  };

  const size = () => {
    const box = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    w = box.width; h = box.height;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  function draw() {
    ctx.clearRect(0, 0, w, h);
    if (off) return;
    t += 1;
    if (kind === 'snow') {
      ctx.fillStyle = '#fff';
      for (const p of parts) {
        p.y += 0.4 + p.s * 0.9; p.x += Math.sin(t / 60 + p.p) * 0.45 + push * (0.5 + p.r);
        if (p.y > h + 4) { p.y = -4; p.x = R() * w; }
        if (p.x > w + 4) p.x = -4; else if (p.x < -4) p.x = w + 4;
        ctx.globalAlpha = 0.5 + p.r * 0.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, 1 + p.r * 2.6, 0, 6.28); ctx.fill();
      }
    } else if (kind === 'rain') {
      ctx.strokeStyle = 'rgb(220 235 245)'; ctx.lineCap = 'round';
      for (const p of parts) {
        const len = 12 + p.r * 14, v = 9 + p.s * 6, dx = -1.6 + push * 2;
        p.y += v; p.x += dx;
        if (p.y > h + 30) { p.y = -30; p.x = R() * (w + 60); }
        if (p.x < -30) p.x = w + 30; else if (p.x > w + 30) p.x = -30;
        ctx.globalAlpha = 0.25 + p.r * 0.4; ctx.lineWidth = 0.9 + p.r * 0.8;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + (dx * len) / v, p.y + len); ctx.stroke();
      }
    } else if (kind === 'sun') {
      const cx = w * 0.82, cy = h * 0.1, rr = Math.max(w, h) * 0.5 * (1 + Math.sin(t / 70) * 0.05);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr);
      g.addColorStop(0, 'rgb(255 236 170 / .75)'); g.addColorStop(0.3, 'rgb(255 210 120 / .28)'); g.addColorStop(1, 'rgb(255 210 120 / 0)');
      ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(t / 1400); ctx.fillStyle = 'rgb(255 240 200 / .04)';
      for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(rr * 1.1, -rr * 0.06); ctx.lineTo(rr * 1.1, rr * 0.06); ctx.fill(); }
      ctx.restore();
      ctx.fillStyle = 'rgb(255 246 215)';
      for (const p of parts) {
        p.y -= 0.15 + p.s * 0.2; p.x += Math.sin(t / 90 + p.p) * 0.25 + push * 0.3;
        if (p.y < -4) { p.y = h + 4; p.x = R() * w; }
        ctx.globalAlpha = 0.2 + 0.4 * (0.5 + Math.sin(t / 30 + p.p) / 2);
        ctx.beginPath(); ctx.arc(p.x, p.y, 0.8 + p.r * 1.6, 0, 6.28); ctx.fill();
      }
    } else if (kind === 'stars') {
      ctx.fillStyle = '#fff';
      for (const p of parts) {
        const y = p.y * 0.55; // tik viršutinėje dalyje
        ctx.globalAlpha = 0.25 + 0.6 * (0.5 + Math.sin(t / (40 + p.s * 40) + p.p) / 2);
        ctx.beginPath(); ctx.arc(p.x, y, 0.6 + p.r * 1.1, 0, 6.28); ctx.fill();
      }
    } else if (kind === 'cloud') {
      ctx.globalAlpha = 1;
      for (const p of parts) {
        const r = w * (0.22 + p.r * 0.22); p.x += 0.15 + p.s * 0.2 + push * 0.3;
        if (p.x - r > w) p.x = -r;
        const y = h * (0.05 + (p.p / 6.28) * 0.45), g = ctx.createRadialGradient(p.x, y, 0, p.x, y, r);
        g.addColorStop(0, 'rgb(255 255 255 / .22)'); g.addColorStop(1, 'rgb(255 255 255 / 0)');
        ctx.fillStyle = g; ctx.fillRect(p.x - r, y - r, r * 2, r * 2);
      }
    }
    ctx.globalAlpha = 1;
    push *= 0.97;
  }

  const loop = () => { frame = 0; if (!visible || off || still) return; draw(); frame = requestAnimationFrame(loop); };
  const start = () => { if (!frame && !still) frame = requestAnimationFrame(loop); };

  // Šiandienos oras; naktį vietoj saulės – žvaigždės
  const today = () => {
    const k = hero.dataset.fx;
    return [k === 'sun' && !sunUp() ? 'stars' : k, Number(hero.dataset.fxPower) || 1];
  };

  new ResizeObserver(() => { size(); set(...(selected ? [selected.dataset.fx, Number(selected.dataset.fxPower)] : today())); }).observe(canvas);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); }).observe(hero);
  hero.addEventListener('pointermove', (e) => { const b = hero.getBoundingClientRect(); push = ((e.clientX - b.left) / b.width - 0.5) * 1.4; });

  // Dienos kortelėje: paspaudus – rodoma ta diena, dar kartą – vėl šiandien
  const now = card.querySelector('.wx__now'), dateEl = card.querySelector('.wx__date');
  const saved = { now: now.innerHTML, date: dateEl.textContent };
  card.querySelector('.wx__days').addEventListener('click', (e) => {
    const b = e.target.closest('.wx__day');
    if (!b) return;
    selected = selected === b ? null : b;
    card.querySelectorAll('.wx__day').forEach((x) => x.setAttribute('aria-pressed', x === selected));
    if (selected) {
      const icon = b.querySelector('svg').cloneNode(true);
      icon.setAttribute('class', 'wx__icon');
      now.innerHTML = '';
      now.append(icon);
      now.insertAdjacentHTML('beforeend', '<p class="wx__temp"></p><p class="wx__text"><span></span></p>');
      now.querySelector('.wx__temp').textContent = b.dataset.temp;
      now.querySelector('.wx__text').prepend(b.dataset.text);
      now.querySelector('.wx__text span').textContent = b.dataset.sub;
      dateEl.textContent = b.dataset.date;
      set(b.dataset.fx, Number(b.dataset.fxPower) || 1);
    } else {
      now.innerHTML = saved.now; dateEl.textContent = saved.date;
      set(...today());
    }
    now.classList.remove('is-new'); void now.offsetWidth; now.classList.add('is-new');
  });

  // Efektą galima išjungti (įsimenama)
  const toggle = card.querySelector('.wx__toggle');
  if (toggle) {
    const label = () => { toggle.textContent = off ? 'Įjungti oro efektą' : 'Išjungti oro efektą'; };
    toggle.hidden = false; label();
    toggle.addEventListener('click', () => {
      off = !off; label();
      try { localStorage.setItem('oroEfektas', off ? 'ne' : 'taip'); } catch {}
      hero.dataset.fxNow = off ? '' : kind;
      draw(); start();
    });
  }

  size(); set(...today()); start();
}
