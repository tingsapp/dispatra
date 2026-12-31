import type { ComponentProps } from 'react';
import { cn } from '../../lib/utils';

/** Soft fill + readable text for each semantic tone; the label (never the colour alone) carries the meaning. */
export const STATUS_TONES = {
  neutral: 'bg-slate-100 text-slate-700',
  success: 'bg-app-success-soft text-app-success',
  warning: 'bg-app-warning-soft text-app-warning',
  danger: 'bg-app-danger-soft text-app-danger',
  info: 'bg-app-accent-soft text-app-info',
} as const;
const DOTS: Record<StatusTone, string> = { neutral: 'bg-slate-500', success: 'bg-app-success-dot', warning: 'bg-app-warning-dot', danger: 'bg-app-danger-dot', info: 'bg-app-accent' };
export type StatusTone = keyof typeof STATUS_TONES;

/** The one status chip for tables, lists and headers: 12px medium label in a pill, optional leading dot. */
export function StatusBadge({ tone = 'neutral', dot = false, className, children, ...props }: ComponentProps<'span'> & { tone?: StatusTone; dot?: boolean }) {
  return <span data-tone={tone} {...props} className={cn('inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium', STATUS_TONES[tone], className)}>
    {dot && <span aria-hidden="true" className={cn('size-1.5 shrink-0 rounded-full', DOTS[tone])} />}{children}
  </span>;
}
