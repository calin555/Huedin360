import type { Metadata } from 'next';
import { Page } from '@/components/Page';
import { ReportForm } from '@/components/ReportForm';
import { aiEnabled } from '@/lib/ai';
import { getCategories, getCity, getUser } from '@/lib/data';
import { getI18n } from '@/lib/i18n/server';

export const metadata: Metadata = { title: 'Raportează o problemă' };
export default async function ReportNew({ params, searchParams }: { params: Promise<{ city: string }>; searchParams: Promise<{ investitie?: string }> }) {
  const [city, categories, user, { locale, t }, sp] = await Promise.all([getCity((await params).city), getCategories(), getUser(), getI18n(), searchParams]);
  return <Page t={t}><h1>{t('report.cta')}</h1><ReportForm city={city} categories={categories} locale={locale} signedIn={!!user} ai={aiEnabled()} investment={sp.investitie && /^[0-9a-f-]{36}$/.test(sp.investitie) ? sp.investitie : null} /></Page>;
}
