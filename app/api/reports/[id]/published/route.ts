import { sendReportAlerts } from '@/lib/alerts';
import { handle, limit, requireUser } from '@/lib/api';

export const maxDuration = 30;
/** Apelată după publicare. Un singur email pentru fiecare sesizare, oricâte apeluri ar fi. */
export const POST = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { user } = await requireUser(); await limit(`published:${user.id}`, 20, '1 hour');
  await sendReportAlerts((await ctx.params).id); return new Response(null, { status: 204 });
});
