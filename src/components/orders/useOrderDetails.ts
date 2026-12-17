import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { allOperations, operations } from '../../operations/api';
import { changeAssignment, keptOnRoute, routeChangeBlocked } from '../../operations/assignment';
import { apiPricingContext } from '../../operations/pricingAdapters';
import { api } from '../../portal/api';
import { companySettingsKey } from '../../portal/WorkspaceAccount';
import { loadPricingContext } from '../../lib/orderPricing';
import { validateAssignment } from '../../lib/organizationWorkflows';
import { orderAssignable, orderLifecycle } from '../../domain/validation';
import { confirmDialog, type ConfirmOptions } from '../ui/ConfirmDialog';
import { issueSummary, withOpenIssues } from './openIssues';
import type { Driver, Job } from '../../types';
import type { Notify } from '../ui/popupFeedback';

/** Company pricing context from API settings, catalogue, Rate Cards and Shippers (shared query cache). Null until loaded or outside a company. */
export function useCompanyPricingContext(slug: string | null | undefined) {
  const settings = useQuery({ queryKey: companySettingsKey(slug!), queryFn: () => api.companySettings(slug!), enabled: !!slug });
  const catalog = useQuery({ queryKey: ['operations', slug, 'catalog'], queryFn: () => allOperations.catalog(slug!), enabled: !!slug });
  const rates = useQuery({ queryKey: ['operations', slug, 'rates'], queryFn: () => allOperations.rates(slug!), enabled: !!slug });
  const shippers = useQuery({ queryKey: ['operations', slug, 'shippers'], queryFn: () => allOperations.shippers(slug!), enabled: !!slug });
  const ctx = useMemo(() => settings.data && catalog.data && rates.data && shippers.data ? apiPricingContext(settings.data, catalog.data, rates.data, shippers.data) : null,
    [settings.data, catalog.data, rates.data, shippers.data]);
  return { ctx, settings, catalog, rates, shippers };
}

/** Driver (re)assignment shared by the Orders list and the Monitor. Resolves `{}` when saved through the API,
 *  `{ updated }` for a browser-only change outside a company workspace, or null when nothing changed. */
export function useOrderAssignment({ slug, jobs, drivers, onUpdateJob, onNotification }: {
  slug: string | null | undefined; jobs: Job[]; drivers: Driver[]; onUpdateJob?: (job: Job) => void; onNotification: Notify;
}) {
  const queryClient = useQueryClient();
  const orders = useQuery({ queryKey: ['operations', slug, 'orders'], queryFn: () => allOperations.orders(slug!), enabled: !!slug });
  const routes = useQuery({ queryKey: ['operations', slug, 'routes'], queryFn: () => allOperations.routes(slug!), enabled: !!slug });
  return async (job: Job, driverId: string): Promise<{ updated?: Job } | null> => {
    const current = jobs.find(row => row.id === job.id) ?? job;
    if (!orderAssignable(current)) { onNotification('Driver changes are unavailable after an order closes.', 'warning'); return null; }
    if (slug) {
      const record = orders.data?.find(row => row.id === job.id);
      if (!record) return null;
      if (!['NEW', 'ASSIGNED', 'IN_PROGRESS'].includes(record.status)) { onNotification('Driver changes are unavailable after an order closes.', 'warning'); return null; }
      try {
        const selectedDriver = driverId === 'unassigned' ? undefined : drivers.find(row => row.id === driverId);
        if (driverId !== 'unassigned' && !selectedDriver?.currentVehicleId) throw new Error('The driver needs an attached vehicle.');
        const route = record.route_id ? routes.data?.find(row => row.id === record.route_id) : undefined;
        const blocked = routeChangeBlocked(record, route);
        if (blocked) throw new Error(blocked);
        if (driverId === 'unassigned' && !route) return null;
        if (route && driverId === route.driver_id) return null;
        if (route) {
          const affected = orders.data?.filter(row => row.route_id === route.id).length ?? 1;
          if (!(await confirmDialog({ title: driverId === 'unassigned' ? 'Unassign driver?' : 'Change driver?', message: `${record.number} ${driverId === 'unassigned' ? 'goes back to Unassigned' : `moves to ${selectedDriver?.name ?? 'the new driver'}`}.${keptOnRoute(affected)}${route.status === 'IN_PROGRESS' ? ' The route is underway, so its driver is asked to review it.' : ''}`, confirmLabel: driverId === 'unassigned' ? 'Unassign' : 'Change driver' }))) return null;
        }
        await changeAssignment(slug, record, driverId === 'unassigned' ? null : driverId, selectedDriver?.currentVehicleId ?? null, route);
        onNotification('Assignment saved.', 'success');
        return {};
      } catch (error) { onNotification(error instanceof Error ? error.message : 'Could not change assignment.', 'error'); return null; }
      finally { await Promise.all([queryClient.invalidateQueries({ queryKey: ['operations', slug, 'orders'] }), queryClient.invalidateQueries({ queryKey: ['operations', slug, 'routes'] }), queryClient.invalidateQueries({ queryKey: ['operations', slug, 'monitor'] })]); }
    }
    if (!orderAssignable(job)) { onNotification('This order is locked for operational changes.', 'warning'); return null; }
    const driver = drivers.find((d) => d.id === driverId);
    if (driver) { const errors = validateAssignment(job, driver, jobs, loadPricingContext()); if (errors.length) { onNotification(errors.join(' '), 'warning'); return null; } }
    const updated: Job = {
      ...job,
      assignedDriverId: driverId === 'unassigned' ? undefined : driverId,
      driverName: driver ? driver.name : undefined,
      lifecycleStatus: driverId === 'unassigned' ? 'NEW' : 'ASSIGNED',
      version: (job.version ?? 1) + 1,
      status: driverId === 'unassigned' ? 'no_driver' : 'on_time',
      statusLabel: driverId === 'unassigned' ? 'No Driver' : 'On Time',
      riskText: driver ? `Assigned to ${driver.name} (${driver.id})` : 'Needs dispatch'
    };
    onUpdateJob?.(updated);
    onNotification(`Job ${job.jobNumber} reassigned to ${driver ? `${driver.name} (${driver.id})` : 'Unassigned'}`, 'success');
    return { updated };
  };
}

