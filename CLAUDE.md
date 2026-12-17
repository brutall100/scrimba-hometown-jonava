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
- Naršyklėje veikiantys moduliai (`src/hours.js`, `gyvai.js`, `planas.js`, `viktorina.js`, `sw.js`) kopijuojami į `dist/js` – jie turi likti gryni: be Node modulių, importuoti gali tik vienas kitą (pvz. `planas.js` → `hours.js`).

## Našumas (yra testai)

- Judančiai pradžios nuotraukai – jokio `filter`; `.wx` – jokio `backdrop-filter`.
- Priartinimas slenkant – ant `.hero__media img`, ne ant viso `.hero__media` bloko. Kitaip slenkant trūkčioja bėganti juosta.
- Matavimas: Playwright tracing, `PipelineReporter` būsena `STATE_DROPPED`, CPU sulėtintas 4×.
- Podėlis (ETag): `?v=` – dizaino ir JS turinio „piršto atspaudas“ (`assetVersion`), ne laikas; build kepa į `dist.new`, nepasikeitusiems failams grąžina seną datą (`keepTimes`), .ics `DTSTAMP` – dienos pradžia. Kas valandą keičiasi tik `index.html` ir `pranesimai.json`. Serveryje: `?v=` CSS/JS – 1 m. immutable, be `?v=` JS, HTML, `sw.js` – `no-cache` (DI S, 2026-12-17).

## Šaltiniai ir teisės

- jkc.lt: rodomi faktai, plakatas ir tik aprašymo pradžia (iki 300 ženklų) su nuoroda „Skaityti visą aprašymą – jkc.lt“. Smulkmenos (plakatas, kaina, aprašymas) kas valandą tikrinamos iš naujo – po 8 puslapius: pirma nauji renginiai, tada seniausiai tikrinti (senesni nei 6 val.; `details.checked`).
- Naujienų portalai: tik antraštė, RSS ištrauka ir nuoroda. Jų nuotraukų nerodome – vietoj jų mūsų nuotrauka su užrašu „Iliustracija“.
- BC Jonava Hipocredit (bcjonavahipocredit.lt, RSS nėra – imame naujienų puslapį): tik antraštė, data, ištrauka ir nuoroda, nuotraukų nerodome. Išvykos rungtynių aprašymų (žodis „išvyk…“) nerodome – tai ne Jonava ir ne Jonavos pulsas. Kiekvienam naujienų šaltiniui – bent 6 naujausios (`mergeSources`). Namų rungtynės (Jonavos sporto arena) – iš klubo tvarkaraščio `/tvarkarastis` (`src/fetch/krepsinis.js`), su klubo ir varžovo logotipais (`public/img/renginiai/bc-jonava-hipocredit.webp`, varžovų – `public/img/klubai/<pavadinimas>.webp`, paimti iš klubo tvarkaraščio; naujo varžovo logotipą kas valandą parsiunčia pats atnaujinimas (`src/klubai.js`, sharp iš `admin/node_modules`) į `<DATA_DIR>/klubai/`, build kopijuoja į `dist/img/klubai/`; kol logotipo nėra – rodomas tik mūsų; užrašas „Logotipai – …“); tas pats ticketmarket.lt renginys – tik kaina. 2026-12-17 išsiųstas laiškas klubui (info@jsk.lt, klausta ir dėl logotipo) – atsakymo dar nėra; jei klubas nesutiks, logotipą išimti.
- ticketmarket.lt: tik faktai (pavadinimas, data, vieta, kaina) ir nuoroda bilietams; plakatų nerodome (leidimo nėra). Šaltinis – „Kiti renginiai – ticketmarket.lt“.
- DI rasti renginiai rodomi tik žmogui patvirtinus panelėje (DI gali suklysti dėl datos).
- Kitų organizatorių plakatai – tik su leidimu: `details.imageCredit` (pvz., „KD Legacy šokių studija“, leido 2026-12-17), failas laikomas pas mus `public/img/renginiai/`, prie plakato – „Plakatas – …“.
- OpenStreetMap: užrašas „© OpenStreetMap“ prie žemėlapių. Wikimedia nuotraukoms – autorius ir licencija.
- 2026-12-14 išsiųsti laiškai JKC, „Jonavos žinioms“ ir „Jonavos naujienoms“ dėl leidimo. Leidus – galima rodyti visą aprašymą ar portalų nuotraukas.
- **„Jonavos naujienos“ (2026-12-15, red. Evaldas Utyra):** RSS naudoti **leidžia**. Nuotraukų – **ne** (dalis priklauso kitiems autoriams, jų perleisti negali). Jų nuotraukų nerodome ir toliau.
- **JKC (2026-12-16, l. e. direktorės p. Jurgita Serapinė, persiuntė Neda):** iš esmės **leidžia** rodyti pavadinimą, datą, laiką, vietą, kainas su nuorodomis, **trumpą** aprašymo ištrauką su nuoroda į jkc.lt ir **plakatus, jei prie jų nurodytas šaltinis** – Jonavos kultūros centras. **Neleidžia** rodyti viso aprašymo ir be suderinimo perkelti viso JKC turinio. Prašo, kad informacija būtų tiksli ir greitai atnaujinama. Svetainėje: užrašas „Informacija ir plakatas(-ai) – Jonavos kultūros centras (jkc.lt)“, ištrauka iki 300 ženklų (ir .ics kalendoriuje). Dėl renginių nuotraukų – paklausta 2026-12-16, atsakymo nėra. 2026-12-17 paklausta, ar pradžios puslapyje („Šią savaitę Jonavoje“) šaltinį galima perkelti į poraštę – kol neatsakė, eilutė „Informacija ir plakatai – …“ lieka po sąrašu; leidus – perkelti (`week__credits` → poraštė).
- „Jonavos žinios“ – atsakymo dar nėra (galioja dabartinės taisyklės).
- 2026-12-15 išsiųstas laiškas savivaldybei (administracija@jonava.lt, perduoti Komunikacijos poskyriui): prašoma įtraukti į pranešimų spaudai sąrašą ir leisti skelbti santrauką + nuotraukas su autoriumi. Atsakymo dar nėra. Laiškai – Gmail etiketėje „jonava.eu/Leidimai“.

