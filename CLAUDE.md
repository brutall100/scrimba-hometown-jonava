# CLAUDE.md – Jonavos gidas (jonava.eu)

Šį failą DI perskaito kiekvienos sesijos pradžioje. Išsamus aprašas – `README.md`, diegimas – `docs/diegimas.md`, užduotys serverio DI – `docs/DI-S.md`.

## Apie projektą

- Savaime atsinaujinantis Jonavos miesto gidas: renginiai, lankytinos vietos, kavinės, naujienos, orai, galerija, maršrutai, viktorina.
- Svetainė „kepama“: kas valandą parsiunčiami duomenys (`src/fetch/*` → `data/*.json`), `src/build.js` sugeneruoja statinį `dist/`.
- Šaknis – Node 22 **be jokių paketų**. Valdymo panelė `admin/` – atskira programa (Express, `node:sqlite`, sharp, veidų liejimas, Gemini).
- Žmonės: Aldas – savininkas; Vidmantas Kalita – kelia nuotraukas per panelę.

## Kaip dirbti

- Kalbėk lietuviškai, trumpai, paprastais žodžiais (kaip vaikui).
- Lankytojui matomi tekstai – lietuviškai: kabutės „…“, brūkšnys –, mygtukai – veiksmažodžiai („Išsaugoti“).
- Prieš didelį pakeitimą parodyk planą. Kai yra pasirinkimų – pasiūlyk 2–3 variantus su rekomendacija.
- Testą rašyk pirma (TDD). Klaidos priežastį rask matuodamas, ne spėdamas.
- Po vizualių pakeitimų tikrink Playwright: kompiuteris 1440 (ar 1900) px ir telefonas 390 px; `dist/` tiekiamas vietiniu http serveriu.
- Baigus: `npm test` (ir `cd admin && npm test`, jei liesta panelė) → commit → push į `main`. Be PR.

## Komandos

```bash
npm test                 # svetainės testai (test/*.test.js)
npm run build            # dist/ iš data/ (be interneto)
npm run update           # parsiųsti duomenis + build
npm run dev              # build + http://localhost:8000
cd admin && npm test     # panelės testai
```

## Diegimas

- Tikra svetainė: https://jonava.eu (Hostinger VPS, HestiaCP). Serverį tvarko **kitas DI („DI S“)**; šioje sesijoje prieigos prie serverio nėra.
- Serveryje kas valandą **:07** – git pull iš `main`, update, build; pakitus `admin/` – panelė persikrauna pati.
- Rankiniu būdu (paleidžia DI S): `/home/jonava/bin/deploy.sh`.
- Pastaba DI S: nginx `.ics` failus turi tiekti kaip `text/calendar`.

## Ko neliesti

- Duomenų neištrinti, `.env` nekeisti be leidimo. `data/`, `admin/data/`, `dist/` – niekada necommit'inti.
- Raktai ir slaptažodžiai (Cloudflare, Gemini) – niekada į pokalbį, git ar žurnalus.
- Panelės (`admin/`) spalvų nekeisti.
- Naršyklėje veikiantys moduliai (`src/hours.js`, `gyvai.js`, `planas.js`, `viktorina.js`, `sw.js`, `dezute.js`) kopijuojami į `dist/js` – jie turi likti gryni: be Node modulių, importuoti gali tik vienas kitą (pvz. `planas.js` → `hours.js`).

## Našumas (yra testai)

- Judančiai pradžios nuotraukai – jokio `filter`; `.wx` – jokio `backdrop-filter`.
- Priartinimas slenkant – ant `.hero__media img`, ne ant viso `.hero__media` bloko. Kitaip slenkant trūkčioja bėganti juosta.
- Matavimas: Playwright tracing, `PipelineReporter` būsena `STATE_DROPPED`, CPU sulėtintas 4×.
- Podėlis (ETag): `?v=` – dizaino ir JS turinio „piršto atspaudas“ (`assetVersion`), ne laikas; build kepa į `dist.new`, nepasikeitusiems failams grąžina seną datą (`keepTimes`), .ics `DTSTAMP` – dienos pradžia. Kas valandą keičiasi tik `index.html` ir `pranesimai.json`. Serveryje: `?v=` CSS/JS – 1 m. immutable, be `?v=` JS, HTML, `sw.js` – `no-cache` (DI S, 2026-12-17).

