import { bookingInstant } from '../operations/time';
import { organizationTime } from './organizationWorkflows';
import { loadFields } from './loadSize';
import type { PricingOrderInput, PricingStopInput } from '../types/pricing';
import type { DeliveryService } from '../types/simplePricing';

/** Time window choices for a Service: none (times optional) or delivery due 1–12 hours after pickup. */
export const WINDOW_HOUR_OPTIONS = Array.from({ length: 12 }, (_, i) => i + 1);
export const windowText = (hours?: number | null) => hours ? `Within ${hours} hour${hours === 1 ? '' : 's'} of pickup` : 'No fixed window';

/** The booked service when the load size takes one (a full truckload books none). */
export const bookedService = (input: Pick<PricingOrderInput, 'serviceId' | 'loadSize'>, services: DeliveryService[]) =>
  loadFields(input.loadSize).service ? services.find(s => s.id === input.serviceId) : undefined;

/** A service without a time window (Same-Day, Direct) leaves pickup and delivery times optional. */
export const timesOptional = (input: Pick<PricingOrderInput, 'serviceId' | 'loadSize'>, services: DeliveryService[]) => {
  const service = bookedService(input, services);
  return !!service && !service.windowHours;
};

/** `hours` after a company wall time ("YYYY-MM-DDTHH:MM"), as a wall time; exact across daylight-saving changes. */
export const addHours = (wall: string, hours: number, timeZone: string) => {
  try {
    const later = organizationTime(new Date(Date.parse(bookingInstant(wall, timeZone)) + hours * 3600000), timeZone);
    return later ? `${later.day}T${later.clock}` : undefined;
  } catch { return undefined; }
};

/** A date and time as a company wall time ("YYYY-MM-DDTHH:MM"), so wall times and API instants compare. */
export const wallTime = (value: string | null | undefined, timeZone: string) => {
  const wall = value ? organizationTime(value, timeZone) : null;
  return wall ? `${wall.day}T${wall.clock}` : undefined;
};

/** Each drop-off is due `hours` after its latest linked pickup's ready time, a pickup without one being ready at `scheduledAt`
 *  (the API sets the same deadline). */
export const windowedStops = (stops: PricingStopInput[], hours: number | null | undefined, timeZone: string, scheduledAt?: string | null): PricingStopInput[] => {
  if (!hours) return stops;
  const pickups = stops.filter(s => s.type === 'PICKUP');
  return stops.map(stop => {
    if (stop.type !== 'DROPOFF') return stop;
    const linked = pickups.filter(p => (stop.pickupIds ?? (pickups.length === 1 ? [pickups[0].id] : [])).includes(p.id));
    const ready = (linked.length ? linked : pickups).map(p => wallTime(p.windowStart ?? scheduledAt, timeZone)).filter((t): t is string => !!t).sort().at(-1);
    return { ...stop, windowEnd: ready ? addHours(ready, hours, timeZone) : undefined };
  });
};

/** Whether a service window would change any delivery time; compares wall times so a saved API instant equals its wall time. */
export const windowChanges = (stops: PricingStopInput[], timed: PricingStopInput[], timeZone: string) =>
  timed.some((stop, i) => wallTime(stop.windowEnd, timeZone) !== wallTime(stops[i].windowEnd, timeZone));

/** Without a pickup time, an order on a service with no window is ready now (the next minute). */
export const readyNowIfUnscheduled = (input: PricingOrderInput, services: DeliveryService[], now = new Date()): PricingOrderInput =>
  input.scheduledAt || !timesOptional(input, services) ? input : { ...input, scheduledAt: new Date((Math.floor(now.getTime() / 60000) + 1) * 60000).toISOString() };
