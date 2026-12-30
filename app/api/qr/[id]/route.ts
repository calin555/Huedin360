import QRCode from 'qrcode';
import { fail, handle } from '@/lib/api';
import { rpc } from '@/lib/data';
import { serverClient } from '@/lib/supabase/server';
import type { ReportDetail } from '@/lib/types';
import { reportPath, siteUrl } from '@/lib/util';

export const GET = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const r = await rpc<ReportDetail | null>('get_report', { p_public_id: (await ctx.params).id });
  if (!r) return fail('NOT_FOUND', 404);
  const { data } = await (await serverClient()).from('cities').select('slug').eq('id', r.city_id).single();
  const svg = await QRCode.toString(siteUrl() + reportPath((data as { slug: string }).slug, r), { type: 'svg', margin: 2, errorCorrectionLevel: 'M' });
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400' } });
});
