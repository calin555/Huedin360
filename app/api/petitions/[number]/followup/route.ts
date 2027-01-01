import { handle, limit, requireUser } from '@/lib/api';
import { followupContent, placeOf, plainText, subjectOf, type OriginalPetition, type StoredDoc } from '@/lib/petitions/content';
import { FollowupInput, parseOr } from '@/lib/petitions/input';
import { loadAssets, renderPetition } from '@/lib/petitions/render';
import { dispatch, sendingProblem } from '@/lib/petitions/server';
import type { Plan } from '@/lib/petitions/text';
import type { City, Petition, ReportDetail } from '@/lib/types';
import { fmtDate } from '@/lib/util';

export const maxDuration = 60;
/** Revenirea după depășirea termenului. Fără aprobare întoarce PDF-ul; cu aprobare creează și trimite documentul, o singură dată. */
export const POST = handle(async (req: Request, ctx: { params: Promise<{ number: string }> }) => {
  const { user, supabase } = await requireUser(); await limit(`followup:${user.id}`, 20, '1 hour');
  const v = parseOr(FollowupInput, await req.json()), { data } = await supabase.rpc('get_petition', { p_number: (await ctx.params).number }), p = data as Petition | null, x = p?.recipients.find((q) => q.id === v.recipient);
  if (!p || !x) throw new Error('H360:NOT_FOUND'); if (!x.overdue || !x.registration_no || !x.registered_on || !x.due_on) throw new Error('H360:NOT_OVERDUE'); if (!p.who) throw new Error('H360:PETITIONER');
  const o: OriginalPetition = { number: p.number, registration_no: x.registration_no, registered_on: fmtDate(x.registered_on, 'ro'), due_on: fmtDate(x.due_on, 'ro'), sent_on: x.sent_at ? fmtDate(x.sent_at, 'ro') : null, object: x.doc?.object ?? x.subject, body: x.body };
  const [{ data: report }, { data: city }, { data: plan }, { data: inst }] = await Promise.all([supabase.rpc('get_report', { p_public_id: p.report.public_id }), supabase.from('cities').select('*').eq('id', p.report.city_id).single(), supabase.rpc('petition_plan', { p_report: p.report.id }), supabase.from('institutions').select('address').eq('id', x.institution_id).single()]) as unknown as [{ data: ReportDetail }, { data: City }, { data: Plan }, { data: { address: string | null } | null }];
  const doc: StoredDoc = { ...followupContent(o, x.doc?.department), situation: v.situation, requests: v.requests, legal: [], original: o, regime: x.regime, ...(x.trader ? { trader: x.trader } : {}) };
  if (!v.approved) return new Response(new Uint8Array(await renderPetition({ city, report, who: p.who, institution: x.institution, address: inst?.address, email: x.to_email, self: !x.to_email, doc, number: 'PREVIZUALIZARE', date: fmtDate(new Date().toISOString(), 'ro'), assets: await loadAssets(report), test: plan.mode === 'sandbox', preview: true, followup: true })), { headers: { 'Content-Type': 'application/pdf' } });
  const bad = sendingProblem(plan.mode); if (bad) throw new Error(`H360:${bad}`);
  const { data: made, error } = await supabase.rpc('create_petition', { p_report: p.report.id, p_name: p.who.name, p_address: p.who.address, p_key: v.key, p_collective: false, p_parent: x.id, p_recipients: [{ institution_id: x.institution_id, subject: subjectOf(doc, true), body: plainText(doc, placeOf(p.report, city), `${p.report.lat.toFixed(6)}, ${p.report.lng.toFixed(6)}`) }] });
  if (error) throw new Error(error.message);
  const n = made as { id: string; number: string }, set = await supabase.rpc('set_petition_docs', { p_petition: n.id, p_docs: { [x.institution_id]: doc } }); if (set.error) throw new Error(set.error.message);
  if (p.who.phone) await supabase.rpc('set_petition_phone', { p_petition: n.id, p_phone: p.who.phone });
  return Response.json({ number: n.number, ...await dispatch(n.id) });
});
