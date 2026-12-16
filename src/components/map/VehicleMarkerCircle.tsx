import { Truck } from 'lucide-react';
import type { ReactNode } from 'react';
import { DriverAvatar } from '../DriverAvatar';
import { MAP_MARKER_SHADOW } from './StopMarkerCircle';

/** Shared vehicle glyph for operational maps: the attached driver's avatar ringed in black, or a compact accent-blue
 *  circle with a centered truck when no driver is attached. */
export function VehicleMarkerCircle({ heading, badge, driver, className = '' }: { heading?: number; badge?: ReactNode;
  driver?: { name: string; avatar?: string | null }; className?: string }) {
  const badgeNode = badge != null && <span className="absolute -right-2 -top-2 grid h-4 min-w-4 place-items-center rounded-full border border-white bg-slate-900 px-1 text-[9px] font-bold leading-none text-white" aria-hidden="true">{badge}</span>;
  if (driver) return <div className={`relative size-8 rounded-full ring-2 ring-neutral-900 ${MAP_MARKER_SHADOW} ${className}`}>
    <DriverAvatar name={driver.name} avatar={driver.avatar} alt="" className="size-full rounded-full object-cover text-xs" />
    {badgeNode}
  </div>;
  return <div className={`relative grid size-7 place-items-center rounded-full border-[3px] border-white bg-app-accent text-white ${MAP_MARKER_SHADOW} ${className}`}>
    <Truck className="size-3.5" aria-hidden="true" style={heading == null ? undefined : { transform: `rotate(${heading - 90}deg)` }} />
    {badgeNode}
  </div>;
}
