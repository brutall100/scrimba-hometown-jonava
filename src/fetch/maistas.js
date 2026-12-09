import { get } from '../util.js';

const TYPES = { restaurant: 'Restoranas', cafe: 'Kavinė', fast_food: 'Greitas maistas', bar: 'Baras', pub: 'Baras' };
const QUERY = `[out:json][timeout:60];
nwr(around:5000,55.0737,24.2757)["amenity"~"^(restaurant|cafe|fast_food|bar|pub)$"]["name"];
out tags center;`;
const SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

export function parse(json) {
  const { elements } = typeof json === 'string' ? JSON.parse(json) : json;
  return elements.filter((e) => e.tags?.name && TYPES[e.tags.amenity]).map(({ tags: t, ...e }) => ({
    name: t.name,
    type: TYPES[t.amenity],
    cuisine: t.cuisine ?? '',
    lat: e.lat ?? e.center?.lat,
    lon: e.lon ?? e.center?.lon,
    hours: t.opening_hours ?? '',
    address: [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' '),
    website: t.website ?? t['contact:website'] ?? '',
    phone: t.phone ?? t['contact:phone'] ?? '',
  })).sort((a, b) => a.name.localeCompare(b.name, 'lt'));
}

export async function fetchData() {
  let err;
  for (const url of SERVERS) {
    try {
      return parse(await get(`${url}?data=${encodeURIComponent(QUERY)}`, { type: 'json', timeout: 60000 }));
    } catch (e) { err = e; }
  }
  throw err;
}
