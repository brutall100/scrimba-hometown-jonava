// Pasivaikščiojimo maršrutai (content/marsrutai.json): sustojimai – lankytinos vietos iš content/vietos.json.
import { distanceKm } from './html.js';

const STREETS = 1.3; // gatvės nėra tiesios: tiesi linija × 1,3 ≈ kelias pėsčiomis
const SPEED = 4.5; // km/h, ramiu žingsniu
const STOP_MIN = 10; // minučių prie kiekvienos vietos

export function routes(list, places) {
  const bySlug = new Map(places.map((p) => [p.slug, p]));
  return list.map((r) => {
    const stops = r.stops.map((s) => {
      const p = bySlug.get(s);
      if (!p) throw new Error(`Maršrute „${r.name}“ nežinoma vieta: ${s}`);
      return p;
    });
    const legs = stops.slice(1).map((p, i) => distanceKm([stops[i].lat, stops[i].lon], [p.lat, p.lon]) * STREETS);
    const km = legs.reduce((a, b) => a + b, 0);
    const minutes = Math.round((km / SPEED * 60 + stops.length * STOP_MIN) / 5) * 5;
    return { ...r, stops, legs, km, minutes };
  });
}
