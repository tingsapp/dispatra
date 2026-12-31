import type { ComponentProps } from 'react';
import { cn } from '../../lib/utils';
import { STATUS_TONES } from '../ui/StatusBadge';

const TONES = STATUS_TONES;

/** Compact metadata inside Monitor menus; status text stays readable on one line. */
export function MonitorBadge({ tone = 'neutral', className, ...props }: ComponentProps<'span'> & { tone?: keyof typeof TONES }) {
  return <span {...props} className={cn('app-map-badge', TONES[tone], className)} />;
}
