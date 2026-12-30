'use client';
import { useEffect, useRef, useState } from 'react';
import { translator, type Locale } from '@/lib/i18n/messages';
import { matchStreets, type Street } from '@/lib/streets';
import { Button, Icon, Input } from './ui';

/** Sugerează străzi în timp ce scrii. Când rămâne o singură potrivire, pinul se mută singur. */
export function StreetField({ city, value, onType, onPick, locale }: { city: { slug: string; name: string }; value: string; onType: (v: string) => void; onPick: (s: Street, keepText: boolean) => void; locale: Locale }) {
  const t = translator(locale), [list, setList] = useState<Street[]>([]), [open, setOpen] = useState(false), [state, setState] = useState<'' | 'busy' | 'none'>(''), moved = useRef(''), asked = useRef(false), input = useRef<HTMLInputElement>(null);
  const load = () => { if (asked.current) return; asked.current = true; fetch(`/api/streets?city=${city.slug}`).then((r) => (r.ok ? r.json() : [])).then(setList, () => {}); };
  const hits = open ? matchStreets(list, value) : [];
  const pick = (s: Street) => { moved.current = s.name; setOpen(false); setState(''); onPick(s, false); input.current?.blur(); };
  const only = hits.length === 1 ? hits[0]! : null;
  useEffect(() => {
    if (!only || moved.current === only.name) return;
    const h = setTimeout(() => { moved.current = only.name; onPick(only, true); }, 500); return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [only?.name]);
  // Rezervă: căutare la cerere, dacă strada nu este în listă sau lista nu s-a putut încărca.
  const search = async () => {
    setState('busy');
    const r = await fetch(`/api/geocode?${new URLSearchParams({ q: value.trim(), city: city.name })}`).then((x) => (x.ok ? x.json() : []), () => []) as { lat: number; lng: number; street: string | null }[];
    if (r[0]) pick({ name: r[0].street ?? value.trim(), lat: r[0].lat, lng: r[0].lng }); else setState('none');
  };
  const canSearch = open && !hits.length && value.trim().length >= 3;
  return (
    <div className="mt-2">
      <label className="block"><span className="font-semibold">{t('f.street')}</span>
        <Input ref={input} value={value} maxLength={120} autoComplete="off" role="combobox" aria-expanded={hits.length > 0} aria-controls="strazi" aria-autocomplete="list" placeholder={t('f.streetPh')} onFocus={load}
          onChange={(e) => { load(); moved.current = ''; setState(''); setOpen(true); onType(e.target.value); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (hits[0]) pick(hits[0]); else if (canSearch) search(); } else if (e.key === 'Escape') setOpen(false); }} /></label>
      {hits.length > 0 && <ul id="strazi" role="listbox" aria-label={t('f.street')} className="mt-1 divide-y divide-line overflow-hidden rounded-lg border-2 border-line bg-surface">{hits.map((s) => (
        <li key={s.name} role="option" aria-selected={s.name === only?.name}><button type="button" className="flex min-h-12 w-full items-center gap-2 px-3 text-left" onClick={() => pick(s)}><Icon name="map-pin" className="shrink-0 text-brand-ink" />{s.name}</button></li>))}</ul>}
      {canSearch && <Button size="sm" variant="outline" className="mt-2" disabled={state === 'busy'} onClick={search}><Icon name="map-pin" />{t('f.streetFind')}</Button>}
      {state === 'none' && <p role="status" className="mt-1 text-muted">{t('f.streetNone')}</p>}
    </div>
  );
}
