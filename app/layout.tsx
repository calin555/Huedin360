import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import type { ReactNode } from 'react';
import { getI18n } from '@/lib/i18n/server';
import { siteUrl } from '@/lib/util';
import { Feedback } from '@/components/Feedback';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()), applicationName: 'Huedin360',
  title: { default: 'Huedin360: orașul nostru, responsabilitatea noastră', template: '%s | Huedin360' },
  description: 'Raportează problemele din localitatea ta, vezi de câte zile așteaptă și urmărește rezolvarea lor.',
  appleWebApp: { capable: true, title: 'Huedin360', statusBarStyle: 'default' }, icons: { icon: '/icons/icon.svg', apple: '/icons/apple-touch-icon.png' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: [{ media: '(prefers-color-scheme: light)', color: '#ffffff' }, { media: '(prefers-color-scheme: dark)', color: '#172629' }] };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { locale, t } = await getI18n(), nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <html lang={locale} suppressHydrationWarning>
      <head><script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: `try{var d=localStorage.getItem('theme')}catch(e){}document.documentElement.dataset.theme=d||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')` }} /></head>
      <body><a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-surface focus:p-3">{t('nav.skip')}</a>{children}<Feedback locale={locale} /></body>
    </html>
  );
}
