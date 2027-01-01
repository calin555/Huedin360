'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { LOCALES, translator, type Locale } from '@/lib/i18n/messages';
import type { IconName } from '@/lib/icons';
import { cn } from '@/lib/util';
import { usePendingNav } from './feedback-store';
import { Icon } from './ui';

/** Ce pagini țin de fiecare secțiune, ca bara să arate mereu unde ești. */
const GROUPS: Record<string, string[]> = { sesizari: ['sesizari', 'raporteaza', 'categorii'], comunitate: ['comunitate', 'idei', 'alerte', 'investitii'], statistici: ['statistici', 'transparenta', 'institutii', 'raport-saptamanal'] };
export const inSection = (href: string, path: string) => { const [, , key] = href.split('/'), [, a, b = ''] = path.split('/'); return href === '/profil' ? a === 'profil' || a === 'petitii' : a === href.split('/')[1] && (key ? GROUPS[key]!.includes(b) : b === ''); };

export function Nav({ city, locale }: { city: string; locale: Locale }) {
  const t = translator(locale), here = usePathname(), pending = usePendingNav(), path = pending?.page ? pending.path : here;
  const items: [string, IconName, 'nav.map' | 'nav.reports' | 'nav.community' | 'nav.stats' | 'nav.profile'][] = [[`/${city}`, 'map-trifold', 'nav.map'], [`/${city}/sesizari`, 'list-bullets', 'nav.reports'], [`/${city}/comunitate`, 'users-three', 'nav.community'], [`/${city}/statistici`, 'chart-bar', 'nav.stats'], ['/profil', 'user-circle', 'nav.profile']];
  return (
    <nav aria-label={t('nav.main')} className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:static md:border-0 md:pb-0">
      <ul className="flex md:gap-1">{items.map(([href, icon, key]) => { const on = inSection(href, path); return (
        <li key={href} className="flex-1 whitespace-nowrap md:flex-none"><Link href={href} aria-current={on ? 'page' : undefined} className={cn('tap group flex h-16 flex-col items-center justify-center gap-0.5 text-[.85rem] md:h-12 md:flex-row md:gap-2 md:rounded-lg md:px-3 md:text-base', on ? 'font-semibold text-brand-ink md:bg-sunken' : 'text-muted hover:text-ink')}>
          <span className={cn('grid h-8 w-14 place-items-center rounded-full transition-colors duration-200 md:size-auto', on && 'max-md:bg-brand/15 max-md:dark:bg-brand-ink/20')}><Icon name={icon} className="size-6 md:size-5" /></span>{t(key)}</Link></li>); })}</ul>
    </nav>
  );
}
export function ReportFab({ city, locale }: { city: string; locale: Locale }) {
  const path = usePathname(), t = translator(locale);
  if (/\/(raporteaza|petitie)$/.test(path)) return null;
  return <Link href={`/${city}/raporteaza`} className="btn fixed left-1/2 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] md:bottom-6 z-20 inline-flex min-h-14 -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border-[3px] border-white bg-[#c9302c] px-6 font-display text-lg font-semibold text-white shadow-lg hover:bg-[#ad2622]"><Icon name="plus" className="size-6" />{t('report.cta')}</Link>;
}
export function Toggles({ locale }: { locale: Locale }) {
  const t = translator(locale), router = useRouter();
  useEffect(() => { if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {}); }, []);
  const theme = () => { const e = document.documentElement, n = e.dataset.theme === 'dark' ? 'light' : 'dark'; e.dataset.theme = n; try { localStorage.setItem('theme', n); } catch { /* stocare blocată */ } };
  return (
    <div className="flex items-center">
      <div role="group" aria-label={t('common.language')} className="flex">{LOCALES.map((l) => <button key={l} type="button" lang={l} aria-pressed={l === locale} onClick={() => { document.cookie = `lang=${l};path=/;max-age=31536000;samesite=lax`; router.refresh(); }} className={cn('grid h-11 min-w-9 place-items-center uppercase', l === locale ? 'font-semibold underline underline-offset-4' : 'text-muted')}>{l}</button>)}</div>
      <button type="button" onClick={theme} aria-label={t('common.theme')} className="grid size-11 place-items-center"><Icon name="moon" className="dark:hidden" /><Icon name="sun" className="hidden dark:block" /></button>
    </div>
  );
}
