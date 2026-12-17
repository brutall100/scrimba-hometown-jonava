// Kiti Jonavos renginiai iš ticketmarket.lt (pvz., Jonavos sporto arena). JKC renginius imame iš jkc.lt, todėl čia praleidžiame.
// Imame tik faktus ir nuorodą bilietams. Plakatų nerodome – leidimo neturime.
import { get, decode, text } from '../util.js';

const BASE = 'https://www.ticketmarket.lt';
const PAGE = `${BASE}/lt/miestas/Jonava`;

export function parse(html) {
  return String(html).split('<a class="event-item"').slice(1).map((block) => {
    const href = block.match(/href="([^"]+)"/)?.[1] ?? '';
    const title = block.match(/<div class="title">\s*<span>([\s\S]*?)<\/span>/)?.[1];
    const date = block.match(/<div class="date">\s*<b>(\d{4}-\d{2}-\d{2})<\/b>\s*(\d{1,2}:\d{2})?/);
    if (!/^\/lt\/e\/[a-z0-9/_-]+$/i.test(href) || !title || !date) return null;
    const place = text(block.match(/<div class="location">([\s\S]*?)<\/div>/)?.[1] ?? '').split(',')[0].trim();
    const price = text(block.match(/<div class="price">([\s\S]*?)<\/div>/)?.[1] ?? '').replace(/^Kaina\s+/i, '');
    const url = `${BASE}${href}`;
    return {
      date: date[1],
      time: date[2] ? date[2].padStart(5, '0') : '',
      venue: '',
      title: decode(text(title)),
      url,
      source: 'ticketmarket',
      place,
      details: { image: '', about: [], price: price ? price.charAt(0).toUpperCase() + price.slice(1) : '', tickets: url },
    };
  }).filter((e) => e && e.place && !/kultūros centr/i.test(e.place));
}

export async function fetchData() {
  return parse(await get(PAGE));
}
