// Panelės ir viešos formos puslapiai. Viskas, kas įterpiama per ${}, užkoduojama.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { ALL_TOPICS } from '../../src/temos.js';
import { html, raw } from '../../src/html.js';

const S = '/valdymas/static';
// Turinio atspaudas: pasikeitus failui keičiasi adresas, todėl naršyklės podėlis netrukdo
const V = (f) => createHash('sha256').update(readFileSync(new URL(`../public/${f}`, import.meta.url))).digest('hex').slice(0, 10);
const ASSET = { css: V('panele.css'), js: V('panele.js') };

function shell({ title, body, bodyClass = '', turnstile = false }) {
  return String(html`<!DOCTYPE html>
<html lang="lt">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${title} · Jonavos gidas</title>
<link rel="icon" href="${S}/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${S}/panele.css?v=${ASSET.css}">
${turnstile ? raw('<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>') : ''}
<script src="${S}/panele.js?v=${ASSET.js}" defer></script>
</head>
<body class="${bodyClass}">
${body}
</body>
</html>`);
}

const csrfField = (csrf) => html`<input type="hidden" name="_csrf" value="${csrf}">`;
const notice = (msg, kind = 'ok') => (msg ? html`<p class="notice notice--${kind}" role="${kind === 'error' ? 'alert' : 'status'}">${msg}</p>` : '');
const themeOptions = (themes, selected) => themes.map((t) => html`<option value="${t.id}"${String(t.id) === String(selected) ? raw(' selected') : ''}>${t.pavadinimas}</option>`);

// ---------- Panelė ----------
const NAV = [
  ['/valdymas/ikelti', 'Įkelti'],
  ['/valdymas/nuotraukos', 'Nuotraukos'],
  ['/valdymas/pradzia', 'Pradžios nuotrauka'],
  ['/valdymas/iliustracijos', 'Iliustracijos'],
  ['/valdymas/vietos', 'Vietos'],
  ['/valdymas/renginiai', 'Renginiai'],
  ['/valdymas/temos', 'Temos'],
  ['/valdymas/vartotojai', 'Vartotojai', 'savininkas'],
  ['/valdymas/slaptazodis', 'Slaptažodis'],
];

// Svetainės adresas mygtukui „Į svetainę“ (nustatoma paleidžiant panelę)
let SITE = '/';
export const setSite = (url) => { SITE = url ? `${String(url).replace(/\/$/, '')}/` : '/'; };

export function panel({ title, user, path, body, ok, error }) {
  return shell({
    title,
    bodyClass: 'panel',
    body: html`<header class="bar">
  <a class="bar__brand" href="/valdymas/">Jonavos gidas <span>valdymas</span></a>
  <button class="bar__menu" type="button" aria-expanded="false" aria-controls="meniu">Meniu</button>
  <nav id="meniu" aria-label="Valdymo meniu"><ul><li><a href="/valdymas/"${path === '/valdymas/' ? raw(' aria-current="page"') : ''}>Pradžia</a></li>${NAV.filter(([, , role]) => !role || user.role === role).map(([href, label]) => html`<li><a href="${href}"${path === href ? raw(' aria-current="page"') : ''}>${label}</a></li>`)}</ul></nav>
  <form method="post" action="/valdymas/atsijungti" class="bar__out">${csrfField(user.csrf)}<a class="bar__site" href="${SITE}">← Į svetainę</a><span>${user.vardas}</span><button class="link" type="submit">Atsijungti</button></form>
</header>
<main class="main">
  <h1>${title}</h1>
  ${notice(ok)}${notice(error, 'error')}
  ${body}
</main>`,
  });
}

export function login({ error, production, insecure }) {
  return shell({
    title: 'Prisijungti',
    bodyClass: 'center',
    body: html`<main class="card card--narrow">
  <h1>Prisijungti</h1>
  ${insecure ? notice('Prisijungti galima tik per saugų ryšį (https://). Atidarykite panelę adresu, kuris prasideda https://.', 'error') : notice(error, 'error')}
  <form method="post" action="/valdymas/prisijungti" class="form">
    <label>Prisijungimo vardas<input name="prisijungimas" autocomplete="username" required autofocus></label>
    <label>Slaptažodis<input name="slaptazodis" type="password" autocomplete="current-password" required></label>
    <button class="btn" type="submit"${insecure && production ? raw(' disabled') : ''}>Prisijungti</button>
  </form>
</main>`,
  });
}

const facesNote = (n) => (n ? `Sulieta veidų: ${n}` : 'Veidų nerasta');

const placeOption = (x, selected) => html`<option value="${x.key}"${x.key === selected ? raw(' selected') : ''}>${x.name} (${x.type})</option>`;
const placeOptions = (places, selected) => [html`<option value="">Jokia</option>`,
  ...[['lankytina', 'Lankytinos vietos'], ['maistas', 'Kavinės ir restoranai']].map(([kind, label]) => {
    const list = places.filter((x) => (x.kind ?? 'maistas') === kind);
    return list.length ? html`<optgroup label="${label}">${list.map((x) => placeOption(x, selected))}</optgroup>` : '';
  })];
const placeField = (places, selected) => (places.length ? html`<label><span>Vieta <span class="opt">(nebūtina)</span></span><select name="vieta">${placeOptions(places, selected)}</select>
  <small>Nuotrauka bus rodoma šios vietos puslapyje ar kortelėje („Ką pamatyti“, „Kur pavalgyti“, savaitgalio planas).</small></label>` : '');

