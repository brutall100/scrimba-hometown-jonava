// Oras pradžios ekrano fone ir (švelniau) visame puslapyje nuslinkus žemyn.
// Rūšys: sniegas, lietus, dulksna, šlapdriba, kruša, lijundra, perkūnija, rūkas, saulė, mažai debesuota,
// debesys, žvaigždės (naktį). Papildomai: šaltis (ledo raštai kampuose) ir stiprus vėjas.
// Paspaudus dieną orų kortelėje rodoma ta diena. Peržiūra: ?oras=kruša (žr. oras-perziura.js).
import { preview } from './oras-perziura.js';

const hero = document.querySelector('.hero[data-fx]');
const heroCanvas = hero?.querySelector('.hero__fx');
const pageCanvas = document.querySelector('.page-fx');
const card = hero?.querySelector('.wx');
const R = Math.random;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Ar Jonavoje šviečia saulė (apytiksliai, pagal saulės aukštį)
const sunUp = (d = new Date()) => {
  const rad = Math.PI / 180, lat = 55.08 * rad;
  const dayOfYear = (d - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5;
  const decl = 23.44 * rad * Math.sin(rad * (360 / 365) * (dayOfYear - 81));
  const hourAngle = ((d.getUTCHours() + d.getUTCMinutes() / 60 + 24.28 / 15 - 12) * 15) * rad;
  return Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(hourAngle) > -0.014;
};
const autumn = () => [8, 9, 10].includes(new Date().getMonth());

// Saulės švytėjimas nupiešiamas vieną kartą į mažą drobę ir paskui tik ištempiamas –
// didelį gradientą perskaičiuoti kiekvieną kadrą brangu, nuo to trūkčiojo bėganti juosta
let sunGlow = null;
const glow = () => {
  if (!sunGlow) {
    sunGlow = document.createElement('canvas'); sunGlow.width = sunGlow.height = 256;
    const g = sunGlow.getContext('2d'), grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, 'rgb(255 225 150 / .75)'); grad.addColorStop(0.3, 'rgb(255 200 110 / .28)'); grad.addColorStop(1, 'rgb(255 210 120 / 0)');
    g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  }
  return sunGlow;
};
// Lėti orai piešiami rečiau (kas 2–3 kadrą) ir per kartą pastumiami toliau: akiai tas pats, darbo 2–3 kartus mažiau
const SLOW = { snow: 2, sun: 2, partly: 2, cloud: 3, fog: 3, stars: 3 };

// Bendra būsena: ar efektas išjungtas, pelės „vėjas“, peržiūra
const state = { off: false, push: 0, shown: preview(location.search) };
try { state.off = localStorage.getItem('oroEfektas') === 'ne'; } catch {}

