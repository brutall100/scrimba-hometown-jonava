import { parseHours, isOpen } from './hours.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const root = document.documentElement;

// Oras pradžios ekrano fone ir „gyvi“ skaičiai (tik pradžios puslapyje)
if ($('.hero__fx')) import('./oras.js');
if ($('.hero__live')) import('./pulsas.js');
if ($('#planas')) import('./savaitgalis.js');
if ($('#quiz')) import('./zaidimas.js');
if ($('#pranesimai')) import('./programele.js');

// Programėlė: „variklis“ (service worker) ir Chrome pasiūlymas įsidiegti (pasidedamas mygtukui „Įsidiegti programėlę“)
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const base = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
  navigator.serviceWorker.register(`${base}/sw.js`).catch(() => {});
  // Varpelis: gauti pranešimai ir jų skaičiukas
  if ($('.bell') && 'caches' in window) import('./varpelis.js');
}
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.jonavaInstall = e;
  dispatchEvent(new Event('jonava:install'));
});

// Miesto pulsas: paspaudus ženkliuką – paaiškinimas, paspaudus kitur ar Esc – paslepiamas
const pulseBtn = $('.pulse');
if (pulseBtn) {
  const setPulse = (open) => pulseBtn.setAttribute('aria-expanded', open);
  pulseBtn.addEventListener('click', (e) => { e.stopPropagation(); setPulse(pulseBtn.getAttribute('aria-expanded') !== 'true'); });
  document.addEventListener('click', (e) => { if (!e.target.closest('.pulse__tip')) setPulse(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setPulse(false); });
}

// Valdymo skydas: 5 paspaudimai ant logotipo per kelias sekundes atidaro prisijungimą.
// Paprastas paspaudimas veikia kaip visada (į pradžią), tik ~0,5 s vėliau – kad spėtume suskaičiuoti.
const brand = $('.brand');
const gear = $('.gear');
if (brand && gear) {
  let taps = 0, timer = 0;
  brand.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    clearTimeout(timer);
    if (++taps >= 5) { taps = 0; location.href = gear.href; return; }
    timer = setTimeout(() => { taps = 0; location.href = brand.href; }, 500);
  });
}

// Pradžios naujienos kompiuteryje: rodyklės ← → slenka korteles per vieną
for (const nav of $$('.newsnav')) {
  const list = document.getElementById(nav.dataset.for);
  if (!list) continue;
  const [prev, next] = $$('.newsnav__btn', nav);
  const update = () => {
    prev.disabled = list.scrollLeft <= 4;
    next.disabled = list.scrollLeft + list.clientWidth >= list.scrollWidth - 4;
  };
  nav.addEventListener('click', (e) => {
    const b = e.target.closest('.newsnav__btn');
    if (!b) return;
    const step = (list.children[1] ?? list.firstElementChild).getBoundingClientRect().width + 18;
    list.scrollBy({ left: Number(b.dataset.dir) * step, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
  list.addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update, { passive: true });
  update();
}

// Šviesus / tamsus režimas
const dark = () => root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
$('.theme')?.addEventListener('click', () => {
  root.dataset.theme = dark() ? 'light' : 'dark';
  try { localStorage.setItem('tema', root.dataset.theme); } catch {}
});

// Meniu telefone
const menuBtn = $('.menu');
const nav = $('#meniu');
menuBtn?.addEventListener('click', () => {
  const open = menuBtn.getAttribute('aria-expanded') !== 'true';
  menuBtn.setAttribute('aria-expanded', open);
  menuBtn.setAttribute('aria-label', open ? 'Uždaryti meniu' : 'Atidaryti meniu');
  nav.classList.toggle('is-open', open);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav?.classList.contains('is-open')) menuBtn.click(); });

// Viršutinė juosta: linija, kai nuslenkama
const top = $('.top');
const onScroll = () => top?.classList.toggle('is-scrolled', scrollY > 8);
addEventListener('scroll', onScroll, { passive: true });
onScroll();

// „Dabar atidaryta“ pagal Lietuvos laiką
function vilniusNow() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Vilnius', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), minutes: +p.hour * 60 + +p.minute };
}
const now = vilniusNow();
for (const el of $$('[data-hours]')) {
  const rules = parseHours(el.dataset.hours);
  if (!rules) continue;
  const open = isOpen(rules, now);
  el.dataset.open = open ? '1' : '0';
  const b = $('.badge', el);
  b.hidden = false;
  b.textContent = 'short' in b.dataset ? (open ? 'Atidaryta' : 'Uždaryta') : open ? 'Dabar atidaryta' : 'Dabar uždaryta';
  b.classList.add(open ? 'is-open' : 'is-closed');
}

// Kiek vietų dabar atidaryta (kur pavalgyti) – tarp matomų, todėl perskaičiuojama ir pakeitus filtrą
const nowEl = $('#atidaryta-dabar');
const countOpen = () => {
  if (!nowEl) return;
  const n = $$('[data-open="1"]:not([hidden])').length;
  const last = n % 10, teen = n % 100 > 10 && n % 100 < 20;
  const words = last === 1 && !teen ? 'vieta dabar atidaryta' : last > 1 && !teen ? 'vietos dabar atidarytos' : 'vietų dabar atidaryta';
  $('span:last-child', nowEl).textContent = `${n} ${words}`;
  nowEl.hidden = false;
};
countOpen();

// Filtrai
for (const group of $$('[data-filter-for]')) {
  const list = $(group.dataset.filterFor);
  if (!list) continue;
  const attr = list.dataset.attr;
  const openOnly = $('#tik-atidaryta', group);
  const emptyMsg = $(`${group.dataset.filterFor}-tuscia`);
  let value = '';
  // Išskirtinis elementas virš sąrašo (artimiausias renginys, pagrindinė naujiena) filtruojamas kartu
  const extras = $$(`[data-filter-extra="${group.dataset.filterFor}"]`);
  // Elementas gali turėti kelias žymas, atskirtas „|“ (pvz. renginys: savaite|kinas); grupės (mėnesiai) be matomų elementų slepiamos
  const apply = () => {
    let shown = 0;
    for (const item of [...$$(`[data-${attr}]`, list), ...extras]) {
      const ok = (!value || item.dataset[attr].split('|').includes(value)) && (!openOnly?.checked || item.dataset.open === '1');
      item.hidden = !ok;
      shown += ok;
    }
    for (const g of $$('[data-group]', list)) g.hidden = !$$(`[data-${attr}]:not([hidden])`, g).length;
    if (emptyMsg) emptyMsg.hidden = shown > 0;
    countOpen();
  };
  group.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    value = chip.dataset.value;
    for (const c of $$('.chip', group)) c.setAttribute('aria-pressed', c === chip);
    apply();
  });
  openOnly?.addEventListener('change', apply);
}

