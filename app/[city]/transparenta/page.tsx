import type { Metadata } from 'next';
import Link from 'next/link';
import { Bars } from '@/components/Bars';
import { OpenMap } from '@/components/OpenMap';
import { Page } from '@/components/Page';
import { SeriesChart } from '@/components/SeriesChart';
import { buttonVariants, Icon } from '@/components/ui';
import { getCity, rpc } from '@/lib/data';
import { pick, type MsgKey } from '@/lib/i18n/messages';
import { getI18n } from '@/lib/i18n/server';
import { OPEN_STATUSES, type InstitutionStat, type Report, type Stats, type Transparency } from '@/lib/types';
import { fmtDateTime, fmtNum } from '@/lib/util';

export async function generateMetadata({ params }: { params: Promise<{ city: string }> }): Promise<Metadata> {
  const city = await getCity((await params).city); return { title: `Transparență, ${city.name}`, description: `Problemele raportate în ${city.name}, petițiile transmise și răspunsurile instituțiilor.`, alternates: { canonical: `/${city.slug}/transparenta` } };
}
/** Toate cifrele vin din baza de date; fiecare medie arată pe câte cazuri se bazează. */
export default async function TransparencyPage({ params }: { params: Promise<{ city: string }> }) {
  const city = await getCity((await params).city), { locale, t } = await getI18n();
  const [x, s, inst, all] = await Promise.all([rpc<Transparency>('transparency_stats', { p_city: city.id }), rpc<Stats>('city_stats', { p_city: city.id, p_bucket: 'month' }), rpc<InstitutionStat[]>('institution_stats', { p_city: city.id }), rpc<Report[]>('list_reports', { p_city: city.id, p_limit: 3000 })]);
  const open = all.filter((r) => OPEN_STATUSES.includes(r.status)), n = (v: number) => fmtNum(v, locale), months = (a: 'reports' | 'sent', b: 'resolved' | 'answered') => (x.monthly ?? []).map((m) => ({ at: `${m.month}-01`, reported: m[a], resolved: m[b] }));
  const avg = (v: { avg: number | null; n: number }, k: MsgKey) => <div><dd className="num font-display text-3xl font-semibold">{v.n ? n(v.avg ?? 0) : '–'}</dd><dt>{t(k)}<span className="num block text-muted">{v.n ? `${t('tr.cases')}: ${n(v.n)}` : t('tr.noCases')}</span></dt></div>;
  const row = (v: number, k: MsgKey, bad = false) => <div key={k} className="flex items-baseline gap-3 py-2"><dd className={`num w-14 shrink-0 text-right font-display text-2xl font-semibold ${bad && v > 0 ? 'text-danger' : ''}`}>{n(v)}</dd><dt className="text-lg">{t(k)}</dt></div>;
  return (
    <Page wide t={t}>
      <div><h1>{t('tr.h1')}</h1><p className="text-lg text-muted">{city.name}. {t('tr.updated')}: {fmtDateTime(x.updated_at, locale)}</p></div>
      {!x.reports ? <p>{t('tr.none')}</p> : <>
        <div className="grid gap-6 rounded-lg border border-line bg-surface p-5 md:grid-cols-2">
          <section><p className="num font-display text-xl leading-snug"><strong className="text-6xl font-extrabold">{n(x.open)}</strong> {t('tr.open')}</p><p className="num mt-2 text-lg">{n(x.reports)} {t('tr.reports')}, {n(x.resolved)} {t('s.resolved')}</p><dl className="mt-4 grid grid-cols-2 gap-4">{avg(x.fix, 'tr.fix')}{avg(x.response, 'tr.response')}</dl></section>
          <section><h2>{t('tr.petitions')}</h2>{x.sent ? <dl className="mt-1 flex flex-col-reverse justify-end divide-y divide-y-reverse divide-line">{[row(x.overdue, 'tr.overdue', true), row(x.unanswered, 'tr.unanswered'), row(x.answered, 'tr.answered'), row(x.registered, 'tr.registered'), row(x.sent, 'tr.sent')]}</dl> : <p className="mt-2">{t('tr.noPetitions')}</p>}</section>
        </div>
        {open.length > 0 && <section className="space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2>{t('tr.map')}</h2><Link className={buttonVariants({ variant: 'outline' })} href={`/${city.slug}/sesizari`}><Icon name="list-bullets" />{t('tr.list')}</Link></div><OpenMap city={city} reports={open} label={t('tr.map')} locale={locale} /></section>}
        <div className="grid gap-8 md:grid-cols-2"><section className="space-y-3"><h2>{t('tr.monthReports')}</h2><SeriesChart data={months('reports', 'resolved')} bucket="month" locale={locale} label="tr.monthReports" /></section>
          {x.sent > 0 && <section className="space-y-3"><h2>{t('tr.monthPetitions')}</h2><SeriesChart data={months('sent', 'answered')} bucket="month" locale={locale} names={['tr.cSent', 'tr.cAnswered']} label="tr.monthPetitions" /></section>}</div>
        {inst.length > 0 && <section><h2 className="mb-2">{t('tr.byInst')}</h2><div className="overflow-x-auto"><table className="num w-full min-w-[36rem] text-left"><thead><tr className="align-bottom"><th className="pr-3">{t('r.institution')}</th>{(['is.sent', 'is.registered', 'is.answered', 'is.overdue', 'is.avg'] as const).map((k) => <th key={k} className="px-2 text-right">{t(k)}</th>)}</tr></thead><tbody>{inst.map((i) => <tr key={i.name} className="border-t border-line"><th scope="row" className="py-2 pr-3 font-normal">{i.name}</th>{[i.sent, i.registered, i.answered, i.overdue, i.avg_days === null ? '–' : `${n(i.avg_days)} (${i.answered})`].map((v, k) => <td key={k} className="px-2 text-right">{v}</td>)}</tr>)}</tbody></table></div><Link className="text-link inline-flex min-h-11 items-center" href={`/${city.slug}/institutii`}>{t('is.title')}</Link></section>}
        <div className="grid gap-8 md:grid-cols-2"><Bars t={t} title={t('s.byCat')} rows={s.by_category.map((c) => ({ ...c, label: pick(locale, c.name_ro, c.name_hu) }))} /><Bars t={t} title={t('tr.zones')} rows={s.by_street.map((c) => ({ ...c, label: c.street }))} /></div></>}
      <section className="max-w-prose space-y-2"><h2>{t('tr.method')}</h2>{(['tr.m1', 'tr.m2', 'tr.m3', 'tr.m4'] as const).map((k) => <p key={k}>{t(k)}</p>)}</section>
    </Page>);
}