// Dydis lietuviškai: „4,8 MB“, „312 KB“
export const bytes = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
// „4,8 MB → 312 KB (−94 %)“ – kiek nuotrauka sumažėjo; nežinant originalo – nieko
export const sizeNote = (before, after) => {
  if (!(before > 0 && after > 0)) return '';
  const pct = Math.round((1 - after / before) * 100);
  return `${bytes(before)} → ${bytes(after)}${pct > 0 ? ` (−${pct} %)` : ''}`;
};
const sizeLine = (p) => (p.dydis_pries > 0 && p.dydis_po > 0 ? html`<p class="ph__size" title="Originalas → svetainėje (WebP)">${sizeNote(p.dydis_pries, p.dydis_po)}</p>` : '');

// Naujienų tema: svetainė šią nuotrauką rodys prie tos temos naujienų (pvz., ligoninė – „Sveikata“)
const newsTopicOptions = (selected = '') => html`<option value="">Nenaudoti prie naujienų</option>${ALL_TOPICS.map((t) => html`<option value="${t.slug}"${t.slug === selected ? raw(' selected') : ''}>${t.emoji} ${t.label}</option>`)}`;
const newsTopicField = (selected, newsOnly) => html`<label><span>Naujienų tema <span class="opt">(nebūtina)</span></span><select name="naujienu_tema">${newsTopicOptions(selected)}</select>
    <small>Pasirinkus nuotrauka bus rodoma prie tos temos naujienų, pvz., ligoninės pastatas – prie žinių apie sveikatą. Tinka bendros nuotraukos be atpažįstamų žmonių.</small></label>
  <label class="check"><input type="checkbox" name="tik_naujienoms" value="1"${newsOnly ? raw(' checked') : ''}> Tik prie naujienų – nerodyti galerijoje</label>`;
const newsTopicNote = (slug, only) => {
  const t = ALL_TOPICS.find((x) => x.slug === slug);
  return t ? html`<p class="badge">Prie naujienų: ${t.emoji} ${t.label}${only ? ' · tik prie naujienų' : ''}</p>` : '';
};

// Anksčiau naudoti autoriai – laukelis „Autorius“ juos siūlo (pradėjus rašyti arba paspaudus)
const authorList = (authors = []) => html`<datalist id="autoriai">${authors.map((a) => html`<option value="${a}">`)}</datalist>`;

export function photos({ publicForm, user, pending, shown, themes, places = [], pendingUrl, shownUrl, heroId, ok, error, authors = [] }) {
  const placeName = (key) => places.find((x) => x.key === key)?.name ?? key;
  // Be viešos formos laukiančių nebūna, todėl skiltis rodoma tik kai forma įjungta (arba dar liko laukiančių)
  const body = html`<p class="intro">Galerijos nuotraukos svetainėje. Čia jas galima pataisyti ar ištrinti. Pradžios nuotrauka keičiama skyriuje <a href="/valdymas/pradzia">„Pradžios nuotrauka“</a>, nuotraukos prie naujienų – <a href="/valdymas/iliustracijos">„Iliustracijos“</a>.</p>
<p><a class="btn" href="/valdymas/ikelti">📷 Įkelti nuotraukas</a></p>
${publicForm || pending.length ? html`<section class="block" aria-labelledby="laukia-h">
  <h2 id="laukia-h">Laukia patvirtinimo <span class="count">${pending.length}</span></h2>
  ${pending.length ? html`<ul class="grid">${pending.map((p) => html`<li class="ph">
    <a href="${pendingUrl(p.raktas)}" target="_blank" rel="noopener"><img src="${pendingUrl(`${p.raktas}-maza`)}" alt="${p.aprasymas || `Nuotrauka, autorius ${p.autorius}`}" width="${p.plotis}" height="${p.aukstis}" loading="lazy"></a>
    <div class="ph__body">
      <p class="ph__who">${p.autorius} <span>${p.sukurta.slice(0, 10)}</span></p>
      ${p.aprasymas ? html`<p class="ph__cap">${p.aprasymas}</p>` : ''}
      <p class="ph__meta">${facesNote(p.veidai)}</p>
      ${sizeLine(p)}
      <form method="post" action="/valdymas/nuotraukos/${p.id}/rodyti" class="ph__form">${csrfField(user.csrf)}
        <label>Tema<select name="tema_id">${themeOptions(themes, p.tema_id)}</select></label>
        <div class="row"><button class="btn" type="submit">Rodyti svetainėje</button>
        <button class="btn btn--ghost" type="submit" formaction="/valdymas/nuotraukos/${p.id}/atmesti" data-confirm="Atmesti šią nuotrauką? Ji bus ištrinta.">Atmesti</button></div>
      </form>
    </div>
  </li>`)}</ul>` : html`<p class="empty">Naujų nuotraukų nėra.</p>`}
</section>` : ''}
<section class="block" aria-labelledby="rodoma-h">
  <h2 id="rodoma-h">Rodomos svetainėje <span class="count">${shown.length}</span></h2>
  ${shown.length ? html`<ul class="grid grid--small">${shown.map((p) => html`<li class="ph">
    <a href="${shownUrl(p.raktas)}" target="_blank" rel="noopener"><img src="${shownUrl(`${p.raktas}-maza`)}" alt="${p.aprasymas || `Nuotrauka, autorius ${p.autorius}`}" width="${p.plotis}" height="${p.aukstis}" loading="lazy"></a>
    <div class="ph__body">
      <p class="ph__who">${p.autorius} <span>${p.tema}</span></p>
      ${p.aprasymas ? html`<p class="ph__cap">${p.aprasymas}</p>` : ''}
      ${sizeLine(p)}
      ${p.id === heroId ? html`<p class="badge">Rodoma pradžioje</p>` : ''}
      ${p.vieta ? html`<p class="badge">Rodoma kortelėje: ${placeName(p.vieta)}</p>` : ''}
      ${newsTopicNote(p.naujienu_tema, p.tik_naujienoms)}
      <details class="ph__edit"><summary>Taisyti</summary>
        <form method="post" action="/valdymas/nuotraukos/${p.id}/taisyti" class="ph__form">${csrfField(user.csrf)}
          <label>Autorius<input name="autorius" maxlength="60" required value="${p.autorius}" list="autoriai" autocomplete="off"></label>
          <label><span>Aprašymas <span class="opt">(nebūtina, iki 200 ženklų)</span></span><textarea name="aprasymas" maxlength="200" rows="4">${p.aprasymas}</textarea></label>
          <label>Tema<select name="tema_id">${themeOptions(themes, p.tema_id)}</select></label>
          <label><span>Kada fotografuota <span class="opt">(pagal ją rikiuojama: naujausios – priekyje)</span></span><input type="date" name="fotografuota" value="${p.fotografuota.slice(0, 10)}" max="${new Date().toISOString().slice(0, 10)}"></label>
          ${newsTopicField(p.naujienu_tema, p.tik_naujienoms === 1)}
          ${placeField(places, p.vieta)}
          <button class="btn btn--small" type="submit">Išsaugoti</button>
        </form>
      </details>
      <form method="post" action="/valdymas/nuotraukos/${p.id}/istrinti">${csrfField(user.csrf)}<button class="link link--danger" type="submit" data-confirm="${p.id === heroId ? 'Ši nuotrauka rodoma svetainės pradžioje. Ištrinti? Vietoj jos bus rodoma numatytoji.' : 'Ištrinti nuotrauką iš svetainės?'}">Ištrinti</button></form>
    </div>
  </li>`)}</ul>` : html`<p class="empty">Kol kas nėra. <a href="/valdymas/ikelti">Įkelkite pirmą nuotrauką</a>.</p>`}
</section>
${authorList(authors)}`;
  return panel({ title: 'Nuotraukos', user, path: '/valdymas/nuotraukos', body, ok, error });
}

