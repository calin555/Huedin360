import { handle, limit, requireUser } from '@/lib/api';
import { zip } from '@/lib/docs/tables';
import { loadPhotos } from '@/lib/petitions/render';
import { serviceClient } from '@/lib/supabase/server';
import type { Petition, ReportDetail } from '@/lib/types';

export const maxDuration = 60;
/** Fotografiile și documentele justificative, separat de petiție, cu nume acceptate de formularele oficiale. */
export const GET = handle(async (_req: Request, ctx: { params: Promise<{ number: string }> }) => {
  const { user, supabase } = await requireUser(); await limit(`annexes:${user.id}`, 40, '1 hour');
  const { data } = await supabase.rpc('get_petition', { p_number: (await ctx.params).number }), p = data as Petition | null; if (!p) throw new Error('H360:NOT_FOUND');
  const { data: report } = await supabase.rpc('get_report', { p_public_id: p.report.public_id }) as { data: ReportDetail | null }, db = serviceClient();
  const { data: docs } = await db.from('petition_documents').select('path,name').eq('petition_id', p.id).eq('kind', 'attachment').order('created_at') as { data: { path: string; name: string }[] | null };
  const files: [string, Buffer][] = (report ? await loadPhotos(report) : []).map((b, i) => [`fotografia-${i + 1}.jpg`, b]);
  for (const [i, d] of (docs ?? []).entries()) { const f = await db.storage.from('petitions').download(d.path); if (f.error) throw f.error; files.push([`document-${i + 1}-${d.name}`, Buffer.from(await f.data.arrayBuffer())]); }
  if (!files.length) throw new Error('H360:NO_ANNEXES');
  return new Response(new Uint8Array(zip(files)), { headers: { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${p.number.toLowerCase()}-anexe.zip"`, 'Cache-Control': 'private, no-store' } });
});
