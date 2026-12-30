import { MapScreen } from '@/components/MapScreen';
import { getCategories, getCity, rpc } from '@/lib/data';
import { getI18n } from '@/lib/i18n/server';
import { pick } from '@/lib/i18n/messages';
import type { Report } from '@/lib/types';

export default async function MapPage({ params }: { params: Promise<{ city: string }> }) {
  const city = await getCity((await params).city), { locale } = await getI18n();
  const [categories, reports] = await Promise.all([getCategories(), rpc<Report[]>('list_reports', { p_city: city.id, p_limit: 2000 })]);
  return <><h1 className="sr-only">{pick(locale, city.name, city.name_hu)}. {city.slogan_ro && pick(locale, city.slogan_ro, city.slogan_hu)}</h1><MapScreen city={city} categories={categories} initial={reports} locale={locale} /></>;
}
