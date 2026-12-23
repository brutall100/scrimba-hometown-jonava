// Jonavos garsas: paspaudus širdelę užraše „J♥nava“ pasigirsta miestas prie Neries.
// Fone visada teka upė. Ant jos – oras (vėjas gūsiais, lietus, griaustinis), o gyvybė priklauso nuo metų ir paros laiko:
// žiemą zylės ir varnos, šiltuoju metu įvairūs paukščiai, naktį pelėda. Įjungus ir retkarčiais – tolimas bažnyčios varpas.
// Viskas sukuriama naršyklėje (Web Audio), atsitiktinai – kad nesikartotų. Pradžioje seka pasirinktą dieną (įvykis „oras“).
import { sunUp } from './saule.js';
import { preview } from './oras-perziura.js';

const btn = document.querySelector('.sound');
// Atskiras aiškus garso mygtukas orų kortelėje (širdelė užraše veikia taip pat)
const pill = document.querySelector('.wx__sound');
const showPill = () => { if (pill) { pill.setAttribute('aria-pressed', on); pill.textContent = on ? 'Išjungti garsą' : 'Įjungti garsą'; } };
const hero = document.querySelector('.hero');
const R = Math.random;
const pick = (a) => a[Math.floor(R() * a.length)];
const between = (a, b) => a + R() * (b - a);
let ac = null, master = null, pink = null, brown = null, layer = null, timers = [], live = [], current = null, on = false;

const KEY = 'garsas';
const remember = (v) => { try { localStorage.setItem(KEY, v ? 'taip' : 'ne'); } catch {} };
const wanted = () => { try { return localStorage.getItem(KEY) === 'taip'; } catch { return false; } };
const today = () => preview(location.search) ?? { kind: hero?.dataset.fx || 'cloud', wind: Number(hero?.dataset.wind) || 0 };

// 8 s triukšmo: „rausvas“ (lietui, vėjui) ir „rudas“ (upei, griaustiniui). Ilgas, kad nesigirdėtų pasikartojimo.
function buffers() {
  const len = ac.sampleRate * 8;
  pink = ac.createBuffer(1, len, ac.sampleRate); brown = ac.createBuffer(1, len, ac.sampleRate);
  const p = pink.getChannelData(0), b = brown.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, last = 0;
  for (let i = 0; i < len; i++) {
    const white = R() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099; b1 = 0.963 * b1 + white * 0.2965; b2 = 0.57 * b2 + white * 1.0527;
    p[i] = (b0 + b1 + b2 + white * 0.1848) * 0.11;
    last = (last + 0.02 * white) / 1.02; b[i] = last * 3.5;
  }
}

function setup() {
  ac = new AudioContext();
  master = ac.createGain(); master.gain.value = 0;
  const comp = ac.createDynamicsCompressor(); // griaustinis ir varpas neperšoka
  master.connect(comp).connect(ac.destination);
  buffers();
}

// ---------- Įrankiai ----------
const keep = (n) => (live.push(n), n);
const later = (fn, ms) => timers.push(setTimeout(() => on && fn(), ms));
const loop = (buf) => { const s = keep(ac.createBufferSource()); s.buffer = buf; s.loop = true; s.start(0, R() * 8); return s; };
const once = (buf) => { const s = ac.createBufferSource(); s.buffer = buf; s.start(0, R() * 6); return s; };
const filter = (type, freq, q = 0.7) => { const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; return f; };
const gain = (v) => { const g = ac.createGain(); g.gain.value = v; return g; };
const panner = (v) => { const p = ac.createStereoPanner(); p.pan.value = v; return p; };
// Parametras klaidžioja atsitiktinai tarp min ir max (ne ratu): taip vėjas pučia gūsiais, upė čiurlena netolygiai
const wander = (param, min, max, minS, maxS) => {
  const step = () => { const d = between(minS, maxS); param.setTargetAtTime(between(min, max), ac.currentTime, d / 3); later(step, d * 1000); };
  step();
};
// Trumpas tonas su dažnio slinktimi ir garsumo gaubtine
function tone(out, { type = 'sine', f0, f1 = f0, at = 0, len, vol, attack = 0.01 }) {
  const t = ac.currentTime + at, o = ac.createOscillator(), e = gain(0);
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + len);
  e.gain.setValueAtTime(0, t);
  e.gain.linearRampToValueAtTime(vol, t + attack);
  e.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(e).connect(out); o.start(t); o.stop(t + len + 0.05);
}

