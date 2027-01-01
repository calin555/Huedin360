'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { translator, type Locale } from '@/lib/i18n/messages';
import { browserClient } from '@/lib/supabase/browser';
import { isInAppBrowser } from '@/lib/util';
import { post, useAction } from './client';
import { go } from './feedback-store';
import { Button, buttonVariants, Card, Field, Icon, Input, Notice } from './ui';

const SIGNED_OUT = 'h360-signed-out';
const flag = (v?: '1' | null) => { try { if (v) localStorage.setItem(SIGNED_OUT, v); else if (v === null) localStorage.removeItem(SIGNED_OUT); return localStorage.getItem(SIGNED_OUT); } catch { return null; } };
/** OAuth 2.0 cu PKCE. Se cer numai emailul și profilul de bază: fără Gmail, contacte sau Drive. */
export function GoogleButton({ next, locale }: { next: string; locale: Locale }) {
  const t = translator(locale), { busy, error, run } = useAction(locale), [inApp, setInApp] = useState(false), [copied, setCopied] = useState(false), [leaving, setLeaving] = useState(false);
  // Google refuză autentificarea în browserele încorporate în Facebook, Instagram etc.
  useEffect(() => { setInApp(isInAppBrowser(navigator.userAgent)); const back = () => setLeaving(false); addEventListener('pageshow', back); return () => removeEventListener('pageshow', back); }, []);
  return <div className="space-y-3">
    <button type="button" disabled={busy || leaving} className="flex min-h-14 w-full items-center justify-center gap-3 rounded-lg border-2 border-[#747775] bg-white px-4 font-display text-lg font-semibold text-[#1f1f1f] hover:bg-[#f2f2f2] disabled:opacity-60" onClick={() => run(async () => {
      setLeaving(true);
      // După o ieșire din cont se cere alegerea contului; altfel, cu o sesiune Google activă, ajunge un singur click.
      const { error: x } = await browserClient().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${location.origin}/auth/callback?via=google&next=${encodeURIComponent(next)}`, queryParams: flag() ? { prompt: 'select_account' } : undefined } });
      if (x) { setLeaving(false); throw new Error('H360:GENERIC'); } flag(null);
    })}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="https://developers.google.com/identity/images/g-logo.png" alt="" width={20} height={20} referrerPolicy="no-referrer" className="size-5" onError={(e) => { e.currentTarget.style.display = 'none'; }} />{t(leaving ? 'auth.opening' : 'auth.google')}</button>
    {inApp && <Notice><span className="block">{t('auth.inApp')}</span><Button size="sm" variant="outline" className="mt-2" onClick={() => navigator.clipboard.writeText(location.href).then(() => setCopied(true))}>{t(copied ? 'r.copied' : 'r.copy')}</Button></Notice>}
    {error && <Notice tone="error">{error}</Notice>}</div>;
}

export function LoginForm({ next, primary, locale }: { next: string; primary: boolean; locale: Locale }) {
  const t = translator(locale), router = useRouter(), { busy, error, doing } = useAction(locale), [email, setEmail] = useState(''), [sent, setSent] = useState(false), [code, setCode] = useState('');
  if (sent) return (
    <form method="post" className="space-y-4" onSubmit={(e) => { e.preventDefault(); doing('op.login', 'ok.login')(async () => { const { error: x } = await browserClient().auth.verifyOtp({ email, token: code.trim(), type: 'email' }); if (x) throw new Error('H360:CODE'); go(router, next); router.refresh(); }); }}>
      <Notice>{t('auth.sent')}</Notice>
      <Field label={locale === 'hu' ? 'Vagy írd be az e-mailben kapott kódot' : 'Sau scrie codul primit pe email'}><Input inputMode="numeric" autoComplete="one-time-code" maxLength={10} value={code} onChange={(e) => setCode(e.target.value)} className="num text-2xl tracking-widest" /></Field>
      {error && <Notice tone="error">{t('auth.failed')}</Notice>}
      <Button type="submit" className="w-full" disabled={busy || code.trim().length < 6}>{t('auth.title')}</Button>
    </form>);
  return (
    <form method="post" className="space-y-4" onSubmit={(e) => { e.preventDefault(); doing('op.email', 'ok.email')(async () => {
      const { error: x } = await browserClient().auth.signInWithOtp({ email, options: { emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` } });
      if (x) throw new Error(x.status === 429 ? 'H360:RATE_LIMIT' : 'H360:GENERIC'); setSent(true); }); }}>
      <Field label={t('auth.email')}><Input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
      {error && <Notice tone="error">{error}</Notice>}
      <Button type="submit" variant={primary ? 'default' : 'outline'} className="w-full" disabled={busy}>{t('auth.send')}</Button>
    </form>
  );
}
export interface Prefs { display_name: string; locale: string; home_city_id: string | null; notify_status: boolean; notify_petitions: boolean; notify_email: boolean }
export function ProfileForm({ userId, profile, cities, google, locale }: { userId: string; profile: Prefs; cities: { id: string; name: string }[]; google: string; locale: Locale }) {
  const t = translator(locale), router = useRouter(), { busy, error, doing } = useAction(locale), [v, setV] = useState<Prefs>({ ...profile, locale }), [ok, setOk] = useState(false);
  const up = (p: Partial<Prefs>) => { setV({ ...v, ...p }); setOk(false); }, box = 'min-h-12 w-full rounded-lg border-2 border-line bg-surface px-3', words = google.split(/\s+/).filter(Boolean), short = words.length > 1 ? `${words[0]} ${words.at(-1)![0]}.` : words[0];
  return <form method="post" className="space-y-4" onSubmit={(e) => { e.preventDefault(); doing('op.save', 'ok.save')(async () => { const { error: x } = await browserClient().from('profiles').update({ ...v, display_name: v.display_name.trim() }).eq('id', userId); if (x) throw x; setOk(true); if (v.locale !== locale) { document.cookie = `lang=${v.locale};path=/;max-age=31536000;samesite=lax`; router.refresh(); } }); }}>
    <h2>{t('p.settings')}</h2>
    <div className="space-y-1"><Field label={t('p.name')}><Input value={v.display_name} minLength={2} maxLength={40} required onChange={(e) => up({ display_name: e.target.value })} /></Field><p className="text-muted">{t('p.nameHelp')}</p>
      {short && short.length >= 2 && v.display_name !== short && <Button size="sm" variant="ghost" className="-ml-3" onClick={() => up({ display_name: short.slice(0, 40) })}>{t('p.useGoogle')} „{short}”</Button>}</div>
    <Field label={t('p.city')}><select className={box} value={v.home_city_id ?? ''} onChange={(e) => up({ home_city_id: e.target.value || null })}><option value="">{t('p.noCity')}</option>{cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
    <Field label={t('common.language')}><select className={box} value={v.locale} onChange={(e) => up({ locale: e.target.value })}><option value="ro">Română</option><option value="hu">Magyar</option></select></Field>
    <fieldset className="space-y-3"><legend className="font-semibold">{t('p.prefs')}</legend>{([['notify_status', 'p.nStatus'], ['notify_petitions', 'p.nPetitions'], ['notify_email', 'p.nEmail']] as const).map(([k, m]) => <label key={k} className="flex min-h-11 items-start gap-3"><input type="checkbox" className="mt-1 size-6 shrink-0 accent-(--brand)" checked={v[k]} onChange={(e) => up({ [k]: e.target.checked })} />{t(m)}</label>)}</fieldset>
    {error && <Notice tone="error">{error}</Notice>}<Button type="submit" disabled={busy}>{t(ok ? 'common.saved' : 'common.save')}</Button></form>;
}
export function AccountData({ locale }: { locale: Locale }) {
  const t = translator(locale), router = useRouter(), { busy, error, doing } = useAction(locale), [ask, setAsk] = useState(false), [word, setWord] = useState('');
  return (
    <Card className="space-y-3"><h2>{t('p.data')}</h2>
      <div className="flex flex-wrap gap-2"><a href="/api/account/export" className={buttonVariants({ variant: 'outline' })}><Icon name="download-simple" />{t('p.export')}</a>
        <Button variant="outline" onClick={() => doing('op.out', 'ok.out')(async () => { await browserClient().auth.signOut({ scope: 'local' }); try { sessionStorage.clear(); } catch { /* stocare indisponibilă */ } flag('1'); go(router, '/'); router.refresh(); })}><Icon name="sign-out" />{t('auth.out')}</Button>
        {!ask && <Button variant="danger" onClick={() => setAsk(true)}>{t('p.delete')}</Button>}</div>
      {ask && <div className="rise space-y-2"><Field label={t('p.deleteHelp')}><Input value={word} onChange={(e) => setWord(e.target.value)} /></Field>
        <Button variant="danger" disabled={busy || !['ȘTERGE', 'STERGE'].includes(word.trim().toUpperCase())} onClick={() => doing('op.delete', 'ok.deleted')(async () => { await post('/api/account/delete', { confirm: word }); go(router, '/'); router.refresh(); })}>{t('p.delete')}</Button></div>}
      {error && <Notice tone="error">{error}</Notice>}</Card>
  );
}
