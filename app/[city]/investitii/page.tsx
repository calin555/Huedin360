import type { Metadata } from 'next';
import Link from 'next/link';
import { Page } from '@/components/Page';
import { getCity } from '@/lib/data';
import { getI18n } from '@/lib/i18n/server';
import { serverClient } from '@/lib/supabase/server';
import type { Investment } from '@/lib/types';
import { fmtDate, fmtNum } from '@/lib/util';

export const metadata: Metadata = { title: 'Investiții publice' };
export default async function Investments({ params }: { params: Promise<{ city: string }> }) {
  const city = await getCity((await params).city), { locale, t } = await getI18n();
  const { data } = await (await serverClient()).from('investments').select('*').eq('city_id', city.id).eq('is_published', true).order('updated_at', { ascending: false });
  const list = (data ?? []) as Investment[];
  return <Page t={t}><h1>{t('inv.title')}</h1>{list.length ? <ul className="divide-y divide-line border-y border-line">{list.map((i) => (
    <li key={i.id} className="py-4"><h2><Link className="hover:underline" href={`/${city.slug}/investitii/${i.id}`}>{i.title}</Link></h2><p className="text-muted">{i.contract_value !== null ? `${fmtNum(i.contract_value, locale)} ${i.currency}` : `${t('inv.value')}: ${t('inv.unknown')}`}{i.due_on && `, ${t('inv.due').toLowerCase()}: ${fmtDate(i.due_on, locale)}`}</p>
      {i.progress !== null && <div className="mt-2 flex items-center gap-3"><div className="h-2.5 flex-1 rounded bg-sunken"><div className="h-full rounded bg-(--series-1)" style={{ width: `${i.progress}%` }} /></div><span className="num">{i.progress}%</span></div>}</li>))}</ul> : <p>{t('inv.none')}</p>}</Page>;
}