// ---------- Upė (visada) ----------
function river(out) {
  const s = loop(brown), lp = filter('lowpass', 420), g = gain(0.25);
  wander(lp.frequency, 260, 600, 4, 10); wander(g.gain, 0.15, 0.3, 5, 12);
  s.connect(lp).connect(g).connect(out);
  // čiurlenimas: siauras dažnių ruožas, kuris vis kilnojasi
  const c = loop(pink), bp = filter('bandpass', 800, 6), cg = gain(0.05);
  wander(bp.frequency, 500, 1300, 0.6, 2); wander(cg.gain, 0.02, 0.07, 0.8, 3);
  c.connect(bp).connect(cg).connect(out);
  const plop = () => {
    const f = between(320, 900);
    const p = panner(between(-0.7, 0.7)); p.connect(out);
    tone(p, { f0: f, f1: f * between(1.6, 2.4), len: between(0.04, 0.09), vol: between(0.015, 0.035) });
    later(plop, between(2500, 9000));
  };
  later(plop, 800);
}

// ---------- Oras ----------
function wind(out, level) {
  if (level <= 0) return;
  const s = loop(pink), lp = filter('lowpass', 350, 1.2), g = gain(0.15 * level);
  wander(lp.frequency, 160, 600 + 400 * level, 3, 9); wander(g.gain, 0.05 * level, 0.3 * level, 2.5, 8);
  const p = panner(0); wander(p.pan, -0.6, 0.6, 3, 8);
  s.connect(lp).connect(g).connect(p).connect(out);
}

function rain(out, level) {
  const s = loop(pink), hp = filter('highpass', 900), lp = filter('lowpass', 5000), g = gain(0.2 * level);
  wander(g.gain, 0.12 * level, 0.28 * level, 3, 9); wander(lp.frequency, 3500, 6000, 3, 8);
  s.connect(hp).connect(lp).connect(g).connect(out);
  const drop = () => {
    const p = panner(between(-0.9, 0.9)); p.connect(out);
    const f = between(1500, 4800);
    tone(p, { f0: f, f1: f * 0.45, len: between(0.03, 0.08), vol: 0.015 * level * between(0.3, 1.2), attack: 0.003 });
    later(drop, between(80, 600 / level));
  };
  drop();
}

function thunder(out) {
  const boom = () => {
    // kelios „bangos“ – griaustinis rieda, o ne vienas bumtelėjimas
    const parts = 2 + Math.floor(R() * 4);
    let t = 0;
    for (let i = 0; i < parts; i++) {
      const s = once(brown), f = filter('lowpass', between(90, 260)), e = gain(0), at = ac.currentTime + t;
      e.gain.setValueAtTime(0, at);
      e.gain.linearRampToValueAtTime(between(0.4, 1) / (i + 1) ** 0.4, at + between(0.15, 0.6));
      e.gain.exponentialRampToValueAtTime(0.001, at + between(2, 5));
      s.connect(f).connect(e).connect(panner(between(-0.5, 0.5))).connect(out); s.stop(at + 5.5);
      t += between(0.3, 1.4);
    }
    later(boom, between(15000, 40000));
  };
  later(boom, between(2000, 6000));
}

