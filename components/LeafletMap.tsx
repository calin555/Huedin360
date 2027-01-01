'use client';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import type * as Leaflet from 'leaflet';
import { useEffect, useRef } from 'react';
import { CATEGORY_ICONS } from '@/lib/icons';
import { STATUS_STYLE, type GeoJson, type Report } from '@/lib/types';
import { cn, daysSince } from '@/lib/util';

type L = typeof Leaflet;
type HeatFactory = { heatLayer: (p: [number, number, number][], o: object) => Leaflet.Layer };
export interface LatLng { lat: number; lng: number }
export interface MapProps {
  center: LatLng; zoom: number; boundary?: GeoJson | null; reports?: Report[]; heat?: boolean; me?: LatLng | null; label: string; className?: string;
  selected?: string | null; onSelect?: (id: string | null) => void;
  /** Mod selector: utilizatorul mută harta sub un semn fix; apelat după fiecare mutare făcută de el. */
  onCenter?: (p: LatLng) => void; flyTo?: (LatLng & { zoom?: number; n: number }) | null;
}
const TILE = process.env.NEXT_PUBLIC_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTR = process.env.NEXT_PUBLIC_TILE_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

export function LeafletMap(p: MapProps) {
  const el = useRef<HTMLDivElement>(null), lib = useRef<L | null>(null), map = useRef<Leaflet.Map | null>(null);
  const layer = useRef<Leaflet.Layer | null>(null), meLayer = useRef<Leaflet.Marker | null>(null), pins = useRef(new Map<string, Leaflet.Marker>());
  const props = useRef(p); props.current = p;
  const draw = useRef(() => {});

  draw.current = () => {
    const L = lib.current, m = map.current;
    if (!L || !m) return;
    layer.current?.remove(); pins.current.clear();
    const list = props.current.reports ?? [];
    if (props.current.heat) {
      layer.current = (L as unknown as HeatFactory).heatLayer(list.map((r) => [r.lat, r.lng, r.severity / 3]), { radius: 32, blur: 22, minOpacity: 0.35 }).addTo(m);
      return;
    }
    const group = L.markerClusterGroup({ maxClusterRadius: 46, showCoverageOnHover: false, chunkedLoading: true,
      iconCreateFunction: (c) => L.divIcon({ html: `<div class="cluster">${c.getChildCount()}</div>`, className: '', iconSize: [44, 44] }) });
    for (const r of list) {
      const s = STATUS_STYLE[r.status], on = r.public_id === props.current.selected;
      // Numai valori din listele interne ajung în HTML; textul utilizatorului este pus ca atribut prin opțiunile Leaflet.
      const icon = L.divIcon({ className: '', iconSize: [34, 44], iconAnchor: [17, 44],
        html: `<div class="pin${on ? ' on' : ''}" style="--cap:${s.bg};--cap-on:${s.on}"><svg viewBox="0 0 256 256" fill="currentColor">${CATEGORY_ICONS[r.icon] ?? CATEGORY_ICONS.warning}</svg><b>${daysSince(r.created_at, r.resolved_at)}</b></div>` });
      const marker = L.marker([r.lat, r.lng], { icon, keyboard: true, alt: `${r.category_ro}${r.street ? `, ${r.street}` : ''}` }).on('click', () => props.current.onSelect?.(r.public_id));
      pins.current.set(r.public_id, marker); group.addLayer(marker);
    }
    layer.current = group.addTo(m);
  };

  useEffect(() => {
    let dead = false;
    (async () => {
      const mod = await import('leaflet');
      const L = ((mod as unknown as { default?: L }).default ?? mod) as L;
      // Pluginurile Leaflet se atașează la obiectul global L.
      (window as unknown as { L: L }).L = L;
      await import('leaflet.markercluster'); await import('leaflet.heat');
      if (dead || !el.current) return;
      const { center, zoom, boundary, onCenter } = props.current;
      const m = L.map(el.current, { zoomControl: false, minZoom: 11, preferCanvas: true }).setView([center.lat, center.lng], zoom);
      L.control.zoom({ position: 'bottomright' }).addTo(m);
      L.tileLayer(TILE, { attribution: ATTR, maxZoom: 19 }).addTo(m);
      if (boundary) {
        const b = L.geoJSON(boundary as never, { interactive: false, style: { color: getComputedStyle(el.current).getPropertyValue('--brand'), weight: 3, dashArray: '8 6', fillOpacity: 0.03 } }).addTo(m);
        if (!onCenter) m.setMaxBounds(b.getBounds().pad(0.6));
      }
      m.on('click', () => props.current.onSelect?.(null));
      const report = () => { const c = m.getCenter(); props.current.onCenter?.({ lat: c.lat, lng: c.lng }); };
      m.on('dragend', report); m.on('zoomend', report);
      lib.current = L; map.current = m; draw.current();
    })();
    return () => { dead = true; map.current?.remove(); map.current = null; };
  }, []);

  useEffect(() => draw.current(), [p.reports, p.heat]);
  useEffect(() => {
    pins.current.forEach((mk, id) => mk.getElement()?.firstElementChild?.classList.toggle('on', id === p.selected));
  }, [p.selected]);
  useEffect(() => {
    const L = lib.current, m = map.current; if (!L || !m) return;
    meLayer.current?.remove();
    if (p.me) meLayer.current = L.marker([p.me.lat, p.me.lng], { interactive: false, icon: L.divIcon({ className: '', html: '<div class="me"></div>', iconSize: [18, 18] }) }).addTo(m);
  }, [p.me]);
  useEffect(() => { if (p.flyTo) map.current?.setView([p.flyTo.lat, p.flyTo.lng], p.flyTo.zoom ?? 17); }, [p.flyTo]);

  return <div ref={el} role="region" aria-label={p.label} className={cn('h-full w-full', p.className)} />;
}
