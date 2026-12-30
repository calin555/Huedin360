import { handle, requireUser } from '@/lib/api';
import { serviceClient } from '@/lib/supabase/server';

export const POST = handle(async (req: Request) => {
  const { user, supabase } = await requireUser();
  const { confirm } = await req.json() as { confirm?: string };
  if (!['ȘTERGE', 'STERGE'].includes(confirm?.trim().toUpperCase() ?? '')) throw new Error('H360:FORBIDDEN');
  const { error } = await serviceClient().auth.admin.deleteUser(user.id);
  if (error) throw error;
  await supabase.auth.signOut({ scope: 'local' });
  return Response.json({ ok: true });
});
