import type { Metadata } from 'next';
import type { CSSProperties, ReactNode } from 'react';
import { ReportFab } from '@/components/Chrome';
import { Header } from '@/components/Header';
import { getCity } from '@/lib/data';
import { getI18n } from '@/lib/i18n/server';
import { pick } from '@/lib/i18n/messages';

type P = { params: Promise<{ city: string }>; children: ReactNode };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const c = await getCity((await params).city);
  return { title: { default: `${c.name}: harta problemelor din oraș`, template: `%s, ${c.name} | Huedin360` }, description: `Sesizări, alerte și propuneri în ${c.name}, județul ${c.county}. Vezi ce s-a raportat și de câte zile așteaptă.` };
}
/** Text alb sau închis pe culoarea orașului, după contrastul real. */
const onColor = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! > 0.179 ? '#12262b' : '#ffffff'; };

export default async function CityLayout({ params, children }: P) {
  const city = await getCity((await params).city), { locale } = await getI18n();
  return (
    <div className="city flex h-dvh flex-col" style={{ '--brand': city.color_primary, '--on-brand': onColor(city.color_primary) } as CSSProperties}>
      <Header city={{ slug: city.slug, name: pick(locale, city.name, city.name_hu) }} locale={locale} logo={city.logo_url} />
      <main id="main" className="relative mb-[calc(4rem+env(safe-area-inset-bottom))] min-h-0 flex-1 overflow-y-auto md:mb-0">{children}</main>
      <ReportFab city={city.slug} locale={locale} />
    </div>
  );
}
