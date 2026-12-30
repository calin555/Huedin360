import { z } from 'zod';
import { fail, handle, requireUser } from '@/lib/api';
import { petitionPdf } from '@/lib/docs/petition';
import { emailConfigured, sendEmail } from '@/lib/email';
import { serviceClient } from '@/lib/supabase/server';
import type { City, ReportDetail } from '@/lib/types';
import { reportPath, siteUrl } from '@/lib/util';

const Body = z.object({ name: z.string().trim().min(5).max(100), address: z.string().trim().min(8).max(200), email: z.string().trim().email().max(150), consent: z.literal(true) });

/** Statusul devine „Transmisă” numai după ce furnizorul de email a acceptat mesajul și a întors un ID. */
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { supabase } = await requireUser();
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return fail('PETITIONER');
  if (!emailConfigured()) return fail('EMAIL_UNCONFIGURED', 503);
  const who = parsed.data;
  const { data: r } = await supabase.rpc('get_report', { p_public_id: (await ctx.params).id }) as { data: ReportDetail | null };
  if (!r) return fail('NOT_FOUND', 404);
  const { data: city } = await supabase.from('cities').select('*').eq('id', r.city_id).single() as { data: City };
  const pdf = await petitionPdf(city, r, who);
  const begin = await supabase.rpc('begin_submission', { p_report: r.id, p_name: who.name, p_address: who.address, p_email: who.email });
  if (begin.error) throw new Error(begin.error.message);
  const { submission_id: id, to_email: to } = begin.data as { submission_id: string; to_email: string };
  const finish = (p: Record<string, unknown>) => serviceClient().rpc('finish_submission', { p_submission: id, ...p });
  let messageId: string;
  try {
    messageId = await sendEmail({
      to, replyTo: who.email, idempotencyKey: id, subject: `Petiție: ${r.category_ro}, ${r.street ?? city.name}`,
      text: `Bună ziua,\n\nVă transmit atașat o petiție privind: ${r.category_ro.toLowerCase()}${r.street ? `, ${r.street}` : ''}, ${city.name}.\n\n${r.description}\n\nPagina publică: ${siteUrl()}${reportPath(city.slug, r)}\n\nVă rog să îmi comunicați numărul de înregistrare la această adresă.\n\nCu respect,\n${who.name}\n${who.address}`,
      attachments: [{ filename: `petitie-${r.public_id}.pdf`, content: pdf }],
    });
  } catch (e) {
    console.error(e);
    await finish({ p_ok: false, p_message_id: null, p_error: String(e) });
    return fail('EMAIL_FAILED', 502);
  }
  const { error } = await finish({ p_ok: true, p_message_id: messageId, p_error: null });
  if (error) throw new Error(error.message);
  return Response.json({ ok: true });
});