// ---------- Pradžios ekranas: ką galima daryti ----------
export function startView({ user, counts, hero, heroThumb, ok, error }) {
  const tile = (href, ico, title, text, n, cls = '') => html`<li class="tile${cls}"><a href="${href}">
    ${ico}<span class="tile__txt"><b>${title}</b>${n === undefined ? '' : html` <span class="tile__n">${n}</span>`}<small>${text}</small></span></a></li>`;
  const icon = (e) => html`<span class="tile__ico" aria-hidden="true">${e}</span>`;
  const body = html`<ul class="tiles">
  ${tile('/valdymas/ikelti', icon('📷'), 'Įkelti nuotraukas', 'Iš telefono ar kompiuterio. Žmonių veidai suliejami patys.', undefined, ' tile--main')}
  ${tile('/valdymas/pradzia', hero ? html`<img class="tile__img" src="${heroThumb}" alt="" width="${hero.plotis}" height="${hero.aukstis}">` : icon('🏠'), 'Pradžios nuotrauka', hero ? `Didžioji nuotrauka svetainės viršuje. Dabar – ${hero.autorius}.` : 'Didžioji nuotrauka svetainės viršuje. Dabar – numatytoji (tvenkinys).')}
  ${tile('/valdymas/nuotraukos', icon('🖼️'), 'Nuotraukos', counts.pending ? `${counts.pending} laukia patvirtinimo. Galerija: taisyti, ištrinti.` : 'Galerija svetainėje: taisyti, ištrinti.', counts.photos, counts.pending ? ' tile--wait' : '')}
  ${tile('/valdymas/iliustracijos', icon('📰'), 'Iliustracijos', 'Nuotraukos prie naujienų: policija, greitoji, keliai…', counts.illustrations)}
  ${tile('/valdymas/vietos', icon('📍'), 'Vietos', counts.noPhotos ? `Kiekviena vieta ir jos nuotraukos. Be nuotraukų: ${counts.noPhotos} iš ${counts.places}.` : 'Kiekviena vieta ir jos nuotraukos.')}
  ${tile('/valdymas/renginiai', icon('📅'), 'Renginiai', counts.events ? `${counts.events} laukia patvirtinimo.` : 'Kiti renginiai: patikrinti ir pridėti.', counts.events || undefined, counts.events ? ' tile--wait' : '')}
</ul>
<p class="more">Kita: <a href="/valdymas/temos">Galerijos temos</a>${user.role === 'savininkas' ? html` · <a href="/valdymas/vartotojai">Vartotojai</a>` : ''} · <a href="/valdymas/slaptazodis">Slaptažodis</a></p>`;
  return panel({ title: `Labas, ${user.vardas}!`, user, path: '/valdymas/', body, ok, error });
}

