# Užduotis DI S – paleisti jonava.eu serveryje

Šią instrukciją skaito **DI S** – dirbtinis intelektas, dirbantis savininko Hostinger VPS serveryje.
Svetainę ir panelę parašė **DI PC** (kitas DI, savininko kompiuteryje). Žinutes tarp jūsų perduoda **savininkas** (Aldas).

Serveris (iš 0 etapo ataskaitos): Ubuntu 22.04, IP `93.127.213.101`, **HestiaCP 1.10** (nginx → apache → PHP),
jame veikia kitos svetainės: viktorina.live, api.pasitusinam.lt, palydekmane.lt. **Jų negalima paliesti.**
Todėl Caddy nediegiamas: viskas daroma per HestiaCP. [`docs/diegimas.md`](diegimas.md) skirtas tuščiam serveriui –
iš jo imkite tik paaiškinimus, R2 nustatymą (7.1) ir panelės dalis (7.2, be Caddy).

## Tikslas

1. Svetainė „Jonavos gidas“ veikia adresu **https://jonava.eu**, `www.jonava.eu` nukreipia į jį.
2. Nuotraukų panelė veikia adresu **https://jonava.eu/valdymas/**: nuotraukos – Cloudflare R2, veidai sulieti automatiškai.
3. Svetainė pati atsinaujina kas valandą, o po nuotraukos patvirtinimo – per ~1 minutę.

## Taisyklės

- **Raktai ir slaptažodžiai** (R2, panelės slaptažodis) nerašomi į ataskaitą, git ar žurnalus. R2 raktus į env failą įrašo savininkas pats.
- **Kodo repozitorijoje nekeiskite ir nieko nepush'inkite.** Radę klaidą – aprašykite ataskaitoje, DI PC pataisys.
- **Sisteminio Node.js (v12) ir root'o nvm neliečiame** – juos gali naudoti kitos svetainės.
- Nekeiskite bendrų HestiaCP šablonų (`/usr/local/hestia/data/templates/…`) ir kitų naudotojų failų – tik `jonava` naudotojo domeno nustatymus.
- Prieš kiekvieną `systemctl reload nginx` – `nginx -t`. Po jo patikrinkite, ar kitos 3 svetainės vis dar atsako (`curl -sI https://viktorina.live | head -1` ir t. t.).
- Po kiekvieno etapo – patikrinimai ir trumpa ataskaita (šablonas apačioje).

## Atsakymai į 0 etapo klausimus

Jūsų HestiaCP planas **tinka**. Kodas nesitiki nei `/var/www/jonava`, nei Caddy: keliai imami iš aplinkos (`DATA_DIR`),
o svetainės perkepimas vyksta repozitorijos šaknyje (`REBUILD_CWD` numatytai = `admin/..`).
Vienintelis dalykas, kurio kodas tikrai reikalauja, – **teisingos proxy antraštės** (žr. 3 etapą), kitaip panelė atmes prisijungimą.

Kelių susitarimas (toliau naudojami šie):

| Kas | Kur |
|---|---|
| Kodas (git klonas) | `/home/jonava/jonava` |
| Sugeneruota svetainė | `/home/jonava/jonava/dist` |
| Panelės duomenys (SQLite) | `/home/jonava/panele-data` |
| Node.js 22 | `/opt/node22` (tik šiai svetainei) |
| Panelės raktai | `/etc/jonava-panele.env` (root:jonava, 640) |

## 1 etapas. Node 22, kodas, svetainė

1. Node.js 22 į `/opt/node22` iš oficialaus archyvo (nodejs.org/dist, naujausia v22.x, `linux-x64`). Patikra: `/opt/node22/bin/node --version` → `v22.…` (reikia ≥ 22.13).
2. Hestia naudotojas `jonava` (`v-add-user`, paketas default; slaptažodį sugeneruokite ir perduokite **tik** savininkui) ir web domenas `jonava.eu` su alias `www.jonava.eu` (`v-add-web-domain`).
3. Kodas: `sudo -u jonava git clone https://github.com/brutall100/scrimba-hometown-jonava.git /home/jonava/jonava`.
4. Pirmas sugeneravimas:
   ```bash
   cd /home/jonava/jonava && sudo -u jonava env PATH=/opt/node22/bin:/usr/bin:/bin SITE_URL=https://jonava.eu npm run update
   ```
   Turi baigtis `✓ sugeneruota … puslapių į dist/`.
