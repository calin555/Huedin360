import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Page } from '@/components/Page';
import { ReportCard } from '@/components/ReportCard';
import { getCategories, getCity, rpc } from '@/lib/data';
import { pick } from '@/lib/i18n/messages';
import { getI18n } from '@/lib/i18n/server';
import type { Report } from '@/lib/types';

type P = { params: Promise<{ city: string; slug: string }> };
const find = async (s: string) => (await getCategories()).find((c) => c.slug === s);
export async function generateMetadata({ params }: P): Promise<Metadata> { const p = await params, c = await find(p.slug); return c ? { title: c.name_ro, alternates: { canonical: `/${p.city}/categorii/${c.slug}` } } : {}; }
export default async function CategoryPage({ params }: P) {
  const p = await params, city = await getCity(p.city), c = await find(p.slug), { locale, t } = await getI18n();
  if (!c) notFound();
  if (c.is_proposal) redirect(`/${city.slug}/comunitate`);
  const list = await rpc<Report[]>('list_reports', { p_city: city.id, p_categories: [c.key], p_limit: 100 });
  return <Page t={t}><h1>{pick(locale, c.name_ro, c.name_hu)}, {pick(locale, city.name, city.name_hu)}</h1>{list.length ? <ul className="space-y-2">{list.map((r) => <li key={r.id}><ReportCard r={r} city={city.slug} locale={locale} /></li>)}</ul> : <p>{t('map.none')}</p>}</Page>;
}
