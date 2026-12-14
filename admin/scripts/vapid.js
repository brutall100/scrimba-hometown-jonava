// Vienkartinis pranešimų raktų sukūrimas. Išvestį iškart nukreipkite į env failą – raktas neturi pasirodyti ekrane:
//   npm run -s vapid >> /etc/jonava-panele.env
// Raktų vėliau NEKEISKITE: pakeitus visi užsisakę telefonai nustos gauti pranešimus.
import { generateVapidKeys } from '../src/webpush.js';

const { publicKey, privateKey } = generateVapidKeys();
process.stdout.write(`VAPID_PUBLIC=${publicKey}\nVAPID_PRIVATE=${privateKey}\n`);
