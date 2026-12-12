import type { Route } from '../../operations/api';
import type { Job } from '../../types';
import { clockTime } from '../../lib/dateTimeFormat';

const ROUTE_STATUS: Record<string, string> = { PLANNED: 'Not started', IN_PROGRESS: 'On route' };

/** Street and city of a saved stop address, without the country. */
const shortAddress = (text?: string) => (text ?? '').replace(/,\s*(Canada|USA|United States)$/i, '').split(',').slice(0, 2).join(',');

/** The driver app's stop label: Completed, Arrived, Next (the first open visit) or Upcoming. */
const visitLabel = (status: string, arrivedAt: string | null, next: boolean) =>
  status === 'COMPLETED' ? 'Completed' : arrivedAt ? 'Arrived' : next ? 'Next' : 'Upcoming';

/** A route's visits in planned order, drawn like the driver app's stop timeline: numbered circles on a connector line,
 *  Pickup or Delivery with its Order number and status, then the time and street. Completed circles are filled; the
 *  next visit is accent blue. */
export function RouteTimeline({ route, jobs, timeZone, onSelectJob }: { route: Route; jobs: Job[]; timeZone?: string; onSelectJob?: (jobNumber: string) => void }) {
  const visits = [...route.stops].sort((a, b) => a.position - b.position);
  const byStop = new Map(jobs.flatMap(job => (job.pricingInput?.stops ?? []).map(stop => [stop.id, job] as const)));
  const done = visits.filter(visit => visit.status === 'COMPLETED').length;
  const next = visits.find(visit => visit.status !== 'COMPLETED');
  const orders = new Set(visits.map(visit => byStop.get(visit.stop_id)?.id ?? visit.stop_id)).size;
  return <div className="mt-2" aria-label="Route timeline">
    <p className="app-label">{ROUTE_STATUS[route.status] ?? route.status} · {orders} {orders === 1 ? 'order' : 'orders'} · {done ? `${done} of ${visits.length} stops done` : `${visits.length} stops`}</p>
    <ol className="mt-1">{visits.map((visit, index) => {
      const job = byStop.get(visit.stop_id), current = visit === next, completed = visit.status === 'COMPLETED';
      const kind = visit.stop.kind === 'PICKUP' ? 'Pickup' : 'Delivery';
      const when = completed ? `Done ${clockTime(visit.completed_at, timeZone)}` : visit.arrived_at ? `Arrived ${clockTime(visit.arrived_at, timeZone)}` : clockTime(visit.planned_at, timeZone);
      const body = <span className="flex items-start gap-2.5 py-1.5">
        <span aria-hidden="true" className={`relative z-10 grid h-[22px] w-[22px] flex-none place-items-center rounded-full border text-[11px] font-semibold ${completed
          ? 'border-slate-900 bg-slate-900 text-white' : current ? 'border-app-accent bg-app-accent text-white' : 'border-slate-300 bg-white text-slate-900'}`}>{index + 1}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className={`truncate text-sm ${current ? 'font-medium text-slate-900' : 'text-slate-800'}`}>{kind} · {job?.jobNumber ?? 'Order'}</span>
            <span className={`flex-none text-[11px] ${current ? 'font-medium text-app-accent' : 'text-slate-500'}`}>{visitLabel(visit.status, visit.arrived_at, current)}</span>
          </span>
          <span className="block truncate text-xs text-slate-500">{when} · {shortAddress(visit.stop.address?.text)}</span>
        </span>
      </span>;
      return <li key={visit.id} className="relative">
        {index < visits.length - 1 && <span aria-hidden="true" className="absolute left-[10px] top-[30px] -bottom-[6px] w-0.5 bg-slate-300/70" />}
        {job && onSelectJob
          ? <button type="button" onClick={() => onSelectJob(job.jobNumber)} aria-label={`Stop ${index + 1}, ${kind} ${job.jobNumber}, ${when}`}
              className="block w-full min-w-0 rounded-lg text-left hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600">{body}</button>
          : body}
      </li>;
    })}</ol>
  </div>;
}