// Žemėlapiai: Leaflet kraunamas tik kai žemėlapis pasirodo ekrane
const CENTER = [55.0737, 24.2757];
const maps = $$('.map[data-points]');
if (maps.length) {
  const base = new URL('../vendor/leaflet/', import.meta.url);
  let leaflet;
  const load = () => leaflet ??= new Promise((resolve, reject) => {
    const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('leaflet.css', base) });
    const js = Object.assign(document.createElement('script'), { src: new URL('leaflet.js', base), onload: () => resolve(window.L), onerror: reject });
    document.head.append(css, js);
  });
  const draw = async (el) => {
    const L = await load();
    const points = JSON.parse(el.dataset.points);
    const map = L.map(el, { scrollWheelZoom: false, attributionControl: true });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
    const markers = points.map((p) => {
      const link = document.createElement('a');
      link.href = p.url;
      link.textContent = p.n;
      if (p.food) link.rel = 'noopener';
      return L.marker([p.lat, p.lon], {
        title: p.n,
        icon: p.i
          ? L.divIcon({ className: '', html: `<div class="pin pin--num">${p.i}</div>`, iconSize: [28, 28], iconAnchor: [14, 14] })
          : L.divIcon({ className: '', html: `<div class="pin${p.food ? ' pin--food' : ''}"></div>`, iconSize: [18, 18], iconAnchor: [9, 9] }),
      }).bindPopup(link).addTo(map);
    });
    // Maršrutas: punktyrinė linija per vietas iš eilės, matosi visas
    if ('route' in el.dataset) {
      L.polyline(points.map((p) => [p.lat, p.lon]), { color: '#e39a2b', weight: 4, opacity: 0.9, dashArray: '2 9', lineCap: 'round' }).addTo(map);
      map.fitBounds(L.featureGroup(markers).getBounds(), { padding: [40, 40], maxZoom: 16 });
      return;
    }
    // Apžvalgai rodom miestą: tolimos vietos (pvz. už 12 km) lieka žemėlapyje, bet nepriartina vaizdo
    const near = markers.filter((m) => map.distance(m.getLatLng(), CENTER) < 5000);
    if (points.length === 1) map.setView([points[0].lat, points[0].lon], 15);
    else map.fitBounds(L.featureGroup(near.length > 1 ? near : markers).getBounds(), { padding: [30, 30], maxZoom: 15 });
  };
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { io.unobserve(e.target); draw(e.target).catch(() => { e.target.textContent = 'Žemėlapio nepavyko įkelti. Patikrinkite interneto ryšį.'; }); }
  }, { rootMargin: '200px' });
  maps.forEach((m) => io.observe(m));
}

