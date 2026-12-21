import config from './src/config.js';
import { createApp } from './src/app.js';
import { createDispatcher } from './src/pranesimai.js';
import { dailySearch } from './src/renginiai.js';

const cfg = config();
const { app, db, events, findEvents, jkcPhotos, seedPhotos } = createApp(cfg);
app.listen(cfg.port, '127.0.0.1', () => {
  console.log(`Panelė veikia: http://127.0.0.1:${cfg.port}/valdymas/ (saugykla: ${cfg.r2 ? 'Cloudflare R2' : 'vietinis aplankas'})`);
  if (cfg.publicForm && !cfg.turnstile) console.warn('Dėmesio: Turnstile nenustatytas, vieša forma be robotų patikros.');
});

// Pranešimai į telefonus: kas 5 min. patikrinama, ar atėjo laikas ką nors išsiųsti
if (cfg.vapid) {
  const tick = createDispatcher({ db, vapid: cfg.vapid, planFile: cfg.pushPlan });
  const run = () => tick().catch((e) => console.error('Pranešimai:', e.message));
  setTimeout(run, 30e3);
  setInterval(run, 5 * 60e3);
  console.log(`Pranešimai įjungti (planas: ${cfg.pushPlan})`);
}

// Kiti renginiai: DI kartą per dieną (apie 7 val.) paieško naujų – jie laukia patvirtinimo panelėje
if (cfg.gemini?.key) {
  const search = dailySearch({ db, find: findEvents, addFound: events.addFound });
  setTimeout(search, 60e3);
  setInterval(search, 30 * 60e3);
}

// JKC renginių nuotraukos: kartą per dieną (po 8 val.) – nauji albumai iš jkc.lt į galeriją
setTimeout(jkcPhotos, 90e3);
setInterval(jkcPhotos, 30 * 60e3);

// Iliustracijos iš projekto (admin/seed/) – vieną kartą, po paleidimo
setTimeout(seedPhotos, 60e3);
