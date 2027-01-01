import { handle, requireUser } from '@/lib/api';
import { serviceClient } from '@/lib/supabase/server';

export const GET = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { supabase } = await requireUser(), { data, error } = await supabase.rpc('petition_document', { p_id: (await ctx.params).id }); if (error) throw new Error(error.message);
  const d = data as { path: string; name: string } | null; if (!d) throw new Error('H360:NOT_FOUND');
  const file = await serviceClient().storage.from('petitions').download(d.path); if (file.error) throw file.error;
  return new Response(file.data, { headers: { 'Content-Type': d.name.endsWith('.pdf') ? 'application/pdf' : d.name.endsWith('.jpg') ? 'image/jpeg' : 'image/webp', 'Content-Disposition': `inline; filename="${d.name}"`, 'Cache-Control': 'private, no-store' } });
});