// Didelė nuotrauka lange: galerija (rodyklės ir klavišai ← →), vietos nuotrauka ir renginio plakatas ([data-zoom]).
// Atsidarant nuotrauka „išauga“ iš tos vietos, kurią paspaudėte.
const lb = $('.lb');
if (lb) {
  const img = $('.lb__img', lb);
  const cap = $('.lb__cap', lb);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let items = [];
  let at = 0;
  const fromGallery = (li) => {
    const a = $('a', li);
    return { src: a.dataset.full, w: a.dataset.w, h: a.dataset.h, alt: $('img', a).alt, cap: a.dataset.cap };
  };
  const show = (i) => {
    at = (i + items.length) % items.length;
    const it = items[at];
    img.src = it.src;
    for (const k of ['width', 'height']) { const v = it[k[0]]; if (v) img[k] = v; else img.removeAttribute(k); }
    img.alt = it.alt || '';
    cap.textContent = it.cap || '';
    lb.classList.toggle('lb--one', items.length < 2);
  };
  const grow = (from) => {
    if (still || !from) return;
    requestAnimationFrame(() => {
      const a = from.getBoundingClientRect(), b = img.getBoundingClientRect();
      if (!b.width || !a.width) return;
      const k = a.width / b.width;
      const dx = a.left + a.width / 2 - (b.left + b.width / 2), dy = a.top + a.height / 2 - (b.top + b.height / 2);
      img.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${k})`, opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 480, easing: 'cubic-bezier(.16, 1, .3, 1)' });
    });
  };
  const open = (list, i, from) => { items = list; show(i); lb.showModal(); grow(from); };
  document.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    const a = e.target.closest('.gal__item a');
    if (a) {
      e.preventDefault();
      const lis = $$('.gal__item', a.closest('.gal')).filter((li) => !li.hidden);
      open(lis.map(fromGallery), lis.indexOf(a.parentElement), $('img', a));
      return;
    }
    const z = e.target.closest('[data-zoom]');
    if (z) open([{ src: z.dataset.full, w: z.dataset.w, h: z.dataset.h, alt: $('img', z)?.alt ?? z.alt, cap: z.dataset.cap }], 0, z.tagName === 'IMG' ? z : $('img', z));
  });
  document.addEventListener('keydown', (e) => {
    const z = e.target.closest?.('[data-zoom]');
    if (z && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); z.click(); }
  });
  $('.lb__prev', lb).addEventListener('click', () => show(at - 1));
  $('.lb__next', lb).addEventListener('click', () => show(at + 1));
  $('.lb__close', lb).addEventListener('click', () => lb.close());
  lb.addEventListener('click', (e) => { if (e.target === lb || e.target.classList.contains('lb__fig')) lb.close(); });
  lb.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') show(at - 1);
    if (e.key === 'ArrowRight') show(at + 1);
  });
}

// Slenkant kortelės švelniai išnyra (ne tiems, kas pasirinkę „mažiau judesio“)
if (!matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
  const items = $$('.evtop, .evc, .nwlead, .nwc, .fdc, .tile, .stat, .agenda__item, .news, .food, .nearfood li, .section .h2');
  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-in'); seen.unobserve(e.target); }
  }, { rootMargin: '0px 0px -6% 0px' });
  items.forEach((el, i) => { el.classList.add('rv'); el.style.setProperty('--d', `${(i % 4) * 70}ms`); seen.observe(el); });
  root.classList.add('reveal');
}

// Širdelės šuolis: nuoroda į kitą savininko projektą (data-jump) – širdelė išsipučia per visą ekraną,
// „Keliaujame į …“, ir atsidaro kita svetainė tame pačiame lange. Be judesio (nustatymas) – iškart.
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[data-jump]');
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  e.preventDefault();
  const box = document.createElement('div');
  box.className = 'jump';
  box.setAttribute('role', 'status');
  // Ratas išsiplečia nuo paspaudimo vietos iki toliausio ekrano kampo (spalvotas ratas – lengva naršyklei)
  const x = e.clientX || innerWidth / 2, y = e.clientY || innerHeight / 2;
  box.style.setProperty('--x', `${x}px`);
  box.style.setProperty('--y', `${y}px`);
  box.style.setProperty('--s', Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) / 20) + 1);
  box.innerHTML = '<span class="jump__bg"></span><svg class="jump__heart" viewBox="0 0 48 48" aria-hidden="true"><path d="M24 43S4.5 31.5 4.5 17.4C4.5 11 9.3 6 15.4 6c3.8 0 6.8 1.9 8.6 4.9C25.8 7.9 28.8 6 32.6 6 38.7 6 43.5 11 43.5 17.4 43.5 31.5 24 43 24 43z"/></svg><p class="jump__text"></p>';
  box.querySelector('.jump__text').textContent = `Keliaujame į ${a.dataset.jump}…`;
  document.body.append(box);
  setTimeout(() => { location.href = a.href; }, 750);
});
// Grįžus mygtuku „Atgal“ (puslapis iš atminties) – širdelės nebelieka
addEventListener('pageshow', () => document.querySelectorAll('.jump').forEach((n) => n.remove()));
