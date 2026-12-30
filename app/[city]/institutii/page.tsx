import type { Metadata } from 'next';
import { Page } from '@/components/Page';
import { Card } from '@/components/ui';
import { getCity, rpc } from '@/lib/data';
import { getI18n } from '@/lib/i18n/server';
import type { InstitutionStat } from '@/lib/types';

export const metadata: Metadata = { title: 'Cum răspund instituțiile' };
export default async function Institutions({ params }: { params: Promise<{ city: string }> }) {
  const city = await getCity((await params).city), { t } = await getI18n(), list = await rpc<InstitutionStat[]>('institution_stats', { p_city: city.id });
  return <Page t={t}><h1>{t('is.title')}</h1>{list.length ? list.map((s) => { const max = Math.max(...s.monthly.map((m) => m.n)); return (
    <Card key={s.name} className="space-y-3"><h2>{s.name}</h2>{s.index === null ? <p className="text-muted">{t('is.few')}</p> : <p><strong className="font-display text-4xl font-extrabold">{s.index}%</strong> {t('is.index')} ({s.judged})</p>}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2">{([['is.sent', s.sent], ['is.registered', s.registered], ['is.answered', s.answered], ['is.overdue', s.overdue], ['is.resolved', s.resolved], ['is.unresolved', s.unresolved], ['is.avg', s.avg_days ?? '–']] as const).map(([k, v]) => <div key={k} className="flex flex-row-reverse justify-end gap-2"><dt>{t(k)}</dt><dd className="num font-display font-semibold">{v}</dd></div>)}</dl>
      <ul className="space-y-1">{s.monthly.map((m) => <li key={m.month} className="grid grid-cols-[5rem_1fr_2rem] items-center gap-2"><span className="num text-muted">{m.month}</span><span className="h-2.5"><span className="block h-full rounded-r bg-(--series-1)" style={{ width: `${(m.n / max) * 100}%` }} /></span><span className="num">{m.n}</span></li>)}</ul></Card>); }) : <p>{t('is.none')}</p>}
    <section><h2>{t('is.method')}</h2><p className="mt-1">{t('is.methodText')}</p></section></Page>;
}
