import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { Locale } from './i18n/messages';

export const cn = (...v: ClassValue[]) => twMerge(clsx(v));
export const daysSince = (iso: string, until: string | null = null) =>
  Math.max(0, Math.floor(((until ? Date.parse(until) : Date.now()) - Date.parse(iso)) / 86_400_000));
export const slugify = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
export const reportPath = (city: string, r: { category_slug: string; street: string | null; public_id: string }) =>
  `/${city}/sesizari/${[r.category_slug, r.street && slugify(r.street), r.public_id].filter(Boolean).join('-')}`;
export const idFromSlug = (slug: string) => slug.split('-').pop() ?? '';
export const mediaUrl = (path: string) => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/media/${path}`;
export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const TZ = 'Europe/Bucharest';
export const fmtDate = (iso: string, l: Locale) => new Intl.DateTimeFormat(l, { day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ }).format(new Date(iso));
export const fmtDateTime = (iso: string, l: Locale) => new Intl.DateTimeFormat(l, { dateStyle: 'medium', timeStyle: 'short', timeZone: TZ }).format(new Date(iso));
export const fmtNum = (n: number, l: Locale) => new Intl.NumberFormat(l).format(n);
/** Numai căi relative interne: previne open redirect. */
/** Browser încorporat într-o aplicație: Google blochează acolo OAuth (disallowed_useragent). */
export const isInAppBrowser = (ua: string) => /FBAN|FBAV|FB_IAB|Instagram|Messenger|TikTok|musical_ly|Snapchat|Line\/|; wv\)/i.test(ua);
export const safeNext = (v: string | null | undefined) => (v && /^\/(?![/\\])/.test(v) && !/[\u0000-\u001f\\]/.test(v) ? v : '/');
