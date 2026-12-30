import Link from 'next/link';
import { notFound } from 'next/navigation';
import { InvestmentFollow } from '@/components/InvestmentFollow';
import { Page } from '@/components/Page';
import { buttonVariants, Card, Notice } from '@/components/ui';
import { getCity, getUser } from '@/lib/data';
import { getI18n } from '@/lib/i18n/server';
import { serverClient } from '@/lib/supabase/server';
import type { Investment } from '@/lib/types';
import { fmtDate, fmtNum, mediaUrl } from '@/lib/util';

export default async function InvestmentPage({ params }: { params: Promise<{ city: string; id: string }> }) {
  const p = await params, city = await getCity(p.city), { locale, t } = await getI18n(), user = await getUser(), db = await serverClient();
  if (!/^[0-9a-f-]{36}$/.test(p.id)) notFound();
  const i = (await db.from('investments').select('*').eq('id', p.id).eq('city_id', city.id).maybeSingle()).data as Investment | null;
  if (!i) notFound();
  const ups = ((await db.from('investment_updates').select('*').eq('investment_id', i.id).order('created_at', { ascending: false })).data ?? []) as { id: string; note: string; progress: number | null; image_path: string | null; source_url: string | null; created_at: string }[];
  const following = user ? !!(await db.from('investment_follows').select('user_id').eq('investment_id', i.id).eq('user_id', user.id).maybeSingle()).data : false;
  const none = t('inv.unknown'), d = (x: string | null) => (x ? fmtDate(x, locale) : none);
  const rows = [[t('inv.value'), i.contract_value !== null ? `${fmtNum(i.contract_value, locale)} ${i.currency}` : none], [t('inv.funding'), i.funding_source ?? none], [t('inv.contractor'), i.contractor ?? none], [t('inv.start'), d(i.starts_on)], [t('inv.due'), d(i.due_on)], [t('inv.progress'), i.progress !== null ? `${i.progress}%` : none]] as const;
  return (
    <Page t={t}><h1>{i.title}</h1>{i.description && <p className="whitespace-pre-line text-lg">{i.description}</p>}
      {i.delay_note && <Notice><strong>{t('inv.delay')}:</strong> {i.delay_note}</Notice>}
      <Card><dl className="divide-y divide-line">{rows.map(([k, v]) => <div key={k} className="grid grid-cols-2 gap-3 py-2"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>)}</dl><a className="text-link inline-flex min-h-11 items-center" href={i.source_url} target="_blank" rel="noopener noreferrer">{t('common.source')}</a>
        {i.document_urls.length > 0 && <><h3>{t('inv.docs')}</h3><ul>{i.document_urls.filter((u) => /^https?:\/\//.test(u)).map((u) => <li key={u}><a className="text-link" href={u} target="_blank" rel="noopener noreferrer">{u}</a></li>)}</ul></>}</Card>
      <div className="flex flex-wrap gap-2"><InvestmentFollow id={i.id} userId={user?.id ?? null} initial={following} locale={locale} /><Link className={buttonVariants({ variant: 'outline' })} href={`/${city.slug}/raporteaza?investitie=${i.id}`}>{t('inv.report')}</Link></div>
      {ups.length > 0 && <section><h2 className="mb-3">{t('inv.updates')}</h2><ul className="space-y-4">{ups.map((u) => <li key={u.id} className="border-t border-line pt-3"><p className="text-muted">{fmtDate(u.created_at, locale)}{u.progress !== null && `, ${u.progress}%`}</p><p>{u.note}</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {u.image_path && <img src={mediaUrl(u.image_path)} alt="" className="mt-2 rounded-lg" />}</li>)}</ul></section>}
    </Page>
  );
}
