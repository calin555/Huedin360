import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Header } from '@/components/Header';
import { getUser, rpc } from '@/lib/data';
import { getI18n } from '@/lib/i18n/server';
import type { Petition } from '@/lib/types';
import { fmtDate } from '@/lib/util';

export const metadata: Metadata = { title: 'Petițiile mele', robots: { index: false } };
export default async function MyPetitions() {
  if (!await getUser()) redirect('/autentificare?next=/petitii');
  const { locale, t } = await getI18n(), list = await rpc<Petition[]>('my_petitions');
  return <><Header locale={locale} /><main id="main" className="mx-auto max-w-2xl space-y-5 px-4 py-6"><h1>{t('pt.mine')}</h1>{list.length ? <ul className="divide-y divide-line border-y border-line">{list.map((p) => (
    <li key={p.id}><Link href={`/petitii/${p.number}`} className="block py-4 hover:bg-sunken"><p className="flex flex-wrap items-baseline gap-x-3"><strong className="font-display text-lg">{p.number}</strong>{p.mode === 'sandbox' && <span className="rounded bg-sunken px-2 font-semibold">{t('pt.test')}</span>}<span className="text-muted">{fmtDate(p.created_at, locale)}</span></p><p>{p.report.category_ro}{p.report.street && `, ${p.report.street}`}</p>
      <ul>{p.recipients.map((x) => <li key={x.id} className="text-muted">{x.institution}: <span className={x.overdue || x.status === 'failed' ? 'font-semibold text-danger' : 'font-semibold text-ink'}>{t(p.collecting ? 'ps.collecting' : x.overdue ? 'ps.overdue' : `ps.${x.status}`)}</span></li>)}</ul></Link></li>))}</ul> : <p>{t('pt.none')}</p>}<Link className="text-link" href="/profil">{t('nav.profile')}</Link></main></>;
}
