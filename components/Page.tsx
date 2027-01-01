import Link from 'next/link';
import type { ReactNode } from 'react';
import type { T } from '@/lib/i18n/messages';
import { cn } from '@/lib/util';

/** Pagină cu conținut: coloană unică, spațiu jos pentru navigare și butonul de raportare. */
export const Page = ({ children, wide, t }: { children: ReactNode; wide?: boolean; t: T }) => (
  <div className={cn('mx-auto space-y-6 px-4 pt-6 pb-28', wide ? 'max-w-5xl' : 'max-w-2xl')}>{children}
    <footer className="flex gap-5 border-t border-line pt-4 text-muted"><Link className="underline" href="/confidentialitate">{t('legal.privacy')}</Link><Link className="underline" href="/termeni">{t('legal.terms')}</Link><Link className="underline" href="/?alege=1">{t('nav.changeCity')}</Link></footer></div>);
export const Tabs = ({ items, label }: { items: { href: string; label: string; on: boolean }[]; label: string }) => (
  <nav aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">{items.map((i) => <Link key={i.href} href={i.href} aria-current={i.on ? 'page' : undefined} className={cn('btn btn-flat inline-flex min-h-11 shrink-0 items-center rounded-lg border-2 px-4', i.on ? 'border-brand-ink bg-surface font-semibold text-brand-ink' : 'border-transparent bg-sunken')}>{i.label}</Link>)}</nav>);
