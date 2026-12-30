export interface Street { name: string; lat: number; lng: number }
interface Way { tags?: { name?: string }; geometry?: { lat: number; lon: number }[] }

/** Un punct pentru fiecare nume: nodul drumului cel mai apropiat de mijlocul străzii, deci mereu pe stradă. */
export function streetsFromWays(ways: Way[]): Street[] {
  const by = new Map<string, { lat: number; lon: number }[]>();
  for (const w of ways) { const n = w.tags?.name?.trim(); if (n && !/^D[NJC]\s?\d/.test(n) && w.geometry?.length) by.set(n, [...(by.get(n) ?? []), ...w.geometry]); }
  return [...by].map(([name, pts]) => {
    const la = pts.reduce((s, p) => s + p.lat, 0) / pts.length, lo = pts.reduce((s, p) => s + p.lon, 0) / pts.length;
    const d = (p: { lat: number; lon: number }) => (p.lat - la) ** 2 + ((p.lon - lo) * Math.cos((la * Math.PI) / 180)) ** 2;
    const best = pts.reduce((a, b) => (d(b) < d(a) ? b : a)); return { name, lat: +best.lat.toFixed(6), lng: +best.lon.toFixed(6) };
  }).sort((a, b) => a.name.localeCompare(b.name, 'ro'));
}
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const KIND = /^(strada|str|aleea|al|piata|p ta|bulevardul|bd|b dul|calea|drumul)\s+/;
/** Caută fără diacritice, fără „Strada” și după începutul oricărui cuvânt: „garii” găsește „Strada Gării”. */
export function matchStreets(list: Street[], query: string, max = 5): Street[] {
  const words = fold(query).replace(KIND, '').split(' ').filter(Boolean); if (words.join('').length < 2) return [];
  return list.map((s) => { const bare = fold(s.name).replace(KIND, ''), parts = bare.split(' '); return { s, bare, hit: words.every((w) => parts.some((p) => p.startsWith(w))) }; })
    .filter((x) => x.hit).sort((a, b) => Number(b.bare.startsWith(words[0]!)) - Number(a.bare.startsWith(words[0]!)) || a.bare.length - b.bare.length).slice(0, max).map((x) => x.s);
}
