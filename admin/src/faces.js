// Veidų paieška (YuNet, OpenCV Zoo, MIT licencija) ir liejimas.
// Ieškoma visame vaizde ir persidengiančiose plytelėse, kad būtų rasti ir maži veidai minioje.
import ort from 'onnxruntime-node';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const MODEL = fileURLToPath(new URL('../models/face_detection_yunet_2023mar.onnx', import.meta.url));
const SIZE = 640; // modelio įvesties dydis
const STRIDES = [8, 16, 32];
// Žemesnis nei įprasta (0,9) slenkstis: geriau sulieti ką nors nereikalingo nei praleisti veidą.
export const THRESHOLD = 0.6;

let session;
const getSession = () => (session ??= ort.InferenceSession.create(MODEL, { intraOpNumThreads: 1, interOpNumThreads: 1 }));

// Vienas 640×640 langas. region – kurią vaizdo dalį (pikseliais) paduodam.
async function detectRegion(img, meta, region) {
  const scale = SIZE / Math.max(region.width, region.height);
  const w = Math.max(1, Math.round(region.width * scale));
  const h = Math.max(1, Math.round(region.height * scale));
  const { data } = await img.clone().extract(region).resize(w, h).removeAlpha()
    .extend({ right: SIZE - w, bottom: SIZE - h, background: { r: 0, g: 0, b: 0 } })
    .raw().toBuffer({ resolveWithObject: true });
  // RGB HWC → BGR CHW, reikšmės 0–255 (taip modelis apmokytas)
  const input = new Float32Array(3 * SIZE * SIZE);
  for (let i = 0, p = 0; i < SIZE * SIZE; i++, p += 3) {
    input[i] = data[p + 2];
    input[SIZE * SIZE + i] = data[p + 1];
    input[2 * SIZE * SIZE + i] = data[p];
  }
  const out = await (await getSession()).run({ input: new ort.Tensor('float32', input, [1, 3, SIZE, SIZE]) });
  const faces = [];
  for (const s of STRIDES) {
    const cols = SIZE / s;
    const cls = out[`cls_${s}`].data, obj = out[`obj_${s}`].data, box = out[`bbox_${s}`].data;
    for (let i = 0; i < cls.length; i++) {
      const score = Math.sqrt(Math.min(Math.max(cls[i], 0), 1) * Math.min(Math.max(obj[i], 0), 1));
      if (score < THRESHOLD) continue;
      const cx = (i % cols + box[i * 4]) * s, cy = (Math.floor(i / cols) + box[i * 4 + 1]) * s;
      const bw = Math.exp(box[i * 4 + 2]) * s, bh = Math.exp(box[i * 4 + 3]) * s;
      faces.push({
        x: region.left + (cx - bw / 2) / scale,
        y: region.top + (cy - bh / 2) / scale,
        w: bw / scale,
        h: bh / scale,
        score,
      });
    }
  }
  return faces;
}

const iou = (a, b) => {
  const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const inter = x * y;
  // Dalis mažesniojo plote: tas pats veidas iš dviejų plytelių sutampa beveik visas
  return inter / Math.min(a.w * a.h, b.w * b.h);
};

function nms(faces) {
  const kept = [];
  for (const f of faces.sort((a, b) => b.score - a.score)) if (!kept.some((k) => iou(k, f) > 0.4)) kept.push(f);
  return kept;
}

// Plytelės: persidengiančios ~45 % dydžio dalys, kad mažas veidas modeliui atrodytų didesnis.
function tiles(W, H) {
  const out = [{ left: 0, top: 0, width: W, height: H }];
  const T = Math.round(Math.max(W, H) * 0.45);
  if (T < SIZE * 1.2) return out; // mažame vaizde užtenka vieno lango
  const step = Math.round(T * 0.7);
  for (let top = 0; top < H; top += step) {
    for (let left = 0; left < W; left += step) {
      const width = Math.min(T, W - left), height = Math.min(T, H - top);
      if (width > T * 0.3 && height > T * 0.3) out.push({ left, top, width, height });
      if (left + T >= W) break;
    }
    if (top + T >= H) break;
  }
  return out;
}

// img – sharp objektas su jau pasuktu ir sumažintu vaizdu (raw arba bet koks formatas).
export async function detectFaces(input) {
  const img = sharp(input);
  const meta = await img.metadata();
  const all = [];
  for (const r of tiles(meta.width, meta.height)) all.push(...await detectRegion(img, meta, r));
  return nms(all).map((f) => {
    // Apkarpom iki vaizdo ribų
    const x = Math.max(0, f.x), y = Math.max(0, f.y);
    return { x, y, w: Math.min(meta.width, f.x + f.w) - x, h: Math.min(meta.height, f.y + f.h) - y, score: f.score };
  }).filter((f) => f.w > 2 && f.h > 2);
}

// Sulieja veidus švelniai: liejamas tik veidas (šiek tiek praplėstas), plaukai ir galvos forma lieka.
// Kraštai minkšti, todėl nesimato „kiaušinio“. Liejimo stiprumas pagal veido dydį – akių, nosies ir burnos neatskirsi.
export async function blurFaces(input, faces) {
  if (!faces.length) return sharp(input).toBuffer();
  const meta = await sharp(input).metadata();
  const layers = [];
  for (const f of faces) {
    const grow = 0.15;
    const left = Math.max(0, Math.floor(f.x - f.w * grow));
    const top = Math.max(0, Math.floor(f.y - f.h * grow * 1.2));
    const width = Math.min(meta.width - left, Math.ceil(f.w * (1 + 2 * grow)));
    const height = Math.min(meta.height - top, Math.ceil(f.h * (1 + 2.2 * grow)));
    if (width < 2 || height < 2) continue;
    const feather = Math.max(1, Math.round(width * 0.08));
    const mask = await sharp(Buffer.from(`<svg width="${width}" height="${height}"><ellipse cx="${width / 2}" cy="${height / 2}" rx="${Math.max(1, width / 2 - feather)}" ry="${Math.max(1, height / 2 - feather)}" fill="#fff"/></svg>`))
      .blur(Math.max(0.3, feather / 2)).png().toBuffer();
    const patch = await sharp(input).extract({ left, top, width, height }).blur(Math.max(2, width / 9)).ensureAlpha()
      .composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
    layers.push({ input: patch, left, top });
  }
  const out = sharp(input).composite(layers);
  return (meta.hasAlpha ? out : out.removeAlpha()).toBuffer();
}
