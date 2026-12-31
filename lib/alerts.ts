import 'server-only';
import { emailConfigured, sendEmail } from './email';
import { translator, type MsgKey } from './i18n/messages';
import { serviceClient } from './supabase/server';
import type { Report } from './types';
import { reportPath, siteUrl } from './util';

type Alert = Report & { to: string; city: string; city_slug: string; author: string | null; institution: string | null; photos: number };
/** Anunță administratorul despre sesizările noi. Fără ID trimite tot ce a rămas neanunțat. */
export async function sendReportAlerts(publicId?: string) {
  if (!emailConfigured()) return { skipped: 'email neconfigurat' };
  const db = serviceClient(), { data, error } = await db.rpc('claim_report_alerts', { p_public_id: publicId ?? null }); if (error) throw new Error(error.message);
  const t = translator('ro'); let sent = 0, failed = 0;
  for (const r of data as Alert[]) {
    const place = [r.street, r.city].filter(Boolean).join(', ');
    try {
      await sendEmail({ to: r.to, replyTo: [], fromName: 'Huedin360', subject: `Sesizare nouă: ${r.category_ro}, ${place}`, idempotencyKey: `report-${r.id}`,
        text: [`A fost publicată o sesizare nouă pe hartă.`, [`Categorie: ${r.category_ro}`, `Loc: ${place}`, `Gravitate: ${t(`severity.${r.severity}` as MsgKey)}`, `Descriere: ${r.description}`, `Fotografii și videoclipuri: ${r.photos}`, `Publicată de: ${r.author ?? 'nume ascuns'}`, `Instituția responsabilă: ${r.institution ?? 'nestabilită'}`].join('\n'),
          `Deschide sesizarea:\n${siteUrl()}${reportPath(r.city_slug, r)}`, `Moderare:\n${siteUrl()}/admin/moderare`].join('\n\n') });
      sent++;
    } catch (e) { failed++; console.error('alertă sesizare', e instanceof Error ? e.message : e); await db.from('report_alerts').delete().eq('report_id', r.id); }   // se reia la rularea zilnică
  }
  return { sent, failed };
}
