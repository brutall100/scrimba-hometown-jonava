import cfg from './site.config.js';
import { html, raw, esc, safeUrl, jsonLd, day, capitalize, relative, ltDate, ltTime, tzOffset, distanceKm, fmtKm, fmtTemp } from './html.js';
import { parseHours, formatHours } from './hours.js';
import { clip, foodKey } from './util.js';
import { effect, FROST } from './fetch/orai.js';
import { vilnius, pulse, phase, agoText } from './gyvai.js';
import { newsTopic, pickIllustration } from './temos.js';

// Neries eilutė orų kortelėje: „Neris šiandien: 123 cm, kyla ↑, vanduo 3,8 °C“
const TREND = { up: ['kyla', '↑'], down: ['slūgsta', '↓'], same: ['nesikeičia'] };
const ltNumber = (n) => String(n).replace('-', '−').replace('.', ',');
const riverLine = ({ level, temp, trend }) => {
  const [word, arrow] = TREND[trend] ?? [];
  return html`<p class="wx__river">Neris šiandien: <b>${ltNumber(level)} cm</b>${word ? html`, ${word}` : ''}${arrow ? html` <span aria-hidden="true">${arrow}</span>` : ''}${temp == null ? '' : html`, vanduo ${ltNumber(temp)} °C`}</p>`;
};

export const u = (p = '/') => `${cfg.basePath}${p}`;

// ---------- Piktogramos (vienodo storio linijos) ----------
const CLOUD = 'M7.5 17.5h9.3a3.8 3.8 0 0 0 .4-7.5 5.5 5.5 0 0 0-10.6 1.1 3.2 3.2 0 0 0 .9 6.4z';
const CLOUD_UP = 'M7.5 14.5h9.3a3.8 3.8 0 0 0 .4-7.5 5.5 5.5 0 0 0-10.6 1.1 3.2 3.2 0 0 0 .9 6.4z';
const SPRITE = html`<svg width="0" height="0" style="position:absolute" aria-hidden="true">
<defs>
<symbol id="i-arrow" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></symbol>
<symbol id="i-ext" viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></symbol>
<symbol id="i-cal" viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M12 13v4M10 15h4"/></symbol>
<symbol id="i-pin" viewBox="0 0 24 24"><path d="M12 21s-7-6.1-7-11.5a7 7 0 0 1 14 0C19 14.9 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></symbol>
<symbol id="i-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></symbol>
<symbol id="i-route" viewBox="0 0 24 24"><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8.2 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.8"/></symbol>
<symbol id="i-menu" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></symbol>
<symbol id="i-close" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></symbol>
<symbol id="i-gear" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></symbol>
<symbol id="i-bell" viewBox="0 0 24 24"><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.6 2H4.4z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/></symbol>
<symbol id="i-moon" viewBox="0 0 24 24"><path d="M19.5 14.5A7.5 7.5 0 1 1 9.5 4.5a6 6 0 0 0 10 10z"/></symbol>
<symbol id="i-sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></symbol>
<symbol id="w-sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></symbol>
<symbol id="w-cloud" viewBox="0 0 24 24"><path d="${CLOUD}"/></symbol>
<symbol id="w-sun-cloud" viewBox="0 0 24 24"><path d="M8 3.5v1.3M3.4 8.1h1.3M4.7 4.8l.9.9M11.3 4.8l-.9.9"/><path d="M5.6 10.6a3.2 3.2 0 0 1 5.5-3.1"/><path d="${CLOUD}"/></symbol>
<symbol id="w-rain" viewBox="0 0 24 24"><path d="${CLOUD_UP}"/><path d="M9 17.5l-1 3M13 17.5l-1 3M17 17.5l-1 3"/></symbol>
<symbol id="w-snow" viewBox="0 0 24 24"><path d="${CLOUD_UP}"/><path d="M8.5 18.5h.01M12 20h.01M15.5 18.5h.01M10 21.5h.01M14 21.5h.01" stroke-width="2.4"/></symbol>
<symbol id="w-sleet" viewBox="0 0 24 24"><path d="${CLOUD_UP}"/><path d="M9 17.5l-1 3M15 17.5l-1 3"/><path d="M12 19h.01" stroke-width="2.4"/></symbol>
<symbol id="w-storm" viewBox="0 0 24 24"><path d="${CLOUD_UP}"/><path d="M12.5 15.5 10.5 19h3l-2 3.5"/></symbol>
<symbol id="w-fog" viewBox="0 0 24 24"><path d="M4 9h16M6 13h12M4 17h16"/></symbol>
</defs></svg>`;
const icon = (id, cls = 'icon') => html`<svg class="${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;

// Neries vingis: pagrindinis svetainės motyvas.
const RIVER = 'M-20 132C88 70 168 58 262 96s170 92 286 62 160-118 286-112 190 92 296 70 128-62 110-60';
const river = (cls) => html`<svg class="${cls}" viewBox="0 0 1240 200" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="${RIVER}"/></svg>`;

// Logotipo širdelė vietoje „o“ (J♥nava)
// Kardiograma pulso ženkliuke: blankus pagrindas ir juo bėgantis ryškus dūžis
const ECG_D = 'M1 9h9l3-6 4 12 4-10 3 4h15';
const ECG = raw(`<svg class="pulse__ecg" viewBox="0 0 40 16" aria-hidden="true"><path d="${ECG_D}"/><path class="pulse__beat" pathLength="1" d="${ECG_D}"/></svg>`);
const HEART = raw('<svg class="heart" viewBox="0 0 48 48"><path d="M24 43S4.5 31.5 4.5 17.4C4.5 11 9.3 6 15.4 6c3.8 0 6.8 1.9 8.6 4.9C25.8 7.9 28.8 6 32.6 6 38.7 6 43.5 11 43.5 17.4 43.5 31.5 24 43 24 43z"/></svg>');
// Antraštėse „Jonava…“ – širdelė vietoj „o“, kaip logotipe (ekrano skaitytuvui – aria-label su visu žodžiu)
// Žodis su širdele – nelūžtantis (kitaip telefone „J♥“ ir „navoje“ atsiduria skirtingose eilutėse)
const heartTitle = (t) => raw(esc(t).replace(/(\S*?)Jo(nav\S*)/g, (_, a, b) => `<span class="nw">${a}J${HEART}${b}</span>`));

// ---------- Bendras išdėstymas ----------
const NAV = [
  ['/renginiai/', 'Renginiai'],
  ['/lankytinos-vietos/', 'Ką pamatyti'],
  ['/kur-pavalgyti/', 'Kur pavalgyti'],
  ['/naujienos/', 'Naujienos'],
];

const navFor = (ctx) => (ctx.gallery?.photos?.length ? [...NAV, ['/galerija/', 'Galerija']] : NAV);

export function layout({ path, title, description, body, ld, image, ctx }) {
  const nav = navFor(ctx);
  const full = title === cfg.name ? title : `${title} · ${cfg.name}`;
  const canonical = `${cfg.siteUrl}${path}`;
  const og = `${cfg.siteUrl}/img/og-image.jpg`;
  return html`<!DOCTYPE html>
<html lang="lt">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${full}</title>
<meta name="description" content="${description}">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="website">
<meta property="og:locale" content="lt_LT">
<meta property="og:site_name" content="${cfg.name}">
<meta property="og:title" content="${full}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${image ? (/^https?:/.test(image) ? image : `${cfg.siteUrl}${image}`) : og}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#dde3df" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0b1d20" media="(prefers-color-scheme: dark)">
<link rel="icon" href="${u('/img/favicon.svg')}" type="image/svg+xml">
<link rel="manifest" href="${u('/manifest.webmanifest')}">
<link rel="apple-touch-icon" href="${u('/img/icons/apple-touch-icon.png')}">
<meta name="apple-mobile-web-app-title" content="Jonava">
<link rel="preload" href="${u('/fonts/newsreader-latin.woff2')}" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${u('/fonts/manrope-latin.woff2')}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${u('/css/site.css')}?v=${ctx.version}">
<script>try{var t=localStorage.getItem('tema');if(t)document.documentElement.dataset.theme=t}catch(e){}if(/(^|;\\s*)valdytojas=1/.test(document.cookie))document.documentElement.dataset.admin='1'</script>
${ld ? jsonLd(ld) : ''}
</head>
<body>
${SPRITE}
<a class="skip" href="#turinys">Pereiti prie turinio</a>
<header class="top">
  <div class="top__inner wrap">
    <a class="brand" href="${u('/')}" aria-label="${cfg.name}, į pradžią">
      <svg viewBox="0 0 48 48" class="brand__mark" aria-hidden="true"><clipPath id="brand-clip"><path d="M24 43S4.5 31.5 4.5 17.4C4.5 11 9.3 6 15.4 6c3.8 0 6.8 1.9 8.6 4.9C25.8 7.9 28.8 6 32.6 6 38.7 6 43.5 11 43.5 17.4 43.5 31.5 24 43 24 43z"/></clipPath><path d="M24 43S4.5 31.5 4.5 17.4C4.5 11 9.3 6 15.4 6c3.8 0 6.8 1.9 8.6 4.9C25.8 7.9 28.8 6 32.6 6 38.7 6 43.5 11 43.5 17.4 43.5 31.5 24 43 24 43z" fill="#e39a2b"/><g clip-path="url(#brand-clip)"><circle cx="35.5" cy="13.5" r="3.2" fill="#f6c46a"/><path d="M8 17L5.3 24.81h0.97L4.65 31.3h6.7L9.73 24.81h0.97zM12.2 21L10 26.61h0.79L9.47 31.3h5.46L13.61 26.61h0.79zM15 13H23V31.3H15zM23.5 18H31V31.3H23.5zM31.5 31.3V24.2L35.75 20L40 24.2V31.3z" fill="#102a2e"/><path d="M15.83 14.3h1v1.1h-1zM18.5 14.3h1v1.1h-1zM21.17 14.3h1v1.1h-1zM15.83 16.55h1v1.1h-1zM18.5 16.55h1v1.1h-1zM21.17 16.55h1v1.1h-1zM15.83 18.8h1v1.1h-1zM18.5 18.8h1v1.1h-1zM21.17 18.8h1v1.1h-1zM15.83 21.05h1v1.1h-1zM18.5 21.05h1v1.1h-1zM21.17 21.05h1v1.1h-1zM15.83 23.3h1v1.1h-1zM18.5 23.3h1v1.1h-1zM21.17 23.3h1v1.1h-1zM15.83 25.55h1v1.1h-1zM18.5 25.55h1v1.1h-1zM21.17 25.55h1v1.1h-1zM15.83 27.8h1v1.1h-1zM18.5 27.8h1v1.1h-1zM21.17 27.8h1v1.1h-1zM24.25 19.3h1v1.1h-1zM26.75 19.3h1v1.1h-1zM29.25 19.3h1v1.1h-1zM24.25 21.55h1v1.1h-1zM26.75 21.55h1v1.1h-1zM29.25 21.55h1v1.1h-1zM24.25 23.8h1v1.1h-1zM26.75 23.8h1v1.1h-1zM29.25 23.8h1v1.1h-1zM24.25 26.05h1v1.1h-1zM26.75 26.05h1v1.1h-1zM29.25 26.05h1v1.1h-1zM24.25 28.3h1v1.1h-1zM26.75 28.3h1v1.1h-1zM29.25 28.3h1v1.1h-1zM35.15 25.8h1.2v1.3h-1.2z" fill="#e39a2b"/><path d="M0 31.2h48v17H0z" fill="#102a2e"/><g fill="none" stroke-linecap="round"><path d="M8 35c2.8-2.1 5.6-2.1 8.4 0s5.6 2.1 8.4 0 5.6-2.1 8.4 0 5.6 2.1 8.4 0" stroke="#74c7cc" stroke-width="2.4"/><path d="M13 39.6c2.2-1.6 4.4-1.6 6.6 0s4.4 1.6 6.6 0 4.4-1.6 6.6 0" stroke="#74c7cc" stroke-width="2" opacity=".55"/></g></g></svg>
      <span class="brand__word" aria-hidden="true">J${HEART}nava</span>
    </a>
    <nav class="nav" id="meniu" aria-label="Pagrindinis meniu">
      <ul>${nav.map(([href, label]) => html`<li><a href="${u(href)}"${path.startsWith(href) ? raw(' aria-current="page"') : ''}>${label}</a></li>`)}</ul>
    </nav>
    <a class="iconbtn gear" href="${cfg.adminUrl}" rel="nofollow" aria-label="Valdymo skydas" title="Valdymo skydas">${icon('i-gear')}</a>
    <a class="iconbtn bell" href="${u('/programele/#pranesimai')}" aria-label="Pranešimai: įjungti ar išjungti" title="Pranešimai">${icon('i-bell')}<span class="bell__n" hidden></span></a>
    <button class="iconbtn theme" type="button" aria-label="Keisti šviesų ar tamsų režimą">${icon('i-moon', 'icon theme__moon')}${icon('i-sun', 'icon theme__sun')}</button>
    <button class="iconbtn menu" type="button" aria-expanded="false" aria-controls="meniu" aria-label="Atidaryti meniu">${icon('i-menu', 'icon menu__open')}${icon('i-close', 'icon menu__close')}</button>
  </div>