// ---------- Pradžios nuotrauka: dabartinė – didelė; keisti – tik su patvirtinimu ----------
export function heroView({ user, hero, candidates, fullUrl, thumbUrl, ok, error }) {
  const body = html`<p class="intro">Didžioji nuotrauka svetainės pradžioje, pačiame viršuje. Geriausiai tinka gulsčia nuotrauka be atpažįstamų žmonių.</p>
<section class="block" aria-labelledby="dabar-h">
  <h2 id="dabar-h">Dabar rodoma</h2>
  ${hero ? html`<figure class="hero-now"><img src="${fullUrl(hero.raktas)}" alt="${hero.aprasymas || `Nuotrauka, autorius ${hero.autorius}`}" width="${hero.plotis}" height="${hero.aukstis}">
    <figcaption><b>${hero.autorius}</b>${hero.aprasymas ? html` – ${hero.aprasymas}` : ''}</figcaption></figure>
  <form method="post" action="/valdymas/pradzia/numatyta">${csrfField(user.csrf)}<button class="btn btn--ghost btn--small" type="submit" data-confirm="Grąžinti numatytąją pradžios nuotrauką (tvenkinys)?">Grąžinti numatytąją</button></form>`
    : html`<p class="empty">Dabar rodoma numatytoji nuotrauka (tvenkinys).</p>`}
</section>
<section class="block" aria-labelledby="kita-h">
  <h2 id="kita-h">Pasirinkti kitą <span class="count">${candidates.length}</span></h2>
  ${candidates.length ? html`<p class="hint">Gulsčios – pirmos. Paspaudus „Rodyti pradžioje“ dar bus paklausta, ar tikrai.</p>
  <ul class="grid grid--small">${candidates.map((p) => html`<li class="ph">
    <img src="${thumbUrl(p.raktas)}" alt="${p.aprasymas || `Nuotrauka, autorius ${p.autorius}`}" width="${p.plotis}" height="${p.aukstis}" loading="lazy">
    <div class="ph__body">
      <p class="ph__who">${p.autorius} <span>${p.tema}</span></p>
      ${p.aprasymas ? html`<p class="ph__cap">${p.aprasymas}</p>` : ''}
      ${p.aukstis > p.plotis ? html`<p class="ph__meta">Stati – svetainėje bus apkirpta.</p>` : ''}
      <form method="post" action="/valdymas/nuotraukos/${p.id}/pradzioje">${csrfField(user.csrf)}<button class="btn btn--ghost btn--small" type="submit" data-confirm="Rodyti šią nuotrauką svetainės pradžioje? Dabartinė bus pakeista.">Rodyti pradžioje</button></form>
    </div>
  </li>`)}</ul>` : html`<p class="empty">Galerijoje dar nėra nuotraukų. <a href="/valdymas/ikelti">Įkelkite</a>.</p>`}
</section>`;
  return panel({ title: 'Pradžios nuotrauka', user, path: '/valdymas/pradzia', body, ok, error });
}

export function upload({ user, themes, places = [], ok, error, values = {}, authors = [], lastAuthor = '' }) {
  const body = html`<form method="post" action="/valdymas/ikelti" enctype="multipart/form-data" class="form card" data-busy="Apdorojama… Veidų liejimas gali užtrukti kelias sekundes kiekvienai nuotraukai.">
  ${csrfField(user.csrf)}
  <label>Nuotraukos<input type="file" name="nuotraukos" accept="image/jpeg,image/png,image/webp" multiple required data-preview="#previews">
    <small>JPG, PNG arba WebP, iki 15 MB. Galima pasirinkti iki 10 iš karto. Veidai bus sulieti automatiškai.</small></label>
  <ul class="previews" id="previews" aria-label="Pasirinktos nuotraukos" hidden></ul>
  <label><span>Tema <span class="opt">(nebūtina)</span></span><select name="tema_id"><option value="">Parinkti automatiškai</option>${themeOptions(themes, values.tema_id)}</select>
    <small>Nepasirinkus temą parinks DI pagal tai, kas nuotraukoje, arba pagal metų laiką.</small></label>
  ${placeField(places, values.vieta ?? '')}
  ${newsTopicField(values.naujienu_tema ?? '', values._csrf ? values.tik_naujienoms === '1' : true)}
  <label>Autorius<input name="autorius" maxlength="60" required value="${values.autorius ?? (lastAuthor || user.vardas)}" list="autoriai" autocomplete="off">
    <small>Kas fotografavo. Pradėkite rašyti arba paspauskite – pasiūlysime anksčiau įrašytus autorius. Paskutinį pasirinktą prisiminsime.</small></label>
  ${authorList(authors)}
  <label><span>Aprašymas <span class="opt">(nebūtina, iki 200 ženklų)</span></span><input name="aprasymas" maxlength="200" value="${values.aprasymas ?? ''}"><small>Jei paliksite tuščią, aprašymą parašysime patys pagal nuotrauką. Vėliau jį galėsite pataisyti.</small></label>
  <button class="btn" type="submit">Įkelti</button>
</form>`;
  return panel({ title: 'Įkelti nuotraukas', user, path: '/valdymas/ikelti', body, ok, error });
}

