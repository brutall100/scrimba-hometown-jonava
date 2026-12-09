# Visit Jonava: savaime atsinaujinantis miesto gidas

Data: 2026-12-09 · Būsena: patvirtinta

## Tikslas

Gražus, greitas lietuviškas Jonavos gidas, kuris:
- padeda turistams ir jonaviečiams sužinoti, ką pamatyti, kas vyksta ir kur pavalgyti;
- kartu yra AlditeQ darbų pavyzdys (parašas „Sukūrė AlditeQ“ poraštėje).

Informacija atsinaujina pati: renginiai, naujienos, orai, kavinės.

## Sprendimai

- **„Kepykla“ (statinis generatorius):** Node.js 22 scenarijus kas valandą parsineša duomenis ir sugeneruoja HTML į `dist/`.
  Jokio duomenų bazės ar nuolat veikiančio Node serverio.
- **Talpinimas:** Hostinger VPS, Caddy rodo `dist/` (automatinis HTTPS, kai bus domenas). Cron kas valandą:
  `git pull && npm run update`.
- **Peržiūra:** GitHub Actions kas 6 val. sugeneruoja ir išdiegia į GitHub Pages.
- **Repozitorija:** ta pati `scrimba-hometown-jonava`; senas Scrimba puslapis pakeičiamas.
- **Kalba:** tik lietuvių (anglų – vėliau, jei reikės).
- **Priklausomybės:** jokių, tik Node 22 standartinė biblioteka (`fetch`, `node:test`). Žemėlapis – Leaflet, šriftai (Newsreader, Manrope) – laikomi savo serveryje.

## Duomenų šaltiniai

| Šaltinis | Adresas | Dažnis | Pastabos |
|---|---|---|---|
| Renginiai | `https://www.jkc.lt/renginiai` (+ `?page=2`) | 1 val. | HTML: data, laikas, salė, pavadinimas, nuoroda. Plakatų nenaudojam (autorinės teisės). |
| Naujienos | `https://www.jonavoszinios.lt/rss`, `https://www.jonavosnaujienos.lt/feed/` | 1 val. | Tik antraštė, 1–2 sakiniai, nuoroda į šaltinį. |
| Orai | `https://api.meteo.lt/v1/places/jonava/forecasts/long-term` | 1 val. | LHMT atviri duomenys, nurodom šaltinį. |
| Kur pavalgyti | OpenStreetMap Overpass API | 24 val. | ODbL, nurodom „© OpenStreetMap“. |

Lankytinos vietos – ranka rašytas `content/vietos.json` (savi tekstai, faktai iš viešų šaltinių).
Nuotraukos – Wikimedia Commons su laisva licencija; autorius ir licencija rodomi prie nuotraukos.

## Struktūra

```
content/vietos.json        lankytinos vietos (rankiniu būdu)
src/fetch/renginiai.js     parse(html) → [{date,time,venue,title,url}]
src/fetch/naujienos.js     parse(xml, source) → [{title,url,date,summary,source}]
src/fetch/orai.js          parse(json) → {now:{temp,feels,code,wind}, days:[…]}
src/fetch/maistas.js       parse(json) → [{name,type,lat,lon,hours,address,website}]
src/update.js              paleidžia visus šaltinius, saugo data/*.json, data/status.json
src/build.js               data + content → dist/*.html, sitemap.xml
src/html.js                šablonų pagalbinės funkcijos (escape, layout)
public/                    css, js, img (kopijuojama į dist/)
test/                      node:test + išsaugoti pavyzdžiai (fixtures)
```

## Puslapiai

- `/` – hero su orais, „Šią savaitę“, „Ką pamatyti“, „Kur pavalgyti“, naujienos, žemėlapis.
- `/renginiai/` – visi būsimi renginiai pagal dieną, nuoroda į jkc.lt.
- `/lankytinos-vietos/` ir `/lankytinos-vietos/<slug>/` – vieta: tekstas, nuotrauka, adresas, žemėlapis.
- `/kur-pavalgyti/` – sąrašas, filtras pagal tipą, „Dabar atidaryta“ (naršyklėje, jei žinomas darbo laikas).
- `/naujienos/` – naujausios antraštės.
- `sitemap.xml`, `robots.txt`, schema.org `Event` žymos renginiams.

## Išvaizda

„Jonava prie Neries“: giliai mėlyna žalsva (Neris), žalia (Joninių slėnis), gintarinis akcentas (vakaro šviesos).
Didelės antraštės, kortelės, šviesus ir tamsus režimai, pirmiausia telefonui, `prefers-reduced-motion`.
Šriftai su `latin-ext` (ąčęėįšųūž).

## Klaidos

- Kiekvienas šaltinis – 15 s laiko limitas; klaida → paliekami seni `data/*.json`.
- Tuščias rezultatas, kai anksčiau buvo duomenų → laikoma klaida.
- Praėję renginiai filtruojami kiekvieno generavimo metu.
- `data/status.json` – paskutinio sėkmingo atnaujinimo laikas kiekvienam šaltiniui; poraštėje „Atnaujinta: …“.
- User-Agent: `VisitJonavaBot/1.0` (be asmeninių duomenų).

## Testai

- Parseriai tikrinami su išsaugotais tikrais pavyzdžiais (`test/fixtures/`), be interneto.
- Atsarginis planas: sugedęs šaltinis nepanaikina senų duomenų.
- Generavimas: visi puslapiai susikuria, juose yra turinio, nėra praėjusių renginių.
- Vizualiai – Playwright, 1440 px ir 390 px.

## Diegimas

`docs/diegimas.md` – žingsniai Hostinger VPS: Node 22, Caddy, git clone, cron, domeno prijungimas vėliau.
