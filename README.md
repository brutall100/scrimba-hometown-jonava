# Jonavos gidas

Savaime atsinaujinantis Jonavos miesto gidas: ką pamatyti, kas vyksta, kur pavalgyti, orai ir naujienos.

![Jonavos gido pradinis puslapis](docs/screenshot.webp)

## Kas yra svetainėje

- **Pradžia:** dabartiniai orai ir prognozė, šios savaitės renginiai, lankytinos vietos, kavinės, naujienos, žemėlapis.
- **Renginiai:** visi artimiausi Jonavos kultūros centro renginiai pagal dienas (su schema.org žymomis Google'ui).
- **Ką pamatyti:** 15 vietų su savais aprašymais, nuotraukomis, žemėlapiu ir „Kaip nuvykti“.
- **Kur pavalgyti:** kavinės ir restoranai su darbo laiku ir ženkliuku „Dabar atidaryta“.
- **Naujienos:** naujausios antraštės iš vietos portalų su nuoroda į šaltinį.
- Šviesus ir tamsus režimai, pritaikyta telefonui, `sitemap.xml`.

## Kaip tai veikia

Svetainė yra „kepama“: kas valandą serveris parsineša naujus duomenis ir iš jų sugeneruoja paprastus HTML failus.
Lankytojas gauna jau paruoštą puslapį, todėl viskas atsidaro greitai, o serveriui beveik nieko nereikia.

```
src/fetch/renginiai.js  ← jkc.lt/renginiai
src/fetch/naujienos.js  ← Jonavos žinios ir Jonavos naujienos (RSS)
src/fetch/orai.js       ← api.meteo.lt (LHMT)
src/fetch/maistas.js    ← OpenStreetMap (kartą per parą)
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

## Kaip pakeisti turinį

- **Lankytinos vietos:** `content/vietos.json` (tekstai, adresai, koordinatės, nuotraukos).
- **Atsarginis kavinių sąrašas:** `content/maistas-atsarginis.json` (rodomas, kol OpenStreetMap neatsako).
- **Nuotraukos:** `public/img/vietos/`. Naudokite tik savas arba laisvos licencijos nuotraukas ir nurodykite autorių.
- **Spalvos ir šriftai:** `public/css/site.css` (`:root`).
- **Pavadinimas, kūrėjo nuoroda:** `src/site.config.js`.

## Diegimas

- Tikra svetainė: Hostinger VPS su Caddy. Žingsniai aprašyti [docs/diegimas.md](docs/diegimas.md).
- Nemokama peržiūra: GitHub Actions kas 6 valandas sugeneruoja svetainę į GitHub Pages (`.github/workflows/pages.yml`).

## Šaltiniai ir licencijos

- Renginiai: [Jonavos kultūros centras](https://www.jkc.lt/renginiai). Rodomas tik pavadinimas, laikas ir nuoroda.
- Naujienos: [Jonavos žinios](https://www.jonavoszinios.lt), [Jonavos naujienos](https://www.jonavosnaujienos.lt). Rodoma antraštė, trumpa ištrauka ir nuoroda.
- Orai: [LHMT](https://api.meteo.lt).
- Kavinės ir žemėlapis: © [OpenStreetMap](https://www.openstreetmap.org/copyright) bendraautoriai (ODbL).
- Nuotraukos: [Wikimedia Commons](https://commons.wikimedia.org), autoriai ir licencijos nurodyti prie kiekvienos nuotraukos.
- Šriftai: Newsreader ir Manrope (SIL Open Font License), laikomi savo serveryje.
- Žemėlapio biblioteka: [Leaflet](https://leafletjs.com) (BSD-2).

Pradžioje tai buvo Scrimba kurso projektas „Hometown homepage“.
