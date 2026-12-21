import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export const DEFAULT_THEMES = ['Žiema', 'Pavasaris', 'Vasara', 'Ruduo', 'Gamta ir Neris', 'Miestas ir architektūra', 'Šventės ir renginiai', 'Senoji Jonava'];

const LT = { ą: 'a', č: 'c', ę: 'e', ė: 'e', į: 'i', š: 's', ų: 'u', ū: 'u', ž: 'z' };
export const slugify = (s) => s.toLowerCase().replace(/[ąčęėįšųūž]/g, (c) => LT[c]).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tema';

const LT_MONTHS = ['sausio', 'vasario', 'kovo', 'balandžio', 'gegužės', 'birželio', 'liepos', 'rugpjūčio', 'rugsėjo', 'spalio', 'lapkričio', 'gruodžio'];
const LT_MONTHS_NOM = ['sausis', 'vasaris', 'kovas', 'balandis', 'gegužė', 'birželis', 'liepa', 'rugpjūtis', 'rugsėjis', 'spalis', 'lapkritis', 'gruodis'];
const pad = (n) => String(n).padStart(2, '0');
// Data iš aprašymo: „2026 m. gruodžio 5 d.“ → „2026-12-05“; „2020 m. gegužė“ → „2020-05-01“ (tik mėnuo); nėra – ''
export function ltDate(text) {
  const s = String(text ?? '');
  const day = /(\d{4}) m\. (\p{L}+) (\d{1,2}) d\./u.exec(s);
  const m = day ? LT_MONTHS.indexOf(day[2]) + 1 : 0;
  if (m && +day[3] >= 1 && +day[3] <= 31) return `${day[1]}-${pad(m)}-${pad(day[3])}`;
  const month = /(\d{4}) m\. (\p{L}+)/u.exec(s);
  const n = month ? LT_MONTHS_NOM.indexOf(month[2]) + 1 : 0;
  return n ? `${month[1]}-${pad(n)}-01` : '';
}

