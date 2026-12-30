import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AccountData, ProfileForm, type Prefs } from '@/components/Account';
import { PushToggle } from '@/components/Alerts';
import { Header } from '@/components/Header';
import { DetailsForm, type SavedDetails } from '@/components/Identity';
import { ReportCard } from '@/components/ReportCard';
import { buttonVariants, Card, Icon } from '@/components/ui';
import { accountInfo } from '@/lib/auth';
import { getCities, getRoles, getUser, rpc } from '@/lib/data';
import { pick, type MsgKey } from '@/lib/i18n/messages';
import { getI18n } from '@/lib/i18n/server';
import { serverClient } from '@/lib/supabase/server';
import type { Report } from '@/lib/types';
import { fmtDateTime } from '@/lib/util';

export const metadata: Metadata = { title: 'Profil', robots: { index: false } };
export default async function Profile() {
  const user = await getUser(); if (!user) redirect('/autentificare?next=/profil');
  const { locale, t } = await getI18n(), db = await serverClient();
  const [{ data: p }, { data: n }, civic, mine, roles, cities, details] = await Promise.all([db.from('profiles').select('display_name,locale,home_city_id,notify_status,notify_petitions,notify_email').eq('id', user.id).single(), db.from('notifications').select('id,kind,payload,url,created_at').order('id', { ascending: false }).limit(15),
    rpc<{ points: number; badges: string[] }>('my_civic'), rpc<(Report & { city_slug: string })[]>('my_reports'), getRoles(), getCities(), rpc<SavedDetails | null>('my_details')]);
  const profile = p as Prefs, account = accountInfo(user), notes = (n ?? []) as { id: number; kind: string; payload: Record<string, string>; url: string; created_at: string }[];
  const city = cities.find((c) => c.id === profile.home_city_id) ?? cities[0];
  return (
    <div className="flex min-h-dvh flex-col"><Header locale={locale} city={city && { slug: city.slug, name: pick(locale, city.name, city.name_hu) }} />
      <main id="main" className="mx-auto w-full max-w-2xl space-y-8 px-4 pt-6 pb-28"><h1>{t('nav.profile')}</h1>
        <div className="flex items-center gap-4">{/* eslint-disable-next-line @next/next/no-img-element */}
          {account.avatar ? <img src={account.avatar} alt="" width={56} height={56} referrerPolicy="no-referrer" className="size-14 rounded-full" /> : <Icon name="user-circle" className="size-14 text-muted" />}
          <p className="min-w-0">{account.name && <strong className="block font-display text-xl">{account.name}</strong>}<span className="block break-all">{user.email}</span><span className="block text-muted">{t(account.google ? 'p.viaGoogle' : 'p.viaEmail')}. {t('p.private')}</span></p></div>
        {roles.some((r) => r.role !== 'institution_rep') && <Link href="/admin" className={buttonVariants({ variant: 'on' })}><Icon name="gear" />{t('nav.admin')}</Link>}
        <Card><p className="num"><strong className="font-display text-4xl font-extrabold">{civic.points}</strong> {t('p.points')}</p>{civic.badges.length > 0 && <ul className="mt-2 flex flex-wrap gap-2">{civic.badges.map((b) => <li key={b} className="flex items-center gap-1 rounded bg-sunken px-2 py-1 font-semibold"><Icon name="shield-check" />{t(`badge.${b}` as MsgKey)}</li>)}</ul>}<p className="mt-2 text-muted">{t('p.pointsHelp')}</p></Card>
        <div className="flex flex-wrap gap-2"><Link href="/petitii" className={buttonVariants({ variant: 'outline' })}><Icon name="file-pdf" />{t('pt.mine')}</Link>{roles.some((r) => r.role === 'institution_rep') && <Link href="/institutie" className={buttonVariants({ variant: 'on' })}><Icon name="buildings" />Portal instituție</Link>}</div>
        <section><h2 className="mb-3">{t('p.mine')}</h2>{mine.length ? <ul className="space-y-2">{mine.map((r) => <li key={r.id}><ReportCard r={r} city={r.city_slug} locale={locale} /></li>)}</ul> : <p className="text-muted">{t('p.noMine')}</p>}</section>
        <section className="space-y-3"><h2>{t('p.notif')}</h2><PushToggle locale={locale} />{notes.length ? <ul className="divide-y divide-line">{notes.map((x) => <li key={x.id}><Link href={x.url} className="block py-3 hover:underline"><strong>{x.kind !== 'status' ? x.payload.title : t(`status.${x.payload.status}` as MsgKey)}</strong> {x.kind === 'status' && [pick(locale, x.payload.category_ro!, x.payload.category_hu), x.payload.street].filter(Boolean).join(', ')}<span className="block text-muted">{fmtDateTime(x.created_at, locale)}</span></Link></li>)}</ul> : <p className="text-muted">{t('p.noNotif')}</p>}</section>
        <DetailsForm key={details?.confirmed_at ?? ''} saved={details} email={user.email ?? ''} google={account.name} locale={locale} />
        <Card><ProfileForm userId={user.id} profile={profile} cities={cities.map((c) => ({ id: c.id, name: pick(locale, c.name, c.name_hu) }))} google={account.name} locale={locale} /></Card><AccountData locale={locale} />
      </main></div>
  );
}