// Vienos drobės piešėjas. light = visas puslapis: retesnis, švelnesnis, dalelės su tamsiu kraštu (matosi ir ant šviesaus fono)
function engine(canvas, light) {
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, t = 0, k = 1, fx = { kind: '' }, parts = [], extra = [], ice = null, flash = 0, nextFlash = 0;
  const make = (n, more = {}) => Array.from({ length: Math.round(n) }, () => ({ x: R() * w, y: R() * h, r: R(), s: R(), p: R() * 6.28, ...more }));
  const windX = () => Math.min(1.6, Math.max(0, ((fx.wind ?? 0) - 7) / 5)) + state.push;

  function size() {
    // Dalelės minkštos, todėl užtenka 1× raiškos: retina ekrane taip piešiama 4 kartus mažiau taškų
    const box = canvas.getBoundingClientRect(), dpr = 1;
    w = box.width; h = box.height;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function set(next) {
    fx = { power: 1, frost: false, wind: 0, ...next };
    const { kind, power, frost, wind } = fx, a = (w * h) / 9000 * power * (light ? 0.35 : 1);
    const n = { snow: a * 1.5, rain: a * 1.7, storm: a * 2, freezing: a * 1.5, drizzle: a * 3, sleet: a * 1.6, hail: a * 0.9, sun: a * 0.3, partly: a * 0.2, stars: a * 0.6, cloud: 6, fog: 8 }[kind] ?? 0;
    parts = make(n);
    extra = kind === 'partly' ? make(3) : [];
    const dry = ['sun', 'partly', 'cloud', 'fog', 'stars', ''].includes(kind);
    if (wind >= 10 && dry && (autumn() || state.shown)) extra = extra.concat(make(light ? 10 : 18, { leaf: true }).map((p) => ({ ...p, c: ['#d9822b', '#b5542b', '#e3b23c', '#8a5a2b'][Math.floor(p.r * 4)] })));
    ice = frost || kind === 'freezing' ? frostLayer() : null;
    k = extra.some((p) => p.leaf) ? Math.min(2, SLOW[kind] ?? 1) : SLOW[kind] ?? 1; // greiti lapai – ne rečiau kaip kas 2 kadrą
    t = 0;
    nextFlash = 120 + R() * 300;
    draw();
  }

  // Ledo raštai kampuose: nupiešiami vieną kartą į atskirą drobę
  function frostLayer() {
    const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h);
    const g = c.getContext('2d');
    const edge = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
    edge.addColorStop(0, 'rgb(210 230 245 / 0)'); edge.addColorStop(1, light ? 'rgb(190 220 245 / .45)' : 'rgb(225 240 250 / .5)');
    g.fillStyle = edge; g.fillRect(0, 0, w, h);
    g.strokeStyle = light ? 'rgb(120 165 200 / .55)' : 'rgb(240 248 255 / .55)'; g.lineCap = 'round';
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
    const s = Math.min(w, h) * (light ? 0.12 : 0.16);
    for (const [cx, cy, base] of [[0, 0, 0.6], [w, 0, 2.5], [0, h, -0.6], [w, h, -2.5]]) {
      for (let i = 0; i < 5; i++) branch(cx, cy, base + (i - 2) * 0.32, s * (0.6 + R() * 0.6), 4);
    }
    return c;
  }

  const fall = (p, v, dx, pad) => {
    p.y += v * k; p.x += dx * k;
    if (p.y > h + pad) { p.y = -pad; p.x = R() * (w + pad * 2) - pad; }
    if (p.x < -pad) p.x = w + pad; else if (p.x > w + pad) p.x = -pad;
  };
  // Apvalios dalelės (snaigės, kruša): puslapyje melsvai pilkos, kad matytųsi ir ant šviesaus, ir ant tamsaus fono
  const dot = (x, y, r, alpha) => {
    ctx.globalAlpha = light ? alpha * 0.75 : alpha; ctx.fillStyle = light ? 'rgb(112 142 168)' : '#fff';
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.28); ctx.fill();
  };
  const drops = (list, { len = [12, 14], speed = [9, 6], alpha = [0.25, 0.4], width = [0.9, 0.8] } = {}) => {
    ctx.strokeStyle = light ? 'rgb(70 115 145)' : 'rgb(220 235 245)'; ctx.lineCap = 'round';
    for (const p of list) {
      const l = len[0] + p.r * len[1], v = speed[0] + p.s * speed[1], dx = -1.6 + windX() * 4;
      fall(p, v, dx, 30);
      ctx.globalAlpha = (alpha[0] + p.r * alpha[1]) * (light ? 0.8 : 1); ctx.lineWidth = width[0] + p.r * width[1];
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + (dx * l) / v, p.y + l); ctx.stroke();
    }
  };
  const flakes = (list, { size = [1, 2.6], speed = [0.4, 0.9], alpha = 0.5 } = {}) => {
    for (const p of list) {
      fall(p, speed[0] + p.s * speed[1] + windX() * 0.6, Math.sin(t / 60 + p.p) * 0.45 + windX() * (2 + p.r * 2), 6);
      dot(p.x, p.y, size[0] + p.r * size[1], alpha + p.r * (1 - alpha));
    }
  };
  const sun = (strength = 1) => {
    strength *= light ? 0.4 : 1;
    const cx = w * 0.82, cy = h * 0.1, rr = Math.max(w, h) * 0.5 * (1 + Math.sin(t / 70) * 0.05);
    ctx.globalAlpha = Math.min(1, strength);
    ctx.drawImage(glow(), cx - rr, cy - rr, rr * 2, rr * 2);
    if (light) return;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(t / 1400); ctx.fillStyle = `rgb(255 240 200 / ${0.04 * strength})`;
    for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(rr * 1.1, -rr * 0.06); ctx.lineTo(rr * 1.1, rr * 0.06); ctx.fill(); }
    ctx.restore();
  };
  const motes = (list) => {
    ctx.fillStyle = light ? 'rgb(227 154 43)' : 'rgb(255 246 215)';
    for (const p of list) {
      p.y -= (0.15 + p.s * 0.2) * k; p.x += (Math.sin(t / 90 + p.p) * 0.25 + state.push * 0.3) * k;
      if (p.y < -4) { p.y = h + 4; p.x = R() * w; }
      ctx.globalAlpha = (0.2 + 0.4 * (0.5 + Math.sin(t / 30 + p.p) / 2)) * (light ? 0.7 : 1);
      ctx.beginPath(); ctx.arc(p.x, p.y, 0.8 + p.r * 1.6, 0, 6.28); ctx.fill();
    }
  };
  const clouds = (list, { alpha = 0.22, top = 0.05, spread = 0.45, wide = 1 } = {}) => {
    ctx.globalAlpha = 1;
    for (const p of list) {
      const r = w * (0.22 + p.r * 0.22);
      p.x += ((0.15 + p.s * 0.2 + windX() * 0.8) / wide) * k;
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
      if (light) return; // žaibas tik pradžios nuotraukoje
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
      for (const p of parts) {
        p.floor ??= h * (0.75 + p.r * 0.25);
        p.vy ??= 10 + p.s * 5;
        p.y += p.vy; p.x += windX() * 3;
        if (!p.hit && p.y > p.floor) { p.hit = true; p.vy = -p.vy * 0.3; } else if (p.hit) p.vy += 0.6;
        if (p.y > h + 6) { p.y = -6 - R() * h * 0.3; p.x = R() * w; p.hit = false; p.vy = 10 + p.s * 5; }
        if (p.x > w + 6) p.x = -6;
        dot(p.x, p.y, 1.4 + p.r * 1.6, 0.6 + p.r * 0.4);
      }
    },
    // Puslapyje (šviesiame fone) balti debesys ir rūkas nesimatytų, todėl jie tik pradžios nuotraukoje
    fog: () => { if (!light) clouds(parts, { alpha: 0.16, top: 0.2, spread: 0.4, wide: 2.6 }); },
    sun: () => { sun(); motes(parts); },
    partly: () => { sun(0.7); motes(parts); if (!light) clouds(extra.filter((p) => !p.leaf), { alpha: 0.26, spread: 0.3 }); },
    cloud: () => { if (!light) clouds(parts); },
    stars: () => {
      if (light) return;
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
      p.x += (2 + p.s * 3 + state.push * 2) * k; p.y += (Math.sin(t / 40 + p.p) * 1.2 + 0.3) * k;
      if (p.x > w + 20) { p.x = -20; p.y = R() * h * 0.8; }
      if (p.y > h + 20) p.y = -20;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(t / (20 + p.r * 20) + p.p);
      ctx.globalAlpha = 0.85; ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.ellipse(0, 0, 6 + p.r * 4, 3 + p.r * 2, 0, 0, 6.28); ctx.fill(); ctx.restore();
    }
  };

  function draw() {
    ctx.clearRect(0, 0, w, h);
    if (state.off) return;
    t += k;
    KIND[fx.kind]?.();
    if (extra.length) leaves();
    if (ice) {
      // Ledas „užauga“ per kelias sekundes; ore žybčioja ledo kristaliukai
      ctx.globalAlpha = still ? 1 : Math.min(1, t / 150); ctx.drawImage(ice, 0, 0, w, h);
      ctx.fillStyle = light ? 'rgb(120 170 210)' : '#fff';
      for (let i = 0; i < 14; i++) {
        const a = (i * 2.4) % 6.28, rr = 0.42 + ((i * 37) % 10) / 100;
        ctx.globalAlpha = Math.max(0, Math.sin(t / 25 + i * 1.7)) * 0.8;
        ctx.beginPath(); ctx.arc(w / 2 + Math.cos(a) * w * rr, h / 2 + Math.sin(a) * h * rr, 1.3, 0, 6.28); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  return { size, set, draw, get every() { return k; } };
}

if (hero && heroCanvas && card) {
  const big = engine(heroCanvas, false);
  const page = pageCanvas ? engine(pageCanvas, true) : null;
  let heroVisible = true, frame = 0, tick = 0, selected = null, current = null;

  // Kuri drobė juda: kol matosi pradžios nuotrauka – ji, nuslinkus žemyn – visas puslapis
  const active = () => (heroVisible || !page ? big : page);
  const loop = () => {
    frame = 0;
    if (state.off || still) return;
    if (++tick % active().every === 0) active().draw();
    state.push *= 0.97;
    frame = requestAnimationFrame(loop);
  };
  const start = () => { if (!frame && !still) frame = requestAnimationFrame(loop); };

  const apply = (next) => {
    current = next;
    hero.dataset.fxNow = state.off ? '' : next.kind;
    hero.dataset.fxFrost = !state.off && (next.frost || next.kind === 'freezing') ? '1' : '';
    big.set(next);
    page?.set(next);
  };

  // Šiandienos oras (arba peržiūra); naktį vietoj saulės – žvaigždės
  const today = () => {
    if (state.shown) return state.shown;
    const k = hero.dataset.fx, night = !sunUp();
    const kind = night && k === 'sun' ? 'stars' : night && k === 'partly' ? 'cloud' : k;
    return { kind, power: Number(hero.dataset.fxPower) || 1, frost: hero.dataset.frost === '1', wind: Number(hero.dataset.wind) || 0 };
  };
  const dayFx = (b) => ({ kind: b.dataset.fx, power: Number(b.dataset.fxPower) || 1, frost: b.dataset.frost === '1' });

  new ResizeObserver(() => { big.size(); big.set(current ?? today()); }).observe(heroCanvas);
  if (pageCanvas) new ResizeObserver(() => { page.size(); page.set(current ?? today()); }).observe(pageCanvas);
  new IntersectionObserver(([e]) => {
    heroVisible = e.isIntersecting;
    pageCanvas?.classList.toggle('is-on', !heroVisible && !state.off);
    start();
  }, { threshold: 0.05 }).observe(hero);
  addEventListener('pointermove', (e) => { state.push = (e.clientX / innerWidth - 0.5) * 1.4; }, { passive: true });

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
      apply(dayFx(b));
    } else {
      now.innerHTML = saved.now; dateEl.textContent = saved.date;
      apply(today());
    }
    now.classList.remove('is-new'); void now.offsetWidth; now.classList.add('is-new');
  });

  // Peržiūros režimas: kortelėje parašoma, kad tai tik peržiūra
  if (state.shown) {
    const note = document.createElement('p');
    note.className = 'wx__preview';
    note.textContent = `Peržiūra: ${state.shown.label}`;
    card.prepend(note);
  }

  // Efektą galima išjungti (įsimenama) – ir pradžioje, ir visame puslapyje
  const toggle = card.querySelector('.wx__toggle');
  if (toggle) {
    const label = () => { toggle.textContent = state.off ? 'Įjungti oro efektą' : 'Išjungti oro efektą'; };
    toggle.hidden = false; label();
    toggle.addEventListener('click', () => {
      state.off = !state.off; label();
      try { localStorage.setItem('oroEfektas', state.off ? 'ne' : 'taip'); } catch {}
      pageCanvas?.classList.toggle('is-on', !heroVisible && !state.off);
      apply(current ?? today()); start();
    });
  }

  big.size(); page?.size(); apply(today()); start();
}