</header>
<main id="turinys">
${body}
</main>
<footer class="foot">
  ${river('foot__river')}
  <div class="foot__inner wrap">
    <div class="foot__brand">
      <p class="foot__word"><span class="sr-only">Jonava</span><span aria-hidden="true">J${HEART}nava</span></p>
      <p>Miesto gidas: ką pamatyti, kas vyksta ir kur pavalgyti. Informacija atsinaujina pati kas valandą.</p>
    </div>
    <nav class="foot__col" aria-label="Puslapiai">
      <h2>Puslapiai</h2>
      <ul>${nav.map(([href, label]) => html`<li><a href="${u(href)}">${label}</a></li>`)}
        <li><a href="${u('/marsrutai/')}">Pasivaikščiojimo maršrutai</a></li>
        <li><a href="${u('/viktorina/')}">Viktorina „Ar pažįsti Jonavą?“</a></li>
        <li><a href="${u('/programele/')}">Programėlė ir pranešimai</a></li></ul>
    </nav>
    <div class="foot__col">
      <h2>Iš kur informacija</h2>
      <ul>
        <li>Renginiai ir plakatai: <a href="https://www.jkc.lt/renginiai"${NEW_TAB}>Jonavos kultūros centras</a>, <a href="https://www.ticketmarket.lt/lt/miestas/Jonava"${NEW_TAB}>ticketmarket.lt</a>${otherSites(ctx).filter((o) => o.site !== 'ticketmarket.lt').map((o) => html`, <a href="${safeUrl(o.home)}"${NEW_TAB}>${o.site}</a>`)}</li>
        <li>Naujienos: <a href="https://www.jonavoszinios.lt"${NEW_TAB}>Jonavos žinios</a>, <a href="https://www.jonavosnaujienos.lt"${NEW_TAB}>Jonavos naujienos</a>, <a href="https://www.bcjonavahipocredit.lt/naujienos"${NEW_TAB}>BC Jonava Hipocredit</a></li>
        <li>Orai ir Neris: <a href="https://www.meteo.lt"${NEW_TAB}>LHMT</a></li>
        <li>Jonava skaičiais: <a href="https://osp.stat.gov.lt"${NEW_TAB}>Lietuvos statistikos departamentas</a> (viso rajono, atnaujinama kartą per metus)</li>
        <li>Kavinės ir žemėlapis: <a href="https://www.openstreetmap.org/copyright"${NEW_TAB}>© OpenStreetMap</a></li>
        <li>Nuotraukos: <a href="https://commons.wikimedia.org"${NEW_TAB}>Wikimedia Commons</a> ir jonaviečiai, autoriai nurodyti prie nuotraukų</li>
      </ul>
    </div>
  </div>
  <div class="foot__bottom wrap">
    <p>Svetainę sukūrė ${cfg.creatorUrl ? html`<a href="${cfg.creatorUrl}"${NEW_TAB}>${cfg.creator}</a>` : html`<strong>${cfg.creator}</strong>`}</p>
  </div>
</footer>
<script type="module" src="${u('/js/site.js')}?v=${ctx.version}"></script>
</body>
</html>
`;
}

// ---------- Mažos dalys ----------
const credit = (img) => (!img ? '' : img.src ? html`<p class="credit">Nuotrauka: ${img.author}</p>`
  : html`<p class="credit">Nuotrauka: <a href="${img.source}"${NEW_TAB}>${img.author}</a>, ${img.license}</p>`);
// Vietos nuotrauka: sava (public/img/vietos) arba iš panelės (src – pilnas adresas, thumb – maža)
const placeImg = (img, small = false) => (img.src ? (small ? img.thumb || img.src : img.src) : u(`/img/vietos/${img.file}`));
// „Gyvas bilietas“ – kvietimas į viktorina.live (Aldas 2026-12-22: su logotipu). Tik prie „Ar pažįsti Jonavą?“;
// baigus viktoriną zaidimas.js nukopijuoja tą pačią kortelę.
const liveCard = () => {
  const url = cfg.quizLiveUrl, host = url.replace(/^https?:\/\//, '');
  return url ? html`<a class="livecard" href="${url}" data-jump="${host}">
  <img class="livecard__logo" src="${u('/img/projektai/viktorina.webp')}" alt="" width="144" height="144" loading="lazy" decoding="async">
  <span class="livecard__text"><span class="livecard__top">${host}</span><span class="livecard__title">Žaisti su draugais</span></span>
  <span class="livecard__go" aria-hidden="true">${icon('i-arrow')}</span>
</a>` : '';
};
// Trys miesto nuotraukos vėduokle ir „?“ – užuomina, kad vietas reikės atpažinti: tiltas, fontanas, bokštas
// (nesant kurios nors – kita vieta su nuotrauka).
const FAN = ['neries-pakrante', 'sajudzio-aikste', 'skaruliu-baznycia'];
const quizFan = (places) => {
  const has = places.filter((p) => p.image);
  const pics = [...new Set([...FAN.map((s) => has.find((p) => p.slug === s)).filter(Boolean), ...has])].slice(0, 3);
  return pics.length === 3 ? html`<div class="quizfan" aria-hidden="true">${pics.map((p) => html`<img src="${placeImg(p.image, true)}" alt="" width="${p.image.w ?? 960}" height="${p.image.h ?? 720}" loading="lazy" decoding="async">`)}<span class="quizfan__q">?</span></div>` : '';
};
const placeImgAbs = (img) => img.src ?? `${cfg.siteUrl}/img/vietos/${img.file}`;

const pageHead = (title, lead, extra = '') => html`<header class="phead wrap">
  <h1 class="phead__title" aria-label="${title}">${heartTitle(title)}</h1>
  <p class="phead__lead">${lead}</p>
  ${extra}
</header>`;

const placeVisual = (p, sizes = '(max-width: 700px) 100vw, 33vw', eager = false) => (p.image
  ? html`<img src="${placeImg(p.image)}" alt="${p.name}" width="${p.image.w ?? 960}" height="${p.image.h ?? 720}" loading="${eager ? 'eager' : 'lazy'}" decoding="async" sizes="${sizes}">`
  : html`<span class="ph" aria-hidden="true">${river('ph__river')}<span class="ph__letter">${p.name.charAt(0)}</span></span>`);

export const tile = (p, { feature = false } = {}) => html`<a class="tile${feature ? ' tile--feature' : ''}${p.image ? '' : ' tile--ph'}" href="${u(`/lankytinos-vietos/${p.slug}/`)}" data-cat="${p.category}">
  <span class="tile__media">${placeVisual(p)}</span>
  <span class="tile__text">
    <span class="tile__name">${p.name}</span>
    ${feature ? html`<span class="tile__lead">${p.lead}</span>` : ''}
    <span class="tile__cat">${p.category}</span>
  </span>
</a>`;

// Renginio puslapis mūsų svetainėje; naujame skirtuke atsidaro tik kitos svetainės (bilietai, jkc.lt, naujienos)
const eventHref = (e) => u(`/renginiai/${e.slug}/`);
const NEW_TAB = raw(' target="_blank" rel="noopener"');

const whenLabel = (date, today, tomorrow) => (date === today ? 'Šiandien' : date === tomorrow ? 'Rytoj' : capitalize(day.weekday(date)));

// Renginio tema pagal pavadinimą: spalva, ženkliukas ir žymė sąraše
const EVENT_KINDS = [
  ['Sportas', '🏀', '#2f7d55', /hipocredit|turnyr|rungtyn|varžyb|gimnastik|krepšin|futbol|tinklin|čempionat|bėgim|\bkk\b|\bfk\b/],
  ['Kinas', '🎬', '#3b6ea5', /\bkino\b|filmas|\bfilm/],
  ['Šokiai', '💃', '#b4483a', /šok|tango|legacy|balet/],
  ['Humoras', '🎤', '#8a5a2b', /humor|stand-?up|juok/],
  ['Teatras', '🎭', '#7d55b4', /spektakl|teatr|premjera|komedij|drama|\brež\.|pjes/],
  ['Koncertas', '🎵', '#a8781f', /koncert|muzik|dain|orkestr|džiaz|choras|rondo|grupė|\bduo\b|album|sounds|\bturas\b|\btour\b|kvartet|ansambl|jubiliej/],
  ['Paroda', '🖼️', '#5a7d2f', /parod/],
];
// Sporto šaka – savas ženkliukas (gimnastika – ne krepšinio kamuolys)
const SPORTS = [[/hipocredit|krepšin|\bkk\b/, '🏀'], [/gimnastik/, '🤸'], [/futbol|\bfk\b/, '⚽'], [/tinklin/, '🏐'], [/bėgim/, '🏃']];
export function eventKind(e) {
  const low = String(e.title ?? '').toLowerCase();
  const k = EVENT_KINDS.find(([, , , re]) => re.test(low));
  if (k?.[0] === 'Sportas') return { label: k[0], emoji: SPORTS.find(([re]) => re.test(low))?.[1] ?? '🏅', color: k[2] };
  if (k) return { label: k[0], emoji: k[1], color: k[2] };
  // JKC Didžiojoje salėje be aiškios temos dažniausiai vyksta koncertai
  if (isJkc(e) && /didžioji salė/i.test(e.venue ?? '')) return { label: 'Koncertas', emoji: '🎵', color: '#a8781f' };
  return { label: 'Renginys', emoji: '🎟️', color: '#4f6b6e' };
}
// Sąraše: mažas plakatas (tik JKC – jie leido) arba temos ženkliukas; data – ant kortelės, tema – žyme virš pavadinimo
const agendaItem = (e, ctx) => {
  const kind = eventKind(e);
  const poster = posterOf(e);
  return html`<li class="agenda__item">
  <a class="agenda__link" href="${eventHref(e)}">
    <span class="agenda__thumb${isLogo(e) && poster ? ' is-logo' : ''}${vsLogos(e) ? ' is-vs' : ''}" style="--c: ${kind.color}">${vsLogos(e) ? vsImgs(vsLogos(e)) : poster
      ? html`<img src="${poster}" alt="" loading="lazy" decoding="async">`
      : html`<span class="agenda__emoji" aria-hidden="true">${kind.emoji}</span>`}<time class="agenda__badge" datetime="${e.date}"><b>${day.num(e.date)}</b>${day.monthShort(e.date)}</time></span>
    <span class="agenda__body">
      <span class="agenda__chip" style="--c: ${kind.color}">${kind.label}</span>
      <span class="agenda__title">${e.title}</span>
      <span class="agenda__meta"><span class="${e.date === ctx.today ? 'is-today' : ''}">${whenLabel(e.date, ctx.today, ctx.tomorrow)}</span>${e.time ? html` · ${e.time}` : ''}${where(e) ? html` · ${where(e)}` : ''}</span>
    </span>
    ${icon('i-arrow', 'icon agenda__go')}
  </a>
