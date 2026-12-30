'use client';
import { Button } from '@/components/ui';
import { isLocale, translator } from '@/lib/i18n/messages';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const l = typeof document === 'undefined' ? 'ro' : document.documentElement.lang, t = translator(isLocale(l) ? l : 'ro');
  return <div className="mx-auto max-w-md space-y-4 px-4 py-16"><h1>{t('common.errorTitle')}</h1><p>{t('e.GENERIC')}</p><Button onClick={reset}>{t('common.retry')}</Button></div>;
}