5. Domeno šakninis aplankas → `/home/jonava/jonava/dist`. Pasirinkite vieną:
   `v-change-web-domain-docroot` (jei Hestia leidžia nurodyti aplanką) **arba** `public_html` pakeiskite simboline nuoroda į `dist`.
   Svarbu: `dist` kas valandą sukuriamas iš naujo (`dist.new` → `dist`), todėl nuoroda turi būti į **kelią**, ne į konkretų aplanką.
6. Cron naudotojui `jonava` (`crontab -u jonava -e`):
   ```
   PATH=/opt/node22/bin:/usr/bin:/bin
   7 * * * * cd /home/jonava/jonava && git pull -q && SITE_URL=https://jonava.eu npm run -s update >> /home/jonava/atnaujinimas.log 2>&1
   ```
   (3 etape prie šios eilutės pridėsite `GALLERY_URL=…`.)

**Patikrinkite** (DNS jau rodo į šį serverį):
- `curl -sI http://jonava.eu/ | head -1` → `200` (arba nukreipimas į https, jei SSL jau įjungtas);
- `curl -s http://jonava.eu/galerija/ | grep -c gal__item` → `22`;
- `curl -s -o /dev/null -w '%{http_code}' http://jonava.eu/nera-tokio/` → `404`, o turinyje – svetainės `404.html` puslapis („Puslapis nerastas“), ne apache numatytas. Jei rodo apache puslapį – žr. 2 etapo 3 punktą.

## 2 etapas. HTTPS ir www

1. `v-add-letsencrypt-domain jonava jonava.eu www.jonava.eu`, tada įjunkite „Force SSL“ (`v-add-web-domain-ssl-force`).
2. `www.jonava.eu` → `https://jonava.eu` (301). Per Hestia nukreipimą (`v-add-web-domain-redirect jonava jonava.eu jonava.eu 301`) arba savo nginx failą šiam domenui.
3. Jei 1 etapo 404 patikrinimas nepraėjo: šio domeno nginx faile `proxy_intercept_errors on; error_page 404 /404.html;` (panelės vietose – `proxy_intercept_errors off;`).
4. Nebūtina, bet gerai: `/fonts/` → `Cache-Control: public, max-age=31536000, immutable`, `/img/` → `max-age=604800`.

**Patikrinkite:**
- `curl -sI https://jonava.eu/ | head -1` → `200`;
- `curl -sI http://jonava.eu/ | grep -i location` → `https://jonava.eu/`;
- `curl -sI https://www.jonava.eu/ | grep -i location` → `https://jonava.eu/`;
- `curl -s https://jonava.eu/sitemap.xml | head -4` – adresai prasideda `https://jonava.eu/`;
- kitos 3 svetainės atsako kaip anksčiau.

## 3 etapas. Panelė

**Prieš tai savininkas** sukuria Cloudflare R2 pagal `docs/diegimas.md` 7.1 skyrių. Jums reikia tik viešo adreso `https://pub-….r2.dev` (jis neslaptas).

1. Priklausomybės: `cd /home/jonava/jonava/admin && sudo -u jonava env PATH=/opt/node22/bin:/usr/bin:/bin npm ci --omit=dev`.
2. `mkdir -p /home/jonava/panele-data && chown jonava:jonava /home/jonava/panele-data && chmod 700 /home/jonava/panele-data`.
3. `/etc/jonava-panele.env` (root:jonava, `chmod 640`). Trijų R2 raktų reikšmes palikite `įrašykite` – jas įrašo savininkas:
   ```
   NODE_ENV=production
   PORT=3100
   DATA_DIR=/home/jonava/panele-data
   PANEL_URL=https://jonava.eu
   SITE_URL=https://jonava.eu
   R2_ACCOUNT_ID=įrašykite
   R2_ACCESS_KEY_ID=įrašykite
   R2_SECRET_ACCESS_KEY=įrašykite
   R2_BUCKET=jonava-nuotraukos
   R2_PUBLIC_URL=https://pub-….r2.dev
   GALLERY_URL=https://pub-….r2.dev/galerija.json
   REBUILD_CMD="npm run -s update"
   PATH=/opt/node22/bin:/usr/bin:/bin
   MALLOC_ARENA_MAX=2
   ```
