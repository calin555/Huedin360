import { handle, requireUser } from '@/lib/api';
import { CreateInput, parseOr } from '@/lib/petitions/input';
import { dispatch, sendingProblem } from '@/lib/petitions/server';
import { serviceClient } from '@/lib/supabase/server';

export const maxDuration = 60;
/** Creează petiția aprobată și o trimite. Aceeași cheie de idempotență nu poate produce două trimiteri. */
export const POST = handle(async (req: Request) => {
  const { supabase } = await requireUser(), v = parseOr(CreateInput, await req.json());
  const { data: mode } = await serviceClient().rpc('petition_mode'), bad = v.collective ? null : sendingProblem(mode as 'sandbox' | 'live');
  if (bad) throw new Error(`H360:${bad}`);
  const { data, error } = await supabase.rpc('create_petition', { p_report: v.report, p_name: v.name, p_address: v.address, p_recipients: v.recipients, p_key: v.key, p_collective: v.collective, p_parent: v.parent });
  if (error) throw new Error(error.message);
  const p = data as { id: string; number: string };
  if (v.phone) { const x = await supabase.rpc('set_petition_phone', { p_petition: p.id, p_phone: v.phone }); if (x.error) throw new Error(x.error.message); }
  return Response.json({ number: p.number, ...(v.collective ? { sent: 0, failed: 0 } : await dispatch(p.id)) });
});
