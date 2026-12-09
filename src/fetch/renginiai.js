import { get, decode, text } from '../util.js';

const BASE = 'https://www.jkc.lt/renginiai';

export function parse(html) {
  return html.split('class="blog__post-two').slice(1).map((block) => {
    const link = block.match(/<h2 class="title"><a href="([^"]+)">([\s\S]*?)<\/a>/);
    const date = block.match(/fa-calendar-alt"><\/i>\s*(\d{4}-\d{2}-\d{2})/);
    if (!link || !date) return null;
    const time = block.match(/fa-clock"><\/i>([\s\S]*?)<\/(?:li|ul)>/);
    const venue = block.match(/<div class="pt-1">([\s\S]*?)<\/div>/);
    return {
      date: date[1],
      time: time ? text(time[1]).replace(/\s*-\s*/, '–') : '',
      venue: venue ? text(venue[1]) : '',
      title: decode(text(link[2])),
      url: link[1],
    };
  }).filter(Boolean);
}

export async function fetchData() {
  const pages = await Promise.all([BASE, `${BASE}?page=2`].map((u) => get(u)));
  const seen = new Set();
  return pages.flatMap(parse).filter((e) => !seen.has(e.url + e.date) && seen.add(e.url + e.date));
}
