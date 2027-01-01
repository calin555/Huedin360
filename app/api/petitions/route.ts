import { handle, requireUser } from '@/lib/api';
import { placeOf, plainText, subjectOf } from '@/lib/petitions/content';
import { CreateInput, parseOr } from '@/lib/petitions/input';
import { dispatch, resolveDoc, sendingProblem } from '@/lib/petitions/server';
import type { Plan } from '@/lib/petitions/text';
import { serviceClient } from '@/lib/supabase/server';

export const maxDuration = 60;
/** Creează petiția aprobată și o trimite. Aceeași cheie de idempotență nu poate produce două trimiteri. */
export const POST = handle(async (req: Request) => {
  const { user, supabase } = await requireUser(), v = parseOr(CreateInput, await req.json());
  const { data: mode } = await serviceClient().rpc('petition_mode'), bad = v.collective || v.recipients.every((x) => x.method === 'form' || x.method === 'pdf') ? null : sendingProblem(mode as 'sandbox' | 'live');
  if (bad) throw new Error(`H360:${bad}`);
  const { data: plan, error: pe } = await supabase.rpc('petition_plan', { p_report: v.report }); if (pe) throw new Error(pe.message);
  const { data: r } = await supabase.from('reports').select('street,lat,lng,cities(name,county)').eq('id', v.report).single() as unknown as { data: { street: string | null; lat: number; lng: number; cities: { name: string; county: string } } | null }; if (!r) throw new Error('H360:NOT_FOUND');
  const docs = v.recipients.map((c) => { const x = (plan as Plan).recipients.find((q) => q.institution_id === c.institution_id); if (!x) throw new Error('H360:RECIPIENTS'); return { id: c.institution_id, method: c.method, trader: c.trader, doc: resolveDoc(c.content, x, c.trader) }; });
  const { data, error } = await supabase.rpc('create_petition', { p_report: v.report, p_name: v.name, p_address: v.address, p_key: v.key, p_collective: v.collective, p_parent: null,
    p_recipients: docs.map(({ id, doc, method, trader }) => ({ institution_id: id, method, trader, subject: subjectOf(doc, false), body: plainText(doc, placeOf(r, r.cities), `${r.lat.toFixed(6)}, ${r.lng.toFixed(6)}`) })) });
  if (error) throw new Error(error.message);
  const p = data as { id: string; number: string }, set = await supabase.rpc('set_petition_docs', { p_petition: p.id, p_docs: Object.fromEntries(docs.map((d) => [d.id, d.doc])) }); if (set.error) throw new Error(set.error.message);
  if (v.phone) { const x = await supabase.rpc('set_petition_phone', { p_petition: p.id, p_phone: v.phone }); if (x.error) throw new Error(x.error.message); }
  await supabase.from('petition_drafts').delete().eq('user_id', user.id).eq('report_id', v.report);
  return Response.json({ number: p.number, ...(v.collective ? { sent: 0, failed: 0 } : await dispatch(p.id)) });
});
