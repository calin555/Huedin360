import type { ReactNode } from 'react';
import { getI18n } from '@/lib/i18n/server';
import { Header } from './Header';
import { Notice } from './ui';

export const operator = { name: process.env.NEXT_PUBLIC_OPERATOR_NAME, address: process.env.NEXT_PUBLIC_OPERATOR_ADDRESS, email: process.env.NEXT_PUBLIC_OPERATOR_EMAIL };
export async function Legal({ title, children }: { title: string; children: ReactNode }) {
  const { locale } = await getI18n(), ok = operator.name && operator.address && operator.email;
  return <><Header locale={locale} /><main id="main" lang="ro" className="mx-auto max-w-2xl space-y-4 px-4 py-8 [&_h2]:pt-4 [&_li]:ml-5 [&_li]:list-disc"><h1>{title}</h1>{!ok && <Notice tone="error">Datele operatorului nu sunt configurate. Platforma nu trebuie lansată public fără ele.</Notice>}{children}</main></>;
}
