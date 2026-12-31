import type { Order } from '../../types';
import { lifecycleLabel, orderLifecycle } from '../../domain/validation';
import { StatusBadge, type StatusTone } from '../ui/StatusBadge';

/** Freight stage of a load, in the words a dispatcher uses; Loads, Today's plan and load details all show these. */
export const LOAD_STAGES = [['NEW', 'New'], ['ASSIGNED', 'Dispatched'], ['IN_PROGRESS', 'In transit'], ['COMPLETED', 'Delivered']] as const;
export const loadStage = (order: Order): { label: string; tone: StatusTone } => {
  if (order.outcome === 'NOT_DELIVERED') return { label: 'Not delivered', tone: 'danger' };
  const lifecycle = orderLifecycle(order);
  if (lifecycle === 'CANCELLED') return { label: 'Cancelled', tone: 'neutral' };
  const label = LOAD_STAGES.find(([value]) => value === lifecycle)?.[1] ?? lifecycleLabel(order);
  return { label, tone: lifecycle === 'NEW' ? 'warning' : lifecycle === 'COMPLETED' ? 'success' : 'info' };
};

/** The load's stage as one chip everywhere it is listed; open attention turns it red. */
export function OrderStatusBadge({ order, attention = false, className }: { order: Order; attention?: boolean; className?: string }) {
  const stage = loadStage(order);
  return <StatusBadge tone={attention ? 'danger' : stage.tone} className={className}>{stage.label}</StatusBadge>;
}
