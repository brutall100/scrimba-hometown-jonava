// Pagrindiniai nustatymai. Keičiami per aplinkos kintamuosius, kai paleidžiama serveryje.
export default {
  name: 'Jonavos gidas',
  // Pilnas adresas be „/“ gale: naudojamas sitemap.xml ir socialiniams tinklams.
  siteUrl: (process.env.SITE_URL ?? 'https://brutall100.github.io/scrimba-hometown-jonava').replace(/\/$/, ''),
  // Kelias, jei svetainė ne domeno šaknyje (GitHub Pages: /scrimba-hometown-jonava).
  basePath: (process.env.BASE_PATH ?? '').replace(/\/$/, ''),
  creator: 'AlditeQ',
  creatorUrl: process.env.CREATOR_URL ?? 'https://alditeq.lt',
  // Nuoroda „Atsiųskite savo nuotrauką“ – tik kai panelėje įjungta vieša forma (PUBLIC_FORM=1) ir žinomas panelės adresas.
  submitUrl: process.env.PUBLIC_FORM === '1' && process.env.PANEL_URL ? `${process.env.PANEL_URL.replace(/\/$/, '')}/siusti/` : '',
  center: [55.0737, 24.2757],
  // Gyva viktorina, į kurią kviečiama po „Ar pažįsti Jonavą?“ (tuščia – mygtuko nėra)
  // Valdymo skydas (⚙ mygtukas rodomas tik įrenginyje, kuriame bent kartą prisijungta prie panelės)
  adminUrl: process.env.PANEL_URL ? `${process.env.PANEL_URL.replace(/\/$/, '')}/valdymas/` : '/valdymas/',
  // Pranešimų nustatymų adresas (panelėje, tame pačiame domene). Kol panelė jo neturi – puslapis taip ir parašo.
  pushApi: (process.env.PUSH_API ?? '/pranesimai').replace(/\/$/, ''),
  quizLiveUrl: (process.env.QUIZ_LIVE_URL ?? 'https://viktorina.live').replace(/\/$/, ''),
  // Kiti savininko projektai. Rodomi tik ten, kur natūraliai tinka (Pasitūsinam – „Nėra su kuo eiti?“),
  // jokio sąrašo. Nuoga Siela ir Palydėk mane miesto gide vietos neturi – nerodomi.
  projects: [
    { id: 'viktorina', name: 'Viktorina.live', jump: 'viktorina.live', url: 'https://viktorina.live', text: 'Protmūšis gyvai – žaisk su visa Lietuva' },
    { id: 'pasitusinam', name: 'Pasitūsinam', jump: 'Pasitūsinam', url: 'https://play.google.com/store/apps/details?id=lt.pasitusinam.app', text: 'Rask kompaniją šiandienos planams · programėlė, 20+' },
    { id: 'nuogasiela', name: 'Nuoga Siela', jump: 'nuogasiela.lt', url: 'https://nuogasiela.lt', text: 'Anoniminė erdvė išsilieti' },
    { id: 'palydekmane', name: 'Palydėk mane', jump: 'palydekmane.lt', url: 'https://palydekmane.lt', text: 'Dainos ir žodžiai tavo atsisveikinimui' },
  ],
};
