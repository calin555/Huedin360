import { z } from 'zod';
import { fail, handle, ipKey, limit } from '@/lib/api';
import { rpc } from '@/lib/data';
import { streetsFromWays } from '@/lib/streets';
import type { City } from '@/lib/types';
import { siteUrl } from '@/lib/util';

export const maxDuration = 30;
/** Străzile orașului din OpenStreetMap, cerute o singură dată și păstrate în cache. Sugestiile se caută apoi în telefon, fără cereri la fiecare literă. */
export const GET = handle(async (req: Request) => {
  await limit(`streets:${ipKey(req)}`, 30, '10 minutes');
  const slug = z.string().regex(/^[a-z0-9-]{2,60}$/).parse(new URL(req.url).searchParams.get('city')), c = await rpc<City | null>('get_city', { p_slug: slug }); if (!c) return fail('NOT_FOUND', 404);
  const query = `[out:json][timeout:20];way(around:4500,${c.center_lat.toFixed(5)},${c.center_lng.toFixed(5)})[highway][name];out tags geom;`;
  try {
    const res = await fetch(`${process.env.OVERPASS_URL || 'https://overpass-api.de/api/interpreter'}?data=${encodeURIComponent(query)}`, { headers: { 'User-Agent': `Huedin360 (${siteUrl()})` }, signal: AbortSignal.timeout(25_000), next: { revalidate: 2_592_000 } });
    if (!res.ok) throw new Error(`Overpass ${res.status}`);
    const list = streetsFromWays(((await res.json()) as { elements: Parameters<typeof streetsFromWays>[0] }).elements); if (!list.length) throw new Error('Overpass: listă goală');
    return Response.json(list, { headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=2592000, stale-while-revalidate=2592000' } });
  } catch (e) { console.error('streets', e instanceof Error ? e.message : e); return fail('GENERIC', 503); }   // formularul trece pe căutarea la cerere
});
