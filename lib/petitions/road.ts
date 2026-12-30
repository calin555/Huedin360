/** Clasificarea drumului și administratorul lui sunt lucruri diferite: clasa vine din OSM, administratorul din regulile OG 43/1997. */
export type RoadClass = 'national' | 'county' | 'communal' | 'street' | 'private' | 'unknown';
export type Administrator = 'national' | 'county' | 'local' | 'private' | 'unknown';
export interface Road { osm_way: number | null; ref: string | null; name: string | null; road_class: RoadClass; administrator: Administrator; certainty: 'high' | 'medium' | 'low'; explanation: string }
interface Tags { highway?: string; ref?: string; int_ref?: string; name?: string; access?: string; ownership?: string; operator?: string }

export function classify(tags: Tags | null, way: number | null, isMunicipality: boolean): Road {
  const base = { osm_way: way, ref: tags?.ref ?? null, name: tags?.name ?? null };
  if (!tags) return { ...base, road_class: 'unknown', administrator: 'unknown', certainty: 'low', explanation: 'Nu am găsit niciun drum la mai puțin de 25 m de locul ales.' };
  const refs = (tags.ref ?? '').toUpperCase().split(/[;,]/).map((x) => x.replace(/\s+/g, ''));
  const has = (re: RegExp) => refs.some((r) => re.test(r));
  if (has(/^(DN\d|A\d|DX\d|E\d)/) || ['motorway', 'trunk'].includes(tags.highway ?? '')) {
    return isMunicipality
      ? { ...base, road_class: 'national', administrator: 'unknown', certainty: 'medium', explanation: 'Drum național într-un municipiu: în intravilan îl administrează consiliul local, în afara lui CNAIR. Verifică poziția.' }
      : { ...base, road_class: 'national', administrator: 'national', certainty: tags.ref ? 'high' : 'medium', explanation: `Drum național${tags.ref ? ` (${tags.ref})` : ''}, administrat de CNAIR prin direcția regională.` };
  }
  if (has(/^DJ\d/)) return { ...base, road_class: 'county', administrator: 'county', certainty: 'medium', explanation: `Drum județean (${tags.ref}). În intravilanul orașelor, sectorul poate fi administrat local.` };
  if (tags.access === 'private' || tags.ownership === 'private') return { ...base, road_class: 'private', administrator: 'private', certainty: 'medium', explanation: 'Drumul apare ca privat în OpenStreetMap. Verifică cine îl administrează.' };
  if (has(/^DC\d/)) return { ...base, road_class: 'communal', administrator: 'local', certainty: 'high', explanation: `Drum comunal (${tags.ref}), de interes local.` };
  if (!tags.ref && ['primary', 'secondary'].includes(tags.highway ?? '')) return { ...base, road_class: 'unknown', administrator: 'unknown', certainty: 'low', explanation: 'Drum important, dar fără indicativ în OpenStreetMap. Administratorul trebuie verificat.' };
  if (['track', 'path', 'footway', 'cycleway', 'steps', 'service'].includes(tags.highway ?? '')) return { ...base, road_class: 'street', administrator: 'local', certainty: 'low', explanation: 'Alee, drum de acces sau potecă. Poate fi domeniu public local sau proprietate privată.' };
  return { ...base, road_class: 'street', administrator: 'local', certainty: 'high', explanation: `Stradă${tags.name ? ` (${tags.name})` : ''} fără indicativ de drum național sau județean.` };
}

export async function lookupRoad(lat: number, lng: number, isMunicipality: boolean): Promise<Road | null> {
  const query = `[out:json][timeout:8];way(around:25,${lat.toFixed(6)},${lng.toFixed(6)})[highway];out tags geom;`;
  try {
    const res = await fetch(process.env.OVERPASS_URL || 'https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: query }), headers: { 'User-Agent': 'Huedin360' }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const ways = ((await res.json()) as { elements: { id: number; tags: Tags; geometry: { lat: number; lon: number }[] }[] }).elements;
    return pickRoad(ways, lat, lng, isMunicipality);
  } catch { return null; }
}
export function pickRoad(ways: { id: number; tags: Tags; geometry: { lat: number; lon: number }[] }[], lat: number, lng: number, isMunicipality: boolean): Road {
  const kx = 111_320 * Math.cos((lat * Math.PI) / 180), ky = 110_540;
  const dist = (g: { lat: number; lon: number }[]) => {
    let best = Infinity;
    for (let i = 1; i < g.length; i++) {
      const [ax, ay, bx, by] = [(g[i - 1]!.lon - lng) * kx, (g[i - 1]!.lat - lat) * ky, (g[i]!.lon - lng) * kx, (g[i]!.lat - lat) * ky];
      const l = (bx - ax) ** 2 + (by - ay) ** 2, t = l ? Math.max(0, Math.min(1, -(ax * (bx - ax) + ay * (by - ay)) / l)) : 0;
      best = Math.min(best, Math.hypot(ax + t * (bx - ax), ay + t * (by - ay)));
    }
    return best;
  };
  // Trotuarele și potecile nu decid administratorul dacă lângă ele este un drum carosabil.
  const minor = (w: { tags: Tags }) => ['footway', 'path', 'steps', 'cycleway'].includes(w.tags.highway ?? '') ? 1 : 0;
  const near = ways.map((w) => ({ w, d: dist(w.geometry) })).sort((a, b) => minor(a.w) - minor(b.w) || a.d - b.d);
  const first = near[0];
  if (!first) return classify(null, null, isMunicipality);
  const road = classify(first.w.tags, first.w.id, isMunicipality);
  // Lângă o intersecție cu alt administrator, certitudinea scade.
  const other = near.slice(1).find((x) => !minor(x.w) && x.d - first.d < 6 && classify(x.w.tags, x.w.id, isMunicipality).administrator !== road.administrator);
  return other && road.certainty === 'high' ? { ...road, certainty: 'medium', explanation: `${road.explanation} Este însă aproape de o intersecție cu un drum administrat de altcineva.` } : road;
}
