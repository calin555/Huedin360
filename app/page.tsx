import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Header } from '@/components/Header';
import { getCities, getUser } from '@/lib/data';
import { pick } from '@/lib/i18n/messages';
import { getI18n } from '@/lib/i18n/server';
import { serverClient } from '@/lib/supabase/server';

/** Un singur oraș activ sau un oraș preferat: direct la hartă. Altfel, alegerea localității. */
export default async function Home({ searchParams }: { searchParams: Promise<{ alege?: string }> }) {
  const [cities, { locale, t }, sp] = await Promise.all([getCities(), getI18n(), searchParams]);
  if (!sp.alege) {
    if (cities.length === 1) redirect(`/${cities[0]!.slug}`);
    const user = await getUser();
    const home = user && (await (await serverClient()).from('profiles').select('home_city_id').eq('id', user.id).maybeSingle()).data as { home_city_id: string | null } | null;
    const c = home && cities.find((x) => x.id === home.home_city_id);
    if (c) redirect(`/${c.slug}`);
  }
  return <><Header locale={locale} /><main id="main" className="mx-auto max-w-2xl px-4 py-8"><h1>{t('city.choose')}</h1><ul className="mt-4 divide-y divide-line border-y border-line">{cities.map((c) => <li key={c.id}><Link href={`/${c.slug}`} className="flex min-h-16 items-center justify-between hover:underline"><span className="font-display text-xl font-semibold">{pick(locale, c.name, c.name_hu)}</span><span className="text-muted">{c.county}</span></Link></li>)}</ul></main></>;
}
