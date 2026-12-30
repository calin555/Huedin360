import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Header } from '@/components/Header';
import type { SavedDetails } from '@/components/Identity';
import { PetitionDetail } from '@/components/PetitionDetail';
import { PetitionWizard } from '@/components/PetitionWizard';
import { Notice } from '@/components/ui';
import { accountInfo } from '@/lib/auth';
import { getUser, rpc } from '@/lib/data';
import { getI18n } from '@/lib/i18n/server';
import type { Petition, ReportDetail } from '@/lib/types';
import { fmtDate, reportPath } from '@/lib/util';

export const metadata: Metadata = { title: 'Petiție', robots: { index: false } };
export default async function PetitionPage({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<{ revenire?: string }> }) {
  const { number } = await params, user = await getUser(); if (!user) redirect(`/autentificare?next=/petitii/${encodeURIComponent(number)}`);
  const p = await rpc<Petition | null>('get_petition', { p_number: number }), { locale, t } = await getI18n(); if (!p) notFound();
  const id = (await searchParams).revenire, target = p.recipients.find((r) => r.id === id && r.overdue && r.registration_no && r.registered_on && r.due_on);
  const full = target ? await rpc<ReportDetail | null>('get_report', { p_public_id: p.report.public_id }) : null, saved = target ? await rpc<SavedDetails | null>('my_details') : null;
  return <><Header locale={locale} /><main id="main" className="mx-auto max-w-2xl space-y-5 px-4 py-6"><Link className="text-link" href="/petitii">{t('pt.mine')}</Link><div><h1>{p.number}</h1><p className="text-lg"><Link className="text-link" href={reportPath(p.city_slug, p.report)}>{p.report.category_ro}{p.report.street && `, ${p.report.street}`}</Link></p></div>
    {p.mode === 'sandbox' && <Notice><strong>{t('pt.sandbox')}</strong></Notice>}
    {full && target ? <PetitionWizard r={full} email={user.email ?? ''} saved={saved} google={accountInfo(user).name} locale={locale} followup={{ recipient: target.id, institution_id: target.institution_id, registration_no: target.registration_no!, registered_on: fmtDate(target.registered_on!, 'ro'), due_on: fmtDate(target.due_on!, 'ro') }} /> : <PetitionDetail p={p} locale={locale} />}</main></>;
}
