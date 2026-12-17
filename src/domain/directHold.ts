import type { Job } from '../types';
import type { DeliveryService } from '../types/simplePricing';

const open = (job: Job) => job.lifecycleStatus === 'ASSIGNED' || job.lifecycleStatus === 'IN_PROGRESS';

/** Drivers a Direct (exclusive) order limits, with how: the driver is on an open Direct order, or the order is Direct and the
 *  driver already has open orders. The orders still share the driver and truck while the Direct stays on time; the API
 *  refuses the rest. Delivered and cancelled orders limit no one. */
export function directHolds(order: { id?: string; serviceId?: string | null }, jobs: Job[], services: DeliveryService[]): Map<string, string> {
  const exclusive = (serviceId?: string | null) => !!serviceId && services.some(s => s.id === serviceId && s.exclusiveVehicle);
  const notes = new Map<string, string>();
  const others = jobs.filter(job => job.id !== order.id && job.assignedDriverId && open(job));
  for (const job of others) if (exclusive(job.serviceId ?? job.pricingInput?.serviceId)) notes.set(job.assignedDriverId!, `On Direct order ${job.jobNumber}; it must stay on time`);
  if (exclusive(order.serviceId)) for (const job of others) if (!notes.has(job.assignedDriverId!)) notes.set(job.assignedDriverId!, 'Has other orders; Direct must stay on time');
  return notes;
}
