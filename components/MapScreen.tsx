'use client';
import { useMemo, useState } from 'react';
import { pick, translator, type Locale } from '@/lib/i18n/messages';
import { OPEN_STATUSES, STATUSES, type Category, type City, type Report } from '@/lib/types';
import { cn } from '@/lib/util';
import { call, locate, locateError, useAction } from './client';
import { LeafletMap, type LatLng } from './LeafletMap';
import { ReportCard } from './ReportCard';
import { Button, Icon, Input, Select } from './ui';

interface Filters { category: string; status: string; days: string; severity: string }
const NONE: Filters = { category: '', status: '', days: '', severity: '' };

export function MapScreen({ city, categories, initial, locale }: { city: City; categories: Category[]; initial: Report[]; locale: Locale }) {
  const t = translator(locale), { busy, error, setError, doing } = useAction(locale);
  const [f, setF] = useState(NONE), [open, setOpen] = useState(false), [view, setView] = useState<'map' | 'list'>('map');
  const [heat, setHeat] = useState(false), [sel, setSel] = useState<string | null>(null), [me, setMe] = useState<LatLng | null>(null);
  const [near, setNear] = useState<Report[] | null>(null), [q, setQ] = useState(''), [fly, setFly] = useState<(LatLng & { zoom?: number; n: number }) | null>(null);

  const shown = useMemo(() => (near ?? initial).filter((r) =>
    (!f.category || r.category === f.category) && (!f.severity || r.severity >= +f.severity)
    && (!f.status || (f.status === 'open' ? OPEN_STATUSES.includes(r.status) : r.status === f.status))
    && (!f.days || Date.now() - Date.parse(r.created_at) < +f.days * 86_400_000)), [initial, near, f]);
  const selected = shown.find((r) => r.public_id === sel);
  const active = Object.values(f).filter(Boolean).length;
  const go = (p: LatLng, zoom = 17) => setFly({ ...p, zoom, n: Date.now() });

  const [locating, setLocating] = useState(false);
  const findMe = async () => { setError(''); setLocating(true); try { const p = await locate(); setMe(p); go(p); return p; } catch (e) { setError(t(locateError(e))); } finally { setLocating(false); } };
  const nearby = async () => {
    if (near) return setNear(null);
    const p = me ?? await findMe(); if (!p) return;
    const r = await doing('op.near')(() => call<Report[]>('list_reports', { p_city: city.id, p_lat: p.lat, p_lng: p.lng, p_radius: 1000, p_sort: 'near', p_limit: 100 }));
    if (r) { setNear(r); setView('list'); }
  };
  const search = () => doing('op.search')(async () => {
    const res = await fetch(`/api/geocode?${new URLSearchParams({ q, city: city.name })}`);
    const hits = res.ok ? await res.json() as (LatLng & { label: string })[] : [];
    if (hits[0]) { setView('map'); go(hits[0]); } else setError(t('map.noAddress'));
  });
  const set = (k: keyof Filters) => (e: React.ChangeEvent<HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const chip = 'shadow-sm shrink-0';

  return (
    <div className="relative h-full overflow-hidden">
      {view === 'map' ? (
        <LeafletMap label={t('map.label')} center={{ lat: city.center_lat, lng: city.center_lng }} zoom={city.default_zoom} boundary={city.boundary} reports={shown} heat={heat} me={me} selected={sel} onSelect={setSel} flyTo={fly} />
      ) : (
        <div className="h-full overflow-y-auto pt-36 pb-28 px-3"><ul className="mx-auto max-w-2xl space-y-2">{shown.map((r) => <li key={r.id}><ReportCard r={r} city={city.slug} locale={locale} /></li>)}</ul></div>
      )}
      <div className="absolute inset-x-0 top-0 z-10 p-3 space-y-2 pointer-events-none *:pointer-events-auto max-w-2xl">
        <form role="search" className="flex" onSubmit={(e) => { e.preventDefault(); if (q.trim().length > 1) search(); }}>
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('map.search')} aria-label={t('map.search')} className="rounded-r-none border-r-0 shadow-sm" enterKeyHint="search" />
          <Button type="submit" size="icon" disabled={busy} aria-label={t('common.search')} className="rounded-l-none"><Icon name="magnifying-glass" /></Button>
        </form>
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          <Button size="sm" variant={active ? 'on' : 'outline'} className={chip} aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="funnel" />{t('map.filters')}{active > 0 && ` (${active})`}</Button>
          <Button size="sm" variant="outline" className={chip} onClick={() => setView(view === 'map' ? 'list' : 'map')}><Icon name={view === 'map' ? 'list-bullets' : 'map-trifold'} />{t(view === 'map' ? 'map.list' : 'map.map')}</Button>
          <Button size="sm" variant={near ? 'on' : 'outline'} className={chip} aria-pressed={!!near} onClick={nearby}><Icon name="map-pin" />{t('map.nearby')}</Button>
          <Button size="sm" variant={heat ? 'on' : 'outline'} className={chip} aria-pressed={heat} onClick={() => { setHeat(!heat); setView('map'); }}><Icon name="fire" />{t('map.heat')}</Button>
        </div>
        {open && (
          <div className="rise grid grid-cols-2 gap-2 rounded-lg border border-line bg-surface p-3 shadow-lg">
            <Select aria-label={t('filter.category')} value={f.category} onChange={set('category')}><option value="">{t('filter.category')}</option>{categories.filter((c) => !c.is_proposal).map((c) => <option key={c.key} value={c.key}>{pick(locale, c.name_ro, c.name_hu)}</option>)}</Select>
            <Select aria-label={t('filter.status')} value={f.status} onChange={set('status')}><option value="">{t('filter.status')}</option><option value="open">{t('filter.open')}</option>{STATUSES.filter((s) => s !== 'duplicate').map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}</Select>
            <Select aria-label={t('filter.period')} value={f.days} onChange={set('days')}><option value="">{t('filter.period')}</option>{(['7', '30', '365'] as const).map((d) => <option key={d} value={d}>{t(`filter.${d}`)}</option>)}</Select>
            <Select aria-label={t('filter.severity')} value={f.severity} onChange={set('severity')}><option value="">{t('filter.severity')}</option><option value="2">{t('severity.min2')}</option><option value="3">{t('severity.3')}</option></Select>
            {active > 0 && <Button variant="ghost" size="sm" className="col-span-2" onClick={() => setF(NONE)}>{t('filter.reset')}</Button>}
          </div>
        )}
        {locating && <p role="status" className="rounded-lg bg-surface border border-line px-3 py-2">{t('map.locating')}</p>}
        {error && <div role="alert" className="flex items-start rounded-lg bg-surface border-2 border-danger text-danger font-semibold pl-3"><p className="min-w-0 flex-1 py-2">{error}</p><button type="button" onClick={() => setError('')} aria-label={t('common.close')} className="grid size-12 shrink-0 place-items-center"><Icon name="x" /></button></div>}
        {!error && !locating && shown.length === 0 && <p role="status" className="rounded-lg bg-surface border border-line px-3 py-2">{t(initial.length ? 'map.none' : 'map.empty')}</p>}
      </div>
      {view === 'map' && <Button variant="outline" size="icon" aria-label={t('map.locate')} disabled={locating} onClick={findMe} className="absolute right-3 bottom-52 z-10 shadow"><Icon name="crosshair" /></Button>}
      {view === 'map' && selected && (
        <div className={cn('rise absolute inset-x-3 bottom-24 z-20 max-w-lg mx-auto')} key={selected.id}>
          <ReportCard r={selected} city={city.slug} locale={locale} className="pr-12 shadow-xl" />
          <button type="button" onClick={() => setSel(null)} aria-label={t('common.close')} className="absolute right-0 top-0 grid size-12 place-items-center rounded-lg bg-surface/85"><Icon name="x" /></button>
        </div>
      )}
    </div>
  );
}
