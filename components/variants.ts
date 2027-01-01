import { cva } from 'class-variance-authority';

/** `btn` aduce comportamentul comun din globals.css și Feedback.tsx: umbră la hover, apăsare la 96%, undă, vibrație. Îl primesc și linkurile care arată ca butoane. */
export const buttonVariants = cva('btn inline-flex items-center justify-center gap-2 rounded-lg font-semibold text-center min-h-12 px-4 py-2 leading-tight', {
  variants: {
    variant: {
      default: 'bg-brand text-on-brand',
      outline: 'border-2 border-line bg-surface text-ink hover:border-brand-ink',
      on: 'border-2 border-brand-ink bg-surface text-brand-ink',
      ghost: 'btn-flat text-brand-ink hover:bg-sunken',
      danger: 'border-2 border-danger text-danger bg-surface',
    },
    size: { default: '', sm: 'min-h-11 px-3 text-[.95rem]', icon: 'size-12 p-0' },
  },
  defaultVariants: { variant: 'default', size: 'default' },
});
