'use client';
import type { VariantProps } from 'class-variance-authority';
import { useState, type ComponentProps } from 'react';
import { cn } from '@/lib/util';
import { armButton, type Wait } from './feedback-store';
import { buttonVariants } from './variants';

export const Spinner = ({ className }: { className?: string }) => <span aria-hidden="true" className={cn('spinner', className)} />;
/**
 * Butonul folosit peste tot. Cât timp acțiunea pornită din el este în curs (prin useAction sau pentru că onClick întoarce o promisiune),
 * se blochează singur și arată un rotitor; butoanele mari arată și mesajul operațiunii.
 */
export function Button({ className, variant, size, onClick, disabled, children, ...p }: Omit<ComponentProps<'button'>, 'onClick'> & VariantProps<typeof buttonVariants> & { onClick?: (e: Parameters<NonNullable<ComponentProps<'button'>["onClick"]>>[0]) => unknown }) {
  const [wait, setWait] = useState<Wait>(null), compact = size === 'sm' || size === 'icon';
  return <button type="button" {...p} disabled={disabled || wait !== null} aria-busy={wait !== null || undefined} className={cn(buttonVariants({ variant, size }), className)} onClick={(e) => {
    armButton(setWait, compact); const r = onClick?.(e);
    if (r instanceof Promise) { setWait((w) => w ?? true); r.finally(() => setWait(null)).catch(() => {}); }
  }}>
    {wait === null ? children : typeof wait === 'string' && !compact ? <><Spinner />{wait}</> : <><span className="invisible contents">{children}</span><Spinner className="absolute" /></>}
  </button>;
}
