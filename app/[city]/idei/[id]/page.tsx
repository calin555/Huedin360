import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { Comments } from '@/components/Comments';
import { ProposalVote } from '@/components/Community';
import { FlagButton } from '@/components/FlagButton';
import { Page } from '@/components/Page';
import { Card, Notice } from '@/components/ui';
import { getCity, rpc } from '@/lib/data';
import { getI18n } from '@/lib/i18n/server';
import type { Proposal } from '@/lib/types';
import { fmtDate, fmtNum, mediaUrl } from '@/lib/util';

type P = { params: Promise<{ city: string; id: string }> };
const load = cache((id: string) => rpc<(Proposal & { city_id: string }) | null>('get_proposal', { p_public_id: id }));
export async function generateMetadata({ params }: P): Promise<Metadata> { const p = await load((await params).id); return p ? { title: p.title, description: p.description.slice(0, 155) } : {}; }
export default async function Idea({ params }: P) {
  const q = await params, city = await getCity(q.city), p = await load(q.id), { locale, t } = await getI18n();
  if (!p || p.city_id !== city.id) notFound();
  return (
    <Page t={t}><div className="flex items-start gap-4"><div className="flex-1"><h1>{p.title}</h1><p className="mt-1 text-muted">{t(`kind.${p.kind}` as 'kind.park')}, {p.author ?? t('common.deletedUser')}, {fmtDate(p.created_at, locale)}</p></div><ProposalVote p={p} locale={locale} /></div>
      {!city.official_partnership && <Notice>{t('com.advisory')}</Notice>}
      <p className="whitespace-pre-line text-lg">{p.description}</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {p.image_paths.map((x) => <img key={x} src={mediaUrl(x)} alt={p.title} className="w-full rounded-lg" />)}
      <Card><dl className="divide-y divide-line">{([[t('filter.status'), `${t(`pstatus.${p.status}`)}${p.status_note ? `: ${p.status_note}` : ''}`], ...(p.estimated_cost !== null ? [[t('idea.cost'), fmtNum(p.estimated_cost, locale)]] : [])] as [string, string][]).map(([k, v]) => <div key={k} className="grid grid-cols-2 py-2"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>)}</dl>
        {p.lat !== null && p.lng !== null && <a className="text-link" href={`https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=18/${p.lat}/${p.lng}`} target="_blank" rel="noopener noreferrer">{t('nav.map')}</a>}</Card>
      <FlagButton type="proposal" id={p.id} locale={locale} /><Comments proposal={p.id} initial={p.comments ?? []} locale={locale} />
    </Page>
  );
}
