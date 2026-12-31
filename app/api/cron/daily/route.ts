import { sendReportAlerts } from '@/lib/alerts';
import { fail, handle } from '@/lib/api';
import { cronAllowed } from '@/lib/cron';
import { sendDigests } from '@/lib/digest';
import { serviceClient } from '@/lib/supabase/server';

export const maxDuration = 60;
export const GET = handle(async (req: Request) => {
  if (!cronAllowed(req)) return fail('FORBIDDEN', 401);
  const { data, error } = await serviceClient().rpc('petition_daily'); if (error) throw new Error(error.message);
  return Response.json({ notified: data, email: await sendDigests(), alerts: await sendReportAlerts() });
});
