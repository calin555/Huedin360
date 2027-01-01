import { useSyncExternalStore } from 'react';

/** Stare globală, fără context: orice componentă poate anunța o operațiune, iar Feedback.tsx o afișează. */
export type Wait = string | true | null;
export type Tone = 'wait' | 'ok' | 'error';
export interface Toast { id: number; tone: Tone; text: string }

function store<V>(init: V) {
  let v = init; const subs = new Set<() => void>();
  return { get: () => v, set: (n: V) => { v = n; subs.forEach((f) => f()); }, sub: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; } };
}
const toasts = store<Toast[]>([]), nav = store<{ path: string; page: boolean } | null>(null), none: Toast[] = [];
export const useToasts = () => useSyncExternalStore(toasts.sub, toasts.get, () => none);
export const usePendingNav = () => useSyncExternalStore(nav.sub, nav.get, () => null);

let seq = 0; const timers = new Map<number, ReturnType<typeof setTimeout>>();
export const dismiss = (id: number) => { clearTimeout(timers.get(id)); timers.delete(id); toasts.set(toasts.get().filter((x) => x.id !== id)); };
export function toast(tone: Tone, text: string, id = ++seq) {
  const next = { id, tone, text }, all = toasts.get(); clearTimeout(timers.get(id));
  toasts.set(all.some((x) => x.id === id) ? all.map((x) => (x.id === id ? next : x)) : [...all.filter((x) => x.tone === 'wait'), next].slice(-3));
  if (tone !== 'wait') { timers.set(id, setTimeout(() => dismiss(id), tone === 'error' ? 7000 : 3500)); haptic(tone === 'ok' ? [12, 50, 20] : [35, 45, 35]); }
  return id;
}
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Android și unele browsere mobile. Pe iPhone, Safari nu oferă vibrația site-urilor. */
export const haptic = (p: number | number[]) => { try { if (matchMedia('(pointer: coarse)').matches && !calm()) navigator.vibrate?.(p); } catch { /* indisponibil */ } };

// Butonul apăsat chiar acum. Operațiunea pornită în același eveniment îl preia; apoi se uită.
let armed: { set: (w: Wait) => void; compact: boolean } | null = null;
export const armButton = (set: (w: Wait) => void, compact: boolean) => { const mine = { set, compact }; armed = mine; setTimeout(() => { if (armed === mine) armed = null; }, 0); };
/** Începe o operațiune: rotitor pe butonul apăsat, mesaj în buton sau sus pe ecran. `ok` se cheamă numai după răspunsul serverului. */
export function beginOp(wait?: string) {
  const b = armed; armed = null; b?.set(wait ?? true);
  let id = wait && (!b || b.compact) ? toast('wait', wait) : undefined;
  return {
    ok: (text?: string) => { b?.set(null); if (text) toast('ok', text, id); else if (id) dismiss(id); id = undefined; },
    fail: (text: string) => { b?.set(null); if (b || wait) toast('error', text, id); else if (id) dismiss(id); id = undefined; },
  };
}

let guard: ReturnType<typeof setTimeout>;
/** Navigare începută: bara de progres imediat, scheletul paginii dacă răspunsul întârzie. */
export function startNav(href: string) {
  const u = new URL(href, location.href); if (u.origin !== location.origin) return;
  const page = u.pathname !== location.pathname; if (!page && u.search === location.search) return;
  nav.set({ path: u.pathname, page }); clearTimeout(guard); guard = setTimeout(endNav, 15_000);
}
export const endNav = () => { clearTimeout(guard); if (nav.get()) nav.set(null); };
export const go = (router: { push: (u: string) => void }, href: string) => { startNav(href); router.push(href); };
