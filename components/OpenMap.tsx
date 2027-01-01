'use client';
import { useState } from 'react';
import type { Locale } from '@/lib/i18n/messages';
import type { City, Report } from '@/lib/types';
import { LeafletMap } from './LeafletMap';
import { ReportCard } from './ReportCard';

export function OpenMap({ city, reports, label, locale }: { city: City; reports: Report[]; label: string; locale: Locale }) {
  const [sel, setSel] = useState<string | null>(null), r = reports.find((x) => x.public_id === sel);
  return <div className="space-y-2"><LeafletMap center={{ lat: city.center_lat, lng: city.center_lng }} zoom={city.default_zoom} boundary={city.boundary} reports={reports} selected={sel} onSelect={setSel} label={label} className="isolate h-80 w-full overflow-hidden rounded-lg border border-line md:h-[28rem]" />{r && <ReportCard r={r} city={city.slug} locale={locale} />}</div>;
}
