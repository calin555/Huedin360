import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Page } from '@/components/Page';
import { PetitionWizard } from '@/components/PetitionWizard';
import { ReportCard } from '@/components/ReportCard';
import { getCity, getUser, rpc } from '@/lib/data';
import { getI18n } from '@/lib/i18n/server';
import { OPEN_STATUSES, type ReportDetail } from '@/lib/types';
import { idFromSlug, reportPath } from '@/lib/util';

export const metadata: Metadata = { title: 'Petiție oficială', robots: { index: false } };
export default async function PetitionPage({ params }: { params: Promise<{ city: string; id: string }> }) {
  const p = await params, city = await getCity(p.city), r = await rpc<ReportDetail | null>('get_report', { p_public_id: idFromSlug(p.id) }), user = await getUser(), { locale, t } = await getI18n();
  if (!r || r.city_id !== city.id) notFound();
  if (!user) redirect(`/autentificare?next=${encodeURIComponent(`${reportPath(city.slug, r)}/petitie`)}`);
  if (!OPEN_STATUSES.includes(r.status)) redirect(reportPath(city.slug, r));
  return <Page t={t}><h1>{t('sub.title')}</h1><ReportCard r={r} city={city.slug} locale={locale} /><PetitionWizard r={r} email={user.email ?? ''} locale={locale} followup={null} /></Page>;
}
