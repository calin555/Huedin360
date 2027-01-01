import { sendReportAlerts } from '@/lib/alerts';
import { fail, handle } from '@/lib/api';
import { cronAllowed } from '@/lib/cron';
import { sendDigests } from '@/lib/digest';
import { serviceClient } from '@/lib/supabase/server';

export const maxDuration = 60;
export const GET = handle(async (req: Request) => {
  if (!cronAllowed(req)) return fail('FORBIDDEN', 401);
  const { data, error } = await serviceClient().rpc('petition_daily'); if (error) throw new Error(error.message);
  // Documentele încărcate pentru petiții abandonate se șterg după 7 zile.
  const db = serviceClient(), { data: old } = await db.from('pending_attachments').select('id,path').lt('created_at', new Date(Date.now() - 7 * 86_400_000).toISOString()).limit(500) as { data: { id: string; path: string }[] | null };
  if (old?.length && !(await db.storage.from('petitions').remove(old.map((x) => x.path))).error) await db.from('pending_attachments').delete().in('id', old.map((x) => x.id));
  return Response.json({ notified: data, email: await sendDigests(), alerts: await sendReportAlerts() });
});
