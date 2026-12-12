// galerija.json: patvirtintų nuotraukų sąrašas, iš kurio svetainė sugeneruoja galeriją.
import { exec } from 'node:child_process';

export function manifest(db, storage, now = new Date()) {
  const themes = db.prepare('SELECT slug, pavadinimas AS name FROM temos ORDER BY eile, pavadinimas').all();
  const photos = db.prepare(`SELECT n.id, t.slug AS theme, n.autorius AS author, n.aprasymas AS caption, n.plotis AS w, n.aukstis AS h, n.raktas, n.sukurta
    FROM nuotraukos n JOIN temos t ON t.id = n.tema_id WHERE n.busena = 'rodoma' ORDER BY n.sukurta DESC, n.id DESC`).all();
  return {
    updated: now.toISOString(),
    themes: themes.map((t) => ({ ...t })),
    photos: photos.map((p) => ({
      id: p.id, theme: p.theme, author: p.author, caption: p.caption, w: p.w, h: p.h,
      src: storage.url(`nuotraukos/${p.raktas}.webp`), thumb: storage.url(`nuotraukos/${p.raktas}-maza.webp`),
      date: p.sukurta.slice(0, 10),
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
