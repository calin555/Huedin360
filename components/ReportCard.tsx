import Link from 'next/link';
import { count, pick, translator, type Locale } from '@/lib/i18n/messages';
import type { Report } from '@/lib/types';
import { cn, daysSince, fmtDate, mediaUrl, reportPath } from '@/lib/util';
import { Borna, StatusBadge } from './ui';

export function ReportCard({ r, city, locale, className }: { r: Report; city: string; locale: Locale; className?: string }) {
  const t = translator(locale);
  return (
    <Link href={reportPath(city, r)} className={cn('tap flex gap-3 rounded-lg bg-surface border border-line p-3 hover:border-brand-ink', className)}>
      <Borna days={daysSince(r.created_at, r.resolved_at)} status={r.status} icon={r.icon} locale={locale} caption={t(r.resolved_at ? 'day.took' : 'day.since')} />
      <span className="min-w-0 flex-1">
        <span className="block font-display font-semibold leading-tight">{pick(locale, r.category_ro, r.category_hu)}{r.street && <span className="block font-sans font-normal text-muted">{r.street}</span>}</span>
        <span className="line-clamp-2 my-1">{r.description}</span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[.95rem] text-muted">
          <StatusBadge status={r.status} locale={locale} />
          <span>{count(locale, r.confirm_count, 'r.confirms1', 'r.confirms')}</span>
          <span>{r.distance_m !== undefined ? `${r.distance_m} m` : fmtDate(r.created_at, locale)}</span>
        </span>
      </span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {r.cover_path && <img src={mediaUrl(r.cover_path)} alt="" loading="lazy" className="w-20 self-stretch object-cover rounded" />}
    </Link>
  );
}