</li>`;
};

// Google renginių paieškai: trumpas aprašymas ir kaina eurais („Nuo 24,60 €“ → 24.60, nemokamas → 0)
// Iš jkc.lt rodome tik aprašymo pradžią (pirma pastraipa, iki 300 ženklų) – visas tekstas lieka jų svetainėje
const excerpt = (e) => {
  const text = String((e.details?.about ?? []).find((t) => String(t).trim()) ?? '').replace(/\s+/g, ' ').trim();
  return text.length > 300 ? `${text.slice(0, 297).replace(/\s+\S*$/, '')}…` : text;
};
// Renginio organizatorius ir vieta: JKC (jkc.lt), ticketmarket.lt (pvz., sporto arena) arba panelė
export const JKC_ORG = { kind: 'jkc', name: 'Jonavos kultūros centras', address: 'Žeimių g. 15, Jonava', street: 'Žeimių g. 15', placeSlug: 'kulturos-centras', site: 'jkc.lt', home: 'https://www.jkc.lt' };
const KNOWN_VENUES = { 'jonavos sporto arena': 'Žeimių g. 17' };
export function eventOrg(e) {
  if (e.source === 'ticketmarket') {
    const street = KNOWN_VENUES[String(e.place).toLowerCase()] ?? '';
    return { kind: 'tm', name: e.place, address: street ? `${street}, Jonava` : 'Jonava', street, site: 'ticketmarket.lt', home: 'https://www.ticketmarket.lt/lt/miestas/Jonava' };
  }
  if (e.source === 'krepsinis') {
    const street = KNOWN_VENUES[String(e.place).toLowerCase()] ?? '';
    return { kind: 'krepsinis', name: e.place, address: street ? `${street}, Jonava` : 'Jonava', street, organizer: e.organizer || '', site: 'bcjonavahipocredit.lt', home: e.url };
  }
  if (e.source === 'panele') {
    let site = '';
    try { site = e.url ? new URL(e.url).hostname.replace(/^www\./, '') : ''; } catch { /* be nuorodos */ }
    // Vyksta JKC – vieta veda į JKC puslapį (žemėlapis, „Kaip nuvykti“, kur pavalgyti netoliese)
    const placeSlug = /kultūros centr/i.test(e.place ?? '') ? JKC_ORG.placeSlug : '';
    return { kind: 'panele', name: e.place || 'Jonava', address: e.address || 'Jonava', street: e.address ? e.address.replace(/,\s*Jonava$/i, '') : '', organizer: e.organizer || '', placeSlug, site, home: e.url || '' };
  }
  return JKC_ORG;
}
const isJkc = (e) => eventOrg(e).kind === 'jkc';
// Plakatas: JKC (leido) arba kito organizatoriaus, jei nurodyta, kieno jis (imageCredit – leidimą turime).
// Svetainėje laikomas failas („/img/…“) arba https nuoroda.
const posterOf = (e) => {
  const img = e.details?.image ?? '';
  if (!img || (!isJkc(e) && !e.details?.imageCredit)) return '';
  return /^\/[^/]/.test(img) ? u(img) : safeUrl(img) !== '#' ? img : '';
};
// Klubo logotipas vietoj plakato – rodomas visas, ne apkarpytas
const isLogo = (e) => e.details?.imageKind === 'logo';
// Rungtynės: mūsų klubo ir varžovo logotipai (varžovo – tik mūsų failas iš /img/klubai/)
const vsLogos = (e) => {
  const d = e.details ?? {};
  if (!isLogo(e) || !posterOf(e) || !/^\/img\/klubai\/[a-z0-9-]+\.webp$/.test(d.opponentLogo ?? '')) return null;
  return [[posterOf(e), d.imageCredit], [u(d.opponentLogo), d.opponent || 'Varžovai']];
};
const vsImgs = (logos, alt) => logos.map(([src, name]) => html`<img src="${src}" alt="${alt ? name : ''}" loading="lazy" decoding="async">`);
// Kur vyksta: JKC – salė („Didžioji salė“), kitiems – vietos pavadinimas
const where = (e) => (isJkc(e) ? e.venue : eventOrg(e).name);
const srcCredit = (org) => (org.site ? html`<p class="srcnote">Informacija – <a href="${safeUrl(org.home)}"${NEW_TAB}>${org.site}</a></p>` : '');
// JKC sąlyga (2026-12-16): prie renginių ir plakatų nurodomas šaltinis – Jonavos kultūros centras
const jkcCredit = (what = '') => html`<p class="srcnote">Informacija${what ? ` ir ${what}` : ''} – <a href="https://www.jkc.lt"${NEW_TAB}>Jonavos kultūros centras (jkc.lt)</a></p>`;
// Kitų šaltinių renginiai (ticketmarket.lt ir t. t.) – šaltinis nurodomas prie sąrašo
const otherSites = (ctx) => [...new Map((ctx?.events ?? []).filter((e) => !isJkc(e)).map((e) => eventOrg(e)).filter((o) => o.site).map((o) => [o.site, o])).values()];
const otherCredits = (ctx) => {
  const sites = otherSites(ctx);
  return sites.length ? html`<p class="srcnote">Kiti renginiai – ${sites.map((o, i) => html`${i ? ', ' : ''}<a href="${safeUrl(o.home)}"${NEW_TAB}>${o.site}</a>`)}</p>` : '';
};
const eventDescription = (e) => {
  const text = excerpt(e);
  if (text) return text;
  return isJkc(e) ? `${e.title} – renginys Jonavos kultūros centre${e.venue ? ` (${e.venue})` : ''}.` : `${e.title} – renginys Jonavoje (${eventOrg(e).name}).`;
};
const eventOffer = (e) => {
  const price = e.details?.price ?? '';
  const amount = /nemok/i.test(price) ? 0 : Number(/(\d+(?:[.,]\d{1,2})?)\s*(?:€|eur)/i.exec(price)?.[1].replace(',', '.'));
  if (!Number.isFinite(amount)) return {};
  const url = e.details?.tickets ? safeUrl(e.details.tickets) : `${cfg.siteUrl}/renginiai/${e.slug}/`;
  return { offers: { '@type': 'Offer', url, price: amount.toFixed(2), priceCurrency: 'EUR', availability: 'https://schema.org/InStock' } };
};
const eventLd = (e) => ({
  '@type': 'Event',
  name: e.title,
  startDate: e.time ? `${e.date}T${e.time.slice(0, 5)}:00${tzOffset(e.date)}` : e.date,
  eventStatus: 'https://schema.org/EventScheduled',
  eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
  url: `${cfg.siteUrl}/renginiai/${e.slug}/`,
  ...(posterOf(e) ? { image: posterOf(e).startsWith('/') ? `${cfg.siteUrl}${posterOf(e).slice(cfg.basePath.length)}` : posterOf(e) } : {}),
  description: eventDescription(e),
  ...eventOffer(e),
  location: {
    '@type': 'Place',
    name: isJkc(e) && e.venue ? `${JKC_ORG.name}, ${e.venue}` : eventOrg(e).name,
    address: { '@type': 'PostalAddress', ...(eventOrg(e).street ? { streetAddress: eventOrg(e).street } : {}), addressLocality: 'Jonava', ...(isJkc(e) ? { postalCode: 'LT-55158' } : {}), addressCountry: 'LT' },
  },
  organizer: { '@type': 'Organization', name: eventOrg(e).organizer || eventOrg(e).name, ...(eventOrg(e).home ? { url: eventOrg(e).home } : {}) },
});

const CUISINE = { pizza: 'pica', burger: 'mėsainiai', kebab: 'kebabai', sushi: 'sušiai', asian: 'Azijos', chinese: 'kinų', italian: 'itališka', coffee_shop: 'kava', regional: 'vietinė', lithuanian: 'lietuviška', chicken: 'vištiena', sandwich: 'sumuštiniai', ice_cream: 'ledai', cake: 'pyragai', international: 'įvairi' };
const cuisine = (c) => c.split(';').map((x) => CUISINE[x.trim()] ?? '').filter(Boolean).join(', ');
const mapsLink = (lat, lon) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;

const foodRow = (f) => {
  const rules = parseHours(f.hours);
  const c = cuisine(f.cuisine);
  return html`<li class="food" data-type="${f.type}"${f.hours && rules ? html` data-hours="${f.hours}"` : ''}>
  <div class="food__main">
    <h3 class="food__name">${f.name}</h3>
    <p class="food__type">${f.type}${c ? html` · ${c}` : ''}</p>
  </div>
  <div class="food__info">
    <p class="food__hours">${icon('i-clock')}<span>${rules ? formatHours(rules) : 'Darbo laikas nenurodytas'}</span><span class="badge" hidden></span></p>
    ${f.address ? html`<p class="food__addr">${icon('i-pin')}<span>${f.address}</span></p>` : ''}
  </div>
  <div class="food__links">
    <a class="chiplink" href="${mapsLink(f.lat, f.lon)}"${NEW_TAB}>${icon('i-route')}Kaip nuvykti</a>
    ${f.website ? html`<a class="chiplink" href="${safeUrl(f.website)}"${NEW_TAB}>${icon('i-ext')}Svetainė</a>` : ''}
  </div>
</li>`;
};

const mapBlock = (points, label) => html`<div class="map" data-points="${JSON.stringify(points)}" role="region" aria-label="${label}">
  <noscript><p class="map__fallback">Žemėlapiui reikia JavaScript.</p></noscript>
</div>`;
const placePoint = (p) => ({ n: p.name, lat: p.lat, lon: p.lon, url: u(`/lankytinos-vietos/${p.slug}/`) });

const empty = (text) => html`<p class="empty">${text}</p>`;


// ---------- Gyva svetainė: bėganti juosta ----------
// Juostoje antraštės trumpinamos: kuo siauresnė juosta, tuo mažiau atminties ji ima telefono vaizdo plokštėje
const short = (t, max = 60) => {
  const s = String(t).replace(/\s*\|\s*Jonava\s*$/i, '').trim();
  return s.length <= max ? s : `${s.slice(0, max).replace(/[\s,.;:–-]+\S*$/, '')}…`;
};
function ticker(ctx) {
  const news = ctx.news.slice(0, 4).map((n) => ({ when: 'Naujiena', title: short(n.title), href: safeUrl(n.url), out: true }));
  const events = ctx.events.slice(0, 4).map((e) => ({ when: `${whenLabel(e.date, ctx.today, ctx.tomorrow)}${e.time ? ` ${e.time.slice(0, 5)}` : ''}`, title: short(e.title), href: eventHref(e) }));
  const items = news.flatMap((n, i) => [n, events[i]]).concat(events.slice(news.length)).filter(Boolean);
  if (!items.length) return '';
  const list = (hidden) => html`<ul class="ticker__list"${hidden ? raw(' aria-hidden="true"') : ''}>${items.map((x) => html`<li><a href="${x.href}"${x.out ? NEW_TAB : ''}${hidden ? raw(' tabindex="-1"') : ''}><b>${x.when} ·</b> ${x.title}</a></li>`)}</ul>`;
  return html`<div class="ticker" role="region" aria-label="Naujausios žinios ir renginiai" style="--items: ${items.length}">
  <div class="ticker__track">${list(false)}${list(true)}</div>
</div>`;
}

// ---------- Jonava skaičiais ----------
const num = (n) => Math.abs(n).toLocaleString('lt-LT').replace(/\s/g, '\u00a0');
const signed = (n) => (n > 0 ? `+${num(n)}` : n < 0 ? `−${num(n)}` : '0');
const change = (s) => {
  if (s?.prev == null) return '';
  const d = s.value - s.prev;
  return d === 0 ? 'Tiek pat, kiek prieš metus' : `${num(d)} ${d > 0 ? 'daugiau' : 'mažiau'} nei prieš metus`;
};
// „9-as pagal dydį Lietuvos miestas iš 103“ (tik tinkami skaičiai)
const rankLine = (r) => (Number.isInteger(r?.rank) && Number.isInteger(r?.of) && r.rank > 0 && r.rank <= r.of
  ? html`<dd class="stat__rank"><b>${r.rank}-as</b> pagal dydį Lietuvos miestas iš ${r.of}${r.after && r.before ? html` <span>po ${r.after}, prieš ${r.before}</span>` : ''}</dd>` : '');
function statsBand(st, rank) {
  const items = [
    st.gyventojai && { value: num(st.gyventojai.value), label: `gyventojų rajone ${st.gyventojai.year} m. pradžioje`, extra: st.gyventojaiMieste ? `Mieste – ${num(st.gyventojaiMieste.value)}` : change(st.gyventojai), rank: st.gyventojaiMieste ? rankLine(rank) : '' },
    st.gimusieji && { value: num(st.gimusieji.value), label: `gimė ${st.gimusieji.year} m.`, extra: change(st.gimusieji) },
    st.mirusieji && { value: num(st.mirusieji.value), label: `mirė ${st.mirusieji.year} m.`, extra: change(st.mirusieji) },
    st.santuokos && { value: num(st.santuokos.value), label: `santuokos ${st.santuokos.year} m.`, extra: change(st.santuokos) },
    st.migracija && { value: signed(st.migracija.value), label: st.migracija.value >= 0 ? `daugiau atvyko, nei išvyko ${st.migracija.year} m.` : `daugiau išvyko, nei atvyko ${st.migracija.year} m.`, extra: '' },
  ].filter(Boolean);
  return html`<section class="section stats" aria-labelledby="stats-h">
  <div class="wrap">
    <h2 class="h2" id="stats-h" aria-label="Jonava skaičiais">${heartTitle('Jonava skaičiais')}</h2>
    <dl class="stats__row">${items.map((i) => html`<div class="stat">
      <dt class="stat__label">${i.label}</dt>
      <dd class="stat__value">${i.value}</dd>
      ${i.extra ? html`<dd class="stat__extra">${i.extra}</dd>` : ''}${i.rank ?? ''}
    </div>`)}</dl>
  </div>
</section>`;
}

// ---------- Galerija ----------
const themeName = (g, slug) => g.themes.find((t) => t.slug === slug)?.name ?? '';
const photoAlt = (g, p) => p.caption || `${themeName(g, p.theme)}. Nuotraukos autorius ${p.author}`;
// Svetainės nuotraukos turi kelią „/img/…“, panelės – pilną https adresą
const photoUrl = (s) => (/^\/[^/]/.test(s) ? u(s) : safeUrl(s));
// Aprašymas ir autorius (dešinėje) – tamsioje juostoje, kuri išlenda užvedus pelę (telefone – visada)
const galleryItem = (g, p) => html`<li class="gal__item" data-theme="${p.theme}">
  <a href="${photoUrl(p.src)}" data-full="${photoUrl(p.src)}" data-w="${p.w}" data-h="${p.h}" data-cap="${[p.caption, `Autorius: ${p.author}`].filter(Boolean).join(' · ')}">
    <img src="${photoUrl(p.thumb)}" alt="${photoAlt(g, p)}" width="${p.w}" height="${p.h}" loading="lazy" decoding="async">
    <span class="gal__band">${p.caption ? html`<span class="gal__cap">${p.caption}</span>` : ''}<span class="gal__band-by"><span class="sr-only">Autorius: </span>${p.author}</span></span>
  </a>
</li>`;
const sendLink = (cls = 'btn btn--line') => (cfg.submitUrl ? html`<a class="${cls}" href="${cfg.submitUrl}"${NEW_TAB}>Atsiųskite savo nuotrauką</a>` : '');
const lightbox = html`<dialog class="lb" aria-label="Nuotrauka">
  <figure class="lb__fig"><img class="lb__img" alt=""><figcaption class="lb__cap"></figcaption></figure>
  <button class="lb__btn lb__prev" type="button" aria-label="Ankstesnė nuotrauka">${icon('i-arrow', 'icon lb__flip')}</button>
  <button class="lb__btn lb__next" type="button" aria-label="Kita nuotrauka">${icon('i-arrow')}</button>
  <button class="lb__btn lb__close" type="button" aria-label="Uždaryti">${icon('i-close')}</button>