export function openDb(dataDir) {
  mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(dataDir === ':memory:' ? ':memory:' : join(dataDir, 'panele.sqlite'));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS vartotojai (
      id INTEGER PRIMARY KEY, prisijungimas TEXT UNIQUE NOT NULL, vardas TEXT NOT NULL,
      slaptazodis TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('savininkas', 'redaktorius')));
    CREATE TABLE IF NOT EXISTS temos (
      id INTEGER PRIMARY KEY, pavadinimas TEXT NOT NULL, slug TEXT UNIQUE NOT NULL, eile INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS nuotraukos (
      id INTEGER PRIMARY KEY, tema_id INTEGER NOT NULL REFERENCES temos(id),
      autorius TEXT NOT NULL, aprasymas TEXT NOT NULL DEFAULT '',
      busena TEXT NOT NULL CHECK (busena IN ('laukia', 'rodoma')),
      raktas TEXT NOT NULL, plotis INTEGER NOT NULL, aukstis INTEGER NOT NULL, veidai INTEGER NOT NULL DEFAULT 0,
      saltinis TEXT NOT NULL, sukurta TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')));
    CREATE TABLE IF NOT EXISTS sesijos (
      zetonas TEXT PRIMARY KEY, vartotojas_id INTEGER NOT NULL REFERENCES vartotojai(id) ON DELETE CASCADE,
      csrf TEXT NOT NULL, galioja INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS nustatymai (raktas TEXT PRIMARY KEY, reiksme TEXT NOT NULL);
    -- Kiti renginiai: DI radiniai (laukia patvirtinimo) ir pridėti ranka
    CREATE TABLE IF NOT EXISTS renginiai (
      id INTEGER PRIMARY KEY, pavadinimas TEXT NOT NULL, data TEXT NOT NULL, laikas TEXT NOT NULL DEFAULT '',
      vieta TEXT NOT NULL DEFAULT '', adresas TEXT NOT NULL DEFAULT '', kaina TEXT NOT NULL DEFAULT '', nuoroda TEXT NOT NULL DEFAULT '',
      busena TEXT NOT NULL CHECK (busena IN ('laukia', 'rodoma', 'atmesta')), saltinis TEXT NOT NULL DEFAULT 'di',
      sukurta TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')));
    -- Pranešimai: anoniminis telefono adresas, raktai šifravimui, pasirinktos temos, kurią dieną gavo paskutinį
    CREATE TABLE IF NOT EXISTS prenumeratos (
      endpoint TEXT PRIMARY KEY, p256dh TEXT NOT NULL, auth TEXT NOT NULL, temos TEXT NOT NULL,
      diena TEXT NOT NULL DEFAULT '', sukurta TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')));
    CREATE TABLE IF NOT EXISTS issiusta (
      endpoint TEXT NOT NULL REFERENCES prenumeratos(endpoint) ON DELETE CASCADE, pranesimas TEXT NOT NULL, diena TEXT NOT NULL,
      PRIMARY KEY (endpoint, pranesimas));
  `);
  // Vieta: kavinės ar baro raktas (foodKey), jei nuotrauka rodoma jos kortelėje svetainėje
  if (!db.prepare('PRAGMA table_info(nuotraukos)').all().some((c) => c.name === 'vieta')) {
    db.exec("ALTER TABLE nuotraukos ADD COLUMN vieta TEXT NOT NULL DEFAULT ''");
  }
  // Suspaudimas: originalo ir svetainėje rodomos WebP dydis baitais (senoms nuotraukoms – 0, nežinoma)
  const cols = db.prepare('PRAGMA table_info(nuotraukos)').all().map((c) => c.name);
  if (!cols.includes('dydis_pries')) db.exec('ALTER TABLE nuotraukos ADD COLUMN dydis_pries INTEGER NOT NULL DEFAULT 0');
  if (!cols.includes('dydis_po')) db.exec('ALTER TABLE nuotraukos ADD COLUMN dydis_po INTEGER NOT NULL DEFAULT 0');
  // Naujienų tema: prie kokių naujienų svetainė rodo šią nuotrauką (tuščia – nerodo)
  if (!cols.includes('naujienu_tema')) db.exec("ALTER TABLE nuotraukos ADD COLUMN naujienu_tema TEXT NOT NULL DEFAULT ''");
  // 1 – rodoma tik prie naujienų, ne galerijoje (pvz., eurai iš arti)
  if (!cols.includes('tik_naujienoms')) db.exec('ALTER TABLE nuotraukos ADD COLUMN tik_naujienoms INTEGER NOT NULL DEFAULT 0');
  // Raktažodžiai iliustracijai prie naujienų („girtas, promilės“) – svetainė parenka nuotrauką pagal antraštę
  if (!cols.includes('raktazodziai')) db.exec("ALTER TABLE nuotraukos ADD COLUMN raktazodziai TEXT NOT NULL DEFAULT ''");
  // Kada fotografuota (iš EXIF, JKC – albumo data; tuščia – nežinoma, rikiuojama pagal įkėlimą)
  if (!cols.includes('fotografuota')) db.exec("ALTER TABLE nuotraukos ADD COLUMN fotografuota TEXT NOT NULL DEFAULT ''");
  // Nuotraukoms be datos (be EXIF, senos JKC) – data iš aprašymo („…, 2021 m. gruodžio 6 d.“, „…, 2020 m. gegužė“)
  db.datesRestored = 0;
  for (const r of db.prepare("SELECT id, aprasymas FROM nuotraukos WHERE fotografuota = ''").all()) {
    const d = ltDate(r.aprasymas);
    if (d) { db.prepare('UPDATE nuotraukos SET fotografuota = ? WHERE id = ?').run(d, r.id); db.datesRestored++; }
  }
  // Vienkartinė pataisa (2026-12-21): DI aprašyme parašė „Nemuno upe“, o Jonava – prie Neries
  if (!db.prepare("SELECT 1 FROM nustatymai WHERE raktas = 'pataisa_nemunas'").get()) {
    db.datesRestored += Number(db.prepare("UPDATE nuotraukos SET aprasymas = replace(aprasymas, 'su Nemuno upe', 'su Neries upe') WHERE aprasymas LIKE '%su Nemuno upe%'").run().changes);
    db.prepare("INSERT INTO nustatymai (raktas, reiksme) VALUES ('pataisa_nemunas', '1')").run();
  }
  // Renginio organizatorius (atskirai nuo vietos, kur vyks)
  if (!db.prepare('PRAGMA table_info(renginiai)').all().some((c) => c.name === 'organizatorius')) {
    db.exec("ALTER TABLE renginiai ADD COLUMN organizatorius TEXT NOT NULL DEFAULT ''");
  }
  if (!db.prepare('SELECT COUNT(*) n FROM temos').get().n) {
    const add = db.prepare('INSERT INTO temos (pavadinimas, slug, eile) VALUES (?, ?, ?)');
    DEFAULT_THEMES.forEach((t, i) => add.run(t, slugify(t), (i + 1) * 10));
  }
  return db;
}
