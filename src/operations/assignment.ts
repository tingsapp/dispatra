import { shipperAssignment } from './shipperAssignment';
import type { components } from '../portal/schema';
import { allOperations, operations } from './api';

type Order = components['schemas']['OrderView'];
type Route = components['schemas']['RouteView'];

/** A driver and vehicle can each have only one planned or in-progress Route. */
export function assignableRoute(routes: Route[], driverId: string, vehicleId: string): Route | undefined {
  const active = routes.find(route => ['PLANNED', 'IN_PROGRESS'].includes(route.status) &&
    (route.driver_id === driverId || route.vehicle_id === vehicleId));
  if (!active) return undefined;
  if (active.driver_id !== driverId || active.vehicle_id !== vehicleId)
    throw new Error('The driver or vehicle already belongs to another active route.');
  if (active.status === 'IN_PROGRESS') {
    if (!active.plan?.live_updates_supported) throw new Error('Driver must update the app before work is added to this route.');
    if (active.plan?.requires_acknowledgement) throw new Error('The driver must review the latest route before more work is added.');
    return active;
  }
  if (active.locked) throw new Error('This driver has a locked planned route.');
  return active;
}

export async function assignToDriver(slug: string, order: Order, driverId: string, vehicleId: string) {
  if (order.status !== 'NEW') throw new Error('Only unassigned orders can be assigned.');
  const required = shipperAssignment(order)?.id;
  if (required && driverId !== required) throw new Error('This order requires the shipper’s assigned driver.');
  const route = assignableRoute(await allOperations.routes(slug), driverId, vehicleId);
  return operations.assignOrder(slug, order, driverId, vehicleId, route);
}

/** Only this order leaves its planned route before it moves; the driver keeps the route's other orders. */
export async function changeAssignment(slug: string, order: Order, driverId: string | null, vehicleId: string | null, route?: Route) {
  if (!['NEW', 'ASSIGNED'].includes(order.status)) throw new Error('Driver changes are unavailable after an order starts or closes.');
  if (route && (route.status !== 'PLANNED' || route.locked)) throw new Error('Only an unlocked planned route can be reassigned.');
  const required = shipperAssignment(order)?.id;
  if (driverId && required && driverId !== required) throw new Error('This order requires the shipper’s assigned driver.');
  if (driverId && !vehicleId) throw new Error('The driver needs an attached vehicle.');
  if (!driverId && !route) throw new Error('This order is already unassigned.');
  if (route && driverId === route.driver_id) return;
  if (route) await operations.unassignOrder(slug, order);
  if (driverId && vehicleId) {
    const current = route ? await operations.getOrder(slug, order.id) : order;
    await assignToDriver(slug, current, driverId, vehicleId);
  }
}

/** Confirmation note for a route holding `affected` orders, this one included. */
export function keptOnRoute(affected: number) {
  const others = affected - 1;
  return others > 0 ? ` The driver keeps the other ${others === 1 ? 'order' : `${others} orders`} on the route.` : '';
}
