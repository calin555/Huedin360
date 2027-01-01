import Link from 'next/link';
import type { Locale } from '@/lib/i18n/messages';
import { Nav, Toggles } from './Chrome';
import { Logo } from './Logo';

export function Header({ city, locale, logo }: { city?: { slug: string; name: string }; locale: Locale; logo?: string | null }) {
  return (
    <header className="z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-line bg-surface px-3 md:h-16 md:px-5">
      <Link href={city ? `/${city.slug}` : '/'} className="tap flex min-h-11 min-w-0 items-center gap-2 rounded-lg font-display text-xl font-extrabold tracking-tight">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {logo ? <img src={logo} alt="" className="h-9 w-auto" /> : <Logo className="size-9 shrink-0 text-brand-ink" />}
        <span className="truncate">Huedin<span className="text-brand-ink">360</span>{city && <span className="ml-2 hidden font-sans text-base font-normal tracking-normal text-muted min-[400px]:inline">{city.name}</span>}</span>
      </Link>
      {city && <Nav city={city.slug} locale={locale} />}
      <Toggles locale={locale} />
    </header>
  );
}