// ---------- Gyvybė ----------
// Didžioji zylė: „ci-ci-pė“ – du skirtingi aukšti tonai pakaitomis (girdima ir žiemą)
function tit(out) {
  const p = panner(between(-0.8, 0.8)); p.connect(out);
  const hi = between(5200, 6200), lo = hi * between(0.72, 0.8), n = 2 + Math.floor(R() * 4);
  for (let i = 0; i < n; i++) {
    tone(p, { f0: hi, f1: hi * 0.97, at: i * 0.32, len: 0.09, vol: 0.018 });
    tone(p, { f0: lo, f1: lo * 0.96, at: i * 0.32 + 0.13, len: 0.12, vol: 0.015 });
  }
}
// Varna: šiurkštus „kar-kar“
function crow(out) {
  const p = panner(between(-0.9, 0.9)); p.connect(out);
  const bp = filter('bandpass', between(1000, 1400), 2.5); bp.connect(p);
  const n = 1 + Math.floor(R() * 3), f = between(420, 560);
  for (let i = 0; i < n; i++) tone(bp, { type: 'sawtooth', f0: f, f1: f * 0.8, at: i * between(0.35, 0.5), len: between(0.22, 0.32), vol: 0.035, attack: 0.03 });
}
// Šiltojo meto paukščiai: trelė, „švilpukas“ ir čiulbėjimas – vis kitokie
function songbird(out) {
  const p = panner(between(-0.8, 0.8)); p.connect(out);
  const kind = pick(['trill', 'whistle', 'warble']);
  if (kind === 'trill') {
    const f = between(3800, 5200), n = 8 + Math.floor(R() * 10);
    for (let i = 0; i < n; i++) tone(p, { f0: f, f1: f * 1.15, at: i * 0.045, len: 0.035, vol: 0.015 });
  } else if (kind === 'whistle') {
    const f = between(2200, 3200);
    tone(p, { f0: f, f1: f * 1.5, len: 0.25, vol: 0.02, attack: 0.05 });
    tone(p, { f0: f * 1.4, f1: f * 0.9, at: 0.3, len: 0.3, vol: 0.018, attack: 0.05 });
  } else {
    let t = 0;
    for (let i = 0; i < 4 + Math.floor(R() * 6); i++) {
      const f = between(2600, 5000), len = between(0.05, 0.13);
      tone(p, { f0: f, f1: f * between(0.7, 1.4), at: t, len, vol: 0.015 }); t += len + between(0.02, 0.09);
    }
  }
}
// Pelėda naktį: „ūū… ū-ū-ū“
function owl(out) {
  const p = panner(between(-0.7, 0.7)), lp = filter('lowpass', 900); lp.connect(p).connect(out);
  const f = between(360, 420);
  tone(lp, { f0: f, f1: f * 0.92, len: 0.7, vol: 0.035, attack: 0.15 });
  [1.3, 1.65, 2.0].forEach((at) => tone(lp, { f0: f * 0.97, f1: f * 0.9, at, len: 0.28, vol: 0.025, attack: 0.06 }));
}
function life(out, { night, winter, wet }) {
  const call = () => {
    if (night) owl(out);
    else if (winter) (R() < 0.35 ? crow : tit)(out);
    else songbird(out);
    later(call, night ? between(25000, 60000) : between(wet ? 12000 : 4000, wet ? 30000 : 12000));
  };
  later(call, night ? between(6000, 15000) : 2500);
}

// Tolimas bažnyčios varpas: kelios nesuderintos dalinės, ilgas nuskambėjimas
function bell(out, vol = 0.12) {
  const base = between(200, 240), lp = filter('lowpass', 2500), g = gain(vol);
  lp.connect(g).connect(out);
  [[0.5, 1, 6], [1, 0.8, 4.5], [1.19, 0.5, 3.5], [1.5, 0.45, 3], [2, 0.35, 2.5], [2.74, 0.2, 1.8], [3.2, 0.15, 1.4]]
    .forEach(([r, a, d]) => tone(lp, { f0: base * r, len: d, vol: a, attack: 0.004 }));
}

