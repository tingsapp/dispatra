import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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
export function VehicleMapGlyph({ live, count, vehicle }: { live: boolean; count: number; vehicle?: MapVehicle }) {
  return <VehicleMarkerCircle badge={count > 1 ? count : live ? undefined : 'P'}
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

/** Vehicles sharing a yard use one marker; every vehicle remains reachable in its details, with its active Route as a
 *  timeline of Orders in stop order. An open marker reports its Routes so the map highlights their lines. */
export function GoogleVehicleMarkers({ vehicles, onOpenVehicle, routes, jobs = [], timeZone, onSelectJob, onFocusRoutes, onHoverRoutes, focusVehicle }: { vehicles: MapVehicle[];
  onOpenVehicle?: (id: string) => void; routes?: Route[]; jobs?: Job[]; timeZone?: string; onSelectJob?: (jobNumber: string) => void;
  onFocusRoutes?: (ids: string[]) => void; onHoverRoutes?: (ids: string[]) => void; focusVehicle?: { id: string; key: number } | null }) {
  const map = useMap();
  const [open, setOpen] = useState<string | null>(null);
  const vehiclesRef = useRef(vehicles);
  vehiclesRef.current = vehicles;
  useEffect(() => { const listener = map?.addListener('click', () => setOpen(null)); return () => listener?.remove(); }, [map]);
  useEffect(() => {
    if (!focusVehicle) return;
    const target = vehiclesRef.current.find(vehicle => vehicle.id === focusVehicle.id);
    if (!target) return;
    const key = vehiclesRef.current.filter(vehicle => vehicle.lat === target.lat && vehicle.lng === target.lng).map(vehicle => vehicle.id).sort().join('|');
    setOpen(key);
  }, [focusVehicle]);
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
      onHoverChange={onHoverRoutes && (hovered => onHoverRoutes(hovered ? (routes ?? []).filter(route => group.some(vehicle => vehicle.id === route.vehicle_id)).map(route => route.id) : []))}
      className="group/marker relative rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
      <PopoverAnchor asChild><div><VehicleMapGlyph live={live} count={group.length} vehicle={group.find(vehicle => vehicle.driverName)} /></div></PopoverAnchor>
      <MapMarkerLabel title={group.length > 1 ? `${group.length} vehicles` : first.label} status={live ? 'Live GPS' : 'Parking'} tone={live ? 'live' : 'muted'}
        meta={group.length > 1 ? group.map(vehicle => vehicle.label).join(', ') : first.driverName ?? 'No driver attached'} detail={group.length > 1 || first.source === 'GPS' ? undefined : first.address} />
      <PopoverContent aria-label="Vehicle location details" side="top" collisionPadding={12} onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}
        onCloseAutoFocus={event => { event.preventDefault(); document.getElementById(markerId)?.focus(); }} className="max-h-[28rem] w-80 overflow-y-auto rounded-xl p-3">
        <div className="flex items-start justify-between gap-2">
          {group.length > 1 ? <strong className="pt-0.5 text-sm font-semibold text-slate-900">{group.length} vehicles here</strong> : <VehicleHeading vehicle={first} />}
          <button type="button" aria-label="Close vehicle details" onClick={() => setOpen(null)} className="-mr-1 -mt-0.5 rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"><X className="size-4" /></button>
        </div>
        {group.map(vehicle => { const route = routeOf(vehicle); return <section key={vehicle.id} aria-label={`Vehicle ${vehicle.label}`} className={group.length > 1 ? 'mt-3 border-t border-slate-100 pt-3' : ''}>
          {group.length > 1 && <VehicleHeading vehicle={vehicle} />}
          <p className="mt-0.5 text-xs text-slate-600">{vehicle.driverName ?? 'No driver attached'}{vehicle.unavailable ? ' · Unavailable' : ''}</p>
          {vehicle.source === 'PARKING' && vehicle.address && <p className="mt-0.5 text-xs text-slate-500" title="Saved parking location. Live GPS unavailable.">{vehicle.address}</p>}
          {routes && <div className="mt-3 border-t border-slate-100 pt-2.5">{route
            ? <RouteTimeline route={route} jobs={jobs} timeZone={timeZone} onSelectJob={onSelectJob && (jobNumber => { setOpen(null); onSelectJob(jobNumber); })} />
            : <p className="text-xs text-slate-500">No orders assigned.</p>}</div>}
          {onOpenVehicle && <button type="button" className="mt-3 text-xs font-medium text-app-accent hover:underline" onClick={() => { setOpen(null); onOpenVehicle(vehicle.id); }}>View vehicle</button>}
        </section>; })}
      </PopoverContent>
    </GoogleOverlayMarker></Popover>;
  })}</>;
}
