// Aprašymas, kai autorius jo neparašė: vieta ir mėnuo iš nuotraukos EXIF, o jei yra raktas – Gemini sakinys.
// Tikslios vietos (GPS) niekur nesaugom: naudojam tik artimiausios vietos pavadinimą.

const MONTHS = ['sausis', 'vasaris', 'kovas', 'balandis', 'gegužė', 'birželis', 'liepa', 'rugpjūtis', 'rugsėjis', 'spalis', 'lapkritis', 'gruodis'];
const JONAVA = { lat: 55.0735, lon: 24.28 };
const NEAR_M = 250; // tiek metrų nuo vietos – sakom, kad tai ta vieta
const TOWN_M = 6000; // tiek metrų nuo centro – „Jonava“

// Mažas EXIF skaitytuvas: tik data (DateTimeOriginal) ir GPS. sharp duoda buferį, prasidedantį „Exif\0\0“.
export function readExif(buf) {
  try {
    if (!buf) return {};
    const t = buf.toString('latin1', 0, 4) === 'Exif' ? buf.subarray(6) : buf;
    const le = t.toString('latin1', 0, 2) === 'II';
    const u16 = (o) => (le ? t.readUInt16LE(o) : t.readUInt16BE(o));
    const u32 = (o) => (le ? t.readUInt32LE(o) : t.readUInt32BE(o));
    const ifd = (off) => {
      const out = {};
      for (let i = 0, n = u16(off); i < n; i++) {
        const e = off + 2 + i * 12;
        const [tag, type, count] = [u16(e), u16(e + 2), u32(e + 4)];
        const at = (type === 2 && count <= 4) || (type === 4) ? e + 8 : u32(e + 8);
        out[tag] = type === 2 ? t.toString('latin1', at, at + count).replace(/\0.*$/, '')
          : type === 5 ? Array.from({ length: count }, (_, k) => u32(at + k * 8) / u32(at + k * 8 + 4))
          : type === 4 ? u32(at) : null;
      }
      return out;
    };
    const ifd0 = ifd(u32(4));
    const exif = ifd0[0x8769] ? ifd(ifd0[0x8769]) : {};
    const gps = ifd0[0x8825] ? ifd(ifd0[0x8825]) : {};
    const res = {};
    const date = /^(\d{4}):(\d{2})/.exec(exif[0x9003] ?? ifd0[0x0132] ?? '');
    if (date && +date[2] >= 1 && +date[2] <= 12) res.month = `${date[1]}-${date[2]}`;
    const deg = (v, ref, neg) => (Array.isArray(v) && v.length === 3 ? (v[0] + v[1] / 60 + v[2] / 3600) * (ref === neg ? -1 : 1) : NaN);
    const lat = deg(gps[2], gps[1], 'S');
    const lon = deg(gps[4], gps[3], 'W');
    if (Number.isFinite(lat) && Number.isFinite(lon) && (lat || lon)) Object.assign(res, { lat, lon });
    return res;
  } catch {
    return {}; // sugadintas EXIF – tiesiog be duomenų
  }
}

const metres = (a, b) => {
  const r = Math.PI / 180;
  const x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  return Math.hypot(x, (b.lat - a.lat) * r) * 6371e3;
};

export function placeName({ lat, lon }, places) {
  if (!Number.isFinite(lat)) return '';
  const p = { lat, lon };
  const near = places.map((x) => ({ x, d: metres(p, x) })).sort((a, b) => a.d - b.d)[0];
  if (near && near.d <= NEAR_M) return near.x.name;
  return metres(p, JONAVA) <= TOWN_M ? 'Jonava' : '';
}

const monthText = (m) => (m ? `${m.slice(0, 4)} m. ${MONTHS[+m.slice(5) - 1]}` : '');

export const metaCaption = (info, places) => [placeName(info, places), monthText(info.month)].filter(Boolean).join(', ');

// Grąžina funkciją ({ exif, preview }) => aprašymas. preview – nedidelis JPEG jau su sulietais veidais.
export function captioner({ key, model, places, fetch = globalThis.fetch, timeout = 12000 }) {
  return async ({ exif, preview }) => {
    const info = readExif(exif);
    const fallback = metaCaption(info, places);
    if (!key || !preview) return fallback;
    try {
      const place = placeName(info, places);
      const prompt = 'Parašyk vieną trumpą sakinį lietuviškai (iki 90 ženklų): kas matyti šioje Jonavos miesto nuotraukoje. '
        + 'Be kabučių, be žodžių „nuotraukoje“, „matome“, „vaizdas“. Neišgalvok vietų ir žmonių vardų. '
        + (place && place !== 'Jonava' ? `Nuotrauka daryta vietoje „${place}“ – gali ją paminėti.` : '');
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ parts: [{ inline_data: { mime_type: 'image/jpeg', data: preview.toString('base64') } }, { text: prompt }] }],
          generationConfig: { temperature: 0.4, maxOutputTokens: 400 },
        }),
        signal: AbortSignal.timeout(timeout),
      });
      if (!res.ok) throw new Error(`Gemini atsakė ${res.status}: ${(await res.text().catch(() => '')).slice(0, 300)}`);
      const data = await res.json();
      const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join(' ')
        .replace(/[„“"”«»]/g, '').replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '');
      if (!text) return fallback;
      const month = monthText(info.month);
      return (month && text.length + month.length + 2 <= 140 ? `${text}, ${month}` : text).slice(0, 140);
    } catch (e) {
      console.error('Aprašymo su DI nepavyko:', e.message);
      return fallback;
    }
  };
}