</dialog>`;

function galleryBand(ctx) {
  const g = ctx.gallery;
  if (!g?.photos?.length) return '';
  return html`<section class="section wrap" aria-labelledby="galerija-h">
  <div class="shead">
    <h2 class="h2" id="galerija-h" aria-label="Jonava nuotraukose">${heartTitle('Jonava nuotraukose')}</h2>
    <p class="lead">Nuotraukos pagal temas: metų laikai, Neris, miestas ir šventės.</p>
  </div>
  <ul class="gal gal--band">${g.photos.slice(0, 6).map((p) => galleryItem(g, p))}</ul>
  <div class="gal__links">
    <a class="more" href="${u('/galerija/')}">Visa galerija <span class="count">${g.photos.length}</span> ${icon('i-arrow')}</a>
    ${sendLink('more')}
  </div>
  ${lightbox}
</section>`;
}

export function galleryPage(ctx) {
  const g = ctx.gallery;
  const body = html`
${pageHead('Jonava nuotraukose', cfg.submitUrl ? 'Jonavos ir apylinkių nuotraukos pagal temas. Atsiųsti savo gali kiekvienas, o žmonių veidai sulieti automatiškai.' : 'Jonavos ir apylinkių nuotraukos pagal temas: metų laikai, Neris, miestas ir šventės.', sendLink())}
<div class="wrap">
  <div class="filters" role="group" aria-label="Rodyti pagal temą" data-filter-for="#galerija">
    <button type="button" class="chip" aria-pressed="true" data-value="">Visos</button>
    ${g.themes.map((t) => html`<button type="button" class="chip" aria-pressed="false" data-value="${t.slug}">${t.name}</button>`)}
  </div>
  <h2 class="sr-only">Nuotraukos</h2>
  <ul class="gal" id="galerija" data-attr="theme">${g.photos.map((p) => galleryItem(g, p))}</ul>
</div>
${lightbox}`;
  return layout({
    path: '/galerija/',
    title: 'Jonava nuotraukose',
    description: 'Jonavos nuotraukų galerija: žiema, Neris, gamta, miestas, šventės ir senoji Jonava. Nuotraukos jonaviečių.',
    body,
    ctx,
    image: null,
  });
}

// ---------- Puslapiai ----------
const HOME_PLACES = ['joniniu-slenis', 'sv-jokubo-baznycia', 'kauno-gatve', 'neries-pakrante', 'krasto-muziejus', 'laukagaliu-piliakalnis', 'sajudzio-aikste', 'baltoji-sinagoga', 'skaruliu-baznycia'];

// ---------- Savaitgalio planas ----------
// Duomenys naršyklei (planą sudaro src/planas.js lankytojo naršyklėje, kad būtų atsitiktinis ir pagal dabartinį laiką)
const HM = /^\d\d:\d\d/;
function planSection(ctx) {
  const data = {
    center: [55.0723, 24.2797],
    events: ctx.events.filter((e) => e.date <= ctx.weekEnd).map((e) => ({
      t: e.title, date: e.date, time: HM.test(e.time || '') ? e.time.slice(0, 5) : '', href: eventHref(e),
      // Klubo logotipas – ne plakatas: plane vietoj jo temos ženkliukas (🏀)
      img: isLogo(e) ? '' : posterOf(e), venue: e.venue || eventOrg(e).name || '', k: eventKind(e).label, em: eventKind(e).emoji,
    })),
    places: ctx.places.map((p) => ({ n: p.name, cat: p.category, lat: p.lat, lon: p.lon, href: u(`/lankytinos-vietos/${p.slug}/`), img: p.image ? placeImg(p.image, true) : '' })),
    food: ctx.food.map((f) => ({ n: f.name, type: f.type, hours: f.hours || '', lat: f.lat, lon: f.lon, map: mapsLink(f.lat, f.lon), ...(foodPhotos(ctx).get(foodKey(f.name)) && { img: foodPhotos(ctx).get(foodKey(f.name)).thumb }) })),
    days: (ctx.weather?.days ?? []).map((d) => ({ date: d.date, code: d.code, text: d.text, max: d.max, min: d.min })),
    // Atsakius „Vienas“ – pasiūlymas rasti kompaniją (savininko programėlė)
    buddy: (({ url, jump } = {}) => (url ? { url, jump } : null))(cfg.projects.find((x) => x.id === 'pasitusinam')),
  };
  if (!data.places.length) return '';
  // Savaitgalio laikraštis (B), „Pritaikyti man“ – 3 klausimai (C), rezultatas – dienos juosta (D). Viską užpildo savaitgalis.js.
  return html`<section class="section plan" id="planas" aria-labelledby="plan-h" hidden>
  <div class="wrap">
    <div class="plan__head">
      <h2 class="h2" id="plan-h" aria-label="Šį savaitgalį Jonavoje">${heartTitle('Šį savaitgalį Jonavoje')}</h2>
      <div class="plan__count" id="plan-count"></div>
    </div>
    <p class="lead plan__lead">Mūsų pasiūlymas – ką pamatyti, kur pavalgyti (tuo metu atidaryta) ir kur nueiti. Arba atsakyk į 3 klausimus – sudėliosime tau.</p>
    <div class="paper" id="plan-paper"></div>
    <p class="plan__btns"><button class="btn btn--primary" type="button" id="plan-go">Pritaikyti man</button></p>
    <div class="plan__ask" id="plan-ask" hidden></div>
    <div class="plan__out" id="plan-out" aria-live="polite"></div>
  </div>
  <script type="application/json" id="plan-data">${raw(JSON.stringify(data).replace(/</g, '\\u003c'))}</script>
</section>`;
}

// Dažniausios renginių temos daugiskaita („Koncertai, kinas, sportas“) – bendrinė „Renginys“ neskaičiuojama
const TOPIC_WORDS = { Sportas: 'sportas', Kinas: 'kinas', Šokiai: 'šokiai', Humoras: 'humoras', Teatras: 'spektakliai', Koncertas: 'koncertai', Paroda: 'parodos' };
export function eventTopics(events, n = 3) {
  const count = new Map();
  for (const e of events) { const w = TOPIC_WORDS[eventKind(e).label]; if (w) count.set(w, (count.get(w) ?? 0) + 1); }
  return capitalize([...count].sort((a, b) => b[1] - a[1]).slice(0, n).map(([w]) => w).join(', '));
}
// „Visi renginiai“: kairėje 3 kitų renginių plakatų puokštė, dešinėje – lapelis „IKI <mėn.> / kiek renginių“
const allEventsLink = (events, agenda) => {
  const posters = events.filter((e) => !agenda.includes(e) && !isLogo(e) && posterOf(e)).slice(0, 3).map(posterOf);
  const last = events.at(-1)?.date;
  const topics = eventTopics(events);
  return html`<a class="weekall" href="${u('/renginiai/')}">
    ${posters.length ? html`<span class="weekall__fan" aria-hidden="true">${posters.map((p) => html`<img src="${p}" alt="" loading="lazy" decoding="async">`)}</span>` : ''}
    <span class="weekall__txt"><b class="weekall__title">Visi renginiai ${last ? html`<span class="sr-only">(${events.length}, iki ${MONTHS_GEN[Number(last.slice(5, 7)) - 1]})</span>` : ''}</b>${topics ? html`<span class="weekall__sub">${topics}</span>` : ''}</span>
    ${last ? html`<span class="weekall__cal" aria-hidden="true"><i>IKI ${day.monthShort(last).toUpperCase()}.</i><b>${events.length}</b></span>` : icon('i-arrow', 'icon weekall__go')}
  </a>`;
};
const MONTHS_GEN = ['sausio', 'vasario', 'kovo', 'balandžio', 'gegužės', 'birželio', 'liepos', 'rugpjūčio', 'rugsėjo', 'spalio', 'lapkričio', 'gruodžio'];

export function home(ctx) {
  const { weather: w, events, places, food, news } = ctx;
  // Iki 9 artimiausių (pirma – šios savaitės): kompiuteryje 3 stulpeliai, planšetėje 8, telefone 6 (CSS)
  const agenda = events.slice(0, 9);
  const featured = HOME_PLACES.map((s) => places.find((p) => p.slug === s)).filter(Boolean);
  const foodPick = [...food].sort((a, b) => Boolean(b.hours) - Boolean(a.hours)).slice(0, 6);
  const h = ctx.hero;
  const [fx, power] = w ? effect(w.now.code) : ['', 1];
  const { bpm, parts } = pulse({ now: ctx.now, events, holidays: ctx.holidays, news: ctx.news, weather: w });

  const body = html`
<section class="hero" data-fx="${fx}" data-fx-power="${power}" data-frost="${w && w.now.temp <= FROST ? 1 : 0}" data-wind="${w ? Math.round(w.now.wind) : 0}" data-phase="${phase(vilnius(ctx.now).hour)}" style="--beat: ${(60 / bpm).toFixed(2)}s">
  <div class="hero__media">${h
    ? html`<img src="${safeUrl(h.src)}" alt="${h.caption || `Jonava, nuotraukos autorius ${h.author}`}" width="${h.w}" height="${h.h}" fetchpriority="high">`
    : html`<img src="${u('/img/hero.webp')}" alt="Jonavos tvenkinys prie Joninių slėnio vasarą" width="1600" height="1200" fetchpriority="high">`}</div>
  ${w ? raw('<canvas class="hero__fx" aria-hidden="true"></canvas>') : ''}
  <div class="hero__corner">
    <button type="button" class="pulse" aria-expanded="false" aria-controls="pulsas" aria-label="Miesto pulsas ${bpm} – kodėl toks?">${ECG}<span class="pulse__bpm">${bpm}</span></button>
    <div class="pulse__tip" id="pulsas" role="tooltip">
      <p class="pulse__title"><span aria-hidden="true">♥</span> Miesto pulsas ${bpm}</p>
      <ul>${parts.map((x) => html`<li><span aria-hidden="true">${x.emoji}</span> ${x.text} <b>${x.value > 0 ? `+${x.value}` : x.value < 0 ? `−${-x.value}` : '±0'}</b></li>`)}</ul>
      <p class="pulse__note">Ramus miestas – 60. Pulsas kas valandą perskaičiuojamas pagal renginius, šventes, naujienas ir orus.</p>
    </div>
  </div>
  <div class="hero__inner wrap">
    <p class="hero__live"><span class="live-dot" aria-hidden="true"></span>Gyvai${ctx.updated ? html` · atnaujinta <time datetime="${ctx.updated.toISOString()}" data-ago>${agoText(ctx.now - ctx.updated)}</time>` : ''}</p>
    <h1 class="hero__title"><span class="sr-only">Jonava</span><span aria-hidden="true">J${HEART}nava</span></h1>
    <div class="hero__pulse">
      <svg class="hero__river" viewBox="0 0 1240 200" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="${RIVER}"/><path class="hero__spark" pathLength="1" d="${RIVER}"/></svg>
    </div>
    <p class="hero__lead">Miestas prie Neries. Ką pamatyti, kas vyksta ir kur pavalgyti – vienoje vietoje, kasdien atnaujinama.</p>
    <div class="hero__actions">
      <a class="btn btn--primary" href="#savaite">Kas vyksta šią savaitę ${icon('i-arrow')}</a>
      <a class="btn btn--ghost" href="${u('/lankytinos-vietos/')}">Ką pamatyti</a>
    </div>
  </div>
  ${w ? html`<aside class="wx" aria-label="Orai Jonavoje">
    <p class="wx__date">${capitalize(day.weekday(ctx.today))}, ${day.long(ctx.today)}</p>
    <div class="wx__now" aria-live="polite">
      ${icon(`w-${w.now.icon}`, 'wx__icon')}
      <p class="wx__temp">${fmtTemp(w.now.temp)}</p>
      <p class="wx__text">${w.now.text}<span>Jaučiasi kaip ${fmtTemp(w.now.feels)} · vėjas ${w.now.wind} m/s</span></p>
    </div>
    ${ctx.river ? riverLine(ctx.river) : ''}
    <ol class="wx__days">${w.days.slice(1, 5).map((d) => {
      const [dfx, dpower] = effect(d.code);
      return html`<li><button type="button" class="wx__day" data-fx="${dfx}" data-fx-power="${dpower}" data-frost="${d.max <= FROST ? 1 : 0}" data-date="${capitalize(day.weekday(d.date))}, ${day.long(d.date)}" data-temp="${fmtTemp(d.max)}" data-text="${d.text}" data-sub="Naktį ${fmtTemp(d.min)}" aria-pressed="false"><span>${day.weekdayShort(d.date)}</span>${icon(`w-${d.icon}`, 'wx__mini')}<span>${fmtTemp(d.max)}<small>${fmtTemp(d.min)}</small></span></button></li>`;
    })}</ol>
    ${fx ? raw('<button type="button" class="wx__toggle" aria-pressed="false" aria-label="Išjungti oro efektą" title="Išjungti oro efektą" hidden></button>') : ''}
  </aside>` : ''}
  <p class="hero__credit">${h ? html`Nuotrauka: ${h.author}` : html`Nuotrauka: <a href="https://commons.wikimedia.org/wiki/File:Jonavos_I_tvenkinys_-_panoramio.jpg"${NEW_TAB}>Aidas U.</a>, CC BY 3.0`}</p>
</section>
${ticker(ctx)}
${w ? raw('<canvas class="page-fx" aria-hidden="true"></canvas>') : ''}

