import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Header } from '@/components/Header';
import { getUser, rpc } from '@/lib/data';
import { getI18n } from '@/lib/i18n/server';
import type { Petition, Report } from '@/lib/types';
import { fmtDate, reportPath } from '@/lib/util';

export const metadata: Metadata = { title: 'Petițiile mele', robots: { index: false } };
export default async function MyPetitions() {
  if (!await getUser()) redirect('/autentificare?next=/petitii');
  const { locale, t } = await getI18n(), [list, drafts] = await Promise.all([rpc<Petition[]>('my_petitions'), rpc<{ report: Report; city_slug: string; updated_at: string }[]>('my_petition_drafts')]);
  return <><Header locale={locale} /><main id="main" className="mx-auto max-w-2xl space-y-5 px-4 py-6"><h1>{t('pt.mine')}</h1>{drafts.length > 0 && <section className="space-y-2"><h2>{t('ps.drafting')}</h2><ul className="divide-y divide-line border-y border-line">{drafts.map((d) => <li key={d.report.id}><Link href={`${reportPath(d.city_slug, d.report)}/petitie`} className="block py-3 hover:bg-sunken"><strong>{d.report.category_ro}{d.report.street && `, ${d.report.street}`}</strong><span className="block text-muted">{fmtDate(d.updated_at, locale)}</span></Link></li>)}</ul></section>}{list.length ? <ul className="divide-y divide-line border-y border-line">{list.map((p) => (
    <li key={p.id}><Link href={`/petitii/${p.number}`} className="block py-4 hover:bg-sunken"><p className="flex flex-wrap items-baseline gap-x-3"><strong className="font-display text-lg">{p.number}</strong>{p.mode === 'sandbox' && <span className="rounded bg-sunken px-2 font-semibold">{t('pt.test')}</span>}<span className="text-muted">{fmtDate(p.created_at, locale)}</span></p><p>{p.report.category_ro}{p.report.street && `, ${p.report.street}`}</p>
      <ul>{p.recipients.map((x) => <li key={x.id} className="text-muted">{x.institution}: <span className={x.overdue || x.status === 'failed' ? 'font-semibold text-danger' : 'font-semibold text-ink'}>{t(p.collecting ? 'ps.collecting' : x.overdue ? 'ps.overdue' : `ps.${x.status}`)}</span></li>)}</ul></Link></li>))}</ul> : <p>{t('pt.none')}</p>}<Link className="text-link" href="/profil">{t('nav.profile')}</Link></main></>;
}