export function themesView({ user, themes, ok, error }) {
  const move = (t, dir, label, sign) => html`<form method="post" action="/valdymas/temos/${t.id}/perkelti">${csrfField(user.csrf)}<input type="hidden" name="kryptis" value="${dir}"><button class="th__mv" type="submit" aria-label="${label}: ${t.pavadinimas}" title="${label}">${sign}</button></form>`;
  const body = html`<p class="intro">Temos – tai galerijos skyriai: mygtukai „Žiema“, „Pavasaris“… svetainės galerijoje. Rodyklėmis ▲ ▼ keiskite jų tvarką. Skaičius – kiek nuotraukų temoje rodoma galerijoje.</p>
<form method="post" action="/valdymas/temos" class="inline card th__add">${csrfField(user.csrf)}
  <label class="grow">Nauja tema<input name="pavadinimas" maxlength="40" required placeholder="Pvz. Sportas"></label>
  <button class="btn" type="submit">Pridėti temą</button>
</form>
<ol class="ths">${themes.map((t, i) => html`<li class="th" id="t-${t.slug}">
  <div class="th__top">
    <span class="th__no">${i + 1}</span>
    <b class="th__name">${t.pavadinimas}</b>
    <span class="th__n">${t.kiek} nuotr.</span>
    <span class="th__mvs">${i > 0 ? move(t, 'aukstyn', 'Aukštyn', '▲') : html`<span class="th__mv th__mv--off" aria-hidden="true">▲</span>`}${i < themes.length - 1 ? move(t, 'zemyn', 'Žemyn', '▼') : html`<span class="th__mv th__mv--off" aria-hidden="true">▼</span>`}</span>
  </div>
  ${t.thumbs.length ? html`<span class="th__ph">${t.thumbs.map((src) => html`<img src="${src}" alt="" width="96" height="72" loading="lazy">`)}</span>` : html`<p class="th__empty">Svetainėje nerodoma – tuščia.</p>`}
  <div class="th__acts">
    <details class="th__edit"><summary>Pervadinti</summary>
      <form method="post" action="/valdymas/temos/${t.id}" class="inline">${csrfField(user.csrf)}
        <label class="grow">Pavadinimas<input name="pavadinimas" value="${t.pavadinimas}" maxlength="40" required></label>
        <button class="btn btn--ghost btn--small" type="submit">Išsaugoti</button>
      </form>
    </details>
    ${t.kiek ? '' : html`<form method="post" action="/valdymas/temos/${t.id}/istrinti">${csrfField(user.csrf)}<button class="link link--danger" type="submit" data-confirm="Ištrinti temą „${t.pavadinimas}“?">Ištrinti</button></form>`}
  </div>
</li>`)}</ol>
<p class="hint">Ištrinti galima tik temą, kurioje galerijos nuotraukų nėra.</p>`;
  return panel({ title: 'Temos', user, path: '/valdymas/temos', body, ok, error });
}

const ROLES = { savininkas: 'Savininkas', redaktorius: 'Redaktorius' };

export function usersView({ user, users, ok, error, password }) {
  const body = html`${password ? html`<div class="notice notice--ok" role="status"><p>Slaptažodis vartotojui <strong>${password.login}</strong>: <code class="secret">${password.value}</code></p><p>Nukopijuokite ir perduokite jį dabar – daugiau jis nebus parodytas. Prisijungęs žmogus gali jį pasikeisti.</p></div>` : ''}
<p class="hint">Savininkas tvarko viską, taip pat temas ir vartotojus. Redaktorius kelia, tvirtina ir trina nuotraukas.</p>
<ul class="rows">${users.map((x) => html`<li class="rows__item">
  <span class="grow"><strong>${x.vardas}</strong> <span class="muted">${x.prisijungimas} · ${ROLES[x.role]}</span></span>
  ${x.id === user.id ? html`<span class="muted">tai jūs</span>` : html`
  <form method="post" action="/valdymas/vartotojai/${x.id}/slaptazodis">${csrfField(user.csrf)}<button class="link" type="submit" data-confirm="Sukurti naują slaptažodį vartotojui ${x.vardas}? Senasis nebetiks.">Sukurti naują slaptažodį</button></form>
  <form method="post" action="/valdymas/vartotojai/${x.id}/istrinti">${csrfField(user.csrf)}<button class="link link--danger" type="submit" data-confirm="Ištrinti vartotoją ${x.vardas}?">Ištrinti</button></form>`}
</li>`)}</ul>
<form method="post" action="/valdymas/vartotojai" class="form card">${csrfField(user.csrf)}
  <h2>Naujas vartotojas</h2>
  <label>Vardas<input name="vardas" maxlength="60" required placeholder="Pvz. Rūta"></label>
  <label>Prisijungimo vardas<input name="prisijungimas" maxlength="40" required pattern="[a-z0-9._\\-]{3,40}" placeholder="pvz. ruta">
    <small>Mažosios raidės be lietuviškų, skaičiai, taškas, brūkšnelis.</small></label>
  <label>Rolė<select name="role"><option value="redaktorius">Redaktorius</option><option value="savininkas">Savininkas</option></select></label>
  <button class="btn" type="submit">Sukurti</button>
</form>`;
  return panel({ title: 'Vartotojai', user, path: '/valdymas/vartotojai', body, ok, error });
}

export function passwordView({ user, ok, error }) {
  const body = html`<form method="post" action="/valdymas/slaptazodis" class="form card card--narrow">${csrfField(user.csrf)}
  <label>Dabartinis slaptažodis<input name="dabartinis" type="password" autocomplete="current-password" required></label>
  <label>Naujas slaptažodis<input name="naujas" type="password" autocomplete="new-password" minlength="10" required><small>Bent 10 ženklų.</small></label>
  <button class="btn" type="submit">Pakeisti</button>
</form>`;
  return panel({ title: 'Slaptažodis', user, path: '/valdymas/slaptazodis', body, ok, error });
}

