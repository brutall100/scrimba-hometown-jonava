// Iliustracijos naujienoms, atkeliavusios su projektu (admin/seed/): panelė jas įsikelia pati, vieną kartą.
// Toliau jos – kaip įkeltos ranka: taisomos ir trinamos panelėje (ištrintos nebegrąžinamos).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { keywordList, TOPIC_SLUGS } from '../../src/temos.js';
import { blurAreas } from './images.js';

export async function seedIllustrations({ db, dir, list, process, put, newKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`, changed, log = console.log }) {
  const done = (file) => db.prepare('SELECT 1 FROM nustatymai WHERE raktas = ?').get(`iliustracija:${file}`);
  const mark = (file) => db.prepare("INSERT INTO nustatymai (raktas, reiksme) VALUES (?, '1') ON CONFLICT(raktas) DO NOTHING").run(`iliustracija:${file}`);
  const themeId = db.prepare('SELECT id FROM temos ORDER BY eile LIMIT 1').get()?.id;
  let added = 0;
  for (const it of Array.isArray(list) ? list : []) {
    if (!it?.file || !/^[\w.-]+$/.test(it.file) || done(it.file) || !TOPIC_SLUGS.has(it.tema)) continue;
    const path = join(dir, it.file);
    if (!existsSync(path)) { log(`Iliustracija ${it.file}: failo nėra`); continue; }
    try {
      let buf = readFileSync(path);
      if (it.sulieti?.length) buf = await blurAreas(buf, it.sulieti);
      const p = await process(buf);
      const key = newKey();
      await put(key, p.full, p.thumb);
      db.prepare(`INSERT INTO nuotraukos (tema_id, autorius, aprasymas, busena, raktas, plotis, aukstis, veidai, saltinis, dydis_pries, dydis_po, naujienu_tema, tik_naujienoms, raktazodziai)
        VALUES (?, ?, ?, 'rodoma', ?, ?, ?, ?, 'panele', ?, ?, ?, 1, ?)`).run(themeId, String(it.autorius ?? '').slice(0, 60), String(it.aprasymas ?? '').slice(0, 200), key, p.width, p.height, p.faces ?? 0, buf.length, p.full.length, it.tema, keywordList(it.raktazodziai).join(', '));
      mark(it.file);
      added++;
    } catch (e) {
      log(`Iliustracija ${it.file}: ${e.message}`);
    }
  }
  if (added) await changed();
  if (added) log(`Iliustracijos iš projekto: įkelta ${added}`);
  return added;
}
