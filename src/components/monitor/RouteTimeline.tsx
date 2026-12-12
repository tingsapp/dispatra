import type { Route } from '../../operations/api';
import type { Job } from '../../types';
import { clockTime } from '../../lib/dateTimeFormat';

const ROUTE_STATUS: Record<string, string> = { PLANNED: 'Not started', IN_PROGRESS: 'On route' };

/** Street and city of a saved stop address, without the country. */
const shortAddress = (text?: string) => (text ?? '').replace(/,\s*(Canada|USA|United States)$/i, '').split(',').slice(0, 2).join(',');

/** A route's visits in planned order, drawn like the order Timeline: a small dot on a thin line per stop, Pickup or
 *  Delivery with its Order number, then the time and street. The next stop's dot is accent blue; completed stops are
 *  muted and show when they were done. */
export function RouteTimeline({ route, jobs, timeZone, onSelectJob }: { route: Route; jobs: Job[]; timeZone?: string; onSelectJob?: (jobNumber: string) => void }) {
  const visits = [...route.stops].sort((a, b) => a.position - b.position);
  const byStop = new Map(jobs.flatMap(job => (job.pricingInput?.stops ?? []).map(stop => [stop.id, job] as const)));
  const done = visits.filter(visit => visit.status === 'COMPLETED').length;
  const next = visits.find(visit => visit.status !== 'COMPLETED');
  const orders = new Set(visits.map(visit => byStop.get(visit.stop_id)?.id ?? visit.stop_id)).size;
  return <div aria-label="Route timeline">
    <div className="flex items-baseline justify-between gap-2"><p className="text-xs text-slate-500">Route</p>
      <p className="text-[11px] text-slate-500">{ROUTE_STATUS[route.status] ?? route.status} · {orders} {orders === 1 ? 'order' : 'orders'} · {done ? `${done}/${visits.length} stops` : `${visits.length} stops`}</p></div>
    <ol className="mt-2 space-y-2 border-l border-slate-200 pl-3">{visits.map(visit => {
      const job = byStop.get(visit.stop_id), current = visit === next, completed = visit.status === 'COMPLETED';
      const kind = visit.stop.kind === 'PICKUP' ? 'Pickup' : 'Delivery';
      const when = completed ? `Done ${clockTime(visit.completed_at, timeZone)}` : visit.arrived_at ? `Arrived ${clockTime(visit.arrived_at, timeZone)}` : clockTime(visit.planned_at, timeZone);
      const body = <>
        <span aria-hidden="true" className={`absolute -left-[16.5px] top-1.5 h-2 w-2 rounded-full ${current ? 'bg-app-accent' : completed ? 'bg-slate-400' : 'bg-slate-300'}`} />
        <span className={`block truncate text-[13px] leading-5 ${current ? 'font-medium text-slate-900' : completed ? 'text-slate-500' : 'text-slate-700'}`}>{kind} · {job?.jobNumber ?? 'Order'}</span>
        <span className="block truncate text-xs leading-4 text-slate-500">{when} · {shortAddress(visit.stop.address?.text)}</span>
      </>;
      return <li key={visit.id} className="relative">{job && onSelectJob
        ? <button type="button" onClick={() => onSelectJob(job.jobNumber)} aria-label={`${kind} ${job.jobNumber}, ${when}`}
            className="block w-full min-w-0 rounded text-left hover:text-app-accent focus-visible:outline-2 focus-visible:outline-blue-600">{body}</button>
        : body}</li>;
    })}</ol>
  </div>;
}
