'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { pick, translator, type Locale } from '@/lib/i18n/messages';
import type { Category, City, Report } from '@/lib/types';
import { cn, reportPath } from '@/lib/util';
import { BlurEditor } from './BlurEditor';
import { call, compress, draftDelete, draftGet, draftSet, locate, post, uploadImage, uploadVideo, useAction } from './client';
import { go } from './feedback-store';
import type { LatLng } from './LeafletMap';
import { LocationPicker } from './LocationPicker';
import { ReportCard } from './ReportCard';
import { StreetField } from './StreetField';
import { Button, buttonVariants, CategoryIcon, Icon, Input, Notice, Textarea } from './ui';

interface Draft { photos: Blob[]; video: File | null; category: string; pos: LatLng | null; street: string; typed: boolean; text: string; severity: number; anon: boolean; id: string }
const blank = (): Draft => ({ photos: [], video: null, category: '', pos: null, street: '', typed: false, text: '', severity: 2, anon: false, id: crypto.randomUUID() });

function Thumb({ blob, onEdit, onRemove, labels }: { blob: Blob; onEdit: () => void; onRemove: () => void; labels: [string, string] }) {
  const [url, setUrl] = useState('');
  useEffect(() => { const u = URL.createObjectURL(blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [blob]);
  return (
    <li className="w-32 overflow-hidden rounded-lg border border-line bg-surface">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={url} alt="" className="h-24 w-full object-cover" />}
      <div className="flex"><button type="button" onClick={onEdit} className="min-h-11 flex-1 font-semibold text-brand-ink">{labels[0]}</button>
        <button type="button" onClick={onRemove} aria-label={labels[1]} className="grid size-11 place-items-center border-l border-line"><Icon name="trash" /></button></div>
    </li>
  );
}

export function ReportForm({ city, categories, locale, signedIn, ai, investment }: { city: City; categories: Category[]; locale: Locale; signedIn: boolean; ai: boolean; investment: string | null }) {
  const t = translator(locale), router = useRouter(), { busy, error, setError, doing } = useAction(locale);
  const key = `report:${city.slug}`;
  const [d, setD] = useState<Draft>(() => ({ ...blank(), id: '' })), [found, setFound] = useState<Draft | null>(null), [saved, setSaved] = useState(false);
  const seen = useRef(new Set<string>()), [dups, setDups] = useState<Report[]>([]), [ignore, setIgnore] = useState(false), [edit, setEdit] = useState<number | null>(null), [hint, setHint] = useState(false), [mapKey, setMapKey] = useState(0);
  const [target, setTarget] = useState<(LatLng & { n: number }) | null>(null), chosen = useRef<LatLng | null>(null);
  // Dacă utilizatorul mută harta departe de strada aleasă, numele se actualizează din nou după poziție.
  const moved = (pos: LatLng) => { const c = chosen.current, far = c && Math.hypot((pos.lat - c.lat) * 111_000, (pos.lng - c.lng) * 76_000) > 40; if (far) chosen.current = null; up(far ? { pos, typed: false } : { pos }); };
  const uploaded = useRef(new Map<Blob, string>());
  // Câmpul la care se referă eroarea: se colorează, apare mesajul lângă el și pagina derulează acolo.
  const wrong = !error ? null : error === t('e.CATEGORY') ? 'category' : error === t('e.LOCATION') || error === t('e.OUTSIDE_CITY') ? 'pos' : error === t('e.DESCRIPTION') || error === t('e.PERSONAL_DATA') ? 'text' : null;
  const up = (p: Partial<Draft>) => { setD((x) => ({ ...x, ...p })); setSaved(false); if (wrong && wrong in p) setError(''); };
  const showWrong = () => setTimeout(() => {
    const el = document.querySelector<HTMLElement>('[data-wrong]'); if (!el) return;
    el.scrollIntoView({ block: el.offsetHeight > innerHeight * 0.6 ? 'start' : 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); el.querySelector<HTMLElement>('textarea, input')?.focus({ preventScroll: true });
  }, 50);
  const fieldError = (k: typeof wrong) => wrong === k && <p id={`err-${k}`} role="alert" className="my-2 font-semibold text-danger">{error}</p>;

  useEffect(() => {
    setD((x) => ({ ...x, id: crypto.randomUUID() }));
    draftGet<Draft>(key).then((x) => { if (!x) return; if (new URLSearchParams(location.search).has('continua')) { setD(x); setMapKey((k) => k + 1); } else setFound(x); });
    locate().then((pos) => { setD((x) => (x.pos ? x : { ...x, pos })); setMapKey((k) => k + 1); }, () => {});
  }, [key]);

  // Stradă din coordonate + verificare duplicate, după ce utilizatorul se oprește din mutat harta.
  useEffect(() => {
    if (!d.pos) return;
    const { lat, lng } = d.pos, h = setTimeout(async () => {
      const res = await fetch(`/api/geocode?${new URLSearchParams({ lat: String(lat), lng: String(lng), city: city.name })}`).then((r) => (r.ok ? r.json() : []), () => []);
      if (res[0]?.street) setD((x) => (x.typed ? x : { ...x, street: res[0].street }));
    }, 900);
    return () => clearTimeout(h);
  }, [d.pos, city.name]);
  useEffect(() => {
    if (!d.pos || !d.category) return setDups([]);
    const { lat, lng } = d.pos, h = setTimeout(() => call<Report[]>('find_duplicates', { p_city: city.id, p_category: d.category, p_lat: lat, p_lng: lng, p_description: d.text || null }).then((x) => { setDups(x); if (x.some((r) => !seen.current.has(r.id))) setIgnore(false); x.forEach((r) => seen.current.add(r.id)); }, () => {}), 700);
    return () => clearTimeout(h);
  }, [d.pos, d.category, d.text, city.id]);

  const addPhotos = (files: FileList | null) => doing('op.photoPrep')(async () => {
    const next = await Promise.all([...(files ?? [])].slice(0, 6 - d.photos.length).map((f) => compress(f)));
    up({ photos: [...d.photos, ...next] });
  });
  const suggest = () => doing('op.ai')(async () => {
    const f = new FormData(); f.set('file', d.photos[0]!, 'f.jpg'); f.set('locale', locale);
    const s = await post<{ category: string | null; description: string } | null>('/api/ai/suggest', f);
    if (s) { up({ category: s.category ?? d.category, text: d.text || s.description }); setHint(true); }
  });
  const publish = () => {
    if (!d.category) return setError(t('e.CATEGORY'));
    if (!d.pos) return setError(t('e.LOCATION'));
    if (d.text.trim().length < 5) return setError(t('e.DESCRIPTION'));
    return doing(signedIn ? 'op.report' : undefined, signedIn ? 'ok.report' : undefined)(async () => {
      if (!signedIn) { await draftSet(key, d); go(router, `/autentificare?next=${encodeURIComponent(`/${city.slug}/raporteaza?continua=1${investment ? `&investitie=${investment}` : ''}`)}`); return; }
      const send = async (b: Blob, fn: () => Promise<string>) => { const had = uploaded.current.get(b); if (had) return had; const p = await fn(); uploaded.current.set(b, p); return p; };
      const images = await Promise.all(d.photos.map((b) => send(b, () => uploadImage(b))));
      const videos = d.video ? [await send(d.video, () => uploadVideo(d.video!))] : [];
      const r = await call<Report>('create_report', { p_city: city.id, p_category: d.category, p_description: d.text, p_lat: d.pos!.lat, p_lng: d.pos!.lng, p_street: d.street || null, p_severity: d.severity, p_anonymous: d.anon, p_images: images, p_videos: videos, p_client_id: d.id, p_investment: investment });
      void fetch(`/api/reports/${r.public_id}/published`, { method: 'POST', keepalive: true }).catch(() => {});   // dacă eșuează, anunțul pleacă la rularea zilnică
      await draftDelete(key);
      go(router, `${reportPath(city.slug, r)}?nou=1`);
    });
  };
  const same = (r: Report) => doing('op.vote', 'ok.confirm')(async () => {
    const full = await call<{ my_votes: string[] }>('get_report', { p_public_id: r.public_id });
    if (!full.my_votes.includes('confirm')) await call('toggle_vote', { p_report: r.id, p_kind: 'confirm' });
    go(router, reportPath(city.slug, r));
  });
  const danger = categories.find((c) => c.key === d.category)?.is_danger;
  const pickBtn = cn(buttonVariants({ variant: 'outline' }), 'cursor-pointer has-focus-visible:outline-3');

  return (
    <form method="post" className="space-y-7" onSubmit={(e) => { e.preventDefault(); void Promise.resolve(publish()).then(showWrong); }}>
      {found && <Notice><span className="flex flex-wrap items-center justify-between gap-2">{t('f.draftFound')}<span className="flex gap-2"><Button size="sm" onClick={() => { setD(found); setFound(null); setMapKey((k) => k + 1); }}>{t('f.continue')}</Button><Button size="sm" variant="ghost" onClick={() => { draftDelete(key); setFound(null); }}>{t('common.delete')}</Button></span></span></Notice>}
      <div>
        <label className={cn(buttonVariants(), 'w-full min-h-28 flex-col text-xl font-display has-focus-visible:outline-3')}>
          <Icon name="camera" className="size-10" />{t('f.photo')}
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} />
        </label>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <label className={pickBtn}><Icon name="image" />{t('f.gallery')}<input type="file" accept="image/*" multiple className="sr-only" data-testid="gallery" onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} /></label>
          <label className={pickBtn}><Icon name={d.video ? 'check' : 'video-camera'} />{t('f.video')}<input type="file" accept="video/mp4,video/quicktime" className="sr-only" onChange={(e) => up({ video: e.target.files?.[0] ?? null })} /></label>
        </div>
        {d.photos.length > 0 && <ul className="mt-3 flex flex-wrap gap-2">{d.photos.map((b, i) => <Thumb key={i} blob={b} labels={[t('f.blur'), t('common.delete')]} onEdit={() => setEdit(i)} onRemove={() => up({ photos: d.photos.filter((_, j) => j !== i) })} />)}</ul>}
        <p className="mt-2 text-muted">{t('f.photoHelp')}</p>
        {ai && signedIn && d.photos.length > 0 && <Button variant="ghost" onClick={suggest} disabled={busy}><Icon name="sparkle" />{t('f.askAi')}</Button>}
        {hint && <Notice>{t('f.suggest')}</Notice>}
      </div>
      {edit !== null && d.photos[edit] && <BlurEditor locale={locale} blob={d.photos[edit]} onDone={(b) => { up({ photos: d.photos.map((x, i) => (i === edit ? b : x)) }); setEdit(null); }} />}

      <fieldset className="scroll-mt-20" data-wrong={wrong === 'category' || undefined} aria-describedby={wrong === 'category' ? 'err-category' : undefined}>
        <legend className={cn('font-display font-semibold text-xl mb-2', wrong === 'category' && 'text-danger')}>{t('f.category')}</legend>
        {fieldError('category')}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {categories.filter((c) => !c.is_proposal).map((c) => (
            <label key={c.key} className={cn('flex min-h-14 cursor-pointer items-center gap-1.5 rounded-lg border-2 bg-surface px-2 py-2 leading-tight sm:gap-2 sm:px-3 has-focus-visible:outline-3', d.category === c.key ? 'border-brand-ink bg-sunken text-brand-ink' : wrong === 'category' ? 'border-danger' : 'border-line')}>
              <input type="radio" name="category" value={c.key} checked={d.category === c.key} onChange={() => up({ category: c.key })} className="sr-only" />
              <CategoryIcon name={c.icon} className="size-6 shrink-0" /><span className="min-w-0 hyphens-auto wrap-break-word max-sm:text-[0.9rem]">{pick(locale, c.name_ro, c.name_hu)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {danger && <Notice tone="error">{t('danger.112')} <a href="tel:112" className="underline">{t('danger.call')}</a></Notice>}

      <div className="scroll-mt-20" data-wrong={wrong === 'pos' || undefined}>
        <h2 className={cn('mb-2', wrong === 'pos' && 'text-danger')}>{t('f.where')}</h2>
        <div className={cn(wrong === 'pos' && 'rounded-lg outline-3 outline-offset-2 outline-danger')}><LocationPicker key={mapKey} city={city} value={d.pos} onChange={moved} target={target} locale={locale} /></div>
        {fieldError('pos')}
        <StreetField city={city} value={d.street} locale={locale} onType={(street) => { chosen.current = null; up({ street, typed: street !== '' }); }}
          onPick={(s, keepText) => { const pos = { lat: s.lat, lng: s.lng }; chosen.current = pos; setTarget({ ...pos, n: Date.now() }); up({ pos, typed: true, ...(keepText ? {} : { street: s.name }) }); }} />
      </div>
      {dups.length > 0 && !ignore && (
        <div className="rise rounded-lg border-2 border-brand-ink p-3">
          <h2>{t('f.dupTitle')}</h2><p className="mt-1 mb-3">{t('f.dupHelp')}</p>
          <ul className="space-y-3">{dups.map((r) => <li key={r.id}><ReportCard r={r} city={city.slug} locale={locale} /><Button className="mt-2 w-full" disabled={busy} onClick={() => same(r)}><Icon name="check" />{t('f.dupConfirm')}</Button></li>)}</ul>
          <Button variant="ghost" className="mt-2 w-full" onClick={() => setIgnore(true)}>{t('f.dupNew')}</Button>
        </div>
      )}
      <div className="space-y-4">
        <div data-wrong={wrong === 'text' || undefined}><label className="block"><span className={cn('font-display font-semibold text-xl', wrong === 'text' && 'text-danger')}>{t('f.describe')}</span><Textarea className="mt-2" aria-invalid={wrong === 'text' || undefined} aria-describedby={wrong === 'text' ? 'err-text' : undefined} value={d.text} maxLength={1000} placeholder={t('f.describePh')} onChange={(e) => up({ text: e.target.value })} /></label>{fieldError('text')}</div>
        <fieldset><legend className="font-semibold mb-1">{t('filter.severity')}</legend><div className="grid grid-cols-3 gap-2">{([1, 2, 3] as const).map((s) => (
          <label key={s} className={cn('grid min-h-12 cursor-pointer place-items-center rounded-lg border-2 bg-surface has-focus-visible:outline-3', d.severity === s ? 'border-brand-ink bg-sunken text-brand-ink' : 'border-line')}><input type="radio" name="severity" className="sr-only" checked={d.severity === s} onChange={() => up({ severity: s })} />{t(`severity.${s}`)}</label>))}</div></fieldset>
        <label className="flex min-h-12 items-center gap-3"><input type="checkbox" className="size-6 accent-(--brand)" checked={d.anon} onChange={(e) => up({ anon: e.target.checked })} />{t('f.anon')}</label>
      </div>
      {error && !wrong && <Notice tone="error">{error}</Notice>}
      <div className="space-y-2">
        <Button type="submit" disabled={busy} className="w-full min-h-16 text-xl font-display">{t(signedIn ? 'f.publish' : 'f.loginFirst')}</Button>
        <Button variant="ghost" className="w-full" onClick={async () => { await draftSet(key, d); setSaved(true); }}>{t(saved ? 'f.draftSaved' : 'f.draft')}</Button>
      </div>
    </form>
  );
}
