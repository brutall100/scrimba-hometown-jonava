import config from './src/config.js';
import { createApp } from './src/app.js';
import { createDispatcher } from './src/pranesimai.js';

const cfg = config();
const { app, db } = createApp(cfg);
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