## Savininko projektai – reklamuoti ir sieti

Aldas turi ir kitų projektų. Kur tinka – siūlyk juos susieti su jonava.eu (tai „integracija“, ne reklamos juostos).

| Projektas | Kas tai | Kur susieta |
|---|---|---|
| viktorina.live | „Protmūšis gyvai“ – interaktyvi viktorina su prizais; Android programėlė `lt.viktorina.live` | Viktorinos mygtukai „Žaisti gyvai“, poraštė |
| Pasitūsinam | Android programėlė `lt.pasitusinam.app` (Google Play): rask kompaniją šiandienos planams – žmonės netoliese, „Noriu prisijungti“; 20+. Svetainė pasitusinam.lt dar neveikia | Renginio puslapyje „Nėra su kuo eiti?“, poraštė |
| nuogasiela.lt | „Nuoga Siela“ – anoniminė erdvė išsilieti. Programėlė `lt.nuogasiela.app` dar tik vidiniame testavime – nuoroda į svetainę | Poraštė |
| palydekmane.lt | „Palydėk mane“ – dainos ir žodžiai savo atsisveikinimui | Poraštė |

Sąrašas – `src/site.config.js` (`projects`), ženkliukai – `public/img/projektai/<id>.webp`.

- Siek, kad žmogus norėtų paspausti: nuoroda ten, kur ji natūrali (viktorina → viktorina.live), su trumpu „kodėl“.
- **Perėjimas** į kitą Aldo svetainę – „širdelės šuolis“: nuorodai `data-jump="<pavadinimas>"` (tame pačiame lange, be `target=_blank`); `public/js/site.js` – oranžinis ratas nuo paspaudimo vietos, plakanti širdelė ir „Keliaujame į …“. Be judesio (naršyklės nustatymas) – iškart.
- Poraštėje gali būti blokas „Kiti mano projektai“.
- **Jautrios temos:** „Nuoga Siela“ ir „Palydėk mane“ – tik ramiai ir pagarbiai. Niekada šalia kriminalų, nelaimių ar mirčių naujienų, jokių iššokančių langų ir skubinimo.

## Kur ką keisti

