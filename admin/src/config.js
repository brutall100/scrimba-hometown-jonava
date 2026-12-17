// Nustatymai iš aplinkos kintamųjų. Slaptažodžių ir raktų kode nėra.
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const env = process.env;

export default function config(over = {}) {
  const dataDir = over.dataDir ?? env.DATA_DIR ?? join(ROOT, 'data');
  const r2 = env.R2_BUCKET && env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY
    ? { accountId: env.R2_ACCOUNT_ID, accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY, bucket: env.R2_BUCKET, publicUrl: (env.R2_PUBLIC_URL ?? '').replace(/\/$/, '') }
    : null;
  return {
    port: Number(env.PORT ?? 3100),
    production: env.NODE_ENV === 'production',
    dataDir,
    r2,
    // Kur programa pasiekiama iš išorės (be „/“ gale), pvz. https://jusu-domenas.lt
    publicUrl: (env.PANEL_URL ?? `http://localhost:${env.PORT ?? 3100}`).replace(/\/$/, ''),
    siteUrl: (env.SITE_URL ?? 'https://brutall100.github.io/scrimba-hometown-jonava').replace(/\/$/, ''),
    // Vieša forma „Atsiųskite nuotrauką“ (/siusti/). Numatytai išjungta; įjungiama PUBLIC_FORM=1.
    publicForm: env.PUBLIC_FORM === '1',
    turnstile: env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET ? { siteKey: env.TURNSTILE_SITE_KEY, secret: env.TURNSTILE_SECRET } : null,
    rebuildCmd: env.REBUILD_CMD ?? '',
    rebuildCwd: env.REBUILD_CWD ?? join(ROOT, '..'),
    // Svetainės kavinių sąrašas: iš jo panelė siūlo, kuriai kavinei priskirti nuotrauką
    foodFile: env.FOOD_FILE ?? join(env.REBUILD_CWD ?? join(ROOT, '..'), 'data', 'maistas.json'),
    // Aprašymas su DI (Google Gemini), kai autorius jo neparašė. Be rakto – tik vieta ir mėnuo iš nuotraukos.
    gemini: { key: (env.GEMINI_API_KEY || env.GEMINI_API || '').trim(), model: env.GEMINI_MODEL ?? 'gemini-flash-lite-latest' },
    placesFile: env.PLACES_FILE ?? join(ROOT, '..', 'content', 'vietos.json'),
    // Pranešimai į telefonus: raktai sukuriami vieną kartą (npm run vapid). Be jų pranešimai išjungti.
    vapid: env.VAPID_PUBLIC && env.VAPID_PRIVATE
      ? { publicKey: env.VAPID_PUBLIC.trim(), privateKey: env.VAPID_PRIVATE.trim(), subject: env.VAPID_SUBJECT ?? (env.SITE_URL ?? 'https://jonava.eu').replace(/\/$/, '') }
      : null,
    // Kiti renginiai: patvirtinti įrašomi čia (svetainė juos rodo), o svetainės duomenys – dublikatams atpažinti
    eventsFile: env.EVENTS_FILE ?? join(env.REBUILD_CWD ?? join(ROOT, '..'), 'data', 'renginiai-panele.json'),
    siteDataDir: env.SITE_DATA_DIR ?? join(env.REBUILD_CWD ?? join(ROOT, '..'), 'data'),
    // Ką šiandien siųsti – svetainė tai įrašo kas valandą
    pushPlan: env.PUSH_PLAN ?? join(env.REBUILD_CWD ?? join(ROOT, '..'), 'dist', 'pranesimai.json'),
    ...over,
  };
}
