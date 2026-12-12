// Oro garsas: paspaudus garsiakalbį skamba tai, kas dabar už lango Jonavoje.
// Sninga, rūkas, debesuota – vėjas; lyja – lietus su lašais; perkūnija – dar ir griaustinis; giedra dieną – paukščiai.
// Viskas sukuriama naršyklėje (Web Audio), failų nereikia. Pradžios puslapyje garsas seka pasirinktą dieną (įvykis „oras“).
import { sunUp } from './saule.js';
import { preview } from './oras-perziura.js';

const btn = document.querySelector('.sound');
const R = Math.random;
let ac = null, master = null, noise = null, layer = null, timers = [], live = [], current = null, on = false;

const KEY = 'garsas';
const remember = (v) => { try { localStorage.setItem(KEY, v ? 'taip' : 'ne'); } catch {} };
const wanted = () => { try { return localStorage.getItem(KEY) === 'taip'; } catch { return false; } };

// Šiandienos oras iš mygtuko (arba peržiūra ?oras=…); naktį vietoj paukščių – tylus vėjas
const today = () => preview(location.search) ?? { kind: btn.dataset.fx || 'cloud', wind: Number(btn.dataset.wind) || 0 };

function setup() {
  ac = new AudioContext();
  master = ac.createGain();
  master.gain.value = 0;
  master.connect(ac.destination);
  // 2 s „rausvo“ triukšmo – iš jo daromas ir vėjas, ir lietus, ir griaustinis
  const len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const white = R() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099; b1 = 0.963 * b1 + white * 0.2965; b2 = 0.57 * b2 + white * 1.0527;
    d[i] = (b0 + b1 + b2 + white * 0.1848) * 0.11;
  }
  noise = buf;
}

// Ilgai skambantys šaltiniai įsimenami, kad pakeitus orą juos būtų galima sustabdyti
const keep = (n) => (live.push(n), n);
const src = () => { const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; s.start(0, R() * 2); return s; };
const filter = (type, freq, q = 0.7) => { const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; return f; };
const gain = (v) => { const g = ac.createGain(); g.gain.value = v; return g; };
const lfo = (rate, depth, target) => { const o = keep(ac.createOscillator()), g = gain(depth); o.frequency.value = rate; o.connect(g).connect(target); o.start(); return o; };
const later = (fn, ms) => timers.push(setTimeout(fn, ms));

// Vėjas: triukšmas per žemų dažnių filtrą, kurio riba ir garsumas lėtai „pučia“
function wind(out, level) {
  const s = keep(src()), f = filter('lowpass', 420, 1.2), g = gain(0.55 * level);
  lfo(0.07 + R() * 0.05, 260, f.frequency);
  lfo(0.11, 0.25 * level, g.gain);
  s.connect(f).connect(g).connect(out);
}

// Lietus: šnypštimas + atskiri lašai
function rain(out, level) {
  const s = keep(src()), hp = filter('highpass', 900), lp = filter('lowpass', 7000), g = gain(0.5 * level);
  s.connect(hp).connect(lp).connect(g).connect(out);
  const drop = () => {
    const t = ac.currentTime, o = ac.createOscillator(), e = gain(0);
    o.frequency.setValueAtTime(1800 + R() * 2600, t);
    o.frequency.exponentialRampToValueAtTime(700, t + 0.05);
    e.gain.linearRampToValueAtTime(0.04 * level * (0.4 + R()), t + 0.004);
    e.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(e).connect(out); o.start(t); o.stop(t + 0.08);
    later(drop, 25 + R() * (160 / level));
  };
  drop();
}

// Griaustinis: žemas triukšmo „bumbtelėjimas“, ilgai nuslopstantis, kas 10–25 s
function thunder(out) {
  const boom = () => {
    const t = ac.currentTime, s = src(), f = filter('lowpass', 160 + R() * 120), e = gain(0);
    e.gain.linearRampToValueAtTime(1.4, t + 0.25 + R() * 0.3);
    e.gain.exponentialRampToValueAtTime(0.001, t + 4 + R() * 2);
    s.connect(f).connect(e).connect(out); s.stop(t + 6.5);
    later(boom, 10000 + R() * 15000);
  };
  later(boom, 2500 + R() * 4000);
}

