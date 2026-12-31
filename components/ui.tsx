import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps, ReactNode } from 'react';
import { CATEGORY_ICONS, UI_ICONS, type IconName } from '@/lib/icons';
import { count, translator, type Locale } from '@/lib/i18n/messages';
import { STATUS_STYLE, type Status } from '@/lib/types';
import { cn } from '@/lib/util';

/** Structură și API compatibile shadcn/ui: cva + clase Tailwind, componente deținute de proiect. */
export function Icon({ name, className }: { name: IconName; className?: string }) {
  return <svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" className={cn('size-5 shrink-0', className)} dangerouslySetInnerHTML={{ __html: UI_ICONS[name] }} />;
}
export function CategoryIcon({ name, className }: { name: string; className?: string }) {
  return <svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" className={cn('size-5 shrink-0', className)} dangerouslySetInnerHTML={{ __html: CATEGORY_ICONS[name] ?? CATEGORY_ICONS.warning! }} />;
}
export const buttonVariants = cva('inline-flex items-center justify-center gap-2 rounded-lg font-semibold text-center transition-colors min-h-12 px-4 py-2 leading-tight', {
  variants: {
    variant: {
      default: 'bg-brand text-on-brand hover:brightness-110',
      outline: 'border-2 border-line bg-surface text-ink hover:border-brand-ink',
      on: 'border-2 border-brand-ink bg-surface text-brand-ink',
      ghost: 'text-brand-ink hover:bg-sunken',
      danger: 'border-2 border-danger text-danger bg-surface',
    },
    size: { default: '', sm: 'min-h-11 px-3 text-[.95rem]', icon: 'size-12 p-0' },
  },
  defaultVariants: { variant: 'default', size: 'default' },
});
export function Button({ className, variant, size, ...p }: ComponentProps<'button'> & VariantProps<typeof buttonVariants>) {
  return <button type="button" {...p} className={cn(buttonVariants({ variant, size }), className)} />;
}
const control = 'w-full rounded-lg border-2 border-line bg-surface text-ink px-3 min-h-12 placeholder:text-muted focus:border-brand-ink aria-invalid:border-danger aria-invalid:focus:border-danger aria-invalid:outline-danger';
export const Input = ({ className, ...p }: ComponentProps<'input'>) => <input {...p} className={cn(control, className)} />;
export const Textarea = ({ className, ...p }: ComponentProps<'textarea'>) => <textarea rows={3} {...p} className={cn(control, 'py-2', className)} />;
export const Select = ({ className, ...p }: ComponentProps<'select'>) => <select {...p} className={cn(control, className)} />;
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="block"><span className="font-semibold">{label}</span>{hint && <span className="text-muted"> ({hint})</span>}<span className="mt-1 block">{children}</span></label>;
}
export const Card = ({ className, ...p }: ComponentProps<'section'>) => <section {...p} className={cn('rounded-lg bg-surface border border-line p-4', className)} />;
export const Notice = ({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'error' }) =>
  <p role={tone === 'error' ? 'alert' : 'status'} className={cn('rounded-lg px-3 py-2 border-2', tone === 'error' ? 'border-danger text-danger bg-surface font-semibold' : 'border-line bg-sunken')}>{children}</p>;

export function StatusBadge({ status, locale }: { status: Status; locale: Locale }) {
  const s = STATUS_STYLE[status];
  return <span className="inline-block rounded px-2 py-0.5 font-semibold text-[.9rem] leading-snug" style={{ background: s.bg, color: s.on }}>{translator(locale)(`status.${status}`)}</span>;
}
export function Borna({ days, status, icon, locale, large, caption }: { days: number; status: Status; icon: string; locale: Locale; large?: boolean; caption: string }) {
  const s = STATUS_STYLE[status], t = translator(locale), unit = t(days === 1 ? 'day.one' : 'day.many');
  return (
    <span className={cn('borna', large && 'borna-lg')} style={{ '--cap': s.bg, '--cap-on': s.on } as React.CSSProperties}>
      <span className="borna-cap"><CategoryIcon name={icon} className={large ? 'size-7' : 'size-5'} /></span>
      <span aria-hidden="true" className="borna-num">{days}</span><span aria-hidden="true" className="borna-unit">{unit}</span>
      <span className="sr-only">{count(locale, days, 'day.one', 'day.many')} {caption}</span>
    </span>
  );
}
