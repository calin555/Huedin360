import { handle, limit, requireUser } from '@/lib/api';
import { refine } from '@/lib/petitions/ai';
import { draftContent } from '@/lib/petitions/content';
import { DraftInput, parseOr } from '@/lib/petitions/input';
import type { Plan } from '@/lib/petitions/text';
import type { City, ReportDetail } from '@/lib/types';

export const maxDuration = 60;
/** „Generează petiție oficială”: câte un document distinct pentru fiecare instituție aleasă. */
export const POST = handle(async (req: Request) => {
  const { user, supabase } = await requireUser(); await limit(`draft:${user.id}`, 20, '1 hour');
  const v = parseOr(DraftInput, await req.json()), { data: plan, error } = await supabase.rpc('petition_plan', { p_report: v.report }); if (error) throw new Error(error.message);
  const { data: row } = await supabase.from('reports').select('public_id,city_id').eq('id', v.report).single() as { data: { public_id: string; city_id: string } | null }; if (!row) throw new Error('H360:NOT_FOUND');
  const [{ data: report }, { data: city }] = await Promise.all([supabase.rpc('get_report', { p_public_id: row.public_id }), supabase.from('cities').select('*').eq('id', row.city_id).single()]) as unknown as [{ data: ReportDetail }, { data: City }];
  const chosen = (plan as Plan).recipients.filter((x) => v.institutions.includes(x.institution_id)); if (!chosen.length) throw new Error('H360:RECIPIENTS');
  // Reclamațiile folosesc textele verificate; AI redactează numai petiții către autorități.
  const draft = async (x: Plan['recipients'][number] & { trader?: string }) => { if (x.regime === 'consumer' && !x.trader) throw new Error('H360:CONSUMER'); const base = draftContent(report, x, city, v.details); return x.regime === 'authority' ? refine(base, report, x, city.name, v.details) : base; };
  return Response.json(Object.fromEntries(await Promise.all(chosen.map(async (x) => [x.institution_id, await draft({ ...x, trader: v.traders[x.institution_id] })]))));
});
