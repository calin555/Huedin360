// overpass-api.de blochează adresele AWS/Azure, deci și Vercel; de aceea nu este primul.
const SERVERS = ['https://overpass.private.coffee/api/interpreter', 'https://overpass-api.de/api/interpreter'];
/** Întreabă pe rând serverele Overpass. Un răspuns de eroare poate veni și cu status 200, în alt format decât JSON. */
export async function overpass<E>(query: string, o: { timeout: number; revalidate?: number }): Promise<E[]> {
  let last = '';
  for (const url of process.env.OVERPASS_URL ? [process.env.OVERPASS_URL] : SERVERS) {
    try {
      const res = await fetch(`${url}?data=${encodeURIComponent(query)}`, { headers: { 'User-Agent': 'Huedin360 (https://github.com/calin555/huedin360)' }, signal: AbortSignal.timeout(o.timeout), ...(o.revalidate ? { next: { revalidate: o.revalidate } } : {}) });
      if (!res.ok) throw new Error(`status ${res.status}`);
      const j = await res.json() as { elements?: E[]; remark?: string }; if (!j.elements || /error/i.test(j.remark ?? '')) throw new Error(j.remark ?? 'răspuns invalid');
      return j.elements;
    } catch (e) { last = `${new URL(url).host}: ${e instanceof Error ? e.message : e}`; console.error('overpass', last); }
  }
  throw new Error(`Overpass indisponibil (${last})`);
}
