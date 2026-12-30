import 'server-only';
import { emailConfigured, sendEmail } from './email';
import { isLocale, pick, translator, type MsgKey } from './i18n/messages';
import { serviceClient } from './supabase/server';
import { siteUrl } from './util';

interface Row { user_id: string; email: string; locale: string; items: { id: number; kind: string; payload: Record<string, string>; url: string }[] }
/** Un singur email pe zi pentru fiecare utilizator, cu tot ce s-a schimbat. */
export async function sendDigests() {
  if (!emailConfigured()) return { skipped: 'email neconfigurat' };
  const db = serviceClient(), { data, error } = await db.rpc('email_digest'); if (error) throw new Error(error.message);
  let sent = 0, failed = 0; const day = new Date().toISOString().slice(0, 10);
  for (const r of data as Row[]) {
    const locale = isLocale(r.locale) ? r.locale : 'ro', t = translator(locale);
    const line = (n: Row['items'][number]) => `${n.kind === 'status' ? `${t(`status.${n.payload.status}` as MsgKey)}: ${[pick(locale, n.payload.category_ro ?? '', n.payload.category_hu), n.payload.street].filter(Boolean).join(', ')}` : n.payload.title}\n${siteUrl()}${n.url}`;
    try {
      await sendEmail({ to: r.email, replyTo: [], fromName: 'Huedin360', subject: t('em.subject'), idempotencyKey: `digest-${r.user_id}-${day}`, text: `${t('em.intro')}\n\n${r.items.map(line).join('\n\n')}\n\n${t('em.stop')}\n${siteUrl()}/profil` });
      const x = await db.from('notifications').update({ emailed_at: new Date().toISOString() }).in('id', r.items.map((n) => n.id)); if (x.error) throw new Error(x.error.message);
      sent++;
    } catch (e) { failed++; console.error('digest', e instanceof Error ? e.message : e); }
  }
  return { sent, failed };
}
