import type { Metadata } from 'next';
import { Page } from '@/components/Page';
import { ReportCard } from '@/components/ReportCard';
import { buttonVariants, Icon } from '@/components/ui';
import { getCity, rpc } from '@/lib/data';
import { getI18n } from '@/lib/i18n/server';
import type { Weekly } from '@/lib/types';
import { fmtDate, siteUrl } from '@/lib/util';

export const metadata: Metadata = { title: 'Raportul săptămânii' };
/** Calculat la cerere din date reale; linkul conține săptămâna, deci rămâne stabil după distribuire. */
export default async function WeeklyPage({ params, searchParams }: { params: Promise<{ city: string }>; searchParams: Promise<{ saptamana?: string }> }) {
  const city = await getCity((await params).city), { locale, t } = await getI18n(), q = (await searchParams).saptamana;
  const week = q && /^\d{4}-\d{2}-\d{2}$/.test(q) && !Number.isNaN(Date.parse(q)) ? q : new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
  const w = await rpc<Weekly>('weekly_report', { p_city: city.id, p_week: week });
  const rows = [[w.new, 'w.new'], [w.resolved, 'w.resolved'], [w.submitted, 'w.submitted'], [w.confirmations, 'w.confirm'], [w.open, 'w.open']] as const;
  const url = `${siteUrl()}/${city.slug}/raport-saptamanal?saptamana=${week}`;
  return (
    <Page t={t}><div><h1>{city.name}: {t('s.weekly').toLowerCase()}</h1><p className="text-lg text-muted">{fmtDate(w.from, locale)} – {fmtDate(new Date(Date.parse(w.to) - 1000).toISOString(), locale)}</p></div>
      <dl className="divide-y divide-line border-y border-line">{rows.map(([v, k]) => <div key={k} className="flex flex-row-reverse items-baseline justify-end gap-4 py-3"><dt className="text-lg">{t(k)}</dt><dd className="num w-20 text-right font-display text-4xl font-extrabold">{v}</dd></div>)}</dl>
      {w.top.length > 0 && <section><h2 className="mb-3">{t('w.top')}</h2><ul className="space-y-2">{w.top.map((r) => <li key={r.id}><ReportCard r={r} city={city.slug} locale={locale} /></li>)}</ul></section>}
      <div className="flex flex-wrap gap-2"><a className={buttonVariants()} href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer"><Icon name="facebook-logo" />Facebook</a><a className={buttonVariants({ variant: 'outline' })} href={`https://wa.me/?text=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp-logo" />WhatsApp</a></div>
      <p className="text-muted">{t('s.method')}</p></Page>
  );
}
