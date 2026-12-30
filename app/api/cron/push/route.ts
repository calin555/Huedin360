import webpush from 'web-push';
import { fail, handle } from '@/lib/api';
import { cronAllowed } from '@/lib/cron';
import { isLocale, pick, translator, type MsgKey } from '@/lib/i18n/messages';
import { serviceClient } from '@/lib/supabase/server';

export const maxDuration = 60;
/** Golește coada de notificări. Apelat de Vercel Cron sau pg_cron, cu antetul Authorization: Bearer CRON_SECRET. */
export const GET = handle(async (req: Request) => {
  if (!cronAllowed(req)) return fail('FORBIDDEN', 401);
  const { NEXT_PUBLIC_VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, VAPID_SUBJECT: subject } = process.env;
  if (!pub || !priv || !subject) return Response.json({ skipped: 'VAPID neconfigurat' });
  webpush.setVapidDetails(subject, pub, priv);
  const db = serviceClient();
  const { data, error } = await db.from('notifications').select('id,user_id,kind,payload,url').is('pushed_at', null).gte('created_at', new Date(Date.now() - 86_400_000).toISOString()).order('id').limit(200);
  if (error) throw error;
  const rows = data as { id: number; user_id: string; kind: string; url: string; payload: Record<string, string | boolean> }[];
  if (!rows.length) return Response.json({ sent: 0 });
  const users = [...new Set(rows.map((r) => r.user_id))];
  const [{ data: subs }, { data: profiles }] = await Promise.all([
    db.from('push_subscriptions').select('*').in('user_id', users), db.from('profiles').select('id,locale,notify_status,notify_petitions').in('id', users)]);
  let sent = 0;
  for (const n of rows) {
    const pref = (profiles as { id: string; locale: string; notify_status: boolean; notify_petitions: boolean }[] | null)?.find((p) => p.id === n.user_id), l = pref?.locale;
    // Alertele au abonamentul lor; restul respectă preferințele din Profil.
    if (pref && ((n.kind === 'petition' && !pref.notify_petitions) || (['status', 'investment'].includes(n.kind) && !pref.notify_status))) continue;
    const locale = isLocale(l) ? l : 'ro', t = translator(locale), p = n.payload;
    const msg = n.kind === 'alert'
      ? { title: t(`at.${p.type}` as MsgKey), body: `${p.title} (${t(p.official ? 'al.official' : 'al.citizen')})` }
      : n.kind === 'investment' || n.kind === 'petition' ? { title: t(n.kind === 'petition' ? 'pt.mine' : 'inv.updates'), body: String(p.title) }
      : { title: t(`status.${p.status}` as MsgKey), body: [pick(locale, String(p.category_ro), String(p.category_hu)), p.street].filter(Boolean).join(', ') };
    for (const s of (subs as { endpoint: string; user_id: string; p256dh: string; auth: string }[] | null)?.filter((x) => x.user_id === n.user_id) ?? []) {
      try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ ...msg, url: n.url }), { TTL: 3600 }); sent++; }
      catch (e) { if ([404, 410].includes((e as { statusCode?: number }).statusCode ?? 0)) await db.from('push_subscriptions').delete().eq('endpoint', s.endpoint); }
    }
  }
  await db.from('notifications').update({ pushed_at: new Date().toISOString() }).in('id', rows.map((r) => r.id));
  return Response.json({ processed: rows.length, sent });
});
