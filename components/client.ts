'use client';
import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { errorKey, translator, type Locale, type MsgKey } from '@/lib/i18n/messages';
import { browserClient } from '@/lib/supabase/browser';
import { beginOp, go } from './feedback-store';

/** Ce se spune cât timp operațiunea rulează și după ce serverul a confirmat-o. `ok` poate depinde de răspuns. */
export interface Say<R = unknown> { wait?: MsgKey; ok?: MsgKey | ((r: R) => MsgKey | undefined) }
/**
 * Rulează o acțiune cu stare de așteptare și mesaj de eroare tradus. La lipsa sesiunii duce la autentificare.
 * `doing('op.report', 'ok.report')(fn)` anunță și operațiunea; `run(fn)` rămâne pentru încărcări de fundal.
 * Confirmarea apare numai după ce `fn` s-a încheiat fără eroare, deci după răspunsul serverului.
 */
export function useAction(locale: Locale) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), router = useRouter();
  const run = useCallback(async <R,>(fn: () => Promise<R>, say?: Say<R>): Promise<R | undefined> => {
    const t = translator(locale), op = beginOp(say?.wait && t(say.wait));
    setBusy(true); setError('');
    try { const r = await fn(), k = typeof say?.ok === 'function' ? say.ok(r) : say?.ok; op.ok(k && t(k)); return r; }
    catch (e) {
      const msg = (e as { message?: string }).message ?? '';
      const key = /permission denied|JWT/.test(msg) ? 'e.AUTH' : !navigator.onLine || /Failed to fetch|NetworkError|Load failed/i.test(msg) ? 'e.OFFLINE' : errorKey(msg);
      if (key === 'e.AUTH') go(router, `/autentificare?next=${encodeURIComponent(location.pathname + location.search)}`);
      setError(t(key)); op.fail(t(key));
    } finally { setBusy(false); }
  }, [locale, router]);
  const doing = <R,>(wait?: MsgKey, ok?: Say<R>['ok']) => <Q extends R>(fn: () => Promise<Q>) => run<Q>(fn, { wait, ok });
  return { busy, error, run, doing, setError };
}
export async function call<R>(name: string, args: Record<string, unknown> = {}): Promise<R> {
  const { data, error } = await browserClient().rpc(name, args);
  if (error) throw error;
  return data as R;
}
export async function post<R>(url: string, body: unknown, method = 'POST'): Promise<R> {
  const form = body instanceof FormData;
  const res = await fetch(url, { method, body: form ? body : JSON.stringify(body), headers: form ? undefined : { 'Content-Type': 'application/json' } });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error ?? 'H360:GENERIC');
  return json as R;
}
/** Compresie în browser: rezoluție maximă 1600 px, JPEG. Serverul re-encodează oricum. */
export async function compress(file: Blob, max = 1600): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  if (!bmp) throw new Error('H360:FILE_TYPE');
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('H360:FILE_TYPE'))), 'image/jpeg', 0.82));
}
export async function uploadImage(blob: Blob) {
  const f = new FormData(); f.set('file', blob, 'foto.jpg');
  return (await post<{ path: string }>('/api/upload/image', f)).path;
}
export async function uploadVideo(file: File) {
  if (file.size > 30_000_000) throw new Error('H360:FILE_SIZE');
  const { path, token } = await post<{ path: string; token: string }>('/api/upload/video', {});
  const { error } = await browserClient().storage.from('quarantine').uploadToSignedUrl(path, token, file, { contentType: file.type || 'video/mp4' });
  if (error) throw new Error('H360:MEDIA');
  return (await post<{ path: string }>('/api/upload/video', { path }, 'PUT')).path;
}
/** Întâi GPS precis; dacă nu răspunde (în clădiri, semnal slab), poziția aproximativă din rețea. Refuzul utilizatorului nu se reîncearcă. */
export const locate = async () => {
  if (!navigator.geolocation) throw Object.assign(new Error('gps'), { code: 2 });
  const get = (o: PositionOptions) => new Promise<{ lat: number; lng: number }>((ok, no) => navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude }), no, o));
  try { return await get({ enableHighAccuracy: true, timeout: 8_000, maximumAge: 60_000 }); }
  catch (e) { if ((e as { code?: number }).code === 1) throw e; return get({ enableHighAccuracy: false, timeout: 12_000, maximumAge: 600_000 }); }
};
/** Mesajul spune ce e de făcut: altă cauză, alt remediu. */
export const locateError = (e: unknown): MsgKey => (/FBAN|FBAV|Instagram|TikTok|musical_ly|Bytedance|; wv\)/i.test(navigator.userAgent) ? 'map.gpsInApp' : (e as { code?: number })?.code === 1 ? 'map.gpsDenied' : 'map.noGps');

// Draft local, cu tot cu fotografii.
const db = () => new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('huedin360', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('drafts'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function store<R>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<R>): Promise<R | undefined> {
  try { const d = await db(); return await new Promise((ok, no) => { const q = fn(d.transaction('drafts', mode).objectStore('drafts')); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); }
  catch { return undefined; }
}
export const draftGet = <D,>(key: string) => store<D>('readonly', (s) => s.get(key));
export const draftSet = (key: string, v: unknown) => store('readwrite', (s) => s.put(v, key));
export const draftDelete = (key: string) => store('readwrite', (s) => s.delete(key));
