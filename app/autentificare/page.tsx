import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { GoogleButton, LoginForm } from '@/components/Account';
import { Header } from '@/components/Header';
import { Notice } from '@/components/ui';
import { googleEnabled } from '@/lib/auth';
import { getUser } from '@/lib/data';
import { getI18n } from '@/lib/i18n/server';
import { safeNext } from '@/lib/util';

export const metadata: Metadata = { title: 'Intră în cont', robots: { index: false } };
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams, next = safeNext(sp.next), { locale, t } = await getI18n();
  if (await getUser()) redirect(next);
  const google = await googleEnabled(), problem = sp.error && (sp.error === 'anulat' ? 'auth.cancelled' : sp.error === 'google' ? 'auth.googleFailed' : 'auth.failed');
  return <><Header locale={locale} /><main id="main" className="mx-auto max-w-md space-y-5 px-4 py-8"><h1>{t('auth.title')}</h1>{problem && <Notice tone="error">{t(problem)}</Notice>}
    {google && <><p>{t('auth.why')}</p><GoogleButton next={next} locale={locale} /><p className="flex items-center gap-3 text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">{t('auth.or')}</p></>}
    <p>{t('auth.help')}</p><LoginForm next={next} primary={!google} locale={locale} /><p className="text-muted">{t('auth.terms')} <Link className="text-link" href="/termeni">{t('legal.terms')}</Link>, <Link className="text-link" href="/confidentialitate">{t('legal.privacy')}</Link></p></main></>;
}
