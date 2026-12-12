// Viktorina „Ar pažįsti Jonavą?“: 10 klausimų iš svetainės duomenų.
// Nuotraukos (kas tai?), faktai iš vietų aprašymų (content/viktorina.json) ir gyventojų skaičius.
// Grynos funkcijos: veikia ir Node (testai), ir naršyklėje (nukopijuojama į dist/js/viktorina.js).

const shuffle = (list, rnd) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const ask = (base, right, wrong, rnd) => {
  const options = shuffle([right, ...wrong], rnd);
  return { ...base, options, answer: options.indexOf(right) };
};

export function makeQuiz(data, rnd = Math.random, count = 10) {
  const withImg = data.places.filter((p) => p.img);
  const photos = shuffle(withImg, rnd).slice(0, 4).map((p) => ask(
    { kind: 'photo', q: 'Kas nufotografuota?', img: p.img, more: { text: p.lead, href: p.href } },
    p.n, shuffle(data.places.filter((x) => x.n !== p.n), rnd).slice(0, 3).map((x) => x.n), rnd,
  ));
  const stats = [];
  if (data.people) {
    // „Apie 26 tūkst.“ ir trys netikri variantai po ±10 tūkst.
    const k = Math.round(data.people.value / 1000);
    stats.push(ask(
      { kind: 'stats', q: `Kiek žmonių gyvena Jonavos mieste (${data.people.year} m. pradžioje)?`, more: { text: `Mieste – ${data.people.value.toLocaleString('lt-LT')} gyventojų (Lietuvos statistikos departamentas).`, href: '' } },
      `Apie ${k} tūkst.`, [k - 10, k + 10, k + 20].map((x) => `Apie ${x} tūkst.`), rnd,
    ));
  }
  const facts = shuffle(data.facts, rnd).map((f) => ask({ kind: 'fact', q: f.q, more: { text: f.pn ? `Apie tai daugiau – vietos „${f.pn}“ aprašyme.` : '', href: f.href } }, f.a, f.wrong, rnd));
  // Nuotraukų iki 4, statistika 1, likusieji – faktai; viskas sumaišyta
  const picked = [...photos, ...stats, ...facts].slice(0, count);
  return shuffle(picked, rnd);
}
