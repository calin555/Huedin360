import type { Metadata } from 'next';
import Link from 'next/link';
import { PollCard, ProposalForm, ProposalVote } from '@/components/Community';
import { Page } from '@/components/Page';
import { buttonVariants, Icon, Notice } from '@/components/ui';
import { getCity, rpc } from '@/lib/data';
import { getI18n } from '@/lib/i18n/server';
import type { Poll, Proposal } from '@/lib/types';
import { fmtNum } from '@/lib/util';

export const metadata: Metadata = { title: 'Comunitate' };
export default async function Community({ params }: { params: Promise<{ city: string }> }) {
  const city = await getCity((await params).city), { locale, t } = await getI18n();
  const [ideas, polls] = await Promise.all([rpc<Proposal[]>('list_proposals', { p_city: city.id }), rpc<Poll[]>('list_polls', { p_city: city.id })]);
  return (
    <Page t={t}><h1>{t('nav.community')}</h1>
      <div className="grid grid-cols-2 gap-2"><Link className={buttonVariants({ variant: 'outline' })} href={`/${city.slug}/alerte`}><Icon name="siren" />{t('nav.alerts')}</Link><Link className={buttonVariants({ variant: 'outline' })} href={`/${city.slug}/investitii`}><Icon name="crane" />{t('nav.investments')}</Link></div>
      {!city.official_partnership && <Notice>{t('com.advisory')}</Notice>}
      <section className="space-y-3"><h2>{t('com.polls')}</h2>{polls.length ? polls.map((p) => <PollCard key={p.id} poll={p} locale={locale} />) : <p className="text-muted">{t('com.noPolls')}</p>}</section>
      <section className="space-y-3"><h2>{t('com.ideas')}</h2><ProposalForm city={city} locale={locale} />
        {ideas.length ? <ul className="divide-y divide-line">{ideas.map((p) => (
          <li key={p.id} className="flex items-start gap-4 py-4"><div className="min-w-0 flex-1"><h3><Link className="hover:underline" href={`/${city.slug}/idei/${p.public_id}`}>{p.title}</Link></h3><p className="line-clamp-2">{p.description}</p><p className="text-muted">{t(`kind.${p.kind}` as 'kind.park')}, {t(`pstatus.${p.status}`)}{p.estimated_cost !== null && `, ${fmtNum(p.estimated_cost, locale)} lei`}</p></div><ProposalVote p={p} locale={locale} /></li>))}</ul> : <p className="text-muted">{t('com.noIdeas')}</p>}</section>
    </Page>
  );
}
