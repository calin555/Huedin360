import 'server-only';
import { cookies } from 'next/headers';
import { isLocale, translator, type Locale } from './messages';

export async function getI18n() {
  const v = (await cookies()).get('lang')?.value;
  const locale: Locale = isLocale(v) ? v : 'ro';
  return { locale, t: translator(locale) };
}