| Ką | Failas |
|---|---|
| Puslapių HTML (`html` šablonas viską escapina; `raw()` – tik patikimam) | `src/pages.js` |
| Generavimas, sitemap, failų kopijavimas | `src/build.js` |
| Stiliai / naršyklės JS | `public/css/site.css` / `public/js/site.js` (kiti JS kraunami dinamiškai) |
| Oro efektai, garsas | `public/js/oras.js`, `public/js/garsas.js` |
| Vietos, maršrutai, viktorina | `content/vietos.json`, `content/marsrutai.json`, `content/viktorina.json` |
| Duomenų parsiuntimas | `src/fetch/*.js`, `src/update.js` |
| Renginiai iš kelių šaltinių: JKC (`renginiai.js`), krepšinio klubas (`krepsinis.js`, su logotipu), ticketmarket.lt (`ticketmarket.js`, be plakatų), panelė (`data/renginiai-panele.json`), per kodą (`content/renginiai.json`); organizatorius – `eventOrg()`; tema – `eventKind()` | `src/fetch/*.js`, `src/build.js` (`allEvents`), `src/pages.js` |
| Panelė: kiti renginiai – DI kasdien paieško (Gemini + Google), žmogus patvirtina; pridėti ranka | `admin/src/renginiai.js`, puslapis `/valdymas/renginiai` |
| Panelė: maršrutai, puslapiai | `admin/src/app.js`, `admin/src/views.js` |
| Panelė: EXIF (tiksli data) + Gemini su Google paieška – aprašymas (iki 200 ženklų) ir tema | `admin/src/aprasymas.js` |
| Panelė: veidai, WebP | `admin/src/images.js`, `admin/src/faces.js` |
| Savaitgalio planas: laikrodis iki savaitgalio; laikraštis „Šį savaitgalį J♥navoje“ (kiekvienai dienai vieta, pietūs, renginys – tą dieną visiems vienodas); „Pritaikyti man“ – 3 klausimai (diena, su kuo, nuotaika); rezultatas – dienos juosta (kompiuteryje gulsčia, telefone stati); vienam – Pasitūsinam | `src/planas.js` (`makePlan`, `prefs`, `weekendPaper`, `untilWeekend`), `public/js/savaitgalis.js` |
| Miesto pulsas (renginiai, šventės, naujienos, orai) | `src/gyvai.js`, šventės – `content/sventes.json` |
| Programėlė (PWA): manifestas, „variklis“, puslapis `/programele/` | `src/sw.js`, `src/pages.js`, `public/js/programele.js` |
| Naujienų temos (svetainė ir panelė) ir nuotrauka prie naujienos: vieta → temos nuotrauka iš panelės („Naujienų tema“) → temos kortelė | `src/temos.js`, `src/pages.js` (`newsPictures`) |
| Pranešimai: ką siųsti (svetainė → `dist/pranesimai.json`) | `src/pranesimai.js` |
| Pranešimai: prenumeratos, siuntėjas, šifravimas | `admin/src/pranesimai.js`, `admin/src/webpush.js` |

## Nustatymai (aplinkos kintamieji)

- Svetainė: `SITE_URL`, `BASE_PATH`, `DATA_DIR`, `GALLERY_URL`, `PANEL_URL`, `PUBLIC_FORM`, `QUIZ_LIVE_URL` (numatytai `https://viktorina.live`), `CREATOR_URL`, `PUSH_API` (numatytai `/pranesimai`).
- Panelė: `GEMINI_API` arba `GEMINI_API_KEY`, `GEMINI_MODEL` (numatytai `gemini-flash-lite-latest`), `R2_*`, `PANEL_URL`, `SITE_URL`, `PUBLIC_FORM`, `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET`, `REBUILD_CMD`, `REBUILD_CWD`, `FOOD_FILE`, `PLACES_FILE`, `DATA_DIR`, `PORT`, `VAPID_PUBLIC` / `VAPID_PRIVATE` (pranešimų raktai, sukuriami `npm run vapid`; niekada nekeisti), `VAPID_SUBJECT`, `PUSH_PLAN`, `EVENTS_FILE` (patvirtinti renginiai, numatytai `<svetainė>/data/renginiai-panele.json`), `SITE_DATA_DIR`.