## Šaltiniai ir teisės

- jkc.lt: rodomi faktai, plakatas ir tik aprašymo pradžia (iki 300 ženklų) su nuoroda „Skaityti visą aprašymą – jkc.lt“. Smulkmenos (plakatas, kaina, aprašymas) kas valandą tikrinamos iš naujo – po 8 puslapius: pirma nauji renginiai, tada seniausiai tikrinti (senesni nei 6 val.; `details.checked`).
- Naujienų portalai: tik antraštė, RSS ištrauka ir nuoroda. Jų nuotraukų nerodome – vietoj jų mūsų nuotrauka su užrašu „Iliustracija“.
- BC Jonava Hipocredit (bcjonavahipocredit.lt, RSS nėra – imame naujienų puslapį): tik antraštė, data, ištrauka ir nuoroda, nuotraukų nerodome. Išvykos rungtynių aprašymų (žodis „išvyk…“) nerodome – tai ne Jonava ir ne Jonavos pulsas. Kiekvienam naujienų šaltiniui – bent 6 naujausios (`mergeSources`). Namų rungtynės (Jonavos sporto arena) – iš klubo tvarkaraščio `/tvarkarastis` (`src/fetch/krepsinis.js`), su klubo ir varžovo logotipais (`public/img/renginiai/bc-jonava-hipocredit.webp`, varžovų – `public/img/klubai/<pavadinimas>.webp`, paimti iš klubo tvarkaraščio; naujo varžovo logotipą kas valandą parsiunčia pats atnaujinimas (`src/klubai.js`, sharp iš `admin/node_modules`) į `<DATA_DIR>/klubai/`, build kopijuoja į `dist/img/klubai/`; kol logotipo nėra – rodomas tik mūsų; užrašas „Logotipai – …“); tas pats ticketmarket.lt renginys – tik kaina. 2026-12-17 išsiųstas laiškas klubui (info@jsk.lt, klausta ir dėl logotipo), 2026-12-21 – priminimas; atsakymo dar nėra; jei klubas nesutiks, logotipą išimti.
- ticketmarket.lt: tik faktai (pavadinimas, data, vieta, kaina) ir nuoroda bilietams; plakatų nerodome (leidimo nėra). Šaltinis – „Kiti renginiai – ticketmarket.lt“.
- DI rasti renginiai rodomi tik žmogui patvirtinus panelėje (DI gali suklysti dėl datos).
- Kitų organizatorių plakatai – tik su leidimu: `details.imageCredit` (pvz., „KD Legacy šokių studija“, leido 2026-12-17), failas laikomas pas mus `public/img/renginiai/`, prie plakato – „Plakatas – …“.
- **El Artography** (fotografas, elartography.lt): leidimas naudoti jo nuotraukas (pvz., tarnybinė technika – greitoji, sniego valytuvai) kaip naujienų iliustracijas – gautas (Aldas, 2026-12-21). Panelėje autorius rašomas „El Artography“; svetainėje – „Iliustracija · El Artography“. 2026-12-21 su projektu įkelta 15 jo nuotraukų (`admin/seed/`).
- OpenStreetMap: užrašas „© OpenStreetMap“ prie žemėlapių. Wikimedia nuotraukoms – autorius ir licencija.
- 2026-12-14 išsiųsti laiškai JKC, „Jonavos žinioms“ ir „Jonavos naujienoms“ dėl leidimo. Leidus – galima rodyti visą aprašymą ar portalų nuotraukas.
- **„Jonavos naujienos“ (2026-12-15, red. Evaldas Utyra):** RSS naudoti **leidžia**. Nuotraukų – **ne** (dalis priklauso kitiems autoriams, jų perleisti negali). Jų nuotraukų nerodome ir toliau.
- **JKC (2026-12-16, l. e. direktorės p. Jurgita Serapinė, persiuntė Neda):** iš esmės **leidžia** rodyti pavadinimą, datą, laiką, vietą, kainas su nuorodomis, **trumpą** aprašymo ištrauką su nuoroda į jkc.lt ir **plakatus, jei prie jų nurodytas šaltinis** – Jonavos kultūros centras. **Neleidžia** rodyti viso aprašymo ir be suderinimo perkelti viso JKC turinio. Prašo, kad informacija būtų tiksli ir greitai atnaujinama. Svetainėje: užrašas „Informacija ir plakatas(-ai) – Jonavos kultūros centras (jkc.lt)“, ištrauka iki 300 ženklų (ir .ics kalendoriuje). **2026-12-18 (Neda):** „tinka, nuotraukas imkite iš mūsų, leidžiame“ – (1) pradžios puslapyje šaltinis poraštėje („Renginiai ir plakatai: Jonavos kultūros centras“), ne po sąrašu; (2) **renginių nuotraukas iš JKC galima rodyti** (visada su autoriumi ir „Jonavos kultūros centras“). Imama automatiškai (Aldo sprendimas, 2026-12-18): panelė kasdien po 8 val. tikrina jkc.lt/nuotrauku-galerijos – pirmą kartą 4 naujausi albumai, vėliau kiekvienas naujas, po 6 nuotraukas tolygiai iš albumo; **veidai nesuliejami** (vieši renginiai, rodome kaip paskelbta jkc.lt; Aldas nusprendė ir JKC informuota 2026-12-19 – jei kurios nenori, pašaliname tą pačią dieną; asmeninės nuotraukos per panelę ir toliau suliejamos), autorius „Jonavos kultūros centras“, tema „Šventės ir renginiai“, iškart rodomos (netinkamą – ištrinti panelėje; ištrintos negrįžta – paimtas albumas daugiau nesiunčiamas, yra testas). Paimti albumai – lentelė `jkc_albumai`.
- „Jonavos žinios“ – atsakymo dar nėra (galioja dabartinės taisyklės). 2026-12-21 išsiųstas priminimas.
- 2026-12-15 išsiųstas laiškas savivaldybei (administracija@jonava.lt, perduoti Komunikacijos poskyriui): prašoma įtraukti į pranešimų spaudai sąrašą ir leisti skelbti santrauką + nuotraukas su autoriumi. Atsakymo dar nėra; 2026-12-21 išsiųstas priminimas. Laiškai – Gmail etiketėje „jonava.eu/Leidimai“.

