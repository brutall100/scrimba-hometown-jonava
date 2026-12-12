import config from './src/config.js';
import { createApp } from './src/app.js';

const cfg = config();
const { app } = createApp(cfg);
app.listen(cfg.port, '127.0.0.1', () => {
  console.log(`Panelė veikia: http://127.0.0.1:${cfg.port}/valdymas/ (saugykla: ${cfg.r2 ? 'Cloudflare R2' : 'vietinis aplankas'})`);
  if (cfg.publicForm && !cfg.turnstile) console.warn('Dėmesio: Turnstile nenustatytas, vieša forma be robotų patikros.');
});
