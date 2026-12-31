import { fail, handle, ipKey, limit } from '@/lib/api';
import { rpc } from '@/lib/data';
import { draftContent } from '@/lib/petitions/content';
import { loadAssets, renderPetition } from '@/lib/petitions/render';
import { serverClient } from '@/lib/supabase/server';
import type { City, ReportDetail } from '@/lib/types';
import { fmtDate } from '@/lib/util';

/** Petiție necompletată cu date personale, pentru depunere de către oricine. */
export const maxDuration = 60;
export const GET = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  await limit(`pdf:${ipKey(req)}`, 20, '10 minutes');
  const r = await rpc<ReportDetail | null>('get_report', { p_public_id: (await ctx.params).id });
  if (!r) return fail('NOT_FOUND', 404);
  const { data: c } = await (await serverClient()).from('cities').select('*').eq('id', r.city_id).single();
  const city = c as City, blank = '______________________________________', content = draftContent(r, { name: r.institution ?? blank, reason: 'Problema se află pe raza localității.' }, city);
  const pdf = await renderPetition({ city, report: r, who: { name: blank, address: blank, email: blank }, institution: r.institution ?? blank, doc: { ...content, department: blank, legal: [] }, number: r.public_id, date: '____________________', assets: await loadAssets(r), test: false });
  return new Response(new Uint8Array(pdf), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="petitie-${r.public_id}.pdf"` } });
});
