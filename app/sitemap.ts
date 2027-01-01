import type { MetadataRoute } from 'next';
import { getCategories, getCities, rpc } from '@/lib/data';
import type { Report } from '@/lib/types';
import { reportPath, siteUrl } from '@/lib/util';

export const dynamic = 'force-dynamic';
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl(), [cities, cats] = await Promise.all([getCities(), getCategories()]);
  const reports = await Promise.all(cities.map(async (c) => (await rpc<Report[]>('list_reports', { p_city: c.id, p_limit: 3000 })).map((r) => ({ url: base + reportPath(c.slug, r), lastModified: r.resolved_at ?? r.created_at }))));
  return [...cities.flatMap((c) => ['', '/sesizari', '/comunitate', '/statistici', '/transparenta', '/alerte', '/investitii', ...cats.filter((x) => !x.is_proposal).map((x) => `/categorii/${x.slug}`)].map((p) => ({ url: `${base}/${c.slug}${p}` }))), ...reports.flat()];
}
