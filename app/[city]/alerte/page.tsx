import type { Metadata } from 'next';
import { AlertForm, AlertsLive, AlertSubscriptions } from '@/components/Alerts';
import { FlagButton } from '@/components/FlagButton';
import { Page } from '@/components/Page';
import { Icon } from '@/components/ui';
import { getCity, getUser } from '@/lib/data';
import { getI18n } from '@/lib/i18n/server';
import type { MsgKey } from '@/lib/i18n/messages';
import { serverClient } from '@/lib/supabase/server';
import type { Alert } from '@/lib/types';
import { cn, fmtDateTime } from '@/lib/util';

export const metadata: Metadata = { title: 'Alerte' };
export default async function Alerts({ params }: { params: Promise<{ city: string }> }) {
  const city = await getCity((await params).city), { locale, t } = await getI18n(), user = await getUser(), db = await serverClient(), now = new Date().toISOString();
  const { data } = await db.from('alerts').select('*').eq('city_id', city.id).eq('is_hidden', false).lte('starts_at', now).gte('ends_at', now).order('created_at', { ascending: false }).limit(50);
  const alerts = ((data ?? []) as Alert[]).sort((a, b) => Number(b.is_official) - Number(a.is_official));
  const sub = user ? (await db.from('alert_subscriptions').select('types,lat,lng,radius_m').eq('user_id', user.id).eq('city_id', city.id).maybeSingle()).data : null;
  return (
    <Page t={t}><AlertsLive city={city.id} /><h1>{city.name} Alert</h1>
      <a href="tel:112" className="flex items-center gap-4 rounded-lg border-2 border-danger bg-surface p-4"><span className="shrink-0 whitespace-nowrap font-display text-4xl font-extrabold text-danger">112</span><span><strong className="block">{t('danger.112')}</strong>{t('danger.note')}</span></a>
      {alerts.length ? <ul className="space-y-3">{alerts.map((a) => (
        <li key={a.id} className={cn('rounded-lg bg-surface p-4', a.is_official ? 'border-2 border-brand' : 'border-2 border-dashed border-line')}>
          <p className={cn('mb-1 flex items-center gap-2 font-semibold', a.is_official ? 'text-brand-ink' : 'text-muted')}><Icon name={a.is_official ? 'shield-check' : 'user-circle'} />{t(a.is_official ? 'al.official' : 'al.citizen')}</p>
          <h2>{a.title}</h2><p className="text-muted">{t(`at.${a.type}` as MsgKey)}. {t('al.until')} {fmtDateTime(a.ends_at, locale)}</p>{a.body && <p className="mt-1">{a.body}</p>}
          <div className="flex flex-wrap items-center gap-3">{a.lat !== null && <a className="text-link" target="_blank" rel="noopener noreferrer" href={`https://www.openstreetmap.org/?mlat=${a.lat}&mlon=${a.lng}#map=17/${a.lat}/${a.lng}`}>{t('nav.map')}</a>}{a.source_url && <a className="text-link" href={a.source_url} rel="noopener noreferrer" target="_blank">{t('common.source')}</a>}{!a.is_official && <FlagButton type="alert" id={a.id} locale={locale} />}</div></li>))}</ul> : <p>{t('al.none')}</p>}
      <AlertForm city={city} locale={locale} />
      {user && <AlertSubscriptions city={city} userId={user.id} initial={sub as never} locale={locale} />}
    </Page>
  );
}
