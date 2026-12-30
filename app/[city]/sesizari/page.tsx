import type { Metadata } from 'next';
import Link from 'next/link';
import { Page, Tabs } from '@/components/Page';
import { ReportCard } from '@/components/ReportCard';
import { buttonVariants } from '@/components/ui';
import { getCity, rpc } from '@/lib/data';
import { getI18n } from '@/lib/i18n/server';
import type { Report } from '@/lib/types';

export const metadata: Metadata = { title: 'Sesizări' };
const SORTS = ['recent', 'confirmed', 'urgent', 'oldest', 'resolved'] as const, SIZE = 20;

export default async function ReportsPage({ params, searchParams }: { params: Promise<{ city: string }>; searchParams: Promise<{ ordine?: string; pagina?: string }> }) {
  const city = await getCity((await params).city), { locale, t } = await getI18n(), sp = await searchParams;
  const sort = SORTS.find((s) => s === sp.ordine) ?? 'recent', page = Math.max(1, Math.min(500, Number(sp.pagina) || 1));
  const list = await rpc<Report[]>('list_reports', { p_city: city.id, p_sort: sort, p_limit: SIZE + 1, p_offset: (page - 1) * SIZE });
  const base = `/${city.slug}/sesizari?ordine=`;
  return (
    <Page t={t}><h1>{t('nav.reports')}</h1>
      <Tabs label={t('nav.reports')} items={SORTS.map((s) => ({ href: base + s, label: t(`sort.${s}`), on: s === sort }))} />
      {list.length ? <ul className="space-y-2">{list.slice(0, SIZE).map((r) => <li key={r.id}><ReportCard r={r} city={city.slug} locale={locale} /></li>)}</ul> : <p>{t(sort === 'recent' && page === 1 ? 'map.empty' : 'map.none')}</p>}
      {list.length > SIZE && <Link className={buttonVariants({ variant: 'outline' })} href={`${base}${sort}&pagina=${page + 1}`}>{t('common.more')}</Link>}
    </Page>
  );
}
