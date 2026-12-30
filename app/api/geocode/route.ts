import { z } from 'zod';
import { handle, ipKey, limit } from '@/lib/api';
import { siteUrl } from '@/lib/util';

const Q = z.object({ q: z.string().trim().min(2).max(120).optional(), lat: z.coerce.number().min(43).max(49).optional(), lng: z.coerce.number().min(20).max(30).optional(), city: z.string().max(80) });
interface Hit { lat: string; lon: string; display_name: string; address?: Record<string, string> }

/** Proxy către un server compatibil Nominatim. Căutarea se face la cerere, nu la fiecare tastă, conform regulilor de utilizare. */
export const GET = handle(async (req: Request) => {
  const p = Q.parse(Object.fromEntries(new URL(req.url).searchParams));
  await limit(`geo:${ipKey(req)}`, 30, '10 minutes');
  const base = (process.env.GEOCODER_URL || 'https://nominatim.openstreetmap.org').replace(/\/$/, '');
  const qs = new URLSearchParams({ format: 'jsonv2', addressdetails: '1', 'accept-language': 'ro' });
  if (p.q) { qs.set('q', `${p.q}, ${p.city}, România`); qs.set('countrycodes', 'ro'); qs.set('limit', '5'); }
  else if (p.lat && p.lng) { qs.set('lat', String(p.lat)); qs.set('lon', String(p.lng)); qs.set('zoom', '18'); }
  else throw new Error('H360:LOCATION');
  const res = await fetch(`${base}/${p.q ? 'search' : 'reverse'}?${qs}`, {
    headers: { 'User-Agent': `Huedin360 (${siteUrl()})` }, signal: AbortSignal.timeout(6000), next: { revalidate: 86400 },
  });
  if (!res.ok) throw new Error('H360:GENERIC');
  const json = await res.json() as Hit | Hit[];
  return Response.json((Array.isArray(json) ? json : json.lat ? [json] : []).map((h) => ({ lat: +h.lat, lng: +h.lon, label: h.display_name, street: h.address?.road ?? h.address?.pedestrian ?? null })));
});
