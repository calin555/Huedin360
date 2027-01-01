'use client';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { translator, type Locale } from '@/lib/i18n/messages';
import { Spinner } from './Button';
import { calm, dismiss, endNav, haptic, startNav, usePendingNav, useToasts } from './feedback-store';
import { PageSkeleton } from './Skeleton';
import { Icon } from './ui';

const PRESS = '.btn, .tap, button, label:has(> input.sr-only)';
const target = (e: Event) => { const el = (e.target as Element | null)?.closest?.<HTMLElement>(PRESS); return el && !(el as HTMLButtonElement).disabled ? el : null; };

/** Ascultă o singură dată, la nivel de document: orice buton, actual sau viitor, primește apăsarea, unda și vibrația. */
function usePressEffects() {
  useEffect(() => {
    let held: HTMLElement | null = null, at = 0;
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return; const el = target(e); if (!el) return;
      held = el; at = performance.now(); el.dataset.press = '';
      if (calm()) return;
      const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, far = Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y));
      try { el.animate([{ clipPath: `circle(4px at ${x}px ${y}px)`, opacity: 0.2 }, { clipPath: `circle(${far}px at ${x}px ${y}px)`, opacity: 0.12, offset: 0.7 }, { clipPath: `circle(${far}px at ${x}px ${y}px)`, opacity: 0 }], { duration: 250, easing: 'ease-out', pseudoElement: '::after' }); } catch { /* browser vechi: rămâne doar apăsarea */ }
    };
    const up = () => { const el = held; held = null; if (el) setTimeout(() => { delete el.dataset.press; }, Math.max(0, 110 - (performance.now() - at))); };
    const click = (e: MouseEvent) => {
      if (target(e)) haptic(8);
      const a = (e.target as Element | null)?.closest?.('a');
      if (!a?.href || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.hasAttribute('download') || (a.target && a.target !== '_self')) return;
      if (a.origin === location.origin && !/^\/(api|auth)\//.test(a.pathname)) startNav(a.href);
    };
    document.addEventListener('pointerdown', down, { passive: true }); for (const n of ['pointerup', 'pointercancel', 'dragend'] as const) document.addEventListener(n, up); document.addEventListener('click', click, true); addEventListener('pageshow', endNav);
    return () => { document.removeEventListener('pointerdown', down); for (const n of ['pointerup', 'pointercancel', 'dragend'] as const) document.removeEventListener(n, up); document.removeEventListener('click', click, true); removeEventListener('pageshow', endNav); };
  }, []);
}
function NavEnd() { const path = usePathname(), q = useSearchParams().toString(); useEffect(endNav, [path, q]); return null; }
/** Bara de progres apare imediat. Scheletul, abia dacă pagina nu a venit în 100 ms, ca navigările rapide să nu clipească. */
function NavPending({ locale }: { locale: Locale }) {
  const nav = usePendingNav(), [box, setBox] = useState<React.CSSProperties | null>(null), path = nav?.page ? nav.path : null;
  useEffect(() => {
    if (!path) return setBox(null);
    const h = setTimeout(() => { const r = document.getElementById('main')?.getBoundingClientRect(); setBox(r ? { top: Math.max(0, r.top), left: path.startsWith('/admin') ? r.left : 0 } : null); }, 100);
    return () => clearTimeout(h);
  }, [path]);
  if (!nav) return null;
  return <><div aria-hidden="true" className="nav-progress" />{path && box && <div role="status" className="skeleton-in fixed right-0 bottom-0 z-[25] overflow-hidden bg-bg" style={box}><span className="sr-only">{translator(locale)('common.loading')}</span><PageSkeleton path={path} /></div>}</>;
}
export const AnimatedCheck = () => <svg viewBox="0 0 24 24" aria-hidden="true" className="check-draw size-7 shrink-0"><circle cx="12" cy="12" r="11" /><path d="M7 12.5l3.4 3.4L17 9" /></svg>;
function Toaster({ locale }: { locale: Locale }) {
  const list = useToasts(), t = translator(locale);
  return <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[calc(4rem+env(safe-area-inset-top))] z-50 mx-auto flex max-w-md flex-col gap-2 px-3">{list.map((x) => (
    <div key={x.id} data-toast={x.tone} className="toast pointer-events-auto flex items-center gap-3 rounded-xl border border-line bg-surface py-1.5 pl-3 pr-1.5 font-semibold shadow-lg">
      {x.tone === 'wait' ? <Spinner className="size-6 text-brand-ink" /> : x.tone === 'ok' ? <AnimatedCheck /> : <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-danger font-display text-lg font-extrabold text-surface">!</span>}
      <p className="min-w-0 flex-1 py-1.5 leading-snug">{x.text}</p>
      {x.tone !== 'wait' && <button type="button" aria-label={t('common.close')} className="grid size-11 shrink-0 place-items-center rounded-lg text-muted" onClick={() => dismiss(x.id)}><Icon name="x" /></button>}
    </div>))}</div>;
}
export function Feedback({ locale }: { locale: Locale }) {
  usePressEffects();
  return <><Suspense><NavEnd /></Suspense><NavPending locale={locale} /><Toaster locale={locale} /></>;
}
