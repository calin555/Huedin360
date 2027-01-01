import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { Comments } from '@/components/Comments';
import { ManagePanel } from '@/components/ManagePanel';
import { Page } from '@/components/Page';
import { ReportActions } from '@/components/ReportActions';
import { Borna, Card, Icon, Notice, StatusBadge } from '@/components/ui';
import { getCity, rpc } from '@/lib/data';
import { count, pick } from '@/lib/i18n/messages';
import { getI18n } from '@/lib/i18n/server';
import { serverClient } from '@/lib/supabase/server';
import { STATUS_STYLE, type PublicResponse, type ReportDetail } from '@/lib/types';
import { daysSince, fmtDate, fmtDateTime, idFromSlug, mediaUrl, reportPath, siteUrl } from '@/lib/util';

type P = { params: Promise<{ city: string; id: string }>; searchParams: Promise<{ nou?: string }> };
const load = cache((id: string) => rpc<ReportDetail | null>('get_report', { p_public_id: id }));

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const p = await params, [city, r] = await Promise.all([getCity(p.city), load(idFromSlug(p.id))]);
  if (!r || r.city_id !== city.id) return { robots: { index: false } };
  const title = `${r.category_ro}${r.street ? `, ${r.street}` : ''}`, url = reportPath(city.slug, r);
  return { title, description: r.description.slice(0, 155), alternates: { canonical: url }, openGraph: { title, description: r.description.slice(0, 155), url, type: 'article' }, robots: r.status === 'duplicate' ? { index: false } : undefined };
}

export default async function ReportPage({ params, searchParams }: P) {
  const p = await params, city = await getCity(p.city), r = await load(idFromSlug(p.id)), { locale, t } = await getI18n();
  if (!r || r.city_id !== city.id) notFound();
  const institutions = r.can_manage ? ((await (await serverClient()).from('institutions').select('id,name').eq('city_id', city.id).order('name')).data ?? []) as { id: string; name: string }[] : [];
  const petitions = await rpc<{ sent: number; mine: string[]; collective: { number: string; signatures: number }[] }>('report_petitions', { p_report: r.id });
  const answers = ((await (await serverClient()).from('public_responses').select('id,body,answered_on,institutions(name)').eq('report_id', r.id).eq('status', 'approved').order('created_at')).data ?? []) as unknown as PublicResponse[];
  const days = daysSince(r.created_at, r.resolved_at), after = r.media.some((m) => m.phase === 'after');
  const facts: [string, string][] = [
    [t('r.reportedOn'), `${fmtDate(r.created_at, locale)}, ${t('r.by')} ${r.is_anonymous ? t('r.hiddenName') : r.author ?? t('common.deletedUser')}`],
    [t('r.institution'), r.institution ?? t('r.noInstitution')],
    [t('r.submittedOn'), r.submitted_at ? fmtDate(r.submitted_at, locale) : t('r.notSubmitted')],
    [t('r.regno'), r.registration_no ?? t('r.none')],
    [t('r.response'), r.institution_response ? `${r.institution_response} (${fmtDate(r.institution_response_at!, locale)})` : t('r.noResponse')],
    ...(r.resolved_at ? [[t('r.resolvedOn'), fmtDate(r.resolved_at, locale)] as [string, string]] : []),
    ...(r.rejection_reason ? [[t('r.rejectedWhy'), r.rejection_reason] as [string, string]] : []),
  ];
  return (
    <Page t={t}>
      {(await searchParams).nou && <Notice>{t('f.published')}</Notice>}
      <div className="flex items-start gap-4">
        <Borna large days={days} status={r.status} icon={r.icon} locale={locale} caption={t(r.resolved_at ? 'day.took' : 'day.since')} />
        <div className="min-w-0 space-y-2"><h1>{pick(locale, r.category_ro, r.category_hu)}</h1>{r.street && <p className="text-lg text-muted">{r.street}</p>}
          <p className="flex flex-wrap items-center gap-2"><StatusBadge status={r.status} locale={locale} /><span>{count(locale, days, 'day.one', 'day.many')} {t(r.resolved_at ? 'day.took' : 'day.since')}</span></p></div>
      </div>
      {r.is_hidden && <Notice tone="error">{t('m.hide')}</Notice>}
      {r.contested && <Notice>{t('r.contested')}</Notice>}
      {r.duplicate_of && <Notice>{t('r.dupOf')} <Link className="text-link" href={`/${city.slug}/sesizari/${r.duplicate_of}`}>{r.duplicate_of}</Link></Notice>}
      <p className="text-lg whitespace-pre-line">{r.description}</p>
      {r.media.length > 0 && <ul className="grid grid-cols-2 gap-2">{r.media.map((m, i) => (
        <li key={m.path} className={i === 0 && !after ? 'col-span-2' : ''}><figure>
          {m.kind === 'video' ? <video src={mediaUrl(m.path)} controls preload="metadata" playsInline className="w-full rounded-lg" />
            /* eslint-disable-next-line @next/next/no-img-element */
            : <a href={mediaUrl(m.path)}><img src={mediaUrl(m.path)} alt={`${t(`r.${m.phase}`)}: ${r.category_ro}`} loading={i ? 'lazy' : 'eager'} className="max-h-[28rem] w-full rounded-lg object-cover" /></a>}
          <figcaption className="text-muted">{t(`r.${m.phase}`)}, {fmtDate(m.created_at, locale)}</figcaption></figure></li>))}</ul>}
      <ReportActions r={r} url={siteUrl() + reportPath(city.slug, r)} path={reportPath(city.slug, r)} mine={petitions.mine} collective={petitions.collective} locale={locale} />
      <Card><h2 className="mb-2">{t('r.details')}</h2><dl className="divide-y divide-line">{facts.map(([k, v]) => <div key={k} className="grid gap-x-4 py-2 sm:grid-cols-[14rem_1fr]"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>)}</dl>
        <a className="text-link mt-2 inline-flex min-h-11 items-center gap-1" href={`https://www.openstreetmap.org/?mlat=${r.lat}&mlon=${r.lng}#map=18/${r.lat}/${r.lng}`} target="_blank" rel="noopener noreferrer"><Icon name="map-pin" />{r.lat.toFixed(5)}, {r.lng.toFixed(5)}</a></Card>
      {answers.length > 0 && <section className="space-y-3"><h2>{t('r.pubResponses')}</h2>{answers.map((x) => <Card key={x.id} className="space-y-2"><h3 className="font-display font-semibold">{x.institutions?.name}</h3>{x.answered_on && <p className="text-muted">{fmtDate(x.answered_on, locale)}</p>}<p className="whitespace-pre-line">{x.body}</p><p className="text-muted">{t('r.pubNote')}</p></Card>)}</section>}
      <section><h2 className="mb-3">{t('r.history')}</h2><ol className="ml-2 space-y-4 border-l-2 border-line pl-5">{r.history.map((h, i) => (
        <li key={i} className="relative"><span className="absolute -left-[1.72rem] top-1.5 size-3.5 rounded-full border-2 border-surface" style={{ background: STATUS_STYLE[h.to].bg }} />
          <p className="font-semibold">{t(`status.${h.to}`)}</p><p className="text-muted">{fmtDateTime(h.at, locale)}, {t(`actor.${h.actor}`)}</p>{h.note && <p>{h.note}</p>}</li>))}</ol></section>
      {(r.can_manage || r.can_respond) && <ManagePanel r={r} institutions={institutions} locale={locale} />}
      <Comments report={r.id} initial={r.comments} locale={locale} />
    </Page>
  );
}