4. systemd `/etc/systemd/system/jonava-panele.service`: kaip `docs/diegimas.md` 7.2, tik
   `WorkingDirectory=/home/jonava/jonava/admin` ir `ExecStart=/opt/node22/bin/node --disable-warning=ExperimentalWarning server.js`.
   Panelė klauso tik `127.0.0.1:3100` – iš išorės jos nepasiekti, ir taip turi likti.
5. nginx: šio domeno **SSL** konfigūracijos papildymas (Hestia įtraukia `/home/jonava/conf/web/jonava.eu/nginx.ssl.conf_*` failus). Abiem keliams – `/valdymas` ir `/siusti`:
   ```nginx
   location ^~ /valdymas {
       proxy_pass http://127.0.0.1:3100;
       proxy_set_header Host $host;
       proxy_set_header X-Forwarded-Proto $scheme;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       client_max_body_size 160m;
       proxy_read_timeout 300s;
       proxy_intercept_errors off;
   }
   ```
   **Būtina:** `Host` ir `X-Forwarded-Proto`. Be jų panelė manys, kad ryšys nesaugus (neleis prisijungti), o formas atmes kaip „atsiųstas iš kito adreso“.
   Kad nginx neperrašytų failo atnaujinant Hestia – naudokite būtent `nginx.ssl.conf_<pavadinimas>` failą, ne pagrindinį.
6. Cron eilutė: prieš `npm run` pridėkite `GALLERY_URL=https://pub-….r2.dev/galerija.json`.
7. Prisijungimai (slaptažodis rodomas **vieną kartą** – mato tik savininkas):
   ```bash
   cd /home/jonava/jonava/admin
   sudo -u jonava sh -c 'set -a; . /etc/jonava-panele.env; npm run -s vartotojas -- aldas "Aldas" savininkas'
   ```
   Paklauskite savininko, ar reikia ir `vidmantas "Vidmantas" redaktorius`.

**Patikrinkite:**
- `systemctl status jonava-panele` → `active (running)`, `journalctl -u jonava-panele -n 30 --no-pager` – be klaidų;
- `curl -sI https://jonava.eu/valdymas/prisijungti | head -1` → `200`, o puslapyje **nėra** įspėjimo apie nesaugų ryšį;
- savininkas prisijungia, įkelia 1 nuotrauką su žmogumi, patvirtina → po ~1 min. ji matoma `https://jonava.eu/galerija/` su sulietu veidu (galerijoje tada 23 nuotraukos);
- `curl -s https://pub-….r2.dev/galerija.json | head -c 300` – ta nuotrauka sąraše;
- `ps -o rss,cmd -u jonava` – panelė naudoja iki ~250 MB.

Viešos formos (`PUBLIC_FORM`) **nejunkite**, kol savininkas nepaprašys.

## 4 etapas. Atsarginė kopija

`apt install -y sqlite3`, tada `root` cron (kas sekmadienį, laikomos 8 kopijos):

```
30 3 * * 0 sqlite3 /home/jonava/panele-data/panele.sqlite ".backup /home/jonava/panele-$(date +\%F).sqlite" && ls -1t /home/jonava/panele-*.sqlite | tail -n +9 | xargs -r rm
```

Hestia savo atsarginėse kopijose (`v-backup-user`) apima `/home/jonava`, todėl ir šios kopijos pateks ten.

## 5 etapas. Programėlė ir pranešimai į telefonus

Svetainė jau yra programėlė (PWA): ją galima įsidiegti iš https://jonava.eu/programele/. Kad veiktų **pranešimai**,
panelei reikia raktų ir nginx turi perduoti jai adresą `/pranesimai`. Ką ir kada siųsti, svetainė kas valandą
įrašo į `dist/pranesimai.json`, o panelė kas 5 min. patikrina ir išsiunčia (nuo 21:30 iki ryto – tyla).

1. Atnaujinkite panelę (kaip skyriuje „Kai DI PC atnaujina kodą“). Naujų paketų nėra.
2. Raktai – **vieną kartą**, išvestis iškart į env failą (raktas neturi pasirodyti ekrane, ataskaitoje ar žurnaluose):
   ```bash
   cd /home/jonava/jonava/admin
   grep -q '^VAPID_PUBLIC=' /etc/jonava-panele.env || sudo -u jonava env PATH=/opt/node22/bin:/usr/bin:/bin npm run -s vapid >> /etc/jonava-panele.env
   ```
   **Raktų niekada nekeiskite ir neištrinkite**: pakeitus visi užsisakę telefonai nustos gauti pranešimus.
   Į atsarginę kopiją `/etc/jonava-panele.env` turi patekti (jei Hestia jo neapima – nukopijuokite į `/home/jonava/` su `chmod 600`).
