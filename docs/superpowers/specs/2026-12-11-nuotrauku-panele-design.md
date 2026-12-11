# Nuotraukų valdymo panelė ir galerija

Data: 2026-12-11

## Ko norima

- Valdymo panelė, per kurią galima kelti nuotraukas su temomis („Žiema“, „Gamta ir Neris“ ir kt.).
- Kelia savininkas ir keli pagalbininkai (kiekvienas su savo prisijungimu), o jonaviečiai gali atsiųsti
  nuotrauką per viešą formą. Jų nuotraukos rodomos tik savininkui ar pagalbininkui patvirtinus.
- Temas savininkas tvarko pats panelėje. Pradžioje – 8 temos: Žiema, Pavasaris, Vasara, Ruduo, Gamta ir Neris,
  Miestas ir architektūra, Šventės ir renginiai, Senoji Jonava.
- Nuotraukos saugomos Cloudflare R2, paverstos į WebP.
- Žmonių veidai suliejami automatiškai, be rankinės peržiūros. Originalas su veidais niekur nesaugomas.
- Siuntėjas nurodo: nuotrauką, temą, vardą arba slapyvardį, nebūtiną trumpą aprašymą, sutikimą. El. pašto neprašoma.

**Pakeitimas (2026-12-11):** vieša forma numatytai išjungta. Ją įjungia `PUBLIC_FORM=1` (panelėje ir svetainės
kepykloje). Kai išjungta, `/siusti/` grąžina „Puslapis nerastas“, panelėje nerodoma skiltis „Laukia patvirtinimo“,
o svetainėje nėra mygtuko „Atsiųskite savo nuotrauką“. Turnstile reikalingas tik su įjungta forma.

## Architektūra

```
Siuntėjas / panelė ─► admin/ programa VPS'e ─► Cloudflare R2 (WebP + galerija.json)
                      (veidai, WebP)                    │
                                                        ▼
                                  svetainės kepykla (šaltinis „galerija“) ─► /galerija/
```

### admin/ – valdymo programa

Atskiras aplankas su savo `package.json`, kad statinė svetainė liktų be priklausomybių.

- **Priklausomybės:** express (maršrutai), multer (failų priėmimas į atmintį), sharp (WebP, pasukimas,
  liejimas, EXIF šalinimas), onnxruntime-node + YuNet modelis (veidai), aws4fetch (R2 parašai).
- **Be papildomų bibliotekų:** duomenų bazė – Node 22 `node:sqlite`; slaptažodžiai – `crypto.scrypt`;
  sesijos, CSRF, užklausų ribojimas ir saugumo antraštės – keli šimtai eilučių savo kodo;
  HTML – tas pats saugus `html` šablonas iš `src/html.js`.
- **Duomenys:** `DATA_DIR` (numatytai `admin/data`): `panele.sqlite` ir `laukia/` (patvirtinimo laukiančios,
  jau sulietos nuotraukos). Niekada necommit'inama.

### Lentelės

- `vartotojai`: id, prisijungimas, vardas, slaptažodžio maiša, rolė (`savininkas` arba `redaktorius`).
- `temos`: id, pavadinimas, slug, eilė.
- `nuotraukos`: id, tema, autorius, aprašymas, būsena (`laukia` / `rodoma`), failo raktas, plotis, aukštis,
  rastų veidų skaičius, šaltinis (`panele` / `lankytojas`), sukūrimo laikas.
- `sesijos`: žetonas, vartotojas, CSRF žetonas, galiojimo pabaiga.

### Rolės

- **Savininkas:** viskas, ką gali redaktorius, ir dar temos bei vartotojai.
- **Redaktorius:** kelia nuotraukas, tvirtina ir atmeta laukiančias, trina rodomas.
- Pirmas savininkas sukuriamas komanda `npm run vartotojas -- prisijungimas "Vardas" savininkas`
  (atspausdina atsitiktinį slaptažodį vieną kartą).

### Puslapiai

- `/siusti/` – vieša forma „Atsiųskite nuotrauką“ ir padėkos puslapis.
- `/valdymas/prisijungti`, `/valdymas/atsijungti`.
- `/valdymas/` – laukiančios (su temos pasirinkimu, „Rodyti“ / „Atmesti“) ir rodomos nuotraukos („Ištrinti“).
- `/valdymas/ikelti` – kelios nuotraukos iš karto, tema, autorius, aprašymas. Iš panelės įkeltos rodomos iš karto.
- `/valdymas/temos` – pridėti, pervadinti, keisti eilę, ištrinti (tik tuščią).
- `/valdymas/vartotojai` – tik savininkui: pridėti, ištrinti, naujas slaptažodis.
- `/valdymas/slaptazodis` – pasikeisti savo slaptažodį.

