import Link from 'next/link';
import { buttonVariants } from '@/components/ui';
import { getI18n } from '@/lib/i18n/server';

export default async function NotFound() { const { t } = await getI18n(); return <main id="main" className="mx-auto max-w-md space-y-4 px-4 py-16"><h1>{t('common.notFound')}</h1><p>{t('common.notFoundHelp')}</p><Link href="/" className={buttonVariants()}>{t('common.toMap')}</Link></main>; }
