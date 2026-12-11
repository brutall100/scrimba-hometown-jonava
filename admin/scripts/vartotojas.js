// Naujas vartotojas arba naujas slaptažodis esamam:
//   npm run vartotojas -- aldas "Aldas" savininkas
// Slaptažodis sugeneruojamas ir parodomas vieną kartą.
import config from '../src/config.js';
import { openDb } from '../src/db.js';
import { hashPassword, randomPassword } from '../src/auth.js';

const [login, name, role = 'redaktorius'] = process.argv.slice(2);
if (!login || !/^[a-z0-9._-]{3,40}$/.test(login) || !['savininkas', 'redaktorius'].includes(role)) {
  console.log('Naudojimas: npm run vartotojas -- <prisijungimas> "<Vardas>" [savininkas|redaktorius]');
  process.exit(1);
}
const db = openDb(config().dataDir);
const pass = randomPassword();
const old = db.prepare('SELECT id FROM vartotojai WHERE prisijungimas = ?').get(login);
if (old) {
  db.prepare('UPDATE vartotojai SET slaptazodis = ?, role = ? WHERE id = ?').run(hashPassword(pass), role, old.id);
  db.prepare('DELETE FROM sesijos WHERE vartotojas_id = ?').run(old.id);
  console.log(`Vartotojui ${login} nustatytas naujas slaptažodis.`);
} else {
  db.prepare('INSERT INTO vartotojai (prisijungimas, vardas, slaptazodis, role) VALUES (?, ?, ?, ?)').run(login, name || login, hashPassword(pass), role);
  console.log(`Sukurtas vartotojas ${login} (${role}).`);
}
console.log(`Slaptažodis: ${pass}`);
console.log('Užsirašykite jį dabar. Prisijungę galėsite pasikeisti skiltyje „Slaptažodis“.');