## Savininko projektai – reklamuoti ir sieti

Aldas turi ir kitų projektų. Juos siejame **subtiliai**: nuoroda atsiranda tik ten, kur ji natūraliai tinka, tarsi netyčia, ir nuveda ten, kur reikia. **Jokių sąrašų, logotipų ar reklamos kortelių** (išimtis – viktorina.live kortelė, žr. lentelę; Aldas 2026-12-18: „Jeigu netinka – geriau nevesti“).

| Projektas | Kas tai | Kur susieta |
|---|---|---|
| viktorina.live | „Protmūšis gyvai“ – interaktyvi viktorina su prizais; Android programėlė `lt.viktorina.live` | Po „Ar pažįsti Jonavą?“ (pradžioje, `/viktorina/` ir prie rezultato) – kortelė „viktorina.live / Žaisti su draugais“ **su logotipu** (be rausvo „Gyvai“ – Aldas 2026-12-27) (`liveCard()`; Aldas 2026-12-22 – vienintelė išimtis iš „be logotipų“) |
| Pasitūsinam | Android programėlė `lt.pasitusinam.app` (Google Play): rask kompaniją šiandienos planams – žmonės netoliese, „Noriu prisijungti“; 20+. Svetainė pasitusinam.lt dar neveikia | Tyli eilutė „Nėra su kuo eiti? Rask kompaniją šiam vakarui“ renginio puslapyje; savaitgalio plane atsakius „Vienas“ |
| nuogasiela.lt | „Nuoga Siela“ – anoniminė erdvė išsilieti. Programėlė `lt.nuogasiela.app` dar tik vidiniame testavime | Niekur – miesto gide natūralios vietos nėra |
| palydekmane.lt | „Palydėk mane“ – dainos ir žodžiai savo atsisveikinimui | Niekur – miesto gide natūralios vietos nėra |

Sąrašas – `src/site.config.js` (`projects`). Logotipai laikomi `public/img/projektai/<id>.webp` (rodomas tik `viktorina.webp`, kiti – atsargai).