// ---------- Vieša forma ----------
export function submit({ themes, error, values = {}, turnstile, siteUrl }) {
  return shell({
    title: 'Atsiųskite nuotrauką',
    bodyClass: 'public',
    turnstile: Boolean(turnstile),
    body: html`<main class="card card--public">
  <a class="back" href="${siteUrl}/">← Jonavos gidas</a>
  <h1>Atsiųskite nuotrauką</h1>
  <p class="lead">Turite gražią Jonavos nuotrauką? Atsiųskite ją, ir po peržiūros ji atsiras svetainės galerijoje su jūsų vardu.</p>
  ${notice(error, 'error')}
  <form method="post" action="/siusti/" enctype="multipart/form-data" class="form" data-busy="Siunčiama… Tai gali užtrukti kelias sekundes.">
    <label>Nuotrauka<input type="file" name="nuotrauka" accept="image/jpeg,image/png,image/webp" required>
      <small>JPG, PNG arba WebP, iki 15 MB.</small></label>
    <label>Tema<select name="tema_id" required><option value="">Pasirinkite temą</option>${themeOptions(themes, values.tema_id)}</select></label>
    <label>Vardas arba slapyvardis<input name="autorius" maxlength="60" required value="${values.autorius ?? ''}" autocomplete="nickname">
      <small>Bus parašytas po nuotrauka.</small></label>
    <label><span>Trumpas aprašymas <span class="opt">(nebūtina)</span></span><input name="aprasymas" maxlength="200" value="${values.aprasymas ?? ''}" placeholder="Pvz. Neris prie tilto, sausis"></label>
    <label class="hp" aria-hidden="true">Svetainė<input name="svetaine" tabindex="-1" autocomplete="off"></label>
    <label class="check"><input type="checkbox" name="sutikimas" value="1" required${values.sutikimas ? raw(' checked') : ''}>
      <span>Nuotrauką padariau aš ir leidžiu ją rodyti Jonavos gido svetainėje.</span></label>
    ${turnstile ? html`<div class="cf-turnstile" data-sitekey="${turnstile.siteKey}" data-language="lt"></div>` : ''}
    <button class="btn" type="submit">Siųsti</button>
  </form>
  <p class="small">Žmonių veidai nuotraukose automatiškai sulieti, kad jų nebūtų galima atpažinti. Originalios nuotraukos nesaugome, el. pašto neklausiame.</p>
</main>`,
  });
}

export function thanks({ siteUrl }) {
  return shell({
    title: 'Ačiū',
    bodyClass: 'public',
    body: html`<main class="card card--public">
  <h1>Ačiū!</h1>
  <p class="lead">Nuotrauką gavome. Kai ją peržiūrėsime, ji atsiras svetainės galerijoje.</p>
  <p class="row"><a class="btn" href="/siusti/">Siųsti dar vieną</a> <a class="btn btn--ghost" href="${siteUrl}/galerija/">Į galeriją</a></p>
</main>`,
  });
}

export function plain({ title, text }) {
  return shell({ title, bodyClass: 'public', body: html`<main class="card card--public"><h1>${title}</h1><p class="lead">${text}</p></main>` });
}

// ---------- Kiti renginiai ----------
const evHost = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const evFields = (e = {}) => html`<div class="evf">
    <label class="evf__wide">Pavadinimas<input name="pavadinimas" maxlength="150" required value="${e.pavadinimas ?? ''}"></label>
    <label>Data<input type="date" name="data" required value="${e.data ?? ''}"></label>
    <label>Laikas <span class="opt">(nebūtina)</span><input type="time" name="laikas" value="${e.laikas ?? ''}"></label>
    <label>Renginio vieta <span class="opt">(kur vyks)</span><input name="vieta" maxlength="100" value="${e.vieta ?? ''}" placeholder="Pvz. Jonavos kultūros centras, Mažoji salė"></label>
    <label>Renginio vietos adresas<input name="adresas" maxlength="120" value="${e.adresas ?? ''}" placeholder="Pvz. Žeimių g. 15, Jonava"></label>
    <label>Organizatorius <span class="opt">(nebūtina)</span><input name="organizatorius" maxlength="100" value="${e.organizatorius ?? ''}" placeholder="Pvz. KD Legacy šokių studija"></label>
    <label>Kaina <span class="opt">(nebūtina)</span><input name="kaina" maxlength="40" value="${e.kaina ?? ''}" placeholder="Pvz. Nuo 10 € arba Nemokamai"></label>
    <label class="evf__wide">Nuoroda <span class="opt">(organizatoriaus puslapis)</span><input type="url" name="nuoroda" maxlength="500" value="${e.nuoroda ?? ''}" placeholder="https://"></label>
  </div>`;