<section class="section wrap week" id="savaite" aria-labelledby="savaite-h">
  <h2 class="h2 week__title" id="savaite-h" aria-label="Šią savaitę Jonavoje">${heartTitle('Šią savaitę Jonavoje')}</h2>
  ${agenda.length ? html`<ol class="agenda">${agenda.map((e) => agendaItem(e, ctx))}</ol>` : empty('Šiuo metu renginių sąraše nėra. Užsukite vėliau.')}
  <div class="week__foot">
    ${allEventsLink(events, agenda)}
  </div>
</section>

${planSection(ctx)}

<section class="section quizband" aria-labelledby="quiz-h">
  <div class="wrap quizband__inner">
    <div>
      <h2 class="h2" id="quiz-h" aria-label="Ar pažįsti Jonavą?">${heartTitle('Ar pažįsti Jonavą?')}</h2>
      <p class="lead">10 klausimų apie miestą: atpažinkite vietas iš nuotraukų ir pasitikrinkite, ką žinote apie Jonavos istoriją.</p>
    </div>
    ${quizFan(places)}
    <div class="quizband__btns"><a class="btn btn--primary" href="${u('/viktorina/')}">Pradėti viktoriną ${icon('i-arrow')}</a>
    ${liveCard()}</div>
  </div>
</section>

${ctx.stats ? statsBand(ctx.stats, ctx.cityRank) : ''}

<section class="section section--tint" aria-labelledby="vietos-h">
  <div class="wrap">
    <div class="shead">
      <h2 class="h2" id="vietos-h">Ką pamatyti</h2>
      <p class="lead">${places.length} vietos: nuo piliakalnių ir parkų iki senosios Kauno gatvės.</p>
    </div>
    <div class="mosaic">${featured.map((p, i) => tile(p, { feature: i === 0 }))}</div>
    <a class="more" href="${u('/lankytinos-vietos/')}">Visos lankytinos vietos ${icon('i-arrow')}</a>
    ${ctx.routes?.length ? html`<a class="more" href="${u('/marsrutai/')}">Pasivaikščiojimo maršrutai <span class="count">${ctx.routes.length}</span> ${icon('i-arrow')}</a>` : ''}
  </div>
</section>

${galleryBand(ctx)}

<section class="section wrap" aria-labelledby="maistas-h">
  <div class="shead">
    <h2 class="h2" id="maistas-h">Kur pavalgyti</h2>
    <p class="lead">Kavinės, restoranai ir greitas maistas. Prie kiekvienos vietos matysite, ar ji dabar atidaryta.</p>
  </div>
  ${foodPick.length ? html`<ul class="foodlist foodlist--home">${foodPick.map(foodRow)}</ul>` : empty('Sąrašas ruošiamas.')}
  <a class="more" href="${u('/kur-pavalgyti/')}">Visos vietos${food.length ? html` <span class="count">${food.length}</span>` : ''} ${icon('i-arrow')}</a>
</section>

<section class="section section--ink" aria-labelledby="naujienos-h">
  <div class="wrap split">
    <div class="split__side">
      <h2 class="h2" id="naujienos-h">Naujienos</h2>
      <p class="lead">Naujausios antraštės iš Jonavos naujienų portalų.</p>
      <a class="more" href="${u('/naujienos/')}">Visos naujienos ${icon('i-arrow')}</a>
      ${news.length > 1 ? html`<div class="newsnav" data-for="pradzios-naujienos">
        <button type="button" class="newsnav__btn" data-dir="-1" aria-label="Ankstesnės naujienos" disabled>${icon('i-arrow')}</button>
        <button type="button" class="newsnav__btn" data-dir="1" aria-label="Kitos naujienos">${icon('i-arrow')}</button>
      </div>` : ''}
    </div>
    ${news.length ? homeNews(news.slice(0, 6), ctx) : empty('Naujienų kol kas nėra.')}
  </div>
</section>

<section class="section wrap" aria-labelledby="zemelapis-h">
  <div class="shead">
    <h2 class="h2" id="zemelapis-h">Žemėlapis</h2>
    <p class="lead">Visos lankytinos vietos viename žemėlapyje. Paspauskite tašką ir sužinokite daugiau.</p>
  </div>
  ${mapBlock(places.map(placePoint), 'Lankytinų vietų žemėlapis')}
</section>`;

  return layout({
    path: '/',
    title: cfg.name,
    description: 'Jonavos gidas: lankytinos vietos, artimiausi renginiai, orai, naujienos ir kur pavalgyti Jonavoje. Atnaujinama kas valandą.',
    body,
    ctx,
    ld: { '@context': 'https://schema.org', '@type': 'WebSite', name: cfg.name, url: `${cfg.siteUrl}/`, inLanguage: 'lt' },
  });
}

// Renginio plakatas: sąraše ir renginio puslapyje tas pats perėjimo vardas, todėl paspaudus jis „išskrenda“ į puslapį
const posterStyle = (e) => `view-transition-name: p-${e.slug}`;
const phBox = (letter) => html`<span class="ph" aria-hidden="true">${river('ph__river')}<span class="ph__letter">${letter}</span></span>`;
const priceLabel = (p = '') => (/nemok/i.test(p) ? 'Nemokamai' : p.replace(/^Nuo /, 'nuo '));
const eventTags = (e, ctx) => [
  e.date <= ctx.weekEnd && 'savaite',
  e.date <= ctx.weekEnd && ['šeštadienis', 'sekmadienis'].includes(day.weekday(e.date)) && 'savaitgalis',
  /\bkino\b|\bfilmas\b/i.test(e.title) && 'kinas',
  /nemok/i.test(e.details?.price ?? '') && 'nemokami',
].filter(Boolean).join('|');

const eventCard = (e, ctx) => {
  const price = priceLabel(e.details?.price);
  return html`<a class="evc" href="${eventHref(e)}" data-tags="${eventTags(e, ctx)}">
  <span class="evc__img${isLogo(e) && posterOf(e) ? ' is-logo' : ''}${vsLogos(e) ? ' is-vs' : ''}">${vsLogos(e) ? vsImgs(vsLogos(e)) : posterOf(e)
    ? html`<img src="${posterOf(e)}" alt="" loading="lazy" decoding="async" style="${posterStyle(e)}">`
    : phBox(e.title.charAt(0))}
    <span class="evc__date"><b>${day.num(e.date)}</b>${day.monthShort(e.date)}</span>
    ${price ? html`<span class="evc__price${price === 'Nemokamai' ? ' is-free' : ''}">${price}</span>` : ''}
  </span>
  <span class="evc__body">
    <span class="evc__when${e.date === ctx.today ? ' is-today' : ''}">${whenLabel(e.date, ctx.today, ctx.tomorrow)}${e.time ? html` · ${e.time}` : ''}</span>
    <span class="evc__title">${e.title}</span>
    ${where(e) ? html`<span class="evc__venue">${icon('i-pin')}${where(e)}</span>` : ''}
  </span>
</a>`;
};

// Prenumerata: webcal:// atidaro telefono kalendorių (iPhone, Mac, Android su kalendoriaus programa), Google – per cid
const ICS = '/renginiai/kalendorius.ics';
const calendarBox = () => {
  const webcal = `${cfg.siteUrl.replace(/^https?:/, 'webcal:')}${ICS}`;
  return html`<section class="calbox" id="kalendorius" aria-labelledby="kal-h">
    <span class="calbox__ico" aria-hidden="true">${icon('i-cal')}</span>
    <div class="calbox__text">
      <h2 class="calbox__title" id="kal-h">Visi renginiai jūsų telefone</h2>
      <p>Užsiprenumeruokite vieną kartą – nauji Jonavos renginiai kalendoriuje atsiras patys.</p>
    </div>
    <p class="calbox__btns">
      <a class="btn btn--primary" href="${webcal}">${icon('i-cal')}Prenumeruoti</a>
      <a class="btn btn--line" href="https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}"${NEW_TAB}>Google kalendorius ${icon('i-ext')}</a>
      <a class="chiplink" href="${u(ICS)}" download>Atsisiųsti failą</a>
    </p>
  </section>`;
};

export function eventsPage(ctx) {
  const { events } = ctx;
  const [first, ...rest] = events;
  const byMonth = new Map();
  for (const e of rest) {
    const m = e.date.slice(0, 7);
    if (!byMonth.has(m)) byMonth.set(m, []);
    byMonth.get(m).push(e);
  }
  const fd = first?.details ?? {};
  const body = html`
${pageHead('Renginiai Jonavoje', 'Koncertai, spektakliai, kinas, parodos ir sportas Jonavoje. Sąrašas atnaujinamas kas valandą.', html`${jkcCredit('plakatai')}${otherCredits(ctx)}`)}
<div class="wrap evpage">
  ${first ? html`<article class="evtop" data-filter-extra="#renginiai" data-tags="${eventTags(first, ctx)}">
    <a class="evtop__img" href="${eventHref(first)}" tabindex="-1" aria-hidden="true">${posterOf(first)
      ? html`<img src="${posterOf(first)}" alt="" decoding="async" style="${posterStyle(first)}">`
      : phBox(first.title.charAt(0))}</a>
    <div class="evtop__text">
      <p class="evtop__kicker"><span class="live-dot"></span>Artimiausias renginys · ${whenLabel(first.date, ctx.today, ctx.tomorrow)}${first.time ? html` ${first.time}` : ''}</p>
      <h2 class="evtop__title"><a href="${eventHref(first)}">${first.title}</a></h2>
      ${fd.about?.[0] ? html`<p class="evtop__about">${clip(fd.about[0], 230)}</p>` : ''}
      <p class="evtop__facts">${icon('i-pin')}${where(first) || eventOrg(first).name}${fd.price ? html` · ${fd.price}` : ''}</p>
      <p class="evtop__btns">
        ${fd.tickets ? html`<a class="btn btn--primary" href="${safeUrl(fd.tickets)}"${NEW_TAB}>Pirkti bilietus ${icon('i-ext')}</a>` : ''}
        <a class="btn btn--line" href="${eventHref(first)}">Plačiau ${icon('i-arrow')}</a>
      </p>
    </div>
  </article>` : empty('Šiuo metu renginių sąraše nėra. Užsukite vėliau arba žiūrėkite jkc.lt.')}
  ${rest.length ? html`<div class="filters" role="group" aria-label="Rodyti renginius" data-filter-for="#renginiai">
    <button type="button" class="chip" aria-pressed="true" data-value="">Visi <span class="count">${events.length}</span></button>
    <button type="button" class="chip" aria-pressed="false" data-value="savaite">Šią savaitę</button>
    <button type="button" class="chip" aria-pressed="false" data-value="savaitgalis">Savaitgalį</button>
    <button type="button" class="chip" aria-pressed="false" data-value="kinas">Kinas</button>
    <button type="button" class="chip" aria-pressed="false" data-value="nemokami">Nemokami</button>
  </div>
  <div id="renginiai" data-attr="tags">
    ${[...byMonth].map(([m, list]) => html`<section class="evmonth" data-group aria-labelledby="m-${m}">
      <h2 class="evmonth__title" id="m-${m}">${day.monthName(`${m}-01`)}</h2>
      <div class="evgrid">${list.map((e) => eventCard(e, ctx))}</div>
    </section>`)}
  </div>
  <p class="empty" id="renginiai-tuscia" hidden>Tokių renginių artimiausiu metu nėra. Pabandykite kitą filtrą.</p>` : ''}
  ${events.length ? calendarBox() : ''}
  <p class="note">Renginių informacija paimta iš <a href="https://www.jkc.lt/renginiai"${NEW_TAB}>jkc.lt</a>. Prieš eidami pasitikrinkite laiką organizatoriaus svetainėje.</p>
</div>`;
  return layout({
    path: '/renginiai/',
    title: 'Renginiai Jonavoje',
    description: 'Artimiausi renginiai Jonavoje: koncertai, spektakliai, kinas ir parodos Jonavos kultūros centre. Sąrašas atnaujinamas kas valandą.',
    body,
    ctx,
    ld: events.length ? { '@context': 'https://schema.org', '@graph': events.map(eventLd) } : null,
  });
}

// „Nėra su kuo eiti?“ – viena tyli eilutė, be logotipo: kur veda (Pasitūsinam), pasako tik širdelės šuolis
const buddy = () => {
  const pr = cfg.projects.find((x) => x.id === 'pasitusinam');
  return pr ? html`<p class="buddy">Nėra su kuo eiti? <a href="${pr.url}" data-jump="${pr.jump}">Rask kompaniją šiam vakarui</a></p>` : '';
};

// ---------- Vienas renginys ----------
export function eventPage(e, ctx) {
  const d = e.details ?? {};
  const org = eventOrg(e);
  const place = org.placeSlug ? ctx.places.find((p) => p.slug === org.placeSlug) : null;
  const nearFood = place ? ctx.food.map((f) => ({ f, d: distanceKm([place.lat, place.lon], [f.lat, f.lon]) }))
    .filter((a) => a.d < 1.5).sort((a, b) => a.d - b.d).slice(0, 4) : [];
  const others = ctx.events.filter((x) => x !== e).slice(0, 3);
  const when = `${capitalize(day.weekday(e.date))}, ${day.long(e.date)}`;
  const body = html`
