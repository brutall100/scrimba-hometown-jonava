// Puslapis „Programėlė ir pranešimai“: įsidiegimas ir pranešimų įjungimas / temų keitimas / išjungimas.
const $ = (s, el = document) => el.querySelector(s);
const form = $('#pranesimai');
const api = form.dataset.api;
const state = $('[data-push-state]');
const onBtn = $('[data-push-on]');
const offBtn = $('[data-push-off]');
const boxes = [...form.querySelectorAll('input[name="temos"]')];
const say = (t) => { state.textContent = t; };
const ua = navigator.userAgent;
const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

// ---------- Įsidiegimas ----------
const installBtn = $('[data-install]');
const installState = $('[data-install-state]');
function showInstall() {
  if (installed) {
    installState.hidden = false;
    installState.textContent = '✓ Programėlė jau įdiegta – jūs ją dabar ir naudojate.';
    $('[data-install-how]').hidden = true;
  } else if (window.jonavaInstall) {
    installBtn.hidden = false;
  }
}
installBtn.addEventListener('click', async () => {
  const p = window.jonavaInstall;
  if (!p) return;
  p.prompt();
  const { outcome } = await p.userChoice;
  window.jonavaInstall = null;
  installBtn.hidden = true;
  installState.hidden = false;
  installState.textContent = outcome === 'accepted' ? '✓ Įdiegta! Jonavos ženkliukas – jūsų telefono ekrane.' : 'Gerai, galėsite įsidiegti vėliau.';
});
addEventListener('jonava:install', showInstall);
addEventListener('appinstalled', () => { installBtn.hidden = true; installState.hidden = false; installState.textContent = '✓ Įdiegta! Jonavos ženkliukas – jūsų telefono ekrane.'; });
showInstall();

// ---------- Pranešimai ----------
const topics = () => boxes.filter((b) => b.checked).map((b) => b.value);
const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0));
const post = (path, data) => fetch(`${api}/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
  .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });

function show(sub) {
  onBtn.textContent = sub ? 'Išsaugoti pasirinkimą' : 'Įjungti pranešimus';
  offBtn.hidden = !sub;
}

async function current() {
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

async function init() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    onBtn.disabled = true;
    return say(ios && !installed
      ? 'iPhone pranešimus leidžia tik įdiegtai programėlei: pirma įsidiekite ją (žr. aukščiau), tada atsidarykite šį puslapį iš programėlės.'
      : 'Ši naršyklė pranešimų nepalaiko. Pabandykite Chrome, Edge, Firefox ar Safari.');
  }
  try {
    const saved = JSON.parse(localStorage.getItem('pranesimai') || 'null');
    if (Array.isArray(saved)) boxes.forEach((b) => { b.checked = saved.includes(b.value); });
  } catch {}
  const sub = await current();
  show(sub);
  if (Notification.permission === 'denied') say('Pranešimai šiai svetainei užblokuoti naršyklės nustatymuose. Leiskite juos ten ir atnaujinkite puslapį.');
  else if (sub) say(`🔔 Pranešimai įjungti. Gaunate: ${boxes.filter((b) => b.checked).map((b) => b.closest('label').querySelector('b').textContent.trim()).join(', ') || 'nieko'}.`);
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!topics().length) return say('Pažymėkite bent vieną temą – arba spauskite „Išjungti pranešimus“.');
  onBtn.disabled = true;
  try {
    let sub = await current();
    if (!sub) {
      const { key } = await fetch(`${api}/raktas`).then((r) => { if (!r.ok) throw new Error('nera'); return r.json(); });
      if (await Notification.requestPermission() !== 'granted') { say('Be jūsų leidimo pranešimų siųsti negalime. Leisti galite bet kada vėliau.'); return; }
      const reg = await navigator.serviceWorker.ready;
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
    }
    await post('prenumerata', { subscription: sub.toJSON(), topics: topics() });
    localStorage.setItem('pranesimai', JSON.stringify(topics()));
    show(sub);
    say(`🔔 Išsaugota! Gausite: ${boxes.filter((b) => b.checked).map((b) => b.closest('label').querySelector('b').textContent.trim()).join(', ')}.`);
  } catch (err) {
    say(err.message === 'nera' ? 'Pranešimai dar ruošiami – netrukus bus galima juos įjungti.' : 'Nepavyko. Patikrinkite internetą ir bandykite dar kartą.');
  } finally {
    onBtn.disabled = false;
  }
});

offBtn.addEventListener('click', async () => {
  offBtn.disabled = true;
  try {
    const sub = await current();
    if (sub) {
      await post('atsisakyti', { endpoint: sub.endpoint }).catch(() => {});
      await sub.unsubscribe();
    }
    localStorage.removeItem('pranesimai');
    show(null);
    say('Pranešimai išjungti. Daugiau jų negausite.');
  } finally {
    offBtn.disabled = false;
  }
});

init();