export function eventsView({ user, pending, shown, ok, error, values = {} }) {
  const when = (e) => `${e.data}${e.laikas ? ` ${e.laikas}` : ''}`;
  const body = html`<p class="hint">Jonavos kultūros centro ir ticketmarket.lt renginiai svetainėje atsiranda patys. Čia – visi kiti: DI kasdien apie 7 val. paieško internete ir radinius parodo čia. Patikrinkite (ypač datą) ir spauskite „Rodyti svetainėje“.</p>
<form method="post" action="/valdymas/renginiai/ieskoti" class="row">${csrfField(user.csrf)}<button class="btn btn--ghost" type="submit" data-busy="Ieškoma… tai gali užtrukti iki minutės.">Ieškoti naujų renginių dabar</button></form>
<section class="block" aria-labelledby="rlaukia-h">
  <h2 id="rlaukia-h">Laukia patvirtinimo <span class="count">${pending.length}</span></h2>
  ${pending.length ? html`<ul class="evlist">${pending.map((e) => html`<li class="card">
    <form method="post" action="/valdymas/renginiai/${e.id}/rodyti" class="form">${csrfField(user.csrf)}
      ${evFields(e)}
      ${e.nuoroda ? html`<p class="muted"><a href="${e.nuoroda}" target="_blank" rel="noopener">Kur rasta: ${evHost(e.nuoroda)}</a> – atidarykite ir patikrinkite.</p>` : ''}
      <div class="row"><button class="btn" type="submit">Rodyti svetainėje</button>
      <button class="btn btn--ghost" type="submit" formaction="/valdymas/renginiai/${e.id}/atmesti" formnovalidate>Atmesti</button></div>
    </form>
  </li>`)}</ul>` : html`<p class="empty">Naujų radinių nėra.</p>`}
</section>
<section class="block" aria-labelledby="rrodoma-h">
  <h2 id="rrodoma-h">Rodomi svetainėje <span class="count">${shown.length}</span></h2>
  ${shown.length ? html`<ul class="evshown">${shown.map((e) => html`<li><span><b>${e.pavadinimas}</b> <span class="muted">${when(e)}${e.vieta ? ` · ${e.vieta}` : ''}${e.organizatorius ? ` · rengia ${e.organizatorius}` : ''}</span></span>
    <form method="post" action="/valdymas/renginiai/${e.id}/istrinti">${csrfField(user.csrf)}<button class="link link--danger" type="submit" data-confirm="Pašalinti renginį iš svetainės?">Pašalinti</button></form></li>`)}</ul>` : html`<p class="empty">Kol kas nėra.</p>`}
</section>
<section class="block" aria-labelledby="rprideti-h">
  <h2 id="rprideti-h">Pridėti renginį</h2>
  <form method="post" action="/valdymas/renginiai/prideti" class="form card">${csrfField(user.csrf)}
    ${evFields(values)}
    <button class="btn" type="submit">Pridėti</button>
  </form>
</section>`;
  return panel({ title: 'Renginiai', user, path: '/valdymas/renginiai', body, ok, error });
}

// ---------- Iliustracijos naujienoms ----------
// Nuotraukos (automobiliai, pastatai, daiktai), kurias svetainė rodo prie naujienų pagal raktažodžius antraštėje.
const topicSelect = (selected = '') => html`<select name="naujienu_tema" required><option value="">Pasirinkite temą</option>${ALL_TOPICS.map((t) => html`<option value="${t.slug}"${t.slug === selected ? raw(' selected') : ''}>${t.emoji} ${t.label}</option>`)}</select>`;

export function illustrationsView({ user, items, thumbUrl, fullUrl = thumbUrl, ok, error, values = {}, authors = [], lastAuthor = '', check, open = false }) {
  const byTopic = ALL_TOPICS.map((t) => ({ t, list: items.filter((x) => x.naujienu_tema === t.slug) }));
  const photo = (p) => html`<li class="ill" data-id="${p.id}">
      <img src="${thumbUrl(p.raktas)}" alt="" width="640" height="480" loading="lazy">
      <small class="ill__kw">${p.raktazodziai || 'be raktažodžių – rodoma kaip temos nuotrauka'}</small>
      <p class="ph__size">${p.autorius}</p>
      <details class="ill__edit"><summary>Taisyti</summary>
        <form method="post" action="/valdymas/iliustracijos/${p.id}" class="form">
          ${csrfField(user.csrf)}
          <label><span>Tema</span>${topicSelect(p.naujienu_tema)}</label>
          <label><span>Raktažodžiai</span><input name="raktazodziai" value="${p.raktazodziai}" maxlength="400"></label>
          <p class="row"><button class="btn btn--small" type="submit">Išsaugoti</button>
            <button class="btn btn--ghost btn--small" type="button" data-blur="/valdymas/nuotraukos/${p.id}/sulieti" data-src="${fullUrl(p.raktas)}">Sulieti sritį</button></p>
        </form>
      </details>
    </li>`;
  return panel({
    title: 'Iliustracijos naujienoms', user, path: '/valdymas/iliustracijos', ok, error,
    body: html`<p class="intro">Nuotraukos prie naujienų su užrašu „Iliustracija“ (pvz., greitoji – prie žinių apie medikus). Svetainė parenka nuotrauką pagal <b>raktažodžius</b> antraštėje – tinka ir kiti linksniai („girtas“ – „girtą“). Galerijoje jos nerodomos, veidai suliejami automatiškai.</p>

<div class="card ill__check">
<form method="get" action="/valdymas/iliustracijos" class="form form--row">
  <label><span>Patikrinti antraštę</span><input name="antraste" value="${check?.text ?? ''}" placeholder="pvz., Policija sulaikė girtą vairuotoją" maxlength="200"></label>
  <button class="btn btn--ghost" type="submit">Patikrinti</button>
</form>
${check ? (check.pick
    ? html`<div class="notice">Bus rodoma: <span class="ill ill--pick" data-id="${check.pick.id}"><img src="${thumbUrl(check.pick.raktas)}" alt="" width="120"> ${check.pick.raktazodziai}</span></div>`
    : html`<div class="notice">Raktažodžių nėra – bus rodoma temos nuotrauka arba kortelė.</div>`) : ''}
</div>

<details class="card ill__add" id="ikelti"${open || error || values._csrf ? raw(' open') : ''}>
  <summary>+ Įkelti iliustraciją</summary>
  <form method="post" action="/valdymas/iliustracijos" enctype="multipart/form-data" class="form">
    ${csrfField(user.csrf)}
    <label><span>Nuotraukos (iki 10)</span><input type="file" name="nuotraukos" accept="image/jpeg,image/png,image/webp" multiple required></label>
    <label><span>Naujienų tema</span>${topicSelect(values.naujienu_tema)}</label>
    <label><span>Raktažodžiai</span><input name="raktazodziai" value="${values.raktazodziai ?? ''}" placeholder="pvz., greitoji, medikai, sužeistas" maxlength="400">
      <small>Atskirkite kableliais. Frazė iš kelių žodžių („kelių valymas“) tinka, kai antraštėje yra visi jos žodžiai.</small></label>
    <label><span>Autorius</span><input name="autorius" list="autoriai" value="${values.autorius ?? lastAuthor}" maxlength="60" required><datalist id="autoriai">${authors.map((a) => html`<option value="${a}">`)}</datalist></label>
    <button class="btn" type="submit">Įkelti</button>
  </form>
</details>

<h2>Pagal naujienų temą <span class="count">${items.length}</span></h2>
<ol class="ths ills">${byTopic.map(({ t, list }) => html`<li class="th" id="it-${t.slug}">
  <div class="th__top"><span class="th__no" aria-hidden="true">${t.emoji}</span><b class="th__name">${t.label}</b><span class="th__n">${list.length} iliustr.</span>
    <a class="btn btn--ghost btn--small th__plus" href="/valdymas/iliustracijos?tema=${t.slug}#ikelti">+ Pridėti</a></div>
  ${list.length ? html`<ul class="vt__ph">${list.map(photo)}</ul>`
    : html`<p class="th__empty">Nėra – prie šios temos naujienų rodoma temos kortelė (spalva ir ženkliukas).</p>`}
</li>`)}</ol>`,
  });
}

