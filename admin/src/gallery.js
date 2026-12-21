// galerija.json: patvirtintų nuotraukų sąrašas, iš kurio svetainė sugeneruoja galeriją.
import { exec } from 'node:child_process';
import { keywordList } from '../../src/temos.js';

// Naujausios priekyje: pagal tai, kada fotografuota; nežinoma – pagal įkėlimą
export const BY_TAKEN = "COALESCE(NULLIF(n.fotografuota, ''), n.sukurta) DESC, n.id DESC";

export function manifest(db, storage, now = new Date()) {
  const themes = db.prepare('SELECT slug, pavadinimas AS name FROM temos ORDER BY eile, pavadinimas').all();
  const photos = db.prepare(`SELECT n.id, t.slug AS theme, n.autorius AS author, n.aprasymas AS caption, n.plotis AS w, n.aukstis AS h, n.raktas, n.sukurta, n.vieta, n.naujienu_tema, n.tik_naujienoms, n.raktazodziai, n.fotografuota
    FROM nuotraukos n JOIN temos t ON t.id = n.tema_id WHERE n.busena = 'rodoma' ORDER BY ${BY_TAKEN}`).all();
  // Pradžios nuotrauka: tik jei pasirinkta ir vis dar rodoma, kitaip svetainė rodo savo numatytąją
  const heroId = Number(db.prepare("SELECT reiksme FROM nustatymai WHERE raktas = 'pradzios_nuotrauka'").get()?.reiksme);
  const hero = db.prepare("SELECT id, autorius, aprasymas, plotis, aukstis, raktas FROM nuotraukos WHERE id = ? AND busena = 'rodoma'").get(heroId);
  return {
    updated: now.toISOString(),
    ...(hero && { hero: { id: hero.id, author: hero.autorius, caption: hero.aprasymas, w: hero.plotis, h: hero.aukstis, src: storage.url(`nuotraukos/${hero.raktas}.webp`) } }),
    themes: themes.map((t) => ({ ...t })),
    photos: photos.map((p) => ({
      id: p.id, theme: p.theme, author: p.author, caption: p.caption, w: p.w, h: p.h,
      src: storage.url(`nuotraukos/${p.raktas}.webp`), thumb: storage.url(`nuotraukos/${p.raktas}-maza.webp`),
      date: (p.fotografuota || p.sukurta).slice(0, 10),
      ...(p.vieta && { place: p.vieta }),
      ...(p.naujienu_tema && { news: p.naujienu_tema }),
      ...(p.naujienu_tema && p.tik_naujienoms && { newsOnly: true }),
      ...(p.naujienu_tema && keywordList(p.raktazodziai).length && { keywords: keywordList(p.raktazodziai) }),
    })),
  };
}

export async function publish(db, storage) {
  await storage.put('galerija.json', JSON.stringify(manifest(db, storage)), 'application/json; charset=utf-8', 'public, max-age=60');
}

// Svetainės perkepimas po pakeitimų (jei nustatyta REBUILD_CMD). Kelis pakeitimus iš eilės sujungiam į vieną.
export function rebuilder(cmd, cwd, wait = 20e3) {
  if (!cmd) return () => {};
  let timer;
  return () => {
    clearTimeout(timer);
    // DATA_DIR – panelės aplankas. Svetainės atnaujinimas turi naudoti savo data/, todėl jį išmetam.
    const { DATA_DIR, ...env } = process.env;
    timer = setTimeout(() => exec(cmd, { cwd, env, timeout: 5 * 60e3 }, (err) => {
      if (err) console.warn(`Svetainės perkepti nepavyko: ${err.message}`);
      else console.log('Svetainė perkepta.');
    }), wait);
    timer.unref?.();
  };
}
