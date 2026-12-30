import type { Metadata } from 'next';
import Link from 'next/link';
import { Page, Tabs } from '@/components/Page';
import { ReportCard } from '@/components/ReportCard';
import { SeriesChart } from '@/components/SeriesChart';
import { buttonVariants, Icon } from '@/components/ui';
import { getCity, rpc } from '@/lib/data';
import { pick, type T } from '@/lib/i18n/messages';
import { getI18n } from '@/lib/i18n/server';
import type { Report, Stats } from '@/lib/types';
import { fmtNum } from '@/lib/util';

export const metadata: Metadata = { title: 'Statistici' };
function Bars({ title, rows, t }: { title: string; t: T; rows: { label: string; total: number; resolved: number; extra?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.total));
  return rows.length > 0 && <section><h2 className="mb-3">{title}</h2><ul className="space-y-3">{rows.map((r) => (
    <li key={r.label}><p className="flex justify-between gap-3"><span>{r.label}</span><span className="num shrink-0">{r.total}<span className="text-muted">, {r.resolved} {t('s.resolved')}</span></span></p>
      <div className="mt-1 h-2.5"><div className="h-full rounded-r bg-(--series-1)" style={{ width: `${(r.total / max) * 100}%` }} /></div>{r.extra && <p className="text-muted">{r.extra}</p>}</li>))}</ul></section>;
}
export default async function StatsPage({ params, searchParams }: { params: Promise<{ city: string }>; searchParams: Promise<{ interval?: string }> }) {
  const city = await getCity((await params).city), { locale, t } = await getI18n(), q = (await searchParams).interval, bucket = q === 'month' || q === 'year' ? q : 'week';
  const [s, oldest, top] = await Promise.all([rpc<Stats>('city_stats', { p_city: city.id, p_bucket: bucket }), rpc<Report[]>('list_reports', { p_city: city.id, p_sort: 'oldest', p_limit: 5 }), rpc<Report[]>('list_reports', { p_city: city.id, p_sort: 'confirmed', p_limit: 5 })]);
  if (!s.total) return <Page t={t}><h1>{t('s.title')}</h1><p>{t('s.none')}</p></Page>;
  const n = (v: number | null, u = '') => (v === null ? '–' : fmtNum(v, locale) + u);
  const waiting = [[30, s.over30], [60, s.over60], [90, s.over90]] as const;
  return (
    <Page wide t={t}>
      <div className="flex flex-wrap items-center justify-between gap-3"><h1>{t('s.title')}</h1><Link className={buttonVariants({ variant: 'outline' })} href={`/${city.slug}/institutii`}><Icon name="buildings" />{t('is.title')}</Link><Link className={buttonVariants({ variant: 'outline' })} href={`/${city.slug}/raport-saptamanal`}><Icon name="share-network" />{t('s.weekly')}</Link></div>
      <div className="grid gap-6 rounded-lg border border-line bg-surface p-5 md:grid-cols-2">
        <div><p className="font-display text-xl leading-snug num"><strong className="text-6xl font-extrabold">{n(s.active)}</strong> {t('s.active')}</p><p className="mt-2 text-lg num">{n(s.total)} {t('s.total')}, {n(s.resolved)} {t('s.resolved')}</p>
          <dl className="mt-4 grid grid-cols-2 gap-4"><div><dd className="font-display text-3xl font-semibold num">{n(s.resolution_rate, '%')}</dd><dt className="text-muted">{t('s.rate')}</dt></div><div><dd className="font-display text-3xl font-semibold num">{n(s.avg_days)}</dd><dt className="text-muted">{t('s.avg')}</dt></div></dl></div>
        <div><h2 className="mb-3">{t('s.waiting')}</h2><ul className="flex justify-between gap-2 sm:justify-start sm:gap-4">{waiting.map(([d, v]) => <li key={d} className="borna borna-lg max-w-[31%]" style={{ '--cap': '#4d6066' } as React.CSSProperties}><span className="borna-cap font-display text-xl font-semibold">{d}</span><span className="borna-num">{v}</span><span className="borna-unit">{t('nav.reports').toLowerCase()}</span></li>)}</ul></div>
      </div>
      <section className="space-y-3"><h2>{t('s.evolution')}</h2><Tabs label={t('s.period')} items={(['week', 'month', 'year'] as const).map((b) => ({ href: `/${city.slug}/statistici?interval=${b}`, label: t(`s.${b}`), on: b === bucket }))} /><SeriesChart data={s.series} bucket={bucket} locale={locale} /></section>
      <div className="grid gap-8 md:grid-cols-2"><Bars t={t} title={t('s.byCat')} rows={s.by_category.map((c) => ({ ...c, label: pick(locale, c.name_ro, c.name_hu) }))} /><div className="space-y-8"><Bars t={t} title={t('s.byStreet')} rows={s.by_street.map((c) => ({ ...c, label: c.street }))} />
        <Bars t={t} title={t('s.byInst')} rows={s.by_institution.map((c) => ({ ...c, label: c.name, extra: `${c.submitted} ${t('w.submitted')}${c.avg_days !== null ? `, ${c.avg_days} ${t('s.avg')}` : ''}` }))} /></div></div>
      <div className="grid gap-8 md:grid-cols-2">{([['s.oldest', oldest], ['s.top', top]] as const).map(([k, l]) => l.length > 0 && <section key={k}><h2 className="mb-3">{t(k)}</h2><ul className="space-y-2">{l.map((r) => <li key={r.id}><ReportCard r={r} city={city.slug} locale={locale} /></li>)}</ul></section>)}</div>
      <section><h2 className="mb-2">{t('s.export')}</h2><div className="flex flex-wrap gap-2">{(['pdf', 'xlsx', 'csv'] as const).map((f) => <a key={f} className={buttonVariants({ variant: 'outline' })} href={`/api/export?city=${city.slug}&format=${f}`}><Icon name="download-simple" />{f === 'xlsx' ? 'Excel' : f.toUpperCase()}</a>)}</div><p className="mt-3 text-muted">{t('s.method')}</p></section>
    </Page>
  );
}
