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

/** A drop-off's latest linked pickup ready time as a wall time, a pickup without one being ready at `scheduledAt`. */
const latestReady = (stop: PricingStopInput, pickups: PricingStopInput[], timeZone: string, scheduledAt?: string | null) => {
  const linked = pickups.filter(p => (stop.pickupIds ?? (pickups.length === 1 ? [pickups[0].id] : [])).includes(p.id));
  return (linked.length ? linked : pickups).map(p => wallTime(p.windowStart ?? scheduledAt, timeZone)).filter((t): t is string => !!t).sort().at(-1);
};

/** Each drop-off is due `hours` after its latest linked pickup's ready time (the API sets the same deadline). */
export const windowedStops = (stops: PricingStopInput[], hours: number | null | undefined, timeZone: string, scheduledAt?: string | null): PricingStopInput[] => {
  if (!hours) return stops;
  const pickups = stops.filter(s => s.type === 'PICKUP');
  return stops.map(stop => {
    if (stop.type !== 'DROPOFF') return stop;
    const ready = latestReady(stop, pickups, timeZone, scheduledAt);
    return { ...stop, windowEnd: ready ? addHours(ready, hours, timeZone) : undefined };
  });
};

/** The Same-Day service delivers on the pickup date: picked up from the morning, delivered by 17:00. Both are suggestions, never deadlines. */
export const isSameDay = (service?: Pick<DeliveryService, 'code'>) => service?.code === 'SAME_DAY';
export const SAME_DAY_PICKUP = '07:00';
export const SAME_DAY_DELIVERY = '17:00';

/** Each Same-Day drop-off is set to 17:00 on its latest linked pickup's date, or end of day after a later pickup; without a
 * pickup time it has none (the API then sets it from the scheduled pickup). Read-only in the form, a suggestion, never a deadline. */
export const sameDayStops = (stops: PricingStopInput[], timeZone: string): PricingStopInput[] => {
  const pickups = stops.filter(s => s.type === 'PICKUP');
  return stops.map(stop => {
    const ready = stop.type === 'DROPOFF' ? latestReady(stop, pickups, timeZone) : undefined;
    const day = ready?.slice(0, 10);
    const clock = [SAME_DAY_DELIVERY, '23:59'].find(time => `${day}T${time}` > ready!);
    const windowEnd = day && clock ? `${day}T${clock}` : undefined;
    return stop.type !== 'DROPOFF' || windowEnd === wallTime(stop.windowEnd, timeZone) ? stop : { ...stop, windowEnd };
  });
};

/** Whether a service window would change any delivery time; compares wall times so a saved API instant equals its wall time. */
export const windowChanges = (stops: PricingStopInput[], timed: PricingStopInput[], timeZone: string) =>
  timed.some((stop, i) => wallTime(stop.windowEnd, timeZone) !== wallTime(stops[i].windowEnd, timeZone));

/** Without a pickup time, an order on a service with no window is ready now (the next minute). */
export const readyNowIfUnscheduled = (input: PricingOrderInput, services: DeliveryService[], now = new Date()): PricingOrderInput =>
  input.scheduledAt || !timesOptional(input, services) ? input : { ...input, scheduledAt: new Date((Math.floor(now.getTime() / 60000) + 1) * 60000).toISOString() };