<article class="evd wrap">
  <div class="evd__grid">
    <div class="evd__main">
      <nav class="crumbs" aria-label="Kelias"><a href="${u('/renginiai/')}">Renginiai</a><span aria-hidden="true">/</span><span>${whenLabel(e.date, ctx.today, ctx.tomorrow)}</span></nav>
      <h1 class="evd__title">${e.title}</h1>
      <p class="evd__when">${when}${e.time ? html` · ${e.time}` : ''}</p>
      ${vsLogos(e) ? html`<div class="evd__vs">${vsImgs(vsLogos(e).slice(0, 1), true)}<span aria-hidden="true">–</span>${vsImgs(vsLogos(e).slice(1), true)}</div>` : posterOf(e) ? html`<img class="evd__img${isLogo(e) ? ' is-logo' : ''}" src="${posterOf(e)}" alt="${e.title}" loading="eager" decoding="async" style="${posterStyle(e)}" data-zoom data-full="${posterOf(e)}" data-cap="${e.title}" role="button" tabindex="0">${lightbox}` : ''}
      ${excerpt(e) ? html`<div class="prose"><p>${excerpt(e)}</p></div>` : ''}
      ${isJkc(e) ? html`<p class="evd__src"><a href="${safeUrl(e.url)}"${NEW_TAB}>Skaityti visą aprašymą – jkc.lt ${icon('i-ext')}</a></p>
      ${jkcCredit(d.image ? 'plakatas' : '')}` : html`${d.imageCredit && posterOf(e) ? html`<p class="srcnote">${vsLogos(e) ? html`Logotipai – ${d.imageCredit} ir ${d.opponent}` : html`${isLogo(e) ? 'Logotipas' : 'Plakatas'} – ${d.imageCredit}`}</p>` : ''}${srcCredit(org)}`}
    </div>
    <aside class="evd__side">
      <dl class="facts">
        <div><dt>Data</dt><dd>${when}</dd></div>
        ${e.time ? html`<div><dt>Laikas</dt><dd>${e.time}</dd></div>` : ''}
        <div><dt>Vieta</dt><dd>${place ? html`<a href="${u(`/lankytinos-vietos/${org.placeSlug}/`)}">${org.name}</a>` : org.name}${isJkc(e) && e.venue ? html`, ${e.venue}` : ''}<br><span class="facts__sub">${org.address}</span></dd></div>
        ${org.organizer ? html`<div><dt>Organizatorius</dt><dd>${org.organizer}</dd></div>` : ''}
        ${d.price ? html`<div><dt>Kaina</dt><dd>${d.price}</dd></div>` : ''}
      </dl>
      ${d.tickets
        ? html`<a class="btn btn--primary btn--block" href="${safeUrl(d.tickets)}"${NEW_TAB}>Pirkti bilietus ${icon('i-ext')}</a>`
        : e.url ? html`<a class="btn btn--primary btn--block" href="${safeUrl(e.url)}"${NEW_TAB}>${/nemok/i.test(d.price ?? '') ? 'Daugiau informacijos' : 'Bilietai ir informacija'} – ${org.site || 'organizatorius'} ${icon('i-ext')}</a>` : ''}
      <a class="btn btn--line btn--block" href="${u(`/renginiai/${e.slug}/renginys.ics`)}" download>${icon('i-cal')} Įsidėti į kalendorių</a>
      ${place ? html`<a class="btn btn--line btn--block" href="${mapsLink(place.lat, place.lon)}"${NEW_TAB}>${icon('i-route')} Kaip nuvykti</a>` : ''}
      ${buddy()}
    </aside>
  </div>
  ${nearFood.length ? html`<section class="section" aria-labelledby="food-near-h">
    <h2 class="h2" id="food-near-h">Pavalgyti netoliese</h2>
    <ul class="nearfood">${nearFood.map(({ f, d: km }) => html`<li><a href="${mapsLink(f.lat, f.lon)}"${NEW_TAB}><span class="nearfood__name">${f.name}</span><span class="nearfood__meta">${f.type} · ${fmtKm(km)}</span></a></li>`)}</ul>
  </section>` : ''}
  ${others.length ? html`<section class="section" aria-labelledby="others-h">
    <h2 class="h2" id="others-h">Kiti renginiai</h2>
    <ol class="agenda">${others.map((x) => agendaItem(x, ctx))}</ol>
  </section>` : ''}
</article>`;
  return layout({
    path: `/renginiai/${e.slug}/`,
    title: `${e.title} – ${day.long(e.date)}`,
    description: d.about?.[0] ? clip(d.about[0], 155) : `${e.title}. ${when}${e.time ? `, ${e.time}` : ''}, ${org.name}.`,
    body,
    ctx,
    ld: { '@context': 'https://schema.org', ...eventLd(e) },
  });
}

// Kalendoriaus failas (.ics): laikas UTC, priminimas prieš 2 val.
// ---------- Kalendorius (.ics) ----------
const icsEsc = (t) => String(t).replace(/[\\,;]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');
const icsTime = (d) => new Date(d).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
// Eilutės ilgesnės nei 75 baitai laužomos (taip reikalauja kalendorių formatas)
const fold = (line) => {
  const out = []; let cur = '';
  for (const ch of line) {
    if (Buffer.byteLength(cur + ch) > 74) { out.push(cur); cur = ' '; }
    cur += ch;
  }
  return [...out, cur].join('\r\n');
};
function vevent(e, ctx, { alarm }) {
  const [start, end] = (e.time || '').split('–').map((t) => t.trim().slice(0, 5));
  const utc = (hm) => icsTime(`${e.date}T${hm}:00${tzOffset(e.date)}`);
  const when = /^\d\d:\d\d$/.test(start ?? '')
    ? [`DTSTART:${utc(start)}`, /^\d\d:\d\d$/.test(end ?? '') ? `DTEND:${utc(end)}` : 'DURATION:PT2H']
    : [`DTSTART;VALUE=DATE:${e.date.replace(/-/g, '')}`];
  return [
    'BEGIN:VEVENT',
    `UID:${e.slug}@${cfg.siteUrl.replace(/^https?:\/\//, '').split('/')[0]}`,
    `DTSTAMP:${ltDate(ctx.now).replace(/-/g, '')}T000000Z`, // dienos pradžia – failas per dieną nesikeičia (tas pats ETag)
    ...when,
    `SUMMARY:${icsEsc(e.title)}`,
    `LOCATION:${icsEsc(`${eventOrg(e).name}${isJkc(e) && e.venue ? `, ${e.venue}` : ''}, ${eventOrg(e).address}`)}`,
    `URL:${cfg.siteUrl}/renginiai/${e.slug}/`,
    // Kaip ir puslapyje – tik trumpa ištrauka ir nuoroda į visą aprašymą jkc.lt (JKC sąlyga)
    ...(excerpt(e) ? [`DESCRIPTION:${icsEsc(`${excerpt(e)}\n\nVisas aprašymas: ${e.url}`)}`] : e.url && !isJkc(e) ? [`DESCRIPTION:${icsEsc(`Bilietai ir informacija: ${e.url}`)}`] : []),
    ...(alarm ? ['BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT2H', `DESCRIPTION:${icsEsc(e.title)}`, 'END:VALARM'] : []),
    'END:VEVENT',
  ];
}
const calendar = (head, events) => ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//${cfg.name}//LT`, 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...head, ...events.flat(), 'END:VCALENDAR']
  .map(fold).join('\r\n') + '\r\n';

// Vienas renginys – su priminimu prieš 2 val.
export const eventIcs = (e, ctx) => calendar([], [vevent(e, ctx, { alarm: true })]);

// Visi renginiai – prenumerata: telefonas pats parsisiunčia naujus (be priminimų, kad netrukdytų)
export const eventsIcs = (ctx) => calendar([
  'X-WR-CALNAME:Jonavos renginiai', `X-WR-CALDESC:Renginiai Jonavos kultūros centre (${cfg.siteUrl.replace(/^https?:\/\//, '')})`, 'X-WR-TIMEZONE:Europe/Vilnius',
  'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H',
], ctx.events.map((e) => vevent(e, ctx, { alarm: false })));

// ---------- Pasivaikščiojimo maršrutai ----------
const fmtMin = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} val.${m % 60 ? ` ${m % 60} min` : ''}`);
const routeFacts = (r) => `${fmtKm(r.km)} · ${fmtMin(r.minutes)} · ${r.stops.length} vietos`;
const routeHref = (r) => u(`/marsrutai/${r.slug}/`);
// Google Maps pėsčiųjų kelias per visas vietas iš eilės
const walkLink = (r) => {
  const ll = (p) => `${p.lat},${p.lon}`;
  const [first, ...rest] = r.stops, last = rest.pop();
  return `https://www.google.com/maps/dir/?api=1&origin=${ll(first)}&destination=${ll(last)}&waypoints=${rest.map(ll).join('%7C')}&travelmode=walking`;
};
const routeCard = (r) => html`<a class="route" href="${routeHref(r)}">
  <span class="route__imgs" aria-hidden="true">${r.stops.filter((p) => p.image).slice(0, 3).map((p) => html`<img src="${placeImg(p.image, true)}" alt="" width="${p.image.w ?? 960}" height="${p.image.h ?? 720}" loading="lazy" decoding="async">`)}</span>
  <span class="route__text">
    <span class="route__facts">${icon('i-route')}${routeFacts(r)}</span>
    <span class="route__name">${r.name}</span>
    <span class="route__lead">${r.lead}</span>
  </span>
</a>`;

// ---------- Viktorina „Ar pažįsti Jonavą?“ ----------
export function quizPage(ctx) {
  const name = new Map(ctx.places.map((p) => [p.slug, p.name]));
  const data = {
    facts: ctx.facts.map((f) => ({ ...f, href: u(`/lankytinos-vietos/${f.place}/`), pn: name.get(f.place) ?? '' })),
    places: ctx.places.map((p) => ({ n: p.name, img: p.image ? placeImg(p.image, true) : '', href: u(`/lankytinos-vietos/${p.slug}/`), lead: p.lead })),
    people: ctx.stats?.gyventojaiMieste ? { year: ctx.stats.gyventojaiMieste.year, value: ctx.stats.gyventojaiMieste.value } : null,
  };
  const body = html`
${pageHead('Ar pažįsti Jonavą?', '10 klausimų apie miestą: atpažinkite vietas iš nuotraukų ir pasitikrinkite, ką žinote apie Jonavos istoriją. Klausimai kaskart kiti.')}
<div class="wrap quiz" id="quiz">
  <div class="quiz__start">
    ${quizFan(ctx.places)}
    <div class="quizband__btns">
    <button class="btn btn--primary" type="button" id="quiz-go">Pradėti</button>
    ${liveCard()}
    </div>
  </div>
  <noscript><p class="note">Viktorinai reikia JavaScript.</p></noscript>
  <div class="quiz__box" id="quiz-box" aria-live="polite"></div>
  <script type="application/json" id="quiz-data">${raw(JSON.stringify(data).replace(/</g, '\\u003c'))}</script>
</div>`;
  return layout({ path: '/viktorina/', title: 'Ar pažįsti Jonavą? Viktorina', description: 'Viktorina apie Jonavą: 10 klausimų su nuotraukomis apie miesto vietas ir istoriją.', body, ctx });
}

export function routesPage(ctx) {
  const body = html`
${pageHead('Pasivaikščiojimo maršrutai', 'Pasirinkite maršrutą ir eikite: vietos sudėliotos iš eilės, su atstumais ir laiku. Kelią pėsčiomis parodys Google Maps.')}
<div class="wrap"><div class="routes">${ctx.routes.map(routeCard)}</div></div>`;
  return layout({ path: '/marsrutai/', title: 'Pasivaikščiojimo maršrutai Jonavoje', description: 'Pasivaikščiojimo maršrutai po Jonavą: senamiestis, Joninių slėnis, Laukagalių piliakalnis. Su žemėlapiu, atstumais ir laiku.', body, ctx });
}

export function routePage(r, ctx) {
  const points = r.stops.map((p, i) => ({ ...placePoint(p), i: i + 1 }));
  const others = ctx.routes.filter((x) => x.slug !== r.slug);
  const body = html`
<nav class="crumbs wrap" aria-label="Kelias"><a href="${u('/lankytinos-vietos/')}">Ką pamatyti</a> / <a href="${u('/marsrutai/')}">Maršrutai</a></nav>
${pageHead(r.name, r.lead, html`<p class="rfacts">${icon('i-route')}${routeFacts(r)}</p>
  <p class="rbtns"><a class="btn btn--primary" href="${walkLink(r)}"${NEW_TAB}>Eiti su Google Maps ${icon('i-ext')}</a></p>`)}
<div class="wrap rpage">
  <div class="map map--route" data-route data-points="${JSON.stringify(points)}" role="region" aria-label="Maršruto žemėlapis: ${r.name}">
    <noscript><p class="map__fallback">Žemėlapiui reikia JavaScript.</p></noscript>
  </div>
  <ol class="stops">${r.stops.map((p, i) => html`<li class="stop">
    <span class="stop__num" aria-hidden="true">${i + 1}</span>
    <a class="stop__img" href="${u(`/lankytinos-vietos/${p.slug}/`)}" tabindex="-1" aria-hidden="true">${placeVisual(p, '160px')}</a>
    <div class="stop__text">
      <h2 class="stop__name"><a href="${u(`/lankytinos-vietos/${p.slug}/`)}">${p.name}</a></h2>
      <p class="stop__cat">${p.category}</p>
      <p class="stop__lead">${p.lead}</p>
    </div>
    ${r.legs[i] ? html`<p class="stop__leg">${icon('i-arrow')}Iki kitos vietos ${fmtKm(r.legs[i])}, ~${Math.max(1, Math.round(r.legs[i] / 4.5 * 60))} min</p>` : ''}
  </li>`)}</ol>
  <p class="note">Atstumai apytiksliai (pagal tiesią liniją ir gatvių vingius). Tikslų kelią pėsčiomis rodo „Eiti su Google Maps“.</p>
  ${others.length ? html`<section class="section" aria-labelledby="more-h"><h2 class="h2" id="more-h">Kiti maršrutai</h2><div class="routes">${others.map(routeCard)}</div></section>` : ''}
</div>`;
  return layout({ path: `/marsrutai/${r.slug}/`, title: r.name, description: `${r.lead} ${routeFacts(r)}.`, body, ctx });
}