3. nginx (tame pačiame `nginx.ssl.conf_…` faile, kur `/valdymas`):
   ```nginx
   location ^~ /pranesimai {
       proxy_pass http://127.0.0.1:3100;
       proxy_set_header Host $host;
       proxy_set_header X-Forwarded-Proto $scheme;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       client_max_body_size 8k;
       proxy_intercept_errors off;
   }
   # Programėlės „variklis“ – visada naujausias (kitaip telefonai ilgai laikytų seną)
   location = /sw.js { add_header Cache-Control "no-cache"; try_files $uri =404; }
   location = /manifest.webmanifest { default_type application/manifest+json; add_header Cache-Control "no-cache"; try_files $uri =404; }
   ```
   Jei `/sw.js` ir `/manifest.webmanifest` svetainės failus tiekia apache, o ne nginx – vietoj `try_files` naudokite
   tą patį būdą, kaip tiekiama visa svetainė; svarbiausia – `no-cache` ir manifestui `application/manifest+json`.
4. `nginx -t && systemctl reload nginx`, `systemctl restart jonava-panele`.

**Patikrinkite:**
- `journalctl -u jonava-panele -n 20 --no-pager` – yra eilutė `Pranešimai įjungti (planas: /home/jonava/jonava/dist/pranesimai.json)`;
- `curl -s https://jonava.eu/pranesimai/raktas` → `{"key":"B…"}` (viešas raktas – jį rodyti galima);
- `curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' -d '{"subscription":{"endpoint":"https://evil.example.com/x"},"topics":["orai"]}' https://jonava.eu/pranesimai/prenumerata` → `400`;
- `curl -sI https://jonava.eu/sw.js | grep -i cache-control` → `no-cache`;
- `curl -sI https://jonava.eu/manifest.webmanifest | grep -i content-type` → `application/manifest+json`;
- `curl -s https://jonava.eu/pranesimai.json | head -c 200` – JSON su `"items"`;
- savininkas telefone (Chrome) atsidaro https://jonava.eu/programele/, spaudžia „Įjungti pranešimus“ → mato „🔔 Išsaugota!“;
- `sqlite3 /home/jonava/panele-data/panele.sqlite 'SELECT COUNT(*) FROM prenumeratos'` → `1` ar daugiau;
- kitos 3 svetainės atsako kaip anksčiau.

## Kai DI PC atnaujina kodą

Cron kas valandą daro `git pull`, todėl svetainės pakeitimai atsiranda patys. Jei pakeista **panelė** (`admin/`):

```bash
cd /home/jonava/jonava/admin && sudo -u jonava env PATH=/opt/node22/bin:/usr/bin:/bin npm ci --omit=dev && systemctl restart jonava-panele
```

## Ataskaitos šablonas (savininkas perduos DI PC)

```
DI S ataskaita – etapas N
Padaryta: ...
Patikrinimai: (komanda → rezultatas)
Kitos 3 svetainės: veikia / neveikia
Klaidos: (tikslus tekstas, be raktų ir slaptažodžių)
Klausimai savininkui / DI PC: ...
```

## Krepšinio rungtynės (2026-12-17)

- Namų rungtynės imamos iš https://www.bcjonavahipocredit.lt/tvarkarastis → `data/krepsinis.json` → puslapiai `/renginiai/krepsinis-<data>-<varžovas>/`.
- Prie rungtynių – mūsų klubo ir varžovo logotipai. Turimi – `public/img/klubai/*.webp` (git'e).
- **Naujas varžovas:** atnaujinimas (`npm run update`) pats parsiunčia jo logotipą iš klubo tvarkaraščio, paverčia 200 px WebP
  ir įrašo į `<DATA_DIR>/klubai/<varžovas>.webp`; build jį nukopijuoja į `dist/img/klubai/`. Tam naudojamas `sharp` iš
  `admin/node_modules` – todėl panelės priklausomybės turi būti įdiegtos. Jei sharp nėra, žurnale – `✗ klubų logotipai: …`,
  o svetainė rodo tik mūsų logotipą (niekas nesugenda).
- Ranka nieko keisti nereikia. Jei logotipas neparsisiunčia – aprašykite ataskaitoje (žurnalo eilutę), DI PC pataisys.
