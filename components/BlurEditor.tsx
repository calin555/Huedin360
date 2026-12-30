'use client';
import { useEffect, useRef } from 'react';
import { translator, type Locale } from '@/lib/i18n/messages';
import { Button } from './ui';

/** Estompare manuală, pe dispozitiv: originalul neestompat nu ajunge niciodată pe server. */
export function BlurEditor({ blob, onDone, locale }: { blob: Blob; onDone: (b: Blob) => void; locale: Locale }) {
  const t = translator(locale), ref = useRef<HTMLCanvasElement>(null), dlg = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dlg.current?.showModal();
    createImageBitmap(blob).then((b) => { const c = ref.current; if (!c) return; c.width = b.width; c.height = b.height; c.getContext('2d')!.drawImage(b, 0, 0); });
  }, [blob]);
  const hit = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = e.currentTarget, r = c.getBoundingClientRect(), g = c.getContext('2d')!, k = c.width / r.width;
    const s = Math.round(Math.max(c.width, c.height) / 14), x = Math.round((e.clientX - r.left) * k - s / 2), y = Math.round((e.clientY - r.top) * k - s / 2);
    const tiny = document.createElement('canvas'); tiny.width = tiny.height = 4;   // 4×4 pixeli: ireversibil
    tiny.getContext('2d')!.drawImage(c, x, y, s, s, 0, 0, 4, 4);
    g.imageSmoothingEnabled = false; g.drawImage(tiny, 0, 0, 4, 4, x, y, s, s);
  };
  const done = () => ref.current?.toBlob((b) => onDone(b ?? blob), 'image/jpeg', 0.85);
  return (
    <dialog ref={dlg} onCancel={() => onDone(blob)} className="m-auto w-[min(96vw,42rem)] rounded-lg bg-surface text-ink p-3 backdrop:bg-black/60">
      <p className="mb-2">{t('f.blurHelp')}</p>
      <canvas ref={ref} onPointerDown={hit} onPointerMove={(e) => e.buttons && hit(e)} className="mx-auto max-h-[65vh] max-w-full touch-none rounded" />
      <Button className="mt-3 w-full" onClick={done}>{t('f.done')}</Button>
    </dialog>
  );
}
