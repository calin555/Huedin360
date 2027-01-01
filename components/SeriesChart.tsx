'use client';
import { useState } from 'react';
import { translator, type Locale, type MsgKey } from '@/lib/i18n/messages';
import type { Stats } from '@/lib/types';

/** Coloane grupate: raportate / rezolvate. Aceeași scară; tooltip la atingere, hover și focus. */
export function SeriesChart({ data, bucket, locale, names = ['s.reported', 's.res'], label = 's.evolution' }: { names?: [MsgKey, MsgKey]; label?: MsgKey; data: Stats['series']; bucket: 'week' | 'month' | 'year'; locale: Locale }) {
  const t = translator(locale), [on, setOn] = useState<number | null>(null);
  const W = 640, H = 220, B = 26, L = 32, max = Math.max(1, ...data.map((d) => Math.max(d.reported, d.resolved)));
  const step = Math.max(1, Math.ceil(max / 4)), top = step * Math.ceil(max / step), y = (v: number) => 12 + (H - B - 12) * (1 - v / top);
  const slot = (W - L) / data.length, bw = Math.min(20, (slot - 6) / 2);
  const fmt = (iso: string) => new Intl.DateTimeFormat(locale, bucket === 'year' ? { year: 'numeric' } : bucket === 'month' ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' }).format(new Date(iso));
  const every = Math.ceil(data.length / 7), cur = on === null ? null : data[on];
  const bar = (x: number, v: number, fill: string) => { const h = y(0) - y(v), r = Math.min(4, h, bw / 2); return v > 0 && <path fill={fill} d={`M${x} ${y(0)}V${y(v) + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${y(0)}Z`} />; };
  return (
    <div>
      <div className="flex flex-wrap gap-4">{([[names[0], '--series-1'], [names[1], '--series-2']] as const).map(([k, c]) => <span key={k} className="flex items-center gap-2"><span className="size-3 rounded-sm" style={{ background: `var(${c})` }} />{t(k)}</span>)}
        <span aria-live="polite" className="num ml-auto min-h-6">{cur && `${fmt(cur.at)}: ${cur.reported} / ${cur.resolved}`}</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" role="img" aria-label={t(label)} onPointerLeave={() => setOn(null)}>
        {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((v) => <g key={v}><line x1={L} x2={W} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth={1} /><text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize={13} fill="var(--muted)">{v}</text></g>)}
        {data.map((d, i) => { const x = L + slot * i + slot / 2; return <g key={d.at} onPointerEnter={() => setOn(i)} onPointerDown={() => setOn(i)}>
          <rect x={L + slot * i} y={0} width={slot} height={H - B} fill={on === i ? 'var(--sunken)' : 'transparent'} opacity={0.6} />
          {bar(x - bw - 1, d.reported, 'var(--series-1)')}{bar(x + 1, d.resolved, 'var(--series-2)')}
          {i % every === 0 && <text x={x} y={H - 7} textAnchor="middle" fontSize={13} fill="var(--muted)">{fmt(d.at)}</text>}</g>; })}
      </svg>
      <details><summary className="min-h-11 cursor-pointer text-brand-ink">{t('s.table')}</summary><table className="num w-full text-left"><thead><tr><th>{t('s.period')}</th><th>{t(names[0])}</th><th>{t(names[1])}</th></tr></thead><tbody>{data.map((d) => <tr key={d.at} className="border-t border-line"><td>{fmt(d.at)}</td><td>{d.reported}</td><td>{d.resolved}</td></tr>)}</tbody></table></details>
    </div>
  );
}
