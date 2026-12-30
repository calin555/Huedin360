'use client';
import { useEffect, useState } from 'react';
import { translator, type Locale } from '@/lib/i18n/messages';
import type { City } from '@/lib/types';
import { locate } from './client';
import { LeafletMap, type LatLng } from './LeafletMap';
import { Button, Icon } from './ui';

export function LocationPicker({ city, value, onChange, target, locale }: { target?: (LatLng & { n: number }) | null; city: City; value: LatLng | null; onChange: (p: LatLng) => void; locale: Locale }) {
  const t = translator(locale), [err, setErr] = useState(false);
  const [fly, setFly] = useState<(LatLng & { n: number }) | null>(null);
  useEffect(() => { if (target) setFly(target); }, [target]);
  const [start] = useState(value ?? { lat: city.center_lat, lng: city.center_lng });
  const mine = () => locate().then((p) => { setErr(false); onChange(p); setFly({ ...p, n: Date.now() }); }, () => setErr(true));
  return (
    <div>
      <div className="relative h-60 overflow-hidden rounded-lg border-2 border-line">
        <LeafletMap label={t('f.where')} center={start} zoom={value ? 18 : city.default_zoom} boundary={city.boundary} onCenter={onChange} flyTo={fly} />
        <Icon name="map-pin" className={`pointer-events-none absolute left-1/2 top-1/2 z-10 size-10 -translate-x-1/2 -translate-y-full ${value ? 'text-[#c9302c]' : 'text-[#66737a]'}`} />
        <Button variant="outline" size="icon" className="absolute left-2 bottom-2 z-10" aria-label={t('map.locate')} onClick={mine}><Icon name="crosshair" /></Button>
      </div>
      <p className="mt-1 text-muted">{err ? t('map.noGps') : t('f.moveMap')}</p>
    </div>
  );
}
