import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useMap } from '@vis.gl/react-google-maps';
import { GoogleOverlayMarker } from './GoogleOverlayMarker';
import { VehicleMarkerCircle } from '../map/VehicleMarkerCircle';
import { MapMarkerLabel } from '../map/MapMarkerLabel';
import type { MapVehicle } from './mapLocations';
import { Popover, PopoverAnchor, PopoverContent } from '../ui/popover';
import type { Route } from '../../operations/api';
import type { Job } from '../../types';
import { RouteTimeline } from './RouteTimeline';
import { isActiveRoute } from './useRouteRoadPaths';

/** "P" marks a saved parking address instead of live GPS. */
export function VehicleMapGlyph({ live, vehicle }: { live: boolean; vehicle?: MapVehicle }) {
  return <VehicleMarkerCircle badge={live ? undefined : 'P'}
    driver={vehicle?.driverName ? { name: vehicle.driverName, avatar: vehicle.driverAvatar } : undefined} />;
}

/** Vehicle unit with its position source: live GPS, or the saved parking address used as an estimate. */
function VehicleHeading({ vehicle }: { vehicle: MapVehicle }) {
  const live = vehicle.source === 'GPS';
  return <div className="flex min-w-0 items-center gap-2">
    <strong className="truncate text-sm font-semibold text-slate-900">Vehicle {vehicle.label}</strong>
    <span className={`flex-none rounded-full px-1.5 py-px text-[10px] font-medium ${live ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}
      title={live ? 'Live GPS' : 'Saved parking location. Live GPS unavailable.'}>{live ? 'Live GPS' : 'Parking'}</span>
  </div>;
}

/** One marker per vehicle (vehicles sharing a yard sit side by side via their screen offset), with its active Route as a
 *  timeline of Orders in stop order. Hovering reports every Route of the vehicle; an open marker reports its active one. */
export function GoogleVehicleMarkers({ vehicles, onOpenVehicle, routes, jobs = [], timeZone, onSelectJob, onFocusRoutes, onHoverRoutes, focusVehicle }: { vehicles: MapVehicle[];
  onOpenVehicle?: (id: string) => void; routes?: Route[]; jobs?: Job[]; timeZone?: string; onSelectJob?: (jobNumber: string) => void;
  onFocusRoutes?: (ids: string[]) => void; onHoverRoutes?: (ids: string[]) => void; focusVehicle?: { id: string; key: number } | null }) {
  const map = useMap();
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { const listener = map?.addListener('click', () => setOpen(null)); return () => listener?.remove(); }, [map]);
  useEffect(() => { if (focusVehicle) setOpen(focusVehicle.id); }, [focusVehicle]);
  const routeOf = (vehicle: MapVehicle) => routes?.find(route => route.vehicle_id === vehicle.id && isActiveRoute(route));
  const focused = vehicles.find(vehicle => vehicle.id === open);
  const focusKey = focused ? routeOf(focused)?.id ?? '' : '';
  useEffect(() => { onFocusRoutes?.(focusKey ? [focusKey] : []); }, [focusKey, onFocusRoutes]);
  return <>{vehicles.map(vehicle => {
    const live = vehicle.source === 'GPS';
    const expanded = open === vehicle.id;
    const markerId = `map-vehicle-${vehicle.id}`;
    const route = routeOf(vehicle);
    return <Popover key={vehicle.id} open={expanded} onOpenChange={value => setOpen(value ? vehicle.id : null)}><GoogleOverlayMarker id={markerId} position={{ lat: vehicle.lat, lng: vehicle.lng }}
      label={`Vehicle ${vehicle.label}, ${live ? 'Live GPS' : 'Parking address'}`}
      expanded={expanded} zIndex={expanded ? 100 : 30} onSelect={() => setOpen(expanded ? null : vehicle.id)} onDismiss={() => setOpen(null)}
      onHoverChange={onHoverRoutes && (hovered => onHoverRoutes(hovered ? (routes ?? []).filter(item => item.vehicle_id === vehicle.id).map(item => item.id) : []))}
      className="group/marker relative rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
      <PopoverAnchor asChild><div style={vehicle.offset ? { transform: `translate(${vehicle.offset.x}px, ${vehicle.offset.y}px)` } : undefined}>
        <VehicleMapGlyph live={live} vehicle={vehicle} />
        <MapMarkerLabel title={vehicle.label} status={live ? 'Live GPS' : 'Parking'} tone={live ? 'live' : 'muted'}
          meta={vehicle.driverName ?? 'No driver attached'} detail={live ? undefined : vehicle.address} />
      </div></PopoverAnchor>
      <PopoverContent aria-label="Vehicle location details" side="top" collisionPadding={12} onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}
        onCloseAutoFocus={event => { event.preventDefault(); document.getElementById(markerId)?.focus(); }} className="max-h-[28rem] w-80 overflow-y-auto rounded-xl p-3">
        <div className="flex items-start justify-between gap-2">
          <VehicleHeading vehicle={vehicle} />
          <button type="button" aria-label="Close vehicle details" onClick={() => setOpen(null)} className="-mr-1 -mt-0.5 rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"><X className="size-4" /></button>
        </div>
        <section aria-label={`Vehicle ${vehicle.label}`}>
          <p className="mt-0.5 text-xs text-slate-600">{vehicle.driverName ?? 'No driver attached'}{vehicle.unavailable ? ' · Unavailable' : ''}</p>
          {vehicle.source === 'PARKING' && vehicle.address && <p className="mt-0.5 text-xs text-slate-500" title="Saved parking location. Live GPS unavailable.">{vehicle.address}</p>}
          {routes && <div className="mt-3 border-t border-slate-100 pt-2.5">{route
            ? <RouteTimeline route={route} jobs={jobs} timeZone={timeZone} onSelectJob={onSelectJob && (jobNumber => { setOpen(null); onSelectJob(jobNumber); })} />
            : <p className="text-xs text-slate-500">No orders assigned.</p>}</div>}
          {onOpenVehicle && <button type="button" className="mt-3 text-xs font-medium text-app-accent hover:underline" onClick={() => { setOpen(null); onOpenVehicle(vehicle.id); }}>View vehicle</button>}
        </section>
      </PopoverContent>
    </GoogleOverlayMarker></Popover>;
  })}</>;
}
