// Oras pradžios ekrano fone. Rūšys: sniegas, lietus, dulksna, šlapdriba, kruša, lijundra, perkūnija, rūkas,
// saulė, mažai debesuota, debesys, žvaigždės (naktį). Papildomai: šaltis (ledo raštai kampuose) ir stiprus vėjas.
// Paspaudus dieną orų kortelėje rodoma ta diena. Peržiūra: ?oras=kruša (žr. oras-perziura.js).
import { preview } from './oras-perziura.js';

const hero = document.querySelector('.hero[data-fx]');
const canvas = hero?.querySelector('.hero__fx');
const card = hero?.querySelector('.wx');

if (hero && canvas && card) {
  const ctx = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const R = Math.random;
  let w = 0, h = 0, t = 0, push = 0, visible = true, frame = 0, off = false, selected = null;
  let fx = { kind: '', power: 1, frost: false, wind: 0 }, parts = [], extra = [], ice = null, flash = 0, nextFlash = 0;
  try { off = localStorage.getItem('oroEfektas') === 'ne'; } catch {}
  const shown = preview(location.search);

  // Ar Jonavoje šviečia saulė (apytiksliai, pagal saulės aukštį)
  const sunUp = (d = new Date()) => {
    const rad = Math.PI / 180, lat = 55.08 * rad;
    const dayOfYear = (d - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5;
    const decl = 23.44 * rad * Math.sin(rad * (360 / 365) * (dayOfYear - 81));
    const hourAngle = ((d.getUTCHours() + d.getUTCMinutes() / 60 + 24.28 / 15 - 12) * 15) * rad;
    return Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(hourAngle) > -0.014;
  };
  const autumn = () => [8, 9, 10].includes(new Date().getMonth());

  const make = (n, more = {}) => Array.from({ length: Math.round(n) }, () => ({ x: R() * w, y: R() * h, r: R(), s: R(), p: R() * 6.28, ...more }));

  const set = (next) => {
    fx = { power: 1, frost: false, wind: 0, ...next };
    const { kind, power, frost, wind } = fx, a = (w * h) / 9000 * power;
    hero.dataset.fxNow = off ? '' : kind;
    hero.dataset.fxFrost = !off && (frost || kind === 'freezing') ? '1' : '';
    const n = { snow: a * 1.5, rain: a * 1.7, storm: a * 2, freezing: a * 1.5, drizzle: a * 3, sleet: a * 1.6, hail: a * 0.9, sun: a * 0.3, partly: a * 0.2, stars: a * 0.6, cloud: 6, fog: 8 }[kind] ?? 0;
    parts = make(n);
    extra = kind === 'partly' ? make(3) : [];
    // Stiprus vėjas be kritulių: rudenį (ir peržiūroje) lekia lapai
    const dry = ['sun', 'partly', 'cloud', 'fog', 'stars', ''].includes(kind);
    if (wind >= 10 && dry && (autumn() || shown)) extra = extra.concat(make(18, { leaf: true }).map((p) => ({ ...p, c: ['#d9822b', '#b5542b', '#e3b23c', '#8a5a2b'][Math.floor(p.r * 4)] })));
    ice = frost || kind === 'freezing' ? frostLayer() : null;
    t = 0;
    nextFlash = 120 + R() * 300;
    draw();
  };

  const size = () => {
    const box = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    w = box.width; h = box.height;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  // Ledo raštai kampuose: nupiešiami vieną kartą į atskirą drobę
  function frostLayer() {
    const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h);
    const g = c.getContext('2d');
    const edge = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
    edge.addColorStop(0, 'rgb(210 230 245 / 0)'); edge.addColorStop(1, 'rgb(225 240 250 / .5)');
    g.fillStyle = edge; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgb(240 248 255 / .55)'; g.lineCap = 'round';
    const branch = (x, y, ang, len, depth) => {
      if (depth === 0 || len < 3) return;
      const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
      g.lineWidth = depth * 0.35; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
      for (let i = 1; i <= 3; i++) {
        const k = i / 4, bx = x + (x2 - x) * k, by = y + (y2 - y) * k;
        branch(bx, by, ang + 0.9 + R() * 0.3, len * 0.42, depth - 1);
        branch(bx, by, ang - 0.9 - R() * 0.3, len * 0.42, depth - 1);
      }
      branch(x2, y2, ang + (R() - 0.5) * 0.6, len * 0.6, depth - 1);
    };
    const s = Math.min(w, h) * 0.16;
    for (const [cx, cy, base] of [[0, 0, 0.6], [w, 0, 2.5], [0, h, -0.6], [w, h, -2.5]]) {
      for (let i = 0; i < 5; i++) branch(cx, cy, base + (i - 2) * 0.32, s * (0.6 + R() * 0.6), 4);
    }
    return c;
  }

  const fall = (p, v, dx, pad) => {
    p.y += v; p.x += dx;
    if (p.y > h + pad) { p.y = -pad; p.x = R() * (w + pad * 2) - pad; }
    if (p.x < -pad) p.x = w + pad; else if (p.x > w + pad) p.x = -pad;
  };
  // Vėjas pučia nuo 7 m/s; pele pajudinus – papučia ir pats lankytojas
  const windX = () => Math.min(1.6, Math.max(0, (fx.wind - 7) / 5)) + push;

  const drops = (list, { len = [12, 14], speed = [9, 6], alpha = [0.25, 0.4], width = [0.9, 0.8] } = {}) => {
    ctx.strokeStyle = 'rgb(220 235 245)'; ctx.lineCap = 'round';
    for (const p of list) {
      const l = len[0] + p.r * len[1], v = speed[0] + p.s * speed[1], dx = -1.6 + windX() * 4;
      fall(p, v, dx, 30);
      ctx.globalAlpha = alpha[0] + p.r * alpha[1]; ctx.lineWidth = width[0] + p.r * width[1];
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + (dx * l) / v, p.y + l); ctx.stroke();
    }
  };
  const flakes = (list, { size = [1, 2.6], speed = [0.4, 0.9], alpha = 0.5 } = {}) => {
    ctx.fillStyle = '#fff';
    for (const p of list) {
      fall(p, speed[0] + p.s * speed[1] + windX() * 0.6, Math.sin(t / 60 + p.p) * 0.45 + windX() * (2 + p.r * 2), 6);
      ctx.globalAlpha = alpha + p.r * (1 - alpha);
      ctx.beginPath(); ctx.arc(p.x, p.y, size[0] + p.r * size[1], 0, 6.28); ctx.fill();
    }
  };
  const sun = (strength = 1) => {
    const cx = w * 0.82, cy = h * 0.1, rr = Math.max(w, h) * 0.5 * (1 + Math.sin(t / 70) * 0.05);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr);
    g.addColorStop(0, `rgb(255 236 170 / ${0.75 * strength})`); g.addColorStop(0.3, `rgb(255 210 120 / ${0.28 * strength})`); g.addColorStop(1, 'rgb(255 210 120 / 0)');
    ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(t / 1400); ctx.fillStyle = `rgb(255 240 200 / ${0.04 * strength})`;
    for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(rr * 1.1, -rr * 0.06); ctx.lineTo(rr * 1.1, rr * 0.06); ctx.fill(); }
    ctx.restore();
  };
  const motes = (list) => {
    ctx.fillStyle = 'rgb(255 246 215)';
    for (const p of list) {
      p.y -= 0.15 + p.s * 0.2; p.x += Math.sin(t / 90 + p.p) * 0.25 + push * 0.3;
      if (p.y < -4) { p.y = h + 4; p.x = R() * w; }
      ctx.globalAlpha = 0.2 + 0.4 * (0.5 + Math.sin(t / 30 + p.p) / 2);
      ctx.beginPath(); ctx.arc(p.x, p.y, 0.8 + p.r * 1.6, 0, 6.28); ctx.fill();
    }
  };
  const clouds = (list, { alpha = 0.22, top = 0.05, spread = 0.45, wide = 1 } = {}) => {
    ctx.globalAlpha = 1;
    for (const p of list) {
      const r = w * (0.22 + p.r * 0.22);
      p.x += (0.15 + p.s * 0.2 + windX() * 0.8) / wide;
      if (p.x - r * wide > w) p.x = -r * wide;
      const y = h * (top + (p.p / 6.28) * spread);
      ctx.save(); ctx.translate(p.x, y); ctx.scale(wide, 1);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, `rgb(255 255 255 / ${alpha})`); g.addColorStop(1, 'rgb(255 255 255 / 0)');
      ctx.fillStyle = g; ctx.fillRect(-r, -r, r * 2, r * 2); ctx.restore();
    }
  };

  const KIND = {
    snow: () => flakes(parts),
    rain: () => drops(parts),
    drizzle: () => drops(parts, { len: [4, 4], speed: [4, 3], alpha: [0.15, 0.25], width: [0.6, 0.4] }),
    freezing: () => drops(parts),
    storm: () => {
      drops(parts, { speed: [11, 7] });
      // Žaibas: retas ir švelnus – vienas blyksnis su mažu atšvaitu, ne dažniau kaip kas ~6 s
      if (t >= nextFlash) { flash = 1; nextFlash = t + 360 + R() * 480; }
      if (flash > 0) {
        const a = flash > 0.7 ? 0.22 : flash > 0.55 ? 0.04 : flash > 0.4 ? 0.12 : flash * 0.15;
        ctx.globalAlpha = 1; ctx.fillStyle = `rgb(235 240 255 / ${a})`; ctx.fillRect(0, 0, w, h);
        flash -= 0.04;
      }
    },
    sleet: () => {
      const half = Math.ceil(parts.length / 2);
      drops(parts.slice(0, half));
      flakes(parts.slice(half), { size: [1.6, 2.2], speed: [2.2, 1.6], alpha: 0.55 });
    },
    hail: () => {
      ctx.fillStyle = '#fff';
      for (const p of parts) {
        p.floor ??= h * (0.75 + p.r * 0.25);
        p.vy ??= 10 + p.s * 5;
        p.y += p.vy; p.x += windX() * 3;
        if (!p.hit && p.y > p.floor) { p.hit = true; p.vy = -p.vy * 0.3; } else if (p.hit) p.vy += 0.6;
        if (p.y > h + 6) { p.y = -6 - R() * h * 0.3; p.x = R() * w; p.hit = false; p.vy = 10 + p.s * 5; }
        if (p.x > w + 6) p.x = -6;
        ctx.globalAlpha = 0.6 + p.r * 0.4;
        ctx.beginPath(); ctx.arc(p.x, p.y, 1.4 + p.r * 1.6, 0, 6.28); ctx.fill();
      }
    },
    fog: () => clouds(parts, { alpha: 0.16, top: 0.2, spread: 0.4, wide: 2.6 }),
    sun: () => { sun(); motes(parts); },
    partly: () => { sun(0.7); motes(parts); clouds(extra.filter((p) => !p.leaf), { alpha: 0.26, spread: 0.3 }); },
    cloud: () => clouds(parts),
    stars: () => {
      ctx.fillStyle = '#fff';
      for (const p of parts) {
        ctx.globalAlpha = 0.25 + 0.6 * (0.5 + Math.sin(t / (40 + p.s * 40) + p.p) / 2);
        ctx.beginPath(); ctx.arc(p.x, p.y * 0.55, 0.6 + p.r * 1.1, 0, 6.28); ctx.fill();
      }
    },
  };

  const leaves = () => {
    for (const p of extra) {
      if (!p.leaf) continue;
      p.x += 2 + p.s * 3 + push * 2; p.y += Math.sin(t / 40 + p.p) * 1.2 + 0.3;
      if (p.x > w + 20) { p.x = -20; p.y = R() * h * 0.8; }
      if (p.y > h + 20) p.y = -20;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(t / (20 + p.r * 20) + p.p);
      ctx.globalAlpha = 0.85; ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.ellipse(0, 0, 6 + p.r * 4, 3 + p.r * 2, 0, 0, 6.28); ctx.fill(); ctx.restore();
    }
  };

  function draw() {
    ctx.clearRect(0, 0, w, h);
    if (off) return;
    t += 1;
    KIND[fx.kind]?.();
    if (extra.length) leaves();
    if (ice) {
      // Ledas „užauga“ per kelias sekundes; ore žybčioja ledo kristaliukai
      ctx.globalAlpha = still ? 1 : Math.min(1, t / 150); ctx.drawImage(ice, 0, 0, w, h);
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 14; i++) {
        const a = (i * 2.4) % 6.28, rr = 0.42 + ((i * 37) % 10) / 100;
        ctx.globalAlpha = Math.max(0, Math.sin(t / 25 + i * 1.7)) * 0.8;
        ctx.beginPath(); ctx.arc(w / 2 + Math.cos(a) * w * rr, h / 2 + Math.sin(a) * h * rr, 1.3, 0, 6.28); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    push *= 0.97;
  }

  const loop = () => { frame = 0; if (!visible || off || still) return; draw(); frame = requestAnimationFrame(loop); };
  const start = () => { if (!frame && !still) frame = requestAnimationFrame(loop); };

  // Šiandienos oras (arba peržiūra); naktį vietoj saulės – žvaigždės
  const today = () => {
    if (shown) return shown;
    const k = hero.dataset.fx, night = !sunUp();
    const kind = night && k === 'sun' ? 'stars' : night && k === 'partly' ? 'cloud' : k;
    return { kind, power: Number(hero.dataset.fxPower) || 1, frost: hero.dataset.frost === '1', wind: Number(hero.dataset.wind) || 0 };
  };
  const dayFx = (b) => ({ kind: b.dataset.fx, power: Number(b.dataset.fxPower) || 1, frost: b.dataset.frost === '1' });

  new ResizeObserver(() => { size(); set(selected ? dayFx(selected) : today()); }).observe(canvas);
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
      set(dayFx(b));
    } else {
      now.innerHTML = saved.now; dateEl.textContent = saved.date;
      set(today());
    }
    now.classList.remove('is-new'); void now.offsetWidth; now.classList.add('is-new');
  });

  // Peržiūros režimas: kortelėje parašoma, kad tai tik peržiūra
  if (shown) {
    const note = document.createElement('p');
    note.className = 'wx__preview';
    note.textContent = `Peržiūra: ${shown.label}`;
    card.prepend(note);
  }

  // Efektą galima išjungti (įsimenama)
  const toggle = card.querySelector('.wx__toggle');
  if (toggle) {
    const label = () => { toggle.textContent = off ? 'Įjungti oro efektą' : 'Išjungti oro efektą'; };
    toggle.hidden = false; label();
    toggle.addEventListener('click', () => {
      off = !off; label();
      try { localStorage.setItem('oroEfektas', off ? 'ne' : 'taip'); } catch {}
      set(fx); start();
    });
  }

  size(); set(today()); start();
}
