import Link from 'next/link';
import type { Locale } from '@/lib/i18n/messages';
import { Nav, Toggles } from './Chrome';

export function Header({ city, locale, logo }: { city?: { slug: string; name: string }; locale: Locale; logo?: string | null }) {
  return (
    <header className="z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-line bg-surface px-3 md:h-16 md:px-5">
      <Link href={city ? `/${city.slug}` : '/'} className="flex min-w-0 items-center gap-2 font-display text-xl font-extrabold tracking-tight">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {logo ? <img src={logo} alt="" className="h-9 w-auto" /> : <svg viewBox="0 0 28 36" className="h-8" aria-hidden="true"><path d="M2 34V14a12 12 0 0 1 24 0v20z" fill="var(--stone)" stroke="#12262b" strokeWidth="2.5" /><path d="M3 18v-4a11 11 0 0 1 22 0v4z" fill="var(--brand)" /></svg>}
        <span className="truncate">Huedin360{city && <span className="ml-2 hidden font-sans text-base font-normal tracking-normal text-muted min-[400px]:inline">{city.name}</span>}</span>
      </Link>
      {city && <Nav city={city.slug} locale={locale} />}
      <Toggles locale={locale} />
    </header>
  );
}
