// Peržiūros adresas: jonava.eu/?oras=kruša parodo efektą bet kada. Galima derinti: ?oras=sniegas+šaltis+vėjas
const KINDS = {
  sniegas: 'snow', lietus: 'rain', dulksna: 'drizzle', saule: 'sun', giedra: 'sun', debesys: 'cloud', debesuota: 'cloud',
  'mazai-debesuota': 'partly', pragiedruliai: 'partly', slapdriba: 'sleet', krusa: 'hail', lijundra: 'freezing',
  perkunija: 'storm', rukas: 'fog', naktis: 'stars', puga: 'snow',
};
const plain = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function preview(search) {
  const label = new URLSearchParams(search).get('oras')?.trim();
  if (!label) return null;
  let kind = '', frost = false, wind = 0;
  for (const word of plain(label).split(/[\s,+]+/)) {
    if (word === 'saltis') frost = true;
    else if (word === 'vejas') wind = 14;
    else if (KINDS[word]) { kind = KINDS[word]; if (word === 'puga') wind = 14; }
  }
  if (!kind && !frost && !wind) return null;
  return { kind: kind || 'sun', frost, wind, label };
}