// ---------- Scena pagal orą ----------
const WEATHER = {
  snow: { wind: 0.55 }, fog: { wind: 0.3 }, cloud: { wind: 0.5 }, stars: { wind: 0.3 }, sun: { wind: 0.15 }, partly: { wind: 0.25 },
  drizzle: { rain: 0.45, wind: 0.25, wet: 1 }, rain: { rain: 0.9, wind: 0.25, wet: 1 }, sleet: { rain: 0.7, wind: 0.45, wet: 1 },
  freezing: { rain: 0.6, wind: 0.4, wet: 1 }, hail: { rain: 1.2, wind: 0.4, wet: 1 }, storm: { rain: 1.1, wind: 0.55, wet: 1, thunder: 1 },
};

function play(fx) {
  current = fx;
  if (!ac) return;
  timers.forEach(clearTimeout); timers = [];
  // Sena scena nutildoma per sekundę, nauja atsiranda per dvi
  const old = layer, dead = live, t = ac.currentTime;
  live = [];
  if (old) { old.gain.setTargetAtTime(0, t, 0.3); setTimeout(() => { dead.forEach((n) => n.stop()); old.disconnect(); }, 2000); }
  layer = gain(0); layer.connect(master); layer.gain.setTargetAtTime(1, t, 0.6);

  const w = WEATHER[fx.kind] ?? WEATHER.cloud;
  const gust = Math.min(0.6, Math.max(0, ((fx.wind ?? 0) - 6) / 10));
  const month = new Date().getMonth();
  river(layer);
  wind(layer, w.wind + gust);
  if (w.rain) rain(layer, w.rain);
  if (w.thunder) thunder(layer);
  if (fx.kind !== 'storm' && fx.kind !== 'hail') life(layer, { night: !sunUp() || fx.kind === 'stars', winter: [11, 0, 1].includes(month), wet: w.wet });
  const ring = () => { bell(layer, 0.04); later(ring, between(120000, 240000)); };
  later(ring, between(90000, 180000));
}

function set(next) {
  on = next;
  btn.setAttribute('aria-pressed', on);
  btn.setAttribute('aria-label', on ? 'Išjungti Jonavos garsą' : 'Įjungti Jonavos garsą');
  btn.title = on ? 'Išjungti garsą' : 'Paspauskite – išgirsite Jonavą';
  showPill();
  remember(on);
  if (on) {
    const first = !ac;
    if (first) setup();
    ac.resume();
    play(current ?? today());
    master.gain.setTargetAtTime(0.45, ac.currentTime, 1.2); // pamažu, per kelias sekundes
    bell(master, 0.06); // pasisveikinimas
  } else if (ac) {
    timers.forEach(clearTimeout); timers = [];
    master.gain.setTargetAtTime(0, ac.currentTime, 0.2);
    setTimeout(() => !on && ac.suspend(), 900);
  }
}

if (btn) {
  btn.addEventListener('click', () => set(!on));
  if (pill) { pill.hidden = false; pill.addEventListener('click', () => set(!on)); }
  document.addEventListener('oras', (e) => { if (e.detail?.kind && on) play(e.detail); else if (e.detail?.kind) current = e.detail; });
  document.addEventListener('visibilitychange', () => { if (on && ac) document.hidden ? ac.suspend() : ac.resume(); });
  // Jei garsą lankytojas buvo įjungęs, jis vėl skambės nuo pirmo paspaudimo bet kur (be paspaudimo naršyklė neleidžia)
  if (wanted()) {
    btn.setAttribute('aria-pressed', 'true');
    if (pill) { pill.setAttribute('aria-pressed', 'true'); pill.textContent = 'Išjungti garsą'; }
    const first = (e) => {
      removeEventListener('pointerdown', first, true); removeEventListener('keydown', first, true);
      if (!btn.contains(e.target) && !pill?.contains(e.target)) set(true);
      else on = true; // paspaudė pačią širdelę ar garso mygtuką – click išjungs
    };
    addEventListener('pointerdown', first, true); addEventListener('keydown', first, true);
  }
}
