import { handle, limit, requireUser } from '@/lib/api';
import { dispatch, sendingProblem } from '@/lib/petitions/server';
import type { Petition } from '@/lib/types';

export const maxDuration = 60;
/** Trimite o petiție colectivă după închiderea semnăturilor sau reia o trimitere eșuată. */
export const POST = handle(async (_req: Request, ctx: { params: Promise<{ number: string }> }) => {
  const { user, supabase } = await requireUser(); await limit(`resend:${user.id}`, 10, '1 hour');
  const { data } = await supabase.rpc('get_petition', { p_number: (await ctx.params).number }); const p = data as Petition | null; if (!p) throw new Error('H360:NOT_FOUND');
  const bad = sendingProblem(p.mode); if (bad) throw new Error(`H360:${bad}`);
  if (p.collecting) { const { error } = await supabase.rpc('close_collection', { p_petition: p.id }); if (error) throw new Error(error.message); }
  return Response.json(await dispatch(p.id));
});