export function placesPage(ctx) {
  const cats = [...new Set(ctx.places.map((p) => p.category))];
  const body = html`
${pageHead('Ką pamatyti Jonavoje', `${ctx.places.length} lankytinos vietos mieste ir netoli jo. Kiekviena turi aprašymą, adresą ir žemėlapį.`)}
<div class="wrap">
  <div class="filters" role="group" aria-label="Rodyti pagal tipą" data-filter-for="#vietos">
    <button type="button" class="chip" aria-pressed="true" data-value="">Visos</button>
    ${cats.map((c) => html`<button type="button" class="chip" aria-pressed="false" data-value="${c}">${c}</button>`)}
  </div>
  <div class="mosaic mosaic--all" id="vietos" data-attr="cat">${ctx.places.map((p, i) => tile(p, { feature: i === 0 }))}</div>
  ${ctx.routes?.length ? html`<section class="section" aria-labelledby="routes-h">
    <h2 class="h2" id="routes-h">Pasivaikščiojimo maršrutai</h2>
    <div class="routes">${ctx.routes.map(routeCard)}</div>
  </section>` : ''}
  <section class="section" aria-labelledby="map-h">
    <h2 class="h2" id="map-h">Visos vietos žemėlapyje</h2>
    ${mapBlock(ctx.places.map(placePoint), 'Lankytinų vietų žemėlapis')}
  </section>
</div>`;
  return layout({
    path: '/lankytinos-vietos/',
    title: 'Ką pamatyti Jonavoje',
    description: 'Lankytinos vietos Jonavoje: Joninių slėnis, krašto muziejus, Kauno gatvė, Šv. Jokūbo bažnyčia, piliakalniai ir parkai.',
    body,
    ctx,
  });
}

export function placePage(p, ctx) {
  const center = cfg.center;
  const near = ctx.places.filter((x) => x.slug !== p.slug)
    .map((x) => ({ x, d: distanceKm([p.lat, p.lon], [x.lat, x.lon]) })).sort((a, b) => a.d - b.d).slice(0, 3);
  const nearFood = ctx.food.map((f) => ({ f, d: distanceKm([p.lat, p.lon], [f.lat, f.lon]) }))
    .filter((a) => a.d < 3).sort((a, b) => a.d - b.d).slice(0, 4);
  const fromCenter = distanceKm(center, [p.lat, p.lon]);
  const body = html`
<article class="place">
  <div class="place__hero${p.image ? '' : ' place__hero--ph'}"${p.image ? html` data-zoom data-full="${placeImg(p.image)}" data-w="${p.image.w ?? 960}" data-h="${p.image.h ?? 720}" data-cap="${p.name} · Nuotr. ${p.image.author}" role="button" tabindex="0" aria-label="Didinti nuotrauką: ${p.name}"` : ''}>
    ${placeVisual(p, '100vw', true)}
  </div>
  ${p.image ? lightbox : ''}
  <div class="wrap place__grid">
    <div class="place__main">
      <nav class="crumbs" aria-label="Kelias"><a href="${u('/lankytinos-vietos/')}">Ką pamatyti</a><span aria-hidden="true">/</span><span>${p.category}</span></nav>
      <h1 class="place__title">${p.name}</h1>
      <p class="place__lead">${p.lead}</p>
      ${credit(p.image)}
      <div class="prose">${p.body.map((t) => html`<p>${t}</p>`)}</div>
      ${p.tips?.length ? html`<aside class="tips" aria-label="Patarimai"><h2>Patarimai</h2><ul>${p.tips.map((t) => html`<li>${t}</li>`)}</ul></aside>` : ''}
    </div>
    <aside class="place__side">
      <dl class="facts">
        <div><dt>Adresas</dt><dd>${p.address}</dd></div>
        <div><dt>Nuo centro</dt><dd>${fmtKm(fromCenter)}</dd></div>
        <div><dt>Tipas</dt><dd>${p.category}</dd></div>
      </dl>
      <a class="btn btn--primary btn--block" href="${mapsLink(p.lat, p.lon)}"${NEW_TAB}>${icon('i-route')} Kaip nuvykti</a>
      ${mapBlock([placePoint(p)], `${p.name} žemėlapyje`)}
    </aside>
  </div>
  ${nearFood.length ? html`<section class="section wrap" aria-labelledby="food-near-h">
    <h2 class="h2" id="food-near-h">Pavalgyti netoliese</h2>
    <ul class="nearfood">${nearFood.map(({ f, d }) => html`<li><a href="${mapsLink(f.lat, f.lon)}"${NEW_TAB}><span class="nearfood__name">${f.name}</span><span class="nearfood__meta">${f.type} · ${fmtKm(d)}</span></a></li>`)}</ul>
  </section>` : ''}
  <section class="section section--tint" aria-labelledby="near-h">
    <div class="wrap">
      <h2 class="h2" id="near-h">Netoliese</h2>
      <div class="mosaic mosaic--three">${near.map(({ x }) => tile(x))}</div>
    </div>
  </section>
</article>`;
  return layout({
    path: `/lankytinos-vietos/${p.slug}/`,
    title: `${p.name}, Jonava`,
    description: p.lead,
    body,
    ctx,
    image: p.image ? placeImgAbs(p.image) : null,
    ld: {
      '@context': 'https://schema.org',
      '@type': 'TouristAttraction',
      name: p.name,
      description: p.lead,
      geo: { '@type': 'GeoCoordinates', latitude: p.lat, longitude: p.lon },
      address: { '@type': 'PostalAddress', streetAddress: p.address, addressCountry: 'LT' },
      ...(p.image ? { image: placeImgAbs(p.image) } : {}),
    },
  });
}

// Kavinių tipai: spalva ir piešinukas (nuotraukų OpenStreetMap neduoda)
const FOOD_TYPES = {
  'Kavinė': { plural: 'Kavinės', c: '#e9c58f', k: '#4a2c05', d: 'M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5c0 1.2 1 1.3 1 2.5M11.5 3.5c0 1.2 1 1.3 1 2.5' },
  'Restoranas': { plural: 'Restoranai', c: '#bcd7d3', k: '#0f3d42', d: 'M7 3v7a2 2 0 0 0 4 0V3M9 10v11M17 21V3c-2 1.5-3 4-3 7h3' },
  'Greitas maistas': { plural: 'Greitas maistas', c: '#f0b9a0', k: '#4f1f0b', d: 'M4.5 11a7.5 6 0 0 1 15 0zM4 14h16M5 17h14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z' },
  'Baras': { plural: 'Barai', c: '#c9c3e6', k: '#231c4a', d: 'M6 4h12l-1.5 7a4.5 4.5 0 0 1-9 0zM12 15.5V20M8.5 20h7M6.6 7.5h10.8' },
};
const foodType = (t) => FOOD_TYPES[t] ?? FOOD_TYPES.Restoranas;
const foodIcon = (t) => html`<span class="fdico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${foodType(t).d}"/></svg></span>`;
const foodVars = (t) => `--c: ${foodType(t).c}; --k: ${foodType(t).k}`;

// Kortelės viršus: nuotrauka iš valdymo panelės (paspaudus – per visą ekraną), o be jos – žemėlapio gabalėlis su tašku.
// Žemėlapis – 3×2 OpenStreetMap kvadratėliai (17 mastelis), pastumti taip, kad vieta būtų per vidurį.
const TILE = 256, ZOOM = 17;
const tilePos = (lat, lon) => {
  const n = 2 ** ZOOM, r = (lat * Math.PI) / 180;
  return { x: ((lon + 180) / 360) * n, y: ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n };
};
const foodMap = (f) => {
  if (!Number.isFinite(f.lat) || !Number.isFinite(f.lon)) return '';
  const { x, y } = tilePos(f.lat, f.lon);
  const x0 = Math.floor(x) - 1, y0 = Math.floor(y - 0.5);
  const tiles = [0, 1].flatMap((j) => [0, 1, 2].map((i) => `https://tile.openstreetmap.org/${ZOOM}/${x0 + i}/${y0 + j}.png`));
  const left = Math.round((x - x0) * TILE), top = Math.round((y - y0) * TILE);
  return html`<a class="fdc__map" href="${mapsLink(f.lat, f.lon)}"${NEW_TAB} tabindex="-1" aria-hidden="true">
    <span class="fdc__tiles" style="left: calc(50% - ${left}px); top: calc(50% - ${top}px)">${tiles.map((src) => html`<img src="${src}" alt="" width="256" height="256" loading="lazy" decoding="async">`)}</span>
    <span class="fdc__pin"></span>
  </a>`;
};
const foodPhoto = (f, p) => html`<figure class="fdc__ph" data-zoom data-full="${photoUrl(p.src)}" data-w="${p.w}" data-h="${p.h}" data-cap="${p.caption || f.name} · Nuotr. ${p.author}" role="button" tabindex="0" aria-label="Didinti nuotrauką: ${f.name}">
    <img src="${photoUrl(p.thumb)}" alt="${p.caption || f.name}" loading="lazy" decoding="async">
    <figcaption>Nuotr. ${p.author}</figcaption>
  </figure>`;

const foodCard = (f, photo) => {
  const rules = parseHours(f.hours);
  const c = cuisine(f.cuisine);
  return html`<article class="fdc" data-type="${f.type}"${f.hours && rules ? html` data-hours="${f.hours}"` : ''} style="${foodVars(f.type)}">
  ${photo ? foodPhoto(f, photo) : foodMap(f)}
  <p class="fdc__top">${foodIcon(f.type)}<span class="fdc__type">${f.type}</span><span class="badge" data-short hidden></span></p>
  <h3 class="fdc__name">${f.name}</h3>
  ${c ? html`<p class="fdc__cuisine">${capitalize(c)}</p>` : ''}
  <p class="fdc__line">${icon('i-clock')}<span>${rules ? formatHours(rules) : 'Darbo laikas nenurodytas'}</span></p>
  ${f.address ? html`<p class="fdc__line">${icon('i-pin')}<span>${f.address}</span></p>` : ''}
  <p class="fdc__btns">
    <a class="chiplink" href="${mapsLink(f.lat, f.lon)}"${NEW_TAB}>${icon('i-route')}Kaip nuvykti</a>
    ${f.website ? html`<a class="chiplink" href="${safeUrl(f.website)}"${NEW_TAB}>${icon('i-ext')}Svetainė</a>` : ''}
  </p>
</article>`;
};

// Naujausia panelėje vietai priskirta nuotrauka (vietos raktas → nuotrauka)
const foodPhotos = (ctx) => {
  if (!ctx._placePhotos) {
    ctx._placePhotos = new Map();
    for (const p of ctx.gallery?.photos ?? []) if (p.place && !ctx._placePhotos.has(p.place)) ctx._placePhotos.set(p.place, p);
  }
  return ctx._placePhotos;
};

export function foodPage(ctx) {
  const types = Object.keys(FOOD_TYPES).filter((t) => ctx.food.some((f) => f.type === t));
  const photos = foodPhotos(ctx);
  const photoOf = (f) => photos.get(foodKey(f.name));
  const body = html`
${pageHead('Kur pavalgyti Jonavoje', 'Kavinės, restoranai, barai ir greitas maistas. Ženkliukas rodo, ar vieta dabar atidaryta.')}
<div class="wrap">
  <div class="filters" role="group" aria-label="Rodyti pagal tipą" data-filter-for="#maistas">
    <button type="button" class="chip" aria-pressed="true" data-value="">Visos <span class="count">${ctx.food.length}</span></button>
    ${types.map((t) => html`<button type="button" class="chip chip--type" aria-pressed="false" data-value="${t}" style="${foodVars(t)}">${foodIcon(t)}${FOOD_TYPES[t].plural} <span class="count">${ctx.food.filter((f) => f.type === t).length}</span></button>`)}
    <label class="switch"><input type="checkbox" id="tik-atidaryta"><span>Tik dabar atidaryta</span></label>
  </div>
  <p class="fdnow" id="atidaryta-dabar" hidden><span class="live-dot"></span><span></span></p>
  <h2 class="sr-only">Visos vietos</h2>
  ${ctx.food.length ? html`<div class="fdgrid" id="maistas" data-attr="type">${ctx.food.map((f) => foodCard(f, photoOf(f)))}</div>` : empty('Sąrašas ruošiamas. Užsukite vėliau.')}
  ${ctx.food.some(photoOf) ? lightbox : ''}
  <p class="empty" id="maistas-tuscia" hidden>Pagal pasirinktus filtrus vietų nėra. Pabandykite kitą tipą.</p>
  <p class="note">Žemėlapiai: <a href="https://www.openstreetmap.org/copyright"${NEW_TAB}>© OpenStreetMap</a> bendraautoriai. Duomenys iš <a href="https://www.openstreetmap.org"${NEW_TAB}>OpenStreetMap</a>. Juos pildo savanoriai, todėl darbo laikas gali būti netikslus. Radote klaidą? Pataisyti galite openstreetmap.org.</p>
  ${ctx.food.length ? html`<section class="section" aria-labelledby="fmap-h">
    <h2 class="h2" id="fmap-h">Žemėlapyje</h2>
    ${mapBlock(ctx.food.map((f) => ({ n: f.name, lat: f.lat, lon: f.lon, url: mapsLink(f.lat, f.lon), food: 1 })), 'Kavinių ir restoranų žemėlapis')}
  </section>` : ''}
</div>`;
  return layout({
    path: '/kur-pavalgyti/',
    title: 'Kur pavalgyti Jonavoje',
    description: 'Kavinės, restoranai, barai ir greitas maistas Jonavoje su darbo laiku ir žemėlapiu.',
    body,
    ctx,
  });
}