// ---------- Vietos: kiekviena vieta, jos nuotraukos, kiek jų ir kas rodoma svetainėje ----------
export function placesView({ user, sights, foods, ok, error }) {
  const all = [...sights, ...foods];
  const none = all.filter((x) => !x.photos.length).length;
  const card = (x, icon) => (x.photos.length ? html`<li class="vt" id="v-${x.key}">
    <div class="vt__head"><b>${x.name}</b> <span class="vt__n">${x.photos.length}</span><span class="vt__type">${x.type}</span></div>
    <ul class="vt__ph">${x.photos.map((p, i) => html`<li${i === 0 ? raw(' class="is-shown"') : ''}>
      <img src="${p.src}" alt="${x.name}" width="640" height="480" loading="lazy">
      <span class="vt__tags">${i === 0 ? html`<span class="badge">Rodoma prie vietos</span>` : ''}${p.gallery ? html`<span class="vt__tag">Galerijoje</span>` : ''}</span>
      <small>${p.author}${p.note ? html` · ${p.note}` : ''}</small></li>`)}</ul>
    <a class="btn btn--ghost btn--small" href="/valdymas/ikelti?vieta=${x.key}">+ Pridėti nuotrauką</a>
  </li>` : html`<li class="vt vt--empty" id="v-${x.key}">
    <span class="vt__ic" aria-hidden="true">${icon}</span>
    <span class="vt__head"><b>${x.name}</b><span class="vt__type">${x.type} · <span class="vt__n">0</span> nuotr.</span></span>
    <a class="btn btn--ghost btn--small" href="/valdymas/ikelti?vieta=${x.key}" aria-label="Pridėti nuotrauką: ${x.name}">+ Pridėti</a>
  </li>`);
  const body = html`<p class="intro">Kiekviena vieta ir jos nuotraukos: kiek jų turi ir kuri rodoma prie vietos (pirma, su rėmeliu; kitas – slinkite į šoną). Panelės nuotraukos rodomos ir galerijoje. Nuotrauką vietai galima priskirti įkeliant arba „Nuotraukos“ → „Taisyti“ → „Vieta“.</p>
<p class="hint"><b>Be nuotraukų: ${none} iš ${all.length}</b> – jos sąraše pirmos.</p>
<section class="block" aria-labelledby="lv-h">
  <h2 id="lv-h">Lankytinos vietos <span class="count">${sights.length}</span></h2>
  <p class="hint">Be nuotraukos svetainėje rodomas ženkliukas 📍.</p>
  <ul class="vts">${sights.map((x) => card(x, '📍'))}</ul>
</section>
<section class="block" aria-labelledby="kr-h">
  <h2 id="kr-h">Kavinės ir restoranai <span class="count">${foods.length}</span></h2>
  <p class="hint">Be nuotraukos kortelėje rodomas žemėlapio gabalėlis, savaitgalio plane – 🍽️.</p>
  ${foods.length ? html`<ul class="vts">${foods.map((x) => card(x, '🍽️'))}</ul>` : html`<p class="empty">Kavinių sąrašas dar neatsisiųstas.</p>`}
</section>`;
  return panel({ title: 'Vietos', user, path: '/valdymas/vietos', body, ok, error });
}
