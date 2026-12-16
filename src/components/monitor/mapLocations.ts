import type { Job } from '../../types';
import type { Driver, Vehicle } from '../../operations/api';
import type { LocatedOrderStop } from './GoogleOrderMarkers';

export const validMapPoint = (lat?: number | null, lng?: number | null) =>
  lat != null && lng != null && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

/** Retain each visit and its booked sequence, including repeated addresses and intermediate stops. */
export function locatedOrderStops(job: Job): LocatedOrderStop[] {
  return (job.pricingInput?.stops ?? []).flatMap((stop, index) => validMapPoint(stop.latitude, stop.longitude)
    ? [{ id: stop.id, type: stop.type, label: stop.label ?? '', lat: stop.latitude!, lng: stop.longitude!, sequence: index + 1 }] : []);
}

export interface MapVehicle {
  id: string;
  label: string;
  driverName?: string;
  driverAvatar?: string;
  lat: number;
  lng: number;
  source: 'GPS' | 'PARKING';
  address?: string;
  unavailable: boolean;
  /** Screen-pixel shift when other markers share this location. */
  offset?: { x: number; y: number };
}

type DriverLocation = { id: string; on_duty: boolean; location?: Record<string, unknown> | null };

/** Parking is explicitly an estimated start; never display old GPS or a driver's residence as live. */
export function vehicleMapLocations(vehicles: Vehicle[], drivers: Driver[], telemetry: DriverLocation[], observedAt = Date.now()): MapVehicle[] {
  return vehicles.filter(vehicle => vehicle.active).flatMap(vehicle => {
    const driver = drivers.find(row => row.vehicle_id === vehicle.id && row.active);
    const observation = telemetry.find(row => row.id === driver?.id);
    const point = observation?.location;
    const age = observedAt - Date.parse(String(point?.captured_at ?? ''));
    const gps = observation?.on_duty && point && typeof point.latitude === 'number' && typeof point.longitude === 'number'
      && validMapPoint(point.latitude, point.longitude) && age >= 0 && age <= 120_000
      && typeof point.accuracy_m === 'number' && point.accuracy_m > 0 && point.accuracy_m <= 75;
    const parking = vehicle.data.parking_address;
    if (!gps && !validMapPoint(parking?.latitude, parking?.longitude)) return [];
    return [{ id: vehicle.id, label: vehicle.data.unit_number || vehicle.number, driverName: driver?.name,
      driverAvatar: (driver?.data as { avatar_url?: string } | undefined)?.avatar_url || undefined,
      lat: gps ? point.latitude as number : parking!.latitude!, lng: gps ? point.longitude as number : parking!.longitude!,
      source: gps ? 'GPS' as const : 'PARKING' as const, address: gps ? undefined : parking?.text,
      unavailable: vehicle.data.availability === 'UNAVAILABLE' }];
  });
}

/** Same-location markers spread further apart as the map zooms in: compact at city zoom, clearly separate at street zoom. */
export function stackSpacing(zoom: number) {
  const grow = Math.min(Math.max(zoom - 13, 0), 4) * 7;
  return { step: 20 + grow, rowGap: 30 + grow };
}

/** Markers sharing a location sit side by side in an overlapping row centred on it, so each stays visible and clickable:
 *  vehicles in one row with their Orders' stops in a row below. Only screen offsets change; coordinates stay exact. */
export function stackCoincidentMarkers(rows: { job: Job; stops: LocatedOrderStop[] }[], vehicles: MapVehicle[] = [], step = 20, rowGap = 30) {
  type Placed = { lat: number; lng: number; offset?: { x: number; y: number } };
  const placed: MapVehicle[] = vehicles.map(vehicle => ({ ...vehicle, offset: undefined }));
  const groups = new Map<string, { vehicles: Placed[]; stops: Placed[] }>();
  const group = (item: Placed) => {
    const key = `${item.lat},${item.lng}`;
    if (!groups.has(key)) groups.set(key, { vehicles: [], stops: [] });
    return groups.get(key)!;
  };
  for (const vehicle of placed) group(vehicle).vehicles.push(vehicle);
  for (const { stops } of rows) for (const stop of stops) group(stop).stops.push(stop);
  for (const { vehicles: top, stops: bottom } of groups.values()) {
    const both = top.length > 0 && bottom.length > 0;
    if (!both && top.length + bottom.length < 2) continue;
    const row = (items: Placed[], y: number) => items.forEach((item, index) => { item.offset = { x: (index - (items.length - 1) / 2) * step, y }; });
    row(top, both ? -rowGap / 2 : 0);
    row(bottom, both ? rowGap / 2 : 0);
  }
  return { rows, vehicles: placed };
}
