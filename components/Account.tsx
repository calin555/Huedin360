'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { translator, type Locale } from '@/lib/i18n/messages';
import { browserClient } from '@/lib/supabase/browser';
import { post, useAction } from './client';
import { Button, buttonVariants, Card, Field, Icon, Input, Notice } from './ui';

export function LoginForm({ next, expired, locale }: { next: string; expired: boolean; locale: Locale }) {
  const t = translator(locale), router = useRouter(), { busy, error, run } = useAction(locale), [email, setEmail] = useState(''), [sent, setSent] = useState(false), [code, setCode] = useState('');
  if (sent) return (
    <form method="post" className="space-y-4" onSubmit={(e) => { e.preventDefault(); run(async () => { const { error: x } = await browserClient().auth.verifyOtp({ email, token: code.trim(), type: 'email' }); if (x) throw new Error('H360:CODE'); router.push(next); router.refresh(); }); }}>
      <Notice>{t('auth.sent')}</Notice>
      <Field label={locale === 'hu' ? 'Vagy írd be az e-mailben kapott kódot' : 'Sau scrie codul primit pe email'}><Input inputMode="numeric" autoComplete="one-time-code" maxLength={10} value={code} onChange={(e) => setCode(e.target.value)} className="num text-2xl tracking-widest" /></Field>
      {error && <Notice tone="error">{t('auth.failed')}</Notice>}
      <Button type="submit" className="w-full" disabled={busy || code.trim().length < 6}>{t('auth.title')}</Button>
    </form>);
  return (
    <form method="post" className="space-y-4" onSubmit={(e) => { e.preventDefault(); run(async () => {
      const { error: x } = await browserClient().auth.signInWithOtp({ email, options: { emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` } });
      if (x) throw new Error(x.status === 429 ? 'H360:RATE_LIMIT' : 'H360:GENERIC'); setSent(true); }); }}>
      {expired && <Notice tone="error">{t('auth.failed')}</Notice>}
      <Field label={t('auth.email')}><Input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
      {error && <Notice tone="error">{error}</Notice>}
      <Button type="submit" className="w-full" disabled={busy}>{t('auth.send')}</Button>
    </form>
  );
}
export function ProfileForm({ userId, name, locale }: { userId: string; name: string; locale: Locale }) {
  const t = translator(locale), { busy, error, run } = useAction(locale), [v, setV] = useState(name), [ok, setOk] = useState(false);
  return <form method="post" className="space-y-2" onSubmit={(e) => { e.preventDefault(); run(async () => { const { error: x } = await browserClient().from('profiles').update({ display_name: v.trim(), locale }).eq('id', userId); if (x) throw x; setOk(true); }); }}>
    <Field label={t('p.name')}><Input value={v} minLength={2} maxLength={40} required onChange={(e) => { setV(e.target.value); setOk(false); }} /></Field><p className="text-muted">{t('p.nameHelp')}</p>
    {error && <Notice tone="error">{error}</Notice>}<Button type="submit" disabled={busy}>{t(ok ? 'common.saved' : 'common.save')}</Button></form>;
}
export function AccountData({ locale }: { locale: Locale }) {
  const t = translator(locale), router = useRouter(), { busy, error, run } = useAction(locale), [ask, setAsk] = useState(false), [word, setWord] = useState('');
  return (
    <Card className="space-y-3"><h2>{t('p.data')}</h2>
      <div className="flex flex-wrap gap-2"><a href="/api/account/export" className={buttonVariants({ variant: 'outline' })}><Icon name="download-simple" />{t('p.export')}</a>
        <Button variant="outline" onClick={() => run(async () => { await browserClient().auth.signOut(); try { sessionStorage.clear(); Object.keys(localStorage).filter((k) => k.startsWith('h360-who:')).forEach((k) => localStorage.removeItem(k)); } catch { /* stocare indisponibilă */ } router.push('/'); router.refresh(); })}><Icon name="sign-out" />{t('auth.out')}</Button>
        {!ask && <Button variant="danger" onClick={() => setAsk(true)}>{t('p.delete')}</Button>}</div>
      {ask && <div className="rise space-y-2"><Field label={t('p.deleteHelp')}><Input value={word} onChange={(e) => setWord(e.target.value)} /></Field>
        <Button variant="danger" disabled={busy || !['ȘTERGE', 'STERGE'].includes(word.trim().toUpperCase())} onClick={() => run(async () => { await post('/api/account/delete', { confirm: word }); router.push('/'); router.refresh(); })}>{t('p.delete')}</Button></div>}
      {error && <Notice tone="error">{error}</Notice>}</Card>
  );
}