## Nuotraukos kelias

1. Failas priimamas į atmintį (iki 15 MB). Formatas tikrinamas pagal turinį (sharp), ne pagal pavadinimą:
   JPEG, PNG, WebP.
2. Pasukama pagal EXIF, sumažinama iki 2000 px ilgiausios kraštinės.
3. Veidų paieška (YuNet, 640×640 įvestis): visas vaizdas ir persidengiančios plytelės, kad būtų rasti ir
   maži veidai. Žemas slenkstis (0,6), kad geriau būtų sulieta per daug nei per mažai.
4. Kiekvienas veidas praplečiamas (plaukai, ausys) ir suliejamas elipse: sritis sumažinama iki kelių taškų
   ir išliejama, todėl atkurti neįmanoma.
5. Išsaugoma WebP (q80) ir maža versija (640 px, q72). sharp neperkelia EXIF (GPS, telefono modelio).
6. Lankytojo nuotrauka – į `laukia/` serveryje. Panelės nuotrauka arba patvirtinta – į R2,
   `nuotraukos/<id>-<atsitiktinis>.webp` ir `-maza.webp`, ir iš naujo įrašomas `galerija.json`.
7. Atmetus arba ištrynus failai ištrinami iš disko ar R2.

Nuotraukos apdorojamos po vieną (eilė), kad serveris neužimtų daug atminties.

### Saugykla

- R2 per S3 API (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_URL`).
- Jei R2 nenustatytas – vietinis aplankas `DATA_DIR/viesa/`, programa jį rodo adresu `/viesa/`
  (kūrimui ir bandymams).

### galerija.json

```json
{ "updated": "2026-12-11T10:00:00Z",
  "themes": [{ "slug": "ziema", "name": "Žiema" }],
  "photos": [{ "id": 12, "theme": "ziema", "author": "Jonas", "caption": "…", "w": 2000, "h": 1333,
               "src": "https://…/nuotraukos/12-ab12.webp", "thumb": "https://…/nuotraukos/12-ab12-maza.webp",
               "date": "2026-12-11" }] }
```

Po kiekvieno pakeitimo programa gali paleisti `REBUILD_CMD` (pvz. `npm run -s update`), kad svetainė
atsinaujintų iš karto, o ne po valandos.

## Svetainė

- Naujas šaltinis `src/fetch/galerija.js`: paima `GALLERY_URL`, patikrina struktūrą, palieka tik http(s) nuorodas.
  Jei `GALLERY_URL` nenustatytas – šaltinis praleidžiamas.
- Puslapis `/galerija/` su temų mygtukais (tik temos, kuriose yra nuotraukų), autorius po nuotrauka,
  paspaudus – didelė nuotrauka `<dialog>` lange.
- Pradiniame puslapyje – juosta su 6 naujausiomis nuotraukomis, jei jų yra.
- Nuoroda „Atsiųskite savo nuotrauką“ – jei nustatytas `PANEL_URL`.

## Saugumas

- Slaptažodžiai: scrypt su druska. Prisijungimų ribojimas: 10 bandymų per 15 min. iš vieno IP.
- Sesijos slapuke: HttpOnly, SameSite=Lax, Secure per HTTPS. Gamyboje prisijungti per HTTP neleidžiama.
- CSRF žetonas kiekvienoje formoje ir `Origin` patikra.
- Vieša forma: Cloudflare Turnstile (jei nustatyti `TURNSTILE_SITE_KEY` ir `TURNSTILE_SECRET`), slaptas
  „medaus puodynės“ laukas, ne daugiau kaip 5 siuntimai per valandą iš vieno IP, privalomas sutikimas.
- Antraštės: CSP (`default-src 'self'`, Turnstile ir R2 leidžiami atskirai), `X-Frame-Options: DENY`,
  `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.
- Laukiančios nuotraukos rodomos tik prisijungusiems.

## Klaidos

- Netinkamas failas, per didelis failas, nėra temos, nėra sutikimo – aiškus lietuviškas pranešimas toje pačioje formoje.
- R2 neatsako – nuotrauka lieka laukiančiųjų sąraše arba rodomas pranešimas „Nepavyko įkelti, bandykite dar kartą“.
- Svetainė: jei `galerija.json` nepasiekiamas, rodoma paskutinė gera galerija (kaip kituose šaltiniuose).

## Bandymai

- `admin/test/`: veidų radimas NASA įgulos nuotraukoje (vieša nuosavybė), liejimas sumažina detales veido vietoje,
  WebP be EXIF, prisijungimas, CSRF, rolės, vieša forma (medaus puodynė, sutikimas, ribojimas),
  tvirtinimas ir galerija.json.
- `test/`: galerijos šaltinio tikrinimas ir `/galerija/` puslapis.
