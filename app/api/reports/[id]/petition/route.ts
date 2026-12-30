import { fail, handle, ipKey, limit } from '@/lib/api';
import { rpc } from '@/lib/data';
import { petitionPdf } from '@/lib/docs/petition';
import { serverClient } from '@/lib/supabase/server';
import type { City, ReportDetail } from '@/lib/types';

/** Petiție necompletată cu date personale, pentru depunere de către oricine. */
export const GET = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  await limit(`pdf:${ipKey(req)}`, 20, '10 minutes');
  const r = await rpc<ReportDetail | null>('get_report', { p_public_id: (await ctx.params).id });
  if (!r) return fail('NOT_FOUND', 404);
  const { data: c } = await (await serverClient()).from('cities').select('*').eq('id', r.city_id).single();
  return new Response(new Uint8Array(await petitionPdf(c as City, r)), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="petitie-${r.public_id}.pdf"` } });
});
