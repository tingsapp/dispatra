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

/** Count badge for shared locations; "P" marks a saved parking address instead of live GPS. */
export function VehicleMapGlyph({ live, count }: { live: boolean; count: number }) {
  return <VehicleMarkerCircle badge={count > 1 ? count : live ? undefined : 'P'} />;
}

/** Vehicles sharing a yard use one marker; every vehicle remains reachable in its details, with its active Route as a
 *  timeline of Orders in stop order. An open marker reports its Routes so the map highlights their lines. */
export function GoogleVehicleMarkers({ vehicles, onOpenVehicle, routes, jobs = [], timeZone, onSelectJob, onFocusRoutes }: { vehicles: MapVehicle[];
  onOpenVehicle?: (id: string) => void; routes?: Route[]; jobs?: Job[]; timeZone?: string; onSelectJob?: (jobNumber: string) => void;
  onFocusRoutes?: (ids: string[]) => void }) {
  const map = useMap();
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { const listener = map?.addListener('click', () => setOpen(null)); return () => listener?.remove(); }, [map]);
  const routeOf = (vehicle: MapVehicle) => routes?.find(route => route.vehicle_id === vehicle.id && isActiveRoute(route));
  const focused = open ? vehicles.filter(vehicle => open.split('|').includes(vehicle.id)).flatMap(vehicle => routeOf(vehicle)?.id ?? []) : [];
  const focusKey = focused.join('|');
  useEffect(() => { onFocusRoutes?.(focusKey ? focusKey.split('|') : []); }, [focusKey, onFocusRoutes]);
  const groups = new Map<string, MapVehicle[]>();
  for (const vehicle of vehicles) {
    const key = `${vehicle.lat},${vehicle.lng}`;
    groups.set(key, [...(groups.get(key) ?? []), vehicle]);
  }
  return <>{[...groups.values()].map(group => {
    const key = group.map(vehicle => vehicle.id).sort().join('|');
    const first = group[0];
    const live = group.every(vehicle => vehicle.source === 'GPS');
    const expanded = open === key;
    const markerId = `map-vehicle-${first.id}`;
    return <Popover key={key} open={expanded} onOpenChange={value => setOpen(value ? key : null)}><GoogleOverlayMarker id={markerId} position={{ lat: first.lat, lng: first.lng }}
      label={group.length > 1 ? `${group.length} vehicles at this location` : `Vehicle ${first.label}, ${live ? 'Live GPS' : 'Parking address'}`}
      expanded={expanded} zIndex={expanded ? 100 : 30} onSelect={() => setOpen(expanded ? null : key)} onDismiss={() => setOpen(null)}
      className="group/marker relative rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
      <PopoverAnchor asChild><div><VehicleMapGlyph live={live} count={group.length} /></div></PopoverAnchor>
      <MapMarkerLabel title={group.length > 1 ? `${group.length} vehicles` : first.label} status={live ? 'Live GPS' : 'Parking'} tone={live ? 'live' : 'muted'}
        meta={group.length > 1 ? group.map(vehicle => vehicle.label).join(', ') : first.driverName ?? 'No driver attached'} detail={group.length > 1 || first.source === 'GPS' ? undefined : first.address} />
      <PopoverContent aria-label="Vehicle location details" side="top" collisionPadding={12} onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}
        onCloseAutoFocus={event => { event.preventDefault(); document.getElementById(markerId)?.focus(); }} className="max-h-[28rem] w-80 overflow-y-auto rounded-xl p-3">
        <div className="mb-2 flex items-center justify-between"><strong className="text-sm">{group.length > 1 ? 'Vehicles at this location' : 'Vehicle location'}</strong><button type="button" aria-label="Close vehicle details" onClick={() => setOpen(null)} className="rounded p-1 hover:bg-slate-100"><X className="size-4" /></button></div>
        {group.map(vehicle => <div key={vehicle.id} className="border-t border-slate-100 py-2 first:border-0">
          <div className="flex items-center justify-between gap-2"><span className="font-semibold">{vehicle.label}</span><span className="text-xs text-slate-500">{vehicle.source === 'GPS' ? 'Live GPS' : 'Parking address'}</span></div>
          <p className="mt-1 text-xs text-slate-600">{vehicle.driverName ?? 'No driver attached'}{vehicle.unavailable ? ' · Unavailable' : ''}</p>
          {vehicle.source === 'PARKING' && <><p className="mt-1 text-xs text-slate-600">{vehicle.address}</p><p className="mt-1 text-[11px] text-slate-500">Saved parking location. Live GPS unavailable.</p></>}
          {routes && (routeOf(vehicle)
            ? <RouteTimeline route={routeOf(vehicle)!} jobs={jobs} timeZone={timeZone} onSelectJob={onSelectJob && (jobNumber => { setOpen(null); onSelectJob(jobNumber); })} />
            : <p className="mt-2 text-xs text-slate-500">No orders assigned.</p>)}
          {onOpenVehicle && <button type="button" className="mt-2 text-xs font-medium text-blue-600 hover:underline" onClick={() => { setOpen(null); onOpenVehicle(vehicle.id); }}>View vehicle</button>}
        </div>)}
      </PopoverContent>
    </GoogleOverlayMarker></Popover>;
  })}</>;
}
