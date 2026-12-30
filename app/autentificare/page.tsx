import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/Account';
import { Header } from '@/components/Header';
import { getUser } from '@/lib/data';
import { getI18n } from '@/lib/i18n/server';
import { safeNext } from '@/lib/util';

export const metadata: Metadata = { title: 'Intră în cont', robots: { index: false } };
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams, next = safeNext(sp.next), { locale, t } = await getI18n();
  if (await getUser()) redirect(next);
  return <><Header locale={locale} /><main id="main" className="mx-auto max-w-md space-y-5 px-4 py-8"><h1>{t('auth.title')}</h1><p>{t('auth.help')}</p><LoginForm next={next} expired={!!sp.error} locale={locale} /><p className="text-muted">{t('auth.terms')} <Link className="text-link" href="/termeni">{t('legal.terms')}</Link>, <Link className="text-link" href="/confidentialitate">{t('legal.privacy')}</Link></p></main></>;
}
