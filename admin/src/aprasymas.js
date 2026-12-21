// Aprašymas, kai autorius jo neparašė: vieta ir data iš nuotraukos EXIF, o jei yra raktas – Gemini su Google paieška
// (randa, koks renginys tą dieną toje vietoje vyko). Tikslios vietos (GPS) niekur nesaugom ir Google nesiunčiam:
// naudojam tik artimiausios vietos pavadinimą.

const MONTHS_OF = ['sausio', 'vasario', 'kovo', 'balandžio', 'gegužės', 'birželio', 'liepos', 'rugpjūčio', 'rugsėjo', 'spalio', 'lapkričio', 'gruodžio'];
export const MAX = 200; // aprašymo ilgis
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
    const date = /^(\d{4}):(\d{2})(?::(\d{2}))?/.exec(exif[0x9003] ?? ifd0[0x0132] ?? '');
    if (date && +date[2] >= 1 && +date[2] <= 12) {
      res.month = `${date[1]}-${date[2]}`;
      if (date[3] && +date[3] >= 1 && +date[3] <= 31) res.date = `${date[1]}-${date[2]}-${date[3]}`;
    }
    // Kada fotografuota (nuotraukoms rikiuoti): „2026:01:15 14:00:00“ → „2026-01-15T14:00:00“
    const time = /^\d{4}:\d{2}:\d{2}[ T](\d{2}):(\d{2}):(\d{2})/.exec(exif[0x9003] ?? ifd0[0x0132] ?? '');
    if (res.date) res.taken = time && +time[1] < 24 && +time[2] < 60 && +time[3] < 60 ? `${res.date}T${time[1]}:${time[2]}:${time[3]}` : res.date;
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
// „2021 m. liepos 17 d.“, o be dienos – „2021 m. liepa“
const whenText = (info) => (info.date ? `${info.date.slice(0, 4)} m. ${MONTHS_OF[+info.date.slice(5, 7) - 1]} ${+info.date.slice(8)} d.` : monthText(info.month));

export const metaCaption = (info, places) => [placeName(info, places), whenText(info)].filter(Boolean).join(', ');

// Tema pagal metų laiką (iš EXIF mėnesio); be datos arba be tokios temos – „Miestas ir architektūra“ arba pirma tema.
const SEASONS = ['ziema', 'ziema', 'pavasaris', 'pavasaris', 'pavasaris', 'vasara', 'vasara', 'vasara', 'ruduo', 'ruduo', 'ruduo', 'ziema'];
export function seasonTheme(month, themes) {
  const bySlug = (slug) => themes.find((t) => t.slug === slug)?.id;
  return (month && bySlug(SEASONS[+month.slice(5) - 1])) ?? bySlug('miestas-ir-architektura') ?? themes[0]?.id;
}

// Sutvarko DI tekstą: be nuorodų („[tekstas](adresas)“ → „tekstas“), be apgaubiančių kabučių ir taško gale.
// Vidinės kabutės lieka: („Jonavos triatlonas“).
const tidy = (s) => String(s ?? '')
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, '')
  .replace(/\s+/g, ' ').trim()
  .replace(/^[„“"”«»]+/, '').replace(/[„“"”«»]+$/, '')
  .trim().replace(/[.!]+$/, '');
// Su paieška DI JSON grąžina tekste (kartais tarp ```), todėl ištraukiame { … }
const parseAnswer = (raw) => {
  const m = raw.match(/\{[\s\S]*\}/);
  try { return JSON.parse(m ? m[0] : raw); } catch { return { aprasymas: raw.replace(/```\w*/g, '') }; }
};

// Grąžina funkciją ({ exif, preview, themes }) => { caption, themeId }.
// preview – nedidelis JPEG jau su sulietais veidais. Gemini vienu kartu parašo aprašymą ir parenka temą iš sąrašo.
export function captioner({ key, model, places, fetch = globalThis.fetch, timeout = 30000 }) {
  return async ({ exif, preview, themes = [] }) => {
    const info = readExif(exif);
    const fallback = { caption: metaCaption(info, places), themeId: seasonTheme(info.month, themes) };
    if (!key || !preview) return fallback;
    try {
      const place = placeName(info, places);
      const when = whenText(info);
      const prompt = 'Tai nuotrauka iš Jonavos (Lietuva). Jonava stovi prie Neries (ne Nemuno) – upę vadink Nerimi. Atsakyk TIK JSON: {"aprasymas": "…", "tema": "…"}. '
        + `aprasymas – vienas sakinys lietuviškai, iki ${MAX - 30} ženklų. `
        + (when || place ? `Nuotrauka daryta${when ? ` ${when}` : ''}${place ? ` vietoje „${place}“` : ' Jonavoje'}. `
          + 'Paieškok Google, koks renginys ar įvykis tuo metu toje vietoje vyko (pvz., varžybos, šventė, koncertas). '
          + 'Jei radai ir jis tinka prie to, kas matyti nuotraukoje, – parašyk konkrečiai: renginio pavadinimas, data ir tiksli vieta '
          + '(pvz., „Lietuvos triatlono taurės III etapo varžybos („Jonavos triatlonas“), vykusios 2021 m. liepos 17 d. prie Joninių (Varnutės I) tvenkinio“). '
          + 'Jei nieko patikimo neradai – tiesiog trumpai aprašyk, kas matyti. ' : 'Trumpai aprašyk, kas matyti. ')
        + 'Neišgalvok pavadinimų, vardų ir datų. Be nuorodų, be žodžių „nuotraukoje“, „matome“, „vaizdas“. '
        + (themes.length ? `tema – tiksliai viena iš: ${themes.map((t) => `„${t.pavadinimas}“`).join(', ')}. Metų laiko temą rinkis, kai jis aiškiai matyti (sniegas, žydėjimas, rudens lapai).` : '');
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ parts: [{ inline_data: { mime_type: 'image/jpeg', data: preview.toString('base64') } }, { text: prompt }] }],
          tools: [{ google_search: {} }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 800 },
        }),
        signal: AbortSignal.timeout(timeout),
      });
      if (!res.ok) throw new Error(`Gemini atsakė ${res.status}: ${(await res.text().catch(() => '')).slice(0, 300)}`);
      const data = await res.json();
      const raw = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join(' ');
      const ans = parseAnswer(raw);
      const name = tidy(ans?.tema).toLowerCase();
      const themeId = themes.find((t) => t.pavadinimas.toLowerCase() === name)?.id ?? fallback.themeId;
      const text = tidy(ans?.aprasymas);
      if (!text) return { ...fallback, themeId };
      // Data pridedama gale, jei DI jos neparašė pats (metų tekste nėra)
      const year = (info.date ?? info.month ?? '').slice(0, 4);
      const withDate = when && !(year && text.includes(year)) && text.length + when.length + 2 <= MAX ? `${text}, ${when}` : text;
      return { caption: withDate.length > MAX ? `${withDate.slice(0, MAX - 1).replace(/\s+\S*$/, '')}…` : withDate, themeId };
    } catch (e) {
      console.error('Aprašymo su DI nepavyko:', e.message);
      return fallback;
    }
  };
}