// Paukščiai: trumpi aukšti „čirpt“ po 2–5, kas kelias sekundes, kartais iš kito šono
function birds(out, level) {
  const song = () => {
    let t = ac.currentTime + 0.05;
    const base = 2600 + R() * 1800, n = 2 + Math.floor(R() * 4), pan = ac.createStereoPanner();
    pan.pan.value = R() * 1.6 - 0.8; pan.connect(out);
    for (let i = 0; i < n; i++) {
      const o = ac.createOscillator(), e = gain(0), len = 0.06 + R() * 0.07;
      o.frequency.setValueAtTime(base, t);
      o.frequency.exponentialRampToValueAtTime(base * (1.25 + R() * 0.5), t + len);
      e.gain.linearRampToValueAtTime(0.05 * level, t + 0.01);
      e.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(e).connect(pan); o.start(t); o.stop(t + len + 0.02);
      t += len + 0.04 + R() * 0.08;
    }
    later(song, 900 + R() * 3500);
  };
  later(song, 300);
}

const SCENES = {
  snow: (o, w) => wind(o, 0.55 + w), fog: (o, w) => wind(o, 0.35 + w), cloud: (o, w) => wind(o, 0.5 + w), stars: (o, w) => wind(o, 0.35 + w),
  drizzle: (o, w) => { rain(o, 0.45); wind(o, 0.25 + w); },
  rain: (o, w) => { rain(o, 0.9); wind(o, 0.2 + w); },
  sleet: (o, w) => { rain(o, 0.7); wind(o, 0.45 + w); }, freezing: (o, w) => { rain(o, 0.6); wind(o, 0.4 + w); },
  hail: (o, w) => { rain(o, 1.2); wind(o, 0.4 + w); },
  storm: (o, w) => { rain(o, 1.1); wind(o, 0.5 + w); thunder(o); },
  sun: (o, w) => { birds(o, 1); wind(o, 0.15 + w); }, partly: (o, w) => { birds(o, 0.8); wind(o, 0.25 + w); },
};

function play(fx) {
  current = fx;
  if (!ac) return;
  timers.forEach(clearTimeout); timers = [];
  // Senas sluoksnis nutildomas per sekundę, naujas atsiranda per dvi
  const old = layer, dead = live, t = ac.currentTime;
  live = [];
  if (old) { old.gain.setTargetAtTime(0, t, 0.3); setTimeout(() => { dead.forEach((n) => n.stop()); old.disconnect(); }, 2000); }
  layer = gain(0); layer.connect(master);
  layer.gain.setTargetAtTime(1, t, 0.6);
  const night = !sunUp();
  const kind = night && (fx.kind === 'sun' || fx.kind === 'partly') ? 'stars' : fx.kind;
  const w = Math.min(0.6, Math.max(0, ((fx.wind ?? 0) - 6) / 10));
  (SCENES[kind] ?? SCENES.cloud)(layer, w);
}

function set(next) {
  on = next;
  btn.setAttribute('aria-pressed', on);
  btn.setAttribute('aria-label', on ? 'Išjungti garsą' : 'Įjungti garsą');
  remember(on);
  if (on) {
    if (!ac) { setup(); play(current ?? today()); }
    ac.resume();
    master.gain.setTargetAtTime(0.8, ac.currentTime, 0.5);
  } else if (ac) {
    master.gain.setTargetAtTime(0, ac.currentTime, 0.2);
    setTimeout(() => !on && ac.suspend(), 900);
  }
}

if (btn) {
  btn.addEventListener('click', () => set(!on));
  // Pradžios puslapyje: pasirinkus kitą dieną arba įjungus peržiūrą garsas keičiasi kartu su vaizdu
  document.addEventListener('oras', (e) => { if (e.detail?.kind) play(e.detail); });
  // Paslėpus skirtuką – tyla, grįžus – vėl
  document.addEventListener('visibilitychange', () => { if (on && ac) document.hidden ? ac.suspend() : ac.resume(); });
  // Jei garsą lankytojas buvo įjungęs, jis vėl skambės nuo pirmo paspaudimo bet kur (be paspaudimo naršyklė neleidžia)
  if (wanted()) {
    btn.setAttribute('aria-pressed', 'true');
    btn.setAttribute('aria-label', 'Išjungti garsą');
    const first = (e) => {
      removeEventListener('pointerdown', first, true); removeEventListener('keydown', first, true);
      if (!btn.contains(e.target)) set(true);
      else on = true; // paspaudė patį mygtuką – click jį išjungs
    };
    addEventListener('pointerdown', first, true); addEventListener('keydown', first, true);
  }
}
