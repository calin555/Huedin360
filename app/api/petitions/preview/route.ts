import { handle, limit, requireUser } from '@/lib/api';
import { parseOr, PreviewInput } from '@/lib/petitions/input';
import { loadAssets, renderPetitions } from '@/lib/petitions/render';
import { resolveDoc } from '@/lib/petitions/server';
import type { Plan } from '@/lib/petitions/text';
import type { City, ReportDetail } from '@/lib/types';
import { fmtDate } from '@/lib/util';

export const maxDuration = 60;
export const POST = handle(async (req: Request) => {
  const { user, supabase } = await requireUser(); await limit(`preview:${user.id}`, 40, '1 hour');
  const v = parseOr(PreviewInput, await req.json()), { data: plan, error } = await supabase.rpc('petition_plan', { p_report: v.report }); if (error) throw new Error(error.message);
  const { data: row } = await supabase.from('reports').select('public_id,city_id').eq('id', v.report).single() as { data: { public_id: string; city_id: string } | null }; if (!row) throw new Error('H360:NOT_FOUND');
  const [{ data: report }, { data: city }] = await Promise.all([supabase.rpc('get_report', { p_public_id: row.public_id }), supabase.from('cities').select('*').eq('id', row.city_id).single()]) as unknown as [{ data: ReportDetail }, { data: City }];
  const { data: mine } = await supabase.rpc('my_attachments', { p_report: v.report });
  const who = { name: v.name, address: v.address, email: user.email ?? '', phone: v.phone }, assets = await loadAssets(report), date = fmtDate(new Date().toISOString(), 'ro');
  const list = v.recipients.map((c) => { const x = (plan as Plan).recipients.find((q) => q.institution_id === c.institution_id); if (!x) throw new Error('H360:RECIPIENTS'); return { city, report, who, institution: x.name, address: x.address, email: x.email, self: c.method ? c.method !== 'email' : !x.email, doc: resolveDoc(c.content, x, c.trader), attachments: ((mine ?? []) as { name: string }[]).map((a) => a.name), number: 'PREVIZUALIZARE', date, assets, test: (plan as Plan).mode === 'sandbox', preview: true }; });
  return new Response(new Uint8Array(await renderPetitions(list)), { headers: { 'Content-Type': 'application/pdf' } });
});