/** A dispatcher can complete an assigned or in-progress Order by hand, without driver proof of delivery. */
export const orderCompletable = (job: Job) => ['ASSIGNED', 'IN_PROGRESS'].includes(orderLifecycle(job));
/** A dispatcher can cancel any open Order; an assigned one leaves its driver's route. */
export const orderCancellable = (job: Job) => ['NEW', 'ASSIGNED', 'IN_PROGRESS'].includes(orderLifecycle(job));

type Notifier = { slug: string | null | undefined; onUpdateJob?: (job: Job) => void; onNotification: Notify };
type Closing = { allowed: (job: Job) => boolean; open: string[]; confirm: (job: Job, slug?: string | null) => ConfirmOptions | Promise<ConfirmOptions>; send: typeof operations.completeOrder;
  local: Pick<Job, 'lifecycleStatus' | 'status' | 'statusLabel' | 'outcome'>; verb: string; failure: string };

const COMPLETE: Closing = { allowed: orderCompletable, open: ['ASSIGNED', 'IN_PROGRESS'], send: (slug, order) => operations.completeOrder(slug, order),
  confirm: async (job, slug) => {
    const options = { title: `Complete order ${job.jobNumber}?`, message: 'It is marked Completed without driver proof of delivery and can’t be reopened.', confirmLabel: 'Complete order' };
    // A failed lookup still lets the dispatcher complete; the API resolves the open issues either way.
    const issues = slug ? await operations.openIssues(slug, job.id).catch(() => []) : [];
    return withOpenIssues(options, issues.map(issue => issueSummary(issue.description)));
  },
  local: { lifecycleStatus: 'COMPLETED', status: 'completed', statusLabel: 'Completed' }, verb: 'completed', failure: 'Could not complete the order.' };
const NOT_DELIVERED: Closing = { allowed: orderCompletable, open: ['ASSIGNED', 'IN_PROGRESS'], send: (slug, order) => operations.completeOrder(slug, order, 'NOT_DELIVERED'),
  confirm: job => ({ title: `Close ${job.jobNumber} as not delivered?`, tone: 'danger', confirmLabel: 'Not delivered', cancelLabel: 'Keep open',
    message: 'Use this when the delivery failed. The shipper is told, open reports stay open, and the cargo stays on the vehicle until you arrange re-delivery with Duplicate. This can’t be undone.' }),
  local: { lifecycleStatus: 'COMPLETED', status: 'completed', statusLabel: 'Not delivered', outcome: 'NOT_DELIVERED' }, verb: 'closed as not delivered', failure: 'Could not close the order.' };
const CANCEL: Closing = { allowed: orderCancellable, open: ['NEW', 'ASSIGNED', 'IN_PROGRESS'], send: (slug, order) => operations.cancelOrder(slug, order),
  confirm: job => ({ title: `Cancel order ${job.jobNumber}?`, tone: 'danger', confirmLabel: 'Cancel order', cancelLabel: 'Keep order',
    message: job.assignedDriverId ? `${job.jobNumber} will be cancelled and removed from its driver's route. The driver is notified.` : `${job.jobNumber} will be cancelled.` }),
  local: { lifecycleStatus: 'CANCELLED', status: 'completed', statusLabel: 'Cancelled' }, verb: 'cancelled', failure: 'Could not cancel the order.' };

/** Confirmed dispatcher close (complete or cancel) shared by the Orders list and the Monitor. Resolves like `useOrderAssignment`. */
function useOrderClosing(closing: Closing, { slug, onUpdateJob, onNotification }: Notifier) {
  const queryClient = useQueryClient();
  const orders = useQuery({ queryKey: ['operations', slug, 'orders'], queryFn: () => allOperations.orders(slug!), enabled: !!slug });
  return async (job: Job): Promise<{ updated?: Job } | null> => {
    if (!closing.allowed(job)) return null;
    if (!(await confirmDialog(await closing.confirm(job, slug)))) return null;
    if (slug) {
      const record = orders.data?.find(row => row.id === job.id);
      if (!record) return null;
      if (!closing.open.includes(record.status)) { onNotification(`This order can no longer be ${closing.verb}.`, 'warning'); return null; }
      try {
        await closing.send(slug, record);
        onNotification(`${job.jobNumber} ${closing.verb}.`, 'success');
        return {};
      }
      catch (error) { onNotification(error instanceof Error ? error.message : closing.failure, 'error'); return null; }
      finally { await Promise.all([queryClient.invalidateQueries({ queryKey: ['operations', slug, 'orders'] }), queryClient.invalidateQueries({ queryKey: ['operations', slug, 'routes'] }), queryClient.invalidateQueries({ queryKey: ['operations', slug, 'monitor'] })]); }
    }
    const updated: Job = { ...job, ...closing.local, version: (job.version ?? 1) + 1 };
    onUpdateJob?.(updated);
    onNotification(`${job.jobNumber} ${closing.verb}.`, 'success');
    return { updated };
  };
}

export const useOrderCompletion = (options: Notifier) => useOrderClosing(COMPLETE, options);
export const useOrderCancellation = (options: Notifier) => useOrderClosing(CANCEL, options);
export const useOrderNotDelivered = (options: Notifier) => useOrderClosing(NOT_DELIVERED, options);