- Nuoroda – kaip natūrali pagalba tame kontekste („Nėra su kuo eiti?“, „Žaisti su draugais“), ne projekto pavadinimas ar logotipas (išskyrus viktorina.live). Kur veda, pasako širdelės šuolis.
- **Perėjimas** į kitą Aldo svetainę – „širdelės šuolis“: nuorodai `data-jump="<pavadinimas>"` (tame pačiame lange, be `target=_blank`); `public/js/site.js` – oranžinis ratas nuo paspaudimo vietos, plakanti širdelė ir „Keliaujame į …“. Be judesio (naršyklės nustatymas) – iškart.
- **Nedaryti:** blokų „Kiti mano projektai“, projektų sąrašų poraštėje, logotipų kortelių (išskyrus viktorina.live).
- **Jautrios temos:** „Nuoga Siela“ ir „Palydėk mane“ – tik ramiai ir pagarbiai. Niekada šalia kriminalų, nelaimių ar mirčių naujienų, jokių iššokančių langų ir skubinimo.

## Kur ką keisti

| Ką | Failas |
|---|---|
| Puslapių HTML (`html` šablonas viską escapina; `raw()` – tik patikimam) | `src/pages.js` |
| Generavimas, sitemap, failų kopijavimas | `src/build.js` |
| Stiliai / naršyklės JS | `public/css/site.css` / `public/js/site.js` (kiti JS kraunami dinamiškai) |
| Oro efektai (orų kortelės dešiniame viršutiniame kampe – mažas apvalus mygtukėlis tik su debesėliu; išjungus – perbrauktas; tekstas – `aria-label`/`title`). Garso nėra – Aldas 2026-12-23 išėmė („visai nereikia“); širdelė užraše „J♥nava“ – tik paveikslėlis | `public/js/oras.js` |
| Neries eilutė orų kortelėje („Neris šiandien: 123 cm, kyla ↑, vanduo 3,8 °C“): matuoklis `jonavos-vms` (api.meteo.lt, CC BY-SA 4.0 – šaltinis poraštėje „Orai ir Neris: LHMT“); lygis – nuo matuoklio nulio, ne gylis; kryptis – per 6 val. (≥ 2 cm); senesnis nei 6 val. matavimas nerodomas | `src/fetch/neris.js`, `src/pages.js` (`riverLine`) |
| „Jonava skaičiais“: LSD API (`src/fetch/statistika.js`); šaltinis – poraštėje. Miesto vieta Lietuvoje („9-as pagal dydį Lietuvos miestas iš 103, po Mažeikių, prieš Uteną“, 2025 m.) – `content/miestai.json`, **atnaujinti ranka kartą per metus** (LSD API miestų atskirai neteikia; lt.wikipedia „Sąrašas:Lietuvos miestai“, duomenys – LSD) | `src/pages.js` (`statsBand`, `rankLine`), `content/miestai.json` |
| Vietos, maršrutai, viktorina | `content/vietos.json`, `content/marsrutai.json`, `content/viktorina.json` |
| Duomenų parsiuntimas | `src/fetch/*.js`, `src/update.js` |
| Renginiai iš kelių šaltinių: JKC (`renginiai.js`), krepšinio klubas (`krepsinis.js`, su logotipu), ticketmarket.lt (`ticketmarket.js`, be plakatų), panelė (`data/renginiai-panele.json`), per kodą (`content/renginiai.json`); organizatorius – `eventOrg()`; tema – `eventKind()` | `src/fetch/*.js`, `src/build.js` (`allEvents`), `src/pages.js` |
| Panelė: kiti renginiai – DI kasdien paieško (Gemini + Google), žmogus patvirtina; pridėti ranka | `admin/src/renginiai.js`, puslapis `/valdymas/renginiai` |
| Panelė: maršrutai, puslapiai | `admin/src/app.js`, `admin/src/views.js` |
| Panelė: tvarka (Aldas 2026-12-21 – „aiškiau, kas, kur, kaip“; viskas telpa telefone, be slinkimo į šoną): `/valdymas/` – pradžios ekranas su plytelėmis (pirma – „Įkelti nuotraukas“; Pradžios nuotrauka, Nuotraukos, Iliustracijos, Renginiai su skaičiais); `/valdymas/nuotraukos` – tik galerija (be iliustracijų, be „Rodyti pradžioje“); `/valdymas/pradzia` – dabartinė pradžios nuotrauka didelė, keisti – tik su patvirtinimu; iliustracija (tik prie naujienų + tema) pradžioje negali būti; telefone meniu – po mygtuku „Meniu“ | `admin/src/views.js` (`startView`, `heroView`, `photos`), `admin/src/app.js`, `admin/public/panele.css` |
| Panelė: „Vietos“ (`/valdymas/vietos`) – kiekviena lankytina vieta ir kavinė: jos nuotraukos, kiek jų, kuri rodoma prie vietos (pirma, oranžinis rėmelis, „Rodoma prie vietos“; panelės nuotraukos dar ir „Galerijoje“), nuotraukų juosta slenkama į šoną, be nuotraukų – viršuje, viena eilute su ženkliuku 📍/🍽️ (kaip svetainėje); „+ Pridėti nuotrauką“ → `/valdymas/ikelti?vieta=<raktas>`. Laukas „Vieta“ (`vieta`): lankytinos vietos `slug` arba kavinės `foodKey`. Svetainė: lankytina vieta be savos nuotraukos (`content/vietos.json` `image`) rodo naujausią panelės nuotrauką (`build.js`); plane kavinė – su nuotrauka vietoj 🍽️. Panelės CSP `img-src` leidžia svetainės adresą | `admin/src/views.js` (`placesView`), `admin/src/app.js` (`placeCards`), `src/build.js`, `src/pages.js` (`placeImg`, `foodPhotos`), `src/planas.js` |
| Panelė: „Temos“ (galerijos skyriai) – skaičius ir miniatiūros tik galerijos nuotraukų (be iliustracijų); tvarka – rodyklėmis ▲ ▼ (`POST /valdymas/temos/:id/perkelti`); „Pervadinti“ – išskleidžiamas; „Ištrinti“ – kai galerijos nuotraukų nėra (likusios, pvz., iliustracijos, perkeliamos į kitą temą) | `admin/src/views.js` (`themesView`), `admin/src/app.js` |
| Panelė: EXIF (tiksli data) + Gemini su Google paieška – aprašymas (iki 200 ženklų) ir tema | `admin/src/aprasymas.js` |
| Nuotraukų tvarka (panelė ir svetainės galerija): pagal tai, **kada fotografuota** – naujausios priekyje, seniausios gale (Aldas 2026-12-21). Stulpelis `fotografuota`: iš EXIF (`readExif().taken`), be EXIF – iš aprašymo (`ltDate`: „2021 m. gruodžio 6 d.“ arba „2020 m. gegužė“ → mėnesio 1 d.; senoms atkuriama paleidžiant panelę, tada galerija išsiunčiama iš naujo), JKC – albumo data; nežinoma – įkėlimo data. Taisyti – „Taisyti“ → „Kada fotografuota“ | `admin/src/gallery.js` (`BY_TAKEN`), `admin/src/db.js`, `admin/src/app.js` |
| Panelė: veidai, WebP | `admin/src/images.js`, `admin/src/faces.js` |
| Panelė: „Iliustracijos naujienoms“ – nuotraukos su naujienų tema ir raktažodžiais (tik prie naujienų); svetainė prie naujienos: minima vieta → raktažodis antraštėje (`pickIllustration`, tinka ir kiti linksniai; frazė verta tiek taškų, kiek joje žodžių) → temos nuotrauka (be raktažodžių) → temos kortelė; puslapyje – antraštės patikra, „+ Įkelti iliustraciją“ (sutraukiamas; `?tema=` – atidarytas su tema), kiekviena naujienų tema – kortelė su skaičiumi ir slenkama nuotraukų juosta, „Taisyti“ – išskleidžiamas | `admin/src/app.js`, `admin/src/views.js` (`illustrationsView`), `src/temos.js` (`keywordList`, `pickIllustration`), `src/pages.js` (`newsPictures`) |
| Panelė: „Sulieti sritį“ – ant iliustracijos nupiešiami stačiakampiai (privataus automobilio numeris), serveris sulieja ir išsaugo **nauju raktu** (R2 podėlis – 1 m.). Tarnybinių (policija, greitoji, valytuvai) numerių neliejame | `admin/public/panele.js`, `admin/src/images.js` (`cleanAreas`, `blurAreas`), `POST /valdymas/nuotraukos/:id/sulieti` |
| Panelė: iliustracijos su projektu – `admin/seed/iliustracijos/*.jpg` + `iliustracijos.json` (tema, raktažodžiai, autorius, `sulieti`); įkeliamos vieną kartą (`nustatymai` `iliustracija:<failas>`), ištrintos nebegrįžta | `admin/src/seed.js`, paleidžia `admin/server.js` |
| Panelė: JKC renginių nuotraukos – kasdien automatiškai iš jkc.lt galerijų, be veidų suliejimo (`processPhoto(buf, { blur: false })`) | `admin/src/jkcgalerija.js`, paleidžia `admin/server.js` |
| Savaitgalio planas: laikrodis iki savaitgalio; laikraštis „Šį savaitgalį J♥navoje“ (kiekvienai dienai vieta, pietūs, renginys – tą dieną visiems vienodas); „Pritaikyti man“ – 3 klausimai (diena, su kuo, nuotaika); rezultatas – dienos juosta (kompiuteryje gulsčia, telefone stati); vienam – Pasitūsinam | `src/planas.js` (`makePlan`, `prefs`, `weekendPaper`, `untilWeekend`), `public/js/savaitgalis.js` |
| Miesto pulsas (renginiai, šventės, naujienos, orai) | `src/gyvai.js`, šventės – `content/sventes.json` |
| Programėlė (PWA): manifestas, „variklis“, puslapis `/programele/` | `src/sw.js`, `src/pages.js`, `public/js/programele.js` |
| Pranešimų dėžutė (Aldas 2026-12-27: ant ikonos „1“, o atidarius per ikoną žinutės nesimato): variklis gautą pranešimą įsimena (atmintinė `pranesimai-dezute`, iki 10, kepant `src/dezute.js` įdedamas į `sw.js`); ant varpelio viršuje – oranžinis skaičiukas, paspaudus – sąrašas; atidarius – visi perskaityti, pranešimai juostoje uždaromi (dingsta ir Android skaičiukas ant ikonos). Tuščia – varpelis veda į nustatymus. `setAppBadge` variklyje **nenaudoti** – nulaužia Chromium (išmatuota) | `src/dezute.js`, `src/sw.js`, `public/js/varpelis.js` |
| Naujienų temos (svetainė ir panelė) ir nuotrauka prie naujienos: vieta → temos nuotrauka iš panelės („Naujienų tema“) → temos kortelė | `src/temos.js`, `src/pages.js` (`newsPictures`) |
| Pranešimai: ką siųsti (svetainė → `dist/pranesimai.json`) | `src/pranesimai.js` |
| Pranešimai: prenumeratos, siuntėjas, šifravimas | `admin/src/pranesimai.js`, `admin/src/webpush.js` |

## Nustatymai (aplinkos kintamieji)

- Svetainė: `SITE_URL`, `BASE_PATH`, `DATA_DIR`, `GALLERY_URL`, `PANEL_URL`, `PUBLIC_FORM`, `QUIZ_LIVE_URL` (numatytai `https://viktorina.live`), `CREATOR_URL`, `PUSH_API` (numatytai `/pranesimai`).
- Panelė: `GEMINI_API` arba `GEMINI_API_KEY`, `GEMINI_MODEL` (numatytai `gemini-flash-lite-latest`), `R2_*`, `PANEL_URL`, `SITE_URL`, `PUBLIC_FORM`, `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET`, `REBUILD_CMD`, `REBUILD_CWD`, `FOOD_FILE`, `PLACES_FILE`, `DATA_DIR`, `PORT`, `VAPID_PUBLIC` / `VAPID_PRIVATE` (pranešimų raktai, sukuriami `npm run vapid`; niekada nekeisti), `VAPID_SUBJECT`, `PUSH_PLAN`, `EVENTS_FILE` (patvirtinti renginiai, numatytai `<svetainė>/data/renginiai-panele.json`), `SITE_DATA_DIR`.
