import type { T } from '@/lib/i18n/messages';

export function Bars({ title, rows, t }: { title: string; t: T; rows: { label: string; total: number; resolved: number; extra?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.total));
  return rows.length > 0 && <section><h2 className="mb-3">{title}</h2><ul className="space-y-3">{rows.map((r) => (
    <li key={r.label}><p className="flex justify-between gap-3"><span>{r.label}</span><span className="num shrink-0">{r.total}<span className="text-muted">, {r.resolved} {t('s.resolved')}</span></span></p>
      <div className="mt-1 h-2.5"><div className="h-full rounded-r bg-(--series-1)" style={{ width: `${(r.total / max) * 100}%` }} /></div>{r.extra && <p className="text-muted">{r.extra}</p>}</li>))}</ul></section>;
}
