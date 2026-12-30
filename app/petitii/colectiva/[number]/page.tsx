import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Header } from '@/components/Header';
import { SignForm } from '@/components/PetitionDetail';
import { ReportCard } from '@/components/ReportCard';
import type { SavedDetails } from '@/components/Identity';
import { buttonVariants, Notice } from '@/components/ui';
import { accountInfo } from '@/lib/auth';
import { getUser, rpc } from '@/lib/data';
import { getI18n } from '@/lib/i18n/server';
import type { Report } from '@/lib/types';
import { siteUrl } from '@/lib/util';

interface P { number: string; collecting: boolean; mode: string; signatures: number; signed: boolean; mine: boolean; report: Report; city_slug: string; recipients: { institution: string }[] }
export const metadata: Metadata = { title: 'Petiție comună' };
export default async function Collective({ params }: { params: Promise<{ number: string }> }) {
  const p = await rpc<P | null>('public_petition', { p_number: (await params).number }), { locale, t } = await getI18n(); if (!p) notFound();
  const user = await getUser(), saved = user && p.collecting ? await rpc<SavedDetails | null>('my_details') : null;
  const url = `${siteUrl()}/petitii/colectiva/${p.number}`;
  return <><Header locale={locale} /><main id="main" className="mx-auto max-w-2xl space-y-5 px-4 py-6"><h1>{p.report.category_ro}{p.report.street && `, ${p.report.street}`}</h1><p className="font-display text-xl"><strong className="text-4xl font-extrabold">{p.signatures}</strong> {t(p.signatures === 1 ? 'pt.signature1' : 'pt.signatures')}</p>
    {p.mode === 'sandbox' && <Notice>{t('pt.sandbox')}</Notice>}<ReportCard r={p.report} city={p.city_slug} locale={locale} /><p>{t('pt.to')}: {p.recipients.map((x) => x.institution).join('; ')}</p><p className="text-muted">{t('pt.notConfirm')}</p>
    {p.collecting && !user ? <Link className={`${buttonVariants()} w-full`} href={`/autentificare?next=/petitii/colectiva/${p.number}`}>{t('id.loginToSign')}</Link> : p.collecting && user ? <SignForm key={String(p.signed)} email={user.email ?? ''} saved={saved} google={accountInfo(user).name} number={p.number} signed={p.signed} mine={p.mine} count={p.signatures} locale={locale} /> : <Notice>{t('pt.closed')}</Notice>}
    <a className="text-link" href={`https://wa.me/?text=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a> {p.mine && <Link className="text-link" href={`/petitii/${p.number}`}>{p.number}</Link>}</main></>;
}
