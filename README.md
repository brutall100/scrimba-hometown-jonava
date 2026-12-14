# Jonavos gidas

Savaime atsinaujinantis Jonavos miesto gidas: ką pamatyti, kas vyksta, kur pavalgyti, orai ir naujienos.

![Jonavos gido pradinis puslapis](docs/screenshot.webp)

## Kas yra svetainėje

- **Pradžia:** dabartiniai orai ir prognozė, šios savaitės renginiai, lankytinos vietos, kavinės, naujienos, žemėlapis.
- **Gyva pradžia:** bėganti naujienų ir renginių juosta, Neries linija ir širdelė antraštėje plaka pagal savaitės renginių skaičių („miesto pulsas“), „atnaujinta prieš …“ atsinaujina kas 30 s, pradžios ekrano šviesa keičiasi pagal paros laiką. Skaičiavimai – `src/gyvai.js` (naudojamas ir kepant, ir naršyklėje).
- **Oras fone:** pradžios ekrane (ir švelniau – visame puslapyje nuslinkus žemyn) pagal LHMT orus krenta sniegas, lyja, dulksnoja, kruša, perkūnija, rūkas, šviečia saulė (naktį – žvaigždės); šaltyje (−5° ir žemiau) kampuose ledo raštai, stipriai pučiant – vėjas. Peržiūra bet kada: `/?oras=kruša`, `/?oras=sniegas+šaltis+vėjas` (žodžiai: sniegas, lietus, dulksna, šlapdriba, kruša, lijundra, perkūnija, rūkas, saulė, mažai-debesuota, debesys, naktis, pūga, šaltis, vėjas).
- **Jonavos garsas:** paspaudus širdelę užraše „J♥nava“ (pradžioje) pasigirsta miestas: visada teka Neris, ant jos – oras (vėjas gūsiais, lietus, griaustinis), gyvybė pagal metų ir paros laiką (žiemą zylės ir varnos, šiltuoju metu paukščiai, naktį pelėda), retkarčiais tolimas bažnyčios varpas. Viskas kuriama naršyklėje atsitiktinai (Web Audio, `public/js/garsas.js`), failų nėra. Numatytai išjungtas, pasirinkimas įsimenamas; seka pasirinktą dieną ir peržiūrą `?oras=…`.
- **Renginiai:** visi artimiausi Jonavos kultūros centro renginiai pagal dienas (su schema.org žymomis Google'ui). Kiekvienas renginys turi savo puslapį `/renginiai/<pavadinimas>/`: nuotrauka, trumpas aprašymas, kaina, „Pirkti bilietus“, „Įsidėti į kalendorių“ (`renginys.ics`, su priminimu prieš 2 val.), „Kaip nuvykti“, kavinės netoliese ir kiti renginiai. Sąraše – afiša: artimiausias renginys didelis, kiti kortelėmis su plakatais, filtrai „Šią savaitę“, „Savaitgalį“, „Kinas“, „Nemokami“. Visus renginius galima užsiprenumeruoti telefono kalendoriuje (`/renginiai/kalendorius.ics`: mygtukai „Prenumeruoti“ – webcal://, „Google kalendorius“, „Atsisiųsti failą“); kalendorius pats atsinaujina.
- **Savaitgalio planas:** pradžioje mygtukas „Sudaryti planą“ sudėlioja savaitgalio dieną: ką pamatyti (lyjant – po stogu), kur pavalgyti netoliese (tuo metu atidaryta) ir renginys; „Kitas variantas“ ir „Pasidalinti“. Planą sudaro lankytojo naršyklė (`src/planas.js`, testai `test/planas.test.js`), todėl jis atsitiktinis ir pagal dabartinį laiką.
- **Naujienos:** didžiausia naujausia, kitos kortelėmis, filtras pagal šaltinį. Rodoma tik antraštė, trumpa RSS ištrauka ir nuoroda; portalų nuotraukų nerodome. Vietoj jų – mūsų Jonavos nuotrauka su užrašu „Iliustracija“ ir autoriumi: jei naujienoje minima lankytina vieta – tos vietos, kitaip – vietų ar galerijos nuotrauka (gretimos nesikartoja). Atsidaro naujame skirtuke.
- **Kur pavalgyti:** kortelės su tipo spalva ir piešinuku, ženkliukas „Atidaryta / Uždaryta“, kiek vietų dabar atidaryta. Kortelės viršuje – vietos nuotrauka iš valdymo panelės, o kol jos nėra – žemėlapio gabalėlis (OpenStreetMap) su tašku.
- **Priartinimas:** vietos nuotrauka, renginio plakatas ir kavinės nuotrauka paspaudus atsidaro per visą ekraną (telefone galima didinti pirštais), pradžios nuotrauka slenkant žemyn lėtai artėja.
- **Perėjimai:** tarp puslapių – naršyklės View Transitions (renginio plakatas „išskrenda“ į renginio puslapį), slenkant kortelės švelniai išnyra. Su „mažiau judesio“ nustatymu abu išjungti.
- **Pasivaikščiojimo maršrutai:** `/marsrutai/` – 3 maršrutai (`content/marsrutai.json`, sustojimai – vietų `slug`): žemėlapis su sunumeruotomis vietomis ir linija, ilgis, laikas, atstumai tarp vietų, „Eiti su Google Maps“ (pėsčiųjų kelias per visas vietas). Ilgis = tiesi linija × 1,3, laikas = 4,5 km/h + 10 min prie vietos.
- **Viktorina „Ar pažįsti Jonavą?“:** `/viktorina/` – 10 klausimų kaskart vis kitų: atpažinti vietą iš nuotraukos, gyventojų skaičius ir faktai iš `content/viktorina.json`. Rodo teisingą atsakymą, rezultatą, geriausią rezultatą (naršyklėje), mygtuką „Pasidalinti“ ir kvietimą žaisti gyvai (viktorina.live). Kvietimas – ir pradiniame puslapyje.
- **Ką pamatyti:** 15 vietų su savais aprašymais, nuotraukomis, žemėlapiu ir „Kaip nuvykti“.
- **Naujienos:** naujausios antraštės iš vietos portalų su nuoroda į šaltinį.
- **Galerija:** nuotraukos pagal temas („Žiema“, „Gamta ir Neris“…). Nuotraukos ateina iš valdymo panelės. Galima įdėti ir pačioje svetainėje (`content/galerija.json`, failai `public/img/galerija/`) – jos rodomos po panelės nuotraukų. Kol nuotraukų nėra, galerija ir jos meniu punktas nerodomi. Žmonių veidai sulieti automatiškai.
- Šviesus ir tamsus režimai, pritaikyta telefonui, `sitemap.xml`.

## Kaip tai veikia

Svetainė yra „kepama“: kas valandą serveris parsineša naujus duomenis ir iš jų sugeneruoja paprastus HTML failus.
Lankytojas gauna jau paruoštą puslapį, todėl viskas atsidaro greitai, o serveriui beveik nieko nereikia.

```
src/fetch/renginiai.js  ← jkc.lt/renginiai (+ naujų renginių puslapiai, ne daugiau 8 per kartą; žinomi imami iš ankstesnių duomenų)
src/fetch/naujienos.js  ← Jonavos žinios ir Jonavos naujienos (RSS)
src/fetch/orai.js       ← api.meteo.lt (LHMT)
src/fetch/maistas.js    ← OpenStreetMap (kartą per parą)
src/fetch/statistika.js ← Lietuvos statistikos departamentas (kartą per parą)
src/fetch/galerija.js   ← galerija.json iš Cloudflare R2 (jei nurodytas GALLERY_URL)
        ↓  src/update.js išsaugo į data/*.json
src/build.js + content/vietos.json  →  dist/ (paruošta svetainė)
```

Jei šaltinis neatsako, paliekami paskutiniai geri duomenys, todėl svetainėje nebūna tuščių skilčių.

## Paleisti savo kompiuteryje

Reikia Node.js 22. Jokių papildomų paketų diegti nereikia.

```bash
npm run update   # parsineša duomenis ir sugeneruoja dist/
npm run dev      # sugeneruoja ir paleidžia http://localhost:8000
npm test         # testai
```

## Nuotraukų valdymo panelė (`admin/`)

Atskira Node programa serveryje. Per ją jūs ir pagalbininkai keliate nuotraukas.
Vieša forma `/siusti/` jonaviečiams yra, bet numatytai išjungta (įjungiama `PUBLIC_FORM=1`).

1. Kiekvienoje nuotraukoje kompiuteris suranda žmonių veidus ir juos sulieja (YuNet modelis).
2. Nuotrauka paverčiama WebP, pašalinami EXIF duomenys (GPS, telefono modelis).
3. Patvirtintos nuotraukos keliauja į Cloudflare R2, kartu atnaujinamas `galerija.json`.
4. Svetainė pasiima `galerija.json` ir sugeneruoja puslapį `/galerija/`: pirma panelės nuotraukos, po jų – svetainės pradinės.

Nuotraukai skiltyje „Taisyti“ galima pasirinkti „Kavinės kortelė“ – tada ji rodoma tos vietos kortelėje puslapyje „Kur pavalgyti“. Kavinių sąrašą panelė ima iš svetainės `data/maistas.json` (kitą kelią galima nurodyti `FOOD_FILE`).

Jei autorius nepalieka aprašymo, panelė jį sukuria pati. Iš nuotraukos duomenų paima artimiausią lankytiną vietą (iki 250 m, kitaip „Jonava“) ir mėnesį, pvz. „Joninių slėnis, 2026 m. sausis“. Jei nurodytas `GEMINI_API_KEY` (arba `GEMINI_API`), Google Gemini parašo trumpą sakinį, kas matyti nuotraukoje. Jam siunčiama sumažinta kopija su jau sulietais veidais ir be EXIF. Modelį galima pakeisti `GEMINI_MODEL` (numatytai `gemini-flash-lite-latest`). Tikslios GPS vietos niekur nesaugomos. Jei DI neatsako, lieka aprašymas iš duomenų.

Tema panelėje nebūtina. Nepasirinkus jos, Gemini parenka temą iš sąrašo pagal tai, kas nuotraukoje (tuo pačiu kreipimusi, kaip ir aprašymas). Be DI tema parenkama pagal nuotraukos mėnesį (žiema, pavasaris, vasara, ruduo). Jei datos nėra, tema bus „Miestas ir architektūra“. Įkėlimo formoje pasirinktos nuotraukos iškart rodomos miniatiūromis.

Temas ir vartotojus tvarko savininkas panelėje. Jei vieša forma įjungta, lankytojų nuotraukos laukia patvirtinimo.

```bash
cd admin
npm install
npm run vartotojas -- aldas "Aldas" savininkas   # sukuria savininką ir parodo slaptažodį
npm start                                        # http://127.0.0.1:3100/valdymas/
npm test
```

Be Cloudflare nustatymų nuotraukos saugomos aplanke `admin/data/viesa/` – patogu išbandyti savo kompiuteryje.
Kaip įjungti serveryje su Cloudflare R2: [docs/diegimas.md](docs/diegimas.md), 7 skyrius.

## Kaip pakeisti turinį

- **Lankytinos vietos:** `content/vietos.json` (tekstai, adresai, koordinatės, nuotraukos).
- **Atsarginis kavinių sąrašas:** `content/maistas-atsarginis.json` (rodomas, kol OpenStreetMap neatsako).
- **Nuotraukos:** `public/img/vietos/`. Naudokite tik savas arba laisvos licencijos nuotraukas ir nurodykite autorių.
- **Spalvos ir šriftai:** `public/css/site.css` (`:root`).
- **Pavadinimas, kūrėjo nuoroda:** `src/site.config.js`.
- **Gyvos viktorinos adresas:** `QUIZ_LIVE_URL` (numatytai `https://viktorina.live`).

## Diegimas

- Tikra svetainė: https://jonava.eu, Hostinger VPS su HestiaCP. Žingsniai aprašyti [docs/diegimas.md](docs/diegimas.md), užduotis serverio DI – [docs/DI-S.md](docs/DI-S.md).
- Nemokama peržiūra: GitHub Actions kas 6 valandas sugeneruoja svetainę į GitHub Pages (`.github/workflows/pages.yml`).

## Šaltiniai ir licencijos

- Renginiai: [Jonavos kultūros centras](https://www.jkc.lt/renginiai). Rodomas pavadinimas, laikas, kaina, plakatas (iš jkc.lt) ir tik aprašymo pradžia (pirma pastraipa, iki 300 ženklų) su nuoroda „Skaityti visą aprašymą – jkc.lt“.
- Naujienos: [Jonavos žinios](https://www.jonavoszinios.lt), [Jonavos naujienos](https://www.jonavosnaujienos.lt). Rodoma antraštė, trumpa ištrauka iš RSS ir nuoroda; portalų nuotraukų nerodome.
- Orai: [LHMT](https://api.meteo.lt).
- Kavinės ir žemėlapis: © [OpenStreetMap](https://www.openstreetmap.org/copyright) bendraautoriai (ODbL). Užrašas yra ir prie kavinių kortelių žemėlapių.
- Nuotraukos: [Wikimedia Commons](https://commons.wikimedia.org), autoriai ir licencijos nurodyti prie kiekvienos nuotraukos. Galerijos nuotraukos – jas atsiuntusių žmonių.
- Veidų paieška: YuNet modelis iš [OpenCV Zoo](https://github.com/opencv/opencv_zoo) (MIT). Bandymų nuotrauka – NASA (vieša nuosavybė).
- Šriftai: Newsreader ir Manrope (SIL Open Font License), laikomi savo serveryje.
- Žemėlapio biblioteka: [Leaflet](https://leafletjs.com) (BSD-2).

Pradžioje tai buvo Scrimba kurso projektas „Hometown homepage“.
