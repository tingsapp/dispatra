import { Order } from '../types';
import { PricingOrderInput } from '../types/pricing';
import { Customer, shipperRateCardIds } from '../lib/customerStorage';
import { cardLoadSize, type LoadSize } from '../lib/loadSize';
import type { RateCard } from '../types/pricing';
import { addressChange } from '../lib/taxAddress';

/** New-order estimates use the selected driver's attached asset, never a guessed type. */
/** Enrich only unambiguous legacy links; never guess a multi-stop shipment split. */
export function normalizeOrderInput(input: PricingOrderInput): PricingOrderInput {
  const pickups = input.stops.filter(s => s.type === 'PICKUP');
  const drops = input.stops.filter(s => s.type === 'DROPOFF');
  return { ...input, stops: input.stops.map(s => ({ ...s, ...(s.type === 'DROPOFF' && s.pickupIds == null && pickups.length === 1 ? { pickupIds: [pickups[0].id] } : {}) })),
    packages: input.packages.map(p => ({ ...p, ...(pickups.length === 1 && drops.length === 1 ? { pickupStopId: p.pickupStopId ?? pickups[0].id, deliveryStopId: p.deliveryStopId ?? drops[0].id } : {}) })) };
}
export const snapshotCustomer = (c?: Customer): Order['customerSnapshot'] => c ? { id: c.id, name: c.name, phone: c.phone, email: c.email, billingEmail: c.email, legalName: c.legalName, address: c.address } : undefined;
/** New orders start with the load size of the shipper's default (first) card; undefined when it is unknown. */
export function shipperLoadSize(c: Customer, cards: RateCard[] = []): LoadSize | undefined {
  const id = shipperRateCardIds(c)[0];
  const card = cards.find(card => card.id === id && card.status === 'ACTIVE');
  return card ? cardLoadSize(card) : c.rateCardLoadSizes?.[0];
}

export function applyCustomerDefaults(input: PricingOrderInput, c?: Customer, previous?: Customer): PricingOrderInput {
  if (!c) return { ...input, customerId: null, requiredDriverId: null, requiredDriverName: null };
  const warehouse = c.address.trim();
  const previousWarehouse = previous?.address.trim();
  let defaultPickupApplied = false;
  return { ...input, customerId: c.id, serviceId: c.defaultServiceId || input.serviceId,
    rateCardOverrideId: null, requiredDriverId: c.assignedDriverId ?? null, requiredDriverName: c.assignedDriverName ?? null,
    scheduledAt: input.scheduledAt && c.defaultWindowStart ? `${input.scheduledAt.slice(0,10)}T${c.defaultWindowStart}` : input.scheduledAt,
    scheduledEndAt: input.scheduledAt && c.defaultWindowEnd ? `${input.scheduledAt.slice(0,10)}T${c.defaultWindowEnd}` : input.scheduledEndAt,
    stops: input.stops.map(s => {
      const replacePickup = !defaultPickupApplied && s.type === 'PICKUP' && (!s.label?.trim() || !!previousWarehouse && s.label.trim() === previousWarehouse);
      if (replacePickup) defaultPickupApplied = true;
      return { ...s, ...(replacePickup ? { ...addressChange(warehouse), ...c.warehouse } : {}), instructions: s.instructions || c.instructions };
    }) };
}
/** An Order's booking as a fresh draft (rebook or duplicate): new stop and item ids, no old times, windows or progress. */
export function rebookOrderInput(input: PricingOrderInput, scheduledAt: string | null, newId: () => string = () => crypto.randomUUID()): PricingOrderInput {
  const ids = new Map(input.stops.map(stop => [stop.id, newId()]));
  const relink = (id?: string) => id ? ids.get(id) ?? id : id;
  return { ...input, scheduledAt, scheduledEndAt: null, source: 'DISPATCHER', externalSource: null, externalReference: null,
    stops: input.stops.map(({ windowStart: _start, windowEnd: _end, stopStatus: _status, plannedArrival: _pa, plannedDeparture: _pd, actualArrival: _aa, actualDeparture: _ad, ...stop }) =>
      ({ ...stop, id: ids.get(stop.id)!, pickupIds: stop.pickupIds?.map(id => relink(id)!) })),
    packages: input.packages.map(item => ({ ...item, id: newId(), pickupStopId: relink(item.pickupStopId), deliveryStopId: relink(item.deliveryStopId) })) };
}
/** Where a Not delivered Order's cargo is now: the first truck's last GPS fix, or its parking address. */
export interface CargoPlace { address: string; latitude: number | null; longitude: number | null; city?: string; province?: string; postalCode?: string; country?: string }
/** A Not delivered Order booked again: one pickup at the first truck replaces the original pickups; drop-offs and items stay. */
export function rescueOrderInput(input: PricingOrderInput, place: CargoPlace, note: string): PricingOrderInput {
  const pickup = input.stops.find(s => s.type === 'PICKUP');
  if (!pickup) return input;
  const merged = new Set(input.stops.filter(s => s.type === 'PICKUP' && s.id !== pickup.id).map(s => s.id));
  const relink = (id?: string) => id && merged.has(id) ? pickup.id : id;
  const truck = { ...addressChange(place.address), latitude: place.latitude, longitude: place.longitude, city: place.city, normalizedAddress: place.address,
    ...(place.province ? { provinceCode: place.province } : {}), ...(place.postalCode ? { postalCode: place.postalCode } : {}), ...(place.country ? { countryCode: place.country } : {}) };
  return { ...input,
    stops: input.stops.filter(s => !merged.has(s.id)).map(s => s.id === pickup.id
      ? { ...s, ...truck, contactName: undefined, contactPhone: undefined, contactEmail: undefined, accessRequirements: undefined, residential: false, instructions: note }
      : s.pickupIds ? { ...s, pickupIds: [...new Set(s.pickupIds.map(id => relink(id)!))] } : s),
    packages: input.packages.map(item => ({ ...item, pickupStopId: relink(item.pickupStopId) })) };
}
export function removeOrderStop(input: PricingOrderInput, id: string): PricingOrderInput {
  return { ...input, stops: input.stops.filter(s => s.id !== id).map(s => ({ ...s, pickupIds: s.pickupIds?.filter(p => p !== id) })),
    packages: input.packages.map(p => ({ ...p, pickupStopId: p.pickupStopId === id ? undefined : p.pickupStopId, deliveryStopId: p.deliveryStopId === id ? undefined : p.deliveryStopId })) };
}
