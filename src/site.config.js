// Pagrindiniai nustatymai. Keičiami per aplinkos kintamuosius, kai paleidžiama serveryje.
export default {
  name: 'Jonavos gidas',
  // Pilnas adresas be „/“ gale: naudojamas sitemap.xml ir socialiniams tinklams.
  siteUrl: (process.env.SITE_URL ?? 'https://brutall100.github.io/scrimba-hometown-jonava').replace(/\/$/, ''),
  // Kelias, jei svetainė ne domeno šaknyje (GitHub Pages: /scrimba-hometown-jonava).
  basePath: (process.env.BASE_PATH ?? '').replace(/\/$/, ''),
  creator: 'AlditeQ',
  creatorUrl: process.env.CREATOR_URL ?? 'https://alditeq.lt',
  // Valdymo panelės adresas (be „/“ gale): nuoroda „Atsiųskite savo nuotrauką“. Tuščias – nuoroda nerodoma.
  panelUrl: (process.env.PANEL_URL ?? '').replace(/\/$/, ''),
  center: [55.0737, 24.2757],
};
