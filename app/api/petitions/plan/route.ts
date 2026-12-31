import { z } from 'zod';
import { aiEnabled } from '@/lib/ai';
import { handle, limit, requireUser } from '@/lib/api';
import { lookupRoad } from '@/lib/petitions/road';
import type { Plan } from '@/lib/petitions/text';
import { serviceClient } from '@/lib/supabase/server';

/** Identifică instituțiile. Pentru probleme de drum, întreabă întâi OpenStreetMap ce drum este acolo. */
export const GET = handle(async (req: Request) => {
  const { user, supabase } = await requireUser();
  const report = z.string().uuid().parse(new URL(req.url).searchParams.get('report'));
  await limit(`plan:${user.id}`, 40, '1 hour');
  const ask = async () => { const { data, error } = await supabase.rpc('petition_plan', { p_report: report }); if (error) throw new Error(error.message); return data as Plan; };
  let plan = await ask();
  if (plan.road_dependent && !plan.road) {
    const db = serviceClient(), { data: r } = await db.from('reports').select('lat,lng,institution_id,cities(is_municipality)').eq('id', report).single() as unknown as { data: { lat: number; lng: number; institution_id: string | null; cities: { is_municipality: boolean } } };
    const road = await lookupRoad(r.lat, r.lng, r.cities.is_municipality);
    if (road) {
      const { error } = await db.from('report_roads').upsert({ report_id: report, ...road }); if (error) throw new Error(error.message);
      plan = await ask();
      const main = plan.recipients.find((x) => x.role === 'primary' && x.certainty !== 'low');
      if (main && !r.institution_id) await db.from('reports').update({ institution_id: main.institution_id }).eq('id', report);
    }
  }
  return Response.json({ ...plan, ai: aiEnabled() });
});
