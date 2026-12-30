'use client';
import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { errorKey, translator, type Locale } from '@/lib/i18n/messages';
import { browserClient } from '@/lib/supabase/browser';

/** Rulează o acțiune cu stare de așteptare și mesaj de eroare tradus. La lipsa sesiunii duce la autentificare. */
export function useAction(locale: Locale) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), router = useRouter();
  const run = useCallback(async <R,>(fn: () => Promise<R>): Promise<R | undefined> => {
    setBusy(true); setError('');
    try { return await fn(); }
    catch (e) {
      const msg = (e as { message?: string }).message ?? '';
      const key = /permission denied|JWT/.test(msg) ? 'e.AUTH' : errorKey(msg);
      if (key === 'e.AUTH') router.push(`/autentificare?next=${encodeURIComponent(location.pathname + location.search)}`);
      setError(translator(locale)(key));
    } finally { setBusy(false); }
  }, [locale, router]);
  return { busy, error, run, setError };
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
export const locate = () => new Promise<{ lat: number; lng: number }>((ok, no) => {
  if (!navigator.geolocation) return no(new Error('gps'));
  navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude }), no, { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 });
});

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