// Portalų nuotraukų nerodome (tai žurnalistų darbas). Mūsų vietos nuotrauka rodoma TIK jei naujienoje ta vieta
// minima – kitaip prie naujienos atsitiktinė nuotrauka klaidintų (pvz., triatlonas prie žinios apie gydytojus).
// Visais kitais atvejais – temos kortelė: spalva, ženkliukas ir upės linija.
const stems = (name) => name.toLowerCase().split(/[^a-ząčęėįšųūž]+/).filter((w) => w.length >= 4 && !w.startsWith('jonav')).map((w) => w.slice(0, Math.max(4, w.length - 2)));
const hash = (str) => [...str].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
function newsPictures(ctx) {
  const places = ctx.places.filter((p) => p.image).map((p) => ({ src: placeImg(p.image), credit: p.image.license ? `${p.image.author}, ${p.image.license}` : p.image.author, stems: stems(p.name) }));
  // Panelėje pažymėtos „Naujienų tema“ nuotraukos (pvz., ligoninė – „Sveikata“)
  const byTopic = new Map();
  const withKeywords = [];
  for (const ph of ctx.newsPhotos ?? (ctx.gallery?.photos ?? []).filter((x) => x.news)) {
    const pic = { src: photoUrl(ph.thumb), credit: ph.author };
    // Su raktažodžiais – tik kai jie sutampa (alkotesteris tinka girtumui, ne vagystei); be jų – bendra temos nuotrauka
    if (ph.keywords?.length) { withKeywords.push({ ...pic, keywords: ph.keywords }); continue; }
    if (!byTopic.has(ph.news)) byTopic.set(ph.news, []);
    byTopic.get(ph.news).push(pic);
  }
  let prev = null;
  return (n) => {
    const text = `${n.title} ${n.summary ?? ''}`.toLowerCase();
    // 1. Minima vieta – tos vietos nuotrauka
    let pic = places.find((p) => p.stems.length && p.stems.every((st) => text.includes(st))) ?? null;
    // 2. Antraštėje ar ištraukoje – iliustracijos raktažodis (pvz., „girtas“ → alkotesteris, „greitoji“ → greitosios automobilis)
    if (!pic) {
      const k = pickIllustration(text, withKeywords, n.url ?? n.title);
      if (k) pic = { src: k.src, credit: k.credit };
    }
    // 3. Kitaip – tos temos nuotrauka (pastovi pagal naujienos adresą, gretimos nesikartoja)
    const pool = pic ? null : byTopic.get(newsTopic(n).slug);
    if (pool?.length) {
      let i = hash(n.url ?? n.title) % pool.length;
      if (pool[i] === prev && pool.length > 1) i = (i + 1) % pool.length;
      pic = pool[i];
    }
    // 4. Nieko – temos kortelė
    prev = pic;
    return pic;
  };
}
export { newsTopic };
const topicTile = (n) => {
  const t = newsTopic(n);
  return html`<span class="ntile" style="--c: ${t.color}" data-tema="${t.label}"><span class="ntile__label">${t.label}</span><span class="ntile__icon" aria-hidden="true">${t.emoji}</span>${river('ntile__river')}</span>`;
};
const newsImg = (n, pic) => (pic
  ? html`<img src="${pic.src}" alt="" loading="lazy" decoding="async"><span class="nwill">Iliustracija · ${pic.credit}</span>`
  : topicTile(n));

// Pradžios naujienos: mūsų nuotrauka („Iliustracija“) + antraštė. Telefone – sąrašas su nuotrauka kairėje,
// kompiuteryje – kortelės, kurias galima slinkti į šoną (rodyklėmis ← →).
function homeNews(list, ctx) {
  const pick = newsPictures(ctx);
  return html`<ul class="newslist newslist--pics" id="pradzios-naujienos">${list.map((n, i) => {
    const pic = pick(n);
    return html`<li class="news${i === 0 ? ' news--big' : ''}">
  <a href="${safeUrl(n.url)}"${NEW_TAB}>
    <span class="news__img">${pic ? html`<img src="${pic.src}" alt="" loading="lazy" decoding="async">` : topicTile(n)}</span>
    <span class="news__meta">${n.source} · ${relative(n.date, ctx.now, n)}</span>
    <span class="news__title">${n.title}</span>
    ${i === 0 && n.summary ? html`<span class="news__sum">${n.summary}</span>` : ''}
    ${pic ? html`<span class="news__ill">Iliustracija · ${pic.credit}</span>` : ''}
  </a>
</li>`;
  })}</ul>`;
}

export function newsPage(ctx) {
  const [lead, ...rest] = ctx.news;
  const sources = [...new Set(rest.map((n) => n.source))];
  const pick = newsPictures(ctx);
  const body = html`
${pageHead('Jonavos naujienos', 'Naujausios žinios iš vietos portalų. Visas straipsnis atsidaro naujame skirtuke.')}
<div class="wrap">
  ${lead ? html`<a class="nwlead" data-filter-extra="#naujienos" data-src="${lead.source}" href="${safeUrl(lead.url)}"${NEW_TAB}>
    <span class="nwlead__img">${newsImg(lead, pick(lead))}</span>
    <span class="nwlead__text">
      <span class="nwsrc">${lead.source} · ${relative(lead.date, ctx.now, lead)}</span>
      <span class="nwlead__title">${lead.title}</span>
      ${lead.summary ? html`<span class="nwlead__sum">${lead.summary}</span>` : ''}
      <span class="nwmore">Skaityti ${icon('i-ext')}</span>
    </span>
  </a>` : empty('Naujienų kol kas nėra. Užsukite vėliau.')}
  ${rest.length ? html`${sources.length > 1 ? html`<div class="filters" role="group" aria-label="Rodyti pagal šaltinį" data-filter-for="#naujienos">
    <button type="button" class="chip" aria-pressed="true" data-value="">Visos</button>
    ${sources.map((x) => html`<button type="button" class="chip" aria-pressed="false" data-value="${x}">${x}</button>`)}
  </div>` : ''}
  <ul class="nwgrid" id="naujienos" data-attr="src">${rest.map((n) => html`<li data-src="${n.source}">
    <a class="nwc" href="${safeUrl(n.url)}"${NEW_TAB}>
      <span class="nwc__img">${newsImg(n, pick(n))}</span>
      <span class="nwc__body"><span class="nwsrc">${n.source} · ${relative(n.date, ctx.now, n)}</span><span class="nwc__title">${n.title}</span></span>
    </a>
  </li>`)}</ul>` : ''}
</div>`;
  return layout({
    path: '/naujienos/',
    title: 'Jonavos naujienos',
    description: 'Naujausios Jonavos naujienos iš vietos portalų „Jonavos žinios“ ir „Jonavos naujienos“.',
    body,
    ctx,
  });
}

// ---------- Programėlė (PWA) ----------
export const manifest = () => JSON.stringify({
  name: 'Jonava – miesto gidas',
  short_name: 'Jonava',
  description: 'Renginiai, lankytinos vietos, kavinės, naujienos ir orai Jonavoje.',
  lang: 'lt',
  dir: 'ltr',
  start_url: u('/?is=programeles'),
  scope: u('/'),
  id: u('/'),
  display: 'standalone',
  background_color: '#0f2a2e',
  theme_color: '#0f2a2e',
  categories: ['travel', 'news', 'lifestyle'],
  icons: [
    { src: u('/img/icons/icon-192.png'), sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: u('/img/icons/icon-512.png'), sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: u('/img/icons/maskable-512.png'), sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
  shortcuts: [
    { name: 'Renginiai', url: u('/renginiai/'), icons: [{ src: u('/img/icons/icon-192.png'), sizes: '192x192' }] },
    { name: 'Kur pavalgyti', url: u('/kur-pavalgyti/'), icons: [{ src: u('/img/icons/icon-192.png'), sizes: '192x192' }] },
  ],
}, null, 2);

export const TOPICS = [
  ['renginiai', '🎭', 'Rytojaus renginiai', 'Vakare, apie 18 val., jei rytoj Jonavoje vyks renginių.'],
  ['sventes', '🎉', 'Artėjanti šventė', 'Likus 3 dienoms iki Joninių, Kalėdų ir kitų švenčių.'],
  ['orai', '⚠️', 'Orų perspėjimai', 'Tik ypatingais atvejais: rytoj labai šalta ar karšta, perkūnija, lijundra, pūga.'],
  ['pulsas', '♥', 'Miesto pulso šuolis', 'Kai Jonavos pulsas pakyla iki 85 ir daugiau – mieste verda gyvenimas.'],
];

export function appPage(ctx) {
  const body = html`${pageHead('Programėlė ir pranešimai', 'Jonava jūsų telefone: atsidaro vienu paspaudimu ir praneša, kas įdomaus vyksta mieste.')}
<section class="appx wrap">
  <div class="appx__card" id="diegti">
    <h2>📱 Įsidiegti programėlę</h2>
    <p>Jonavos ženkliukas atsiras telefono ekrane. Atsidarys visu ekranu, be naršyklės juostos, o be interneto parodys paskutinius matytus puslapius.</p>
    <p class="appx__state" data-install-state hidden></p>
    <p><button class="btn btn--primary" type="button" data-install hidden>Įsidiegti programėlę</button></p>
    <div class="appx__how" data-install-how>
      <h3>Kaip įsidiegti</h3>
      <ul>
        <li><b>Android (Chrome):</b> meniu ⋮ → „Įdiegti programą“ arba „Pridėti prie pradžios ekrano“.</li>
        <li><b>iPhone (Safari):</b> mygtukas „Bendrinti“ (kvadratėlis su rodykle) → „Į pradžios ekraną“.</li>
        <li><b>Kompiuteryje (Chrome, Edge):</b> adreso juostos dešinėje – ženkliukas „Įdiegti“.</li>
      </ul>
    </div>
  </div>
  <form class="appx__card" id="pranesimai" data-api="${cfg.pushApi}">
    <h2>🔔 Pranešimai</h2>
    <p>Ne daugiau kaip vienas pranešimas per dieną (orų perspėjimai – tik ypatingais atvejais). Pasirinkite, ką norite gauti:</p>
    <fieldset class="appx__topics">
      <legend class="sr-only">Pranešimų temos</legend>
      ${TOPICS.map(([id, emoji, title, about]) => html`<label class="appx__topic"><input type="checkbox" name="temos" value="${id}" checked><span><b><span aria-hidden="true">${emoji}</span> ${title}</b><small>${about}</small></span></label>`)}
    </fieldset>
    <p class="appx__state" data-push-state role="status" aria-live="polite">Pranešimai šiame įrenginyje išjungti.</p>
    <div class="appx__actions">
      <button class="btn btn--primary" type="submit" data-push-on>Įjungti pranešimus</button>
      <button class="btn btn--line" type="button" data-push-off hidden>Išjungti pranešimus</button>
    </div>
    <p class="appx__note">Nesaugome jokių asmens duomenų – tik anoniminį telefono pranešimų adresą. Išjungus pranešimus jis ištrinamas. Išjungti galima ir tiesiai iš pranešimo – mygtuku „Išjungti pranešimus“.</p>
  </form>
</section>`;
  return layout({ path: '/programele/', title: 'Programėlė ir pranešimai', description: 'Įsidiekite Jonavos gidą į telefoną ir gaukite pranešimus apie renginius, šventes ir orus.', body, ctx });
}

export function offlinePage(ctx) {
  const body = html`${pageHead('Nėra interneto', 'Šio puslapio dar neatsidarėte be interneto. Kai ryšys grįš – viskas veiks kaip įprastai.', html`<p><a class="btn btn--primary" href="${u('/')}">Į pradžią ${icon('i-arrow')}</a></p>`)}`;
  return layout({ path: '/neprisijungus.html', title: 'Nėra interneto', description: 'Nėra interneto ryšio.', body, ctx });
}

export function notFound(ctx) {
  const body = html`${pageHead('Puslapis nerastas', 'Tokio puslapio nėra. Gal jis buvo perkeltas?', html`<p><a class="btn btn--primary" href="${u('/')}">Grįžti į pradžią ${icon('i-arrow')}</a></p>`)}`;
  return layout({ path: '/404.html', title: 'Puslapis nerastas', description: 'Puslapis nerastas.', body, ctx });
}
