'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { translator, type Locale } from '@/lib/i18n/messages';
import { browserClient } from '@/lib/supabase/browser';
import { ALERT_TYPES, type City } from '@/lib/types';
import { cn } from '@/lib/util';
import { call, useAction } from './client';
import type { LatLng } from './LeafletMap';
import { LocationPicker } from './LocationPicker';
import { Button, Card, Field, Icon, Input, Notice, Select, Textarea } from './ui';

export function AlertsLive({ city }: { city: string }) {
  const router = useRouter();
  useEffect(() => { const db = browserClient(), ch = db.channel(`alerts:${city}`).on('postgres_changes', { event: '*', schema: 'public', table: 'alerts', filter: `city_id=eq.${city}` }, () => router.refresh()).subscribe(); return () => { db.removeChannel(ch); }; }, [city, router]);
  return null;
}
export function AlertForm({ city, locale }: { city: City; locale: Locale }) {
  const t = translator(locale), router = useRouter(), { busy, error, doing } = useAction(locale), [open, setOpen] = useState(false);
  const [f, setF] = useState({ type: 'dogs', title: '', body: '', hours: '24' }), [pos, setPos] = useState<LatLng | null>(null);
  if (!open) return <Button variant="outline" onClick={() => setOpen(true)}><Icon name="siren" />{t('al.new')}</Button>;
  return (
    <Card className="rise"><form method="post" className="space-y-4" onSubmit={(e) => { e.preventDefault(); doing('op.alert', 'ok.alert')(async () => { if (!pos) throw new Error('H360:LOCATION'); await call('create_alert', { p_city: city.id, p_type: f.type, p_title: f.title, p_body: f.body, p_lat: pos.lat, p_lng: pos.lng, p_hours: +f.hours }); setOpen(false); router.refresh(); }); }}>
      <Field label={t('idea.kind')}><Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{ALERT_TYPES.map((k) => <option key={k} value={k}>{t(`at.${k}`)}</option>)}</Select></Field>
      <Field label={t('al.titleField')}><Input required minLength={5} maxLength={120} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
      <Field label={t('al.body')} hint={t('common.optional')}><Textarea maxLength={1000} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
      <Field label={t('al.hours')}><Input type="number" min={1} max={72} value={f.hours} onChange={(e) => setF({ ...f, hours: e.target.value })} /></Field>
      <LocationPicker city={city} value={pos} onChange={setPos} locale={locale} />
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex gap-2"><Button type="submit" disabled={busy}>{t('al.publish')}</Button><Button variant="ghost" onClick={() => setOpen(false)}>{t('common.cancel')}</Button></div>
    </form></Card>
  );
}
interface Sub { types: string[]; lat: number | null; lng: number | null; radius_m: number }
export function AlertSubscriptions({ city, userId, initial, locale }: { city: City; userId: string; initial: Sub | null; locale: Locale }) {
  const t = translator(locale), { busy, error, doing } = useAction(locale), [ok, setOk] = useState(false);
  const [s, setS] = useState<Sub>(initial ?? { types: [], lat: null, lng: null, radius_m: 5000 });
  const up = (p: Partial<Sub>) => { setS((x) => ({ ...x, ...p })); setOk(false); };
  return (
    <Card className="space-y-4"><h2>{t('al.subs')}</h2>
      <div className="grid grid-cols-2 gap-2">{ALERT_TYPES.map((k) => { const on = s.types.includes(k); return <label key={k} className={cn('flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border-2 px-3 leading-tight', on ? 'border-brand-ink' : 'border-line')}><input type="checkbox" className="size-5 shrink-0 accent-(--brand)" checked={on} onChange={() => up({ types: on ? s.types.filter((x) => x !== k) : [...s.types, k] })} />{t(`at.${k}`)}</label>; })}</div>
      <Field label={t('al.zone')}><Select value={s.radius_m} onChange={(e) => up({ radius_m: +e.target.value })}>{[500, 1000, 2000, 5000, 20000].map((r) => <option key={r} value={r}>{r < 1000 ? `${r} m` : `${r / 1000} km`}</option>)}</Select></Field>
      <LocationPicker city={city} value={s.lat && s.lng ? { lat: s.lat, lng: s.lng } : null} onChange={(p) => up(p)} locale={locale} />
      {error && <Notice tone="error">{error}</Notice>}
      <Button disabled={busy} onClick={() => doing('op.save', 'ok.save')(async () => { const { error: e } = await browserClient().from('alert_subscriptions').upsert({ user_id: userId, city_id: city.id, ...s }); if (e) throw e; setOk(true); })}>{t(ok ? 'common.saved' : 'common.save')}</Button>
      <PushToggle locale={locale} />
    </Card>
  );
}
export function PushToggle({ locale }: { locale: Locale }) {
  const t = translator(locale), { busy, error, doing } = useAction(locale), [state, setState] = useState<'?' | 'on' | 'off' | 'unsupported' | 'denied' | 'unset'>('?');
  const vapid = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  useEffect(() => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return setState('unsupported');
    if (!vapid) return setState('unset');
    if (Notification.permission === 'denied') return setState('denied');
    navigator.serviceWorker.getRegistration().then((r) => r?.pushManager.getSubscription()).then((s) => setState(s ? 'on' : 'off'));
  }, [vapid]);
  if (state === '?') return null;
  if (state !== 'on' && state !== 'off') return <p className="text-muted">{t(`push.${state}`)}</p>;
  const toggle = () => doing('op.save')(async () => {
    const reg = await navigator.serviceWorker.ready, db = browserClient(), cur = await reg.pushManager.getSubscription();
    if (cur) { await db.from('push_subscriptions').delete().eq('endpoint', cur.endpoint); await cur.unsubscribe(); return setState('off'); }
    if (await Notification.requestPermission() !== 'granted') return setState('denied');
    const raw = atob(vapid!.replace(/-/g, '+').replace(/_/g, '/'));
    const sub = (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0)) })).toJSON();
    const { error: e } = await db.from('push_subscriptions').insert({ endpoint: sub.endpoint, p256dh: sub.keys!.p256dh, auth: sub.keys!.auth });
    if (e) throw e;
    setState('on');
  });
  return <><Button variant="outline" disabled={busy} onClick={toggle}><Icon name="bell-ringing" />{t(state === 'on' ? 'push.off' : 'push.on')}</Button>{error && <Notice tone="error">{error}</Notice>}</>;
}
