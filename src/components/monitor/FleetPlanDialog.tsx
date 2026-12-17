import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { operations, type DispatchDecision } from '../../operations/api';
import { useEntityDialog } from '../entities/useEntityDialog';
import { Dialog, DialogBody, DialogFooter, DialogHeader } from '../ui/Dialog';
import { Switch } from '../ui/Switch';
import { Button } from '../ui/button';

type Outcome = { ok: true } | { ok: false; message: string };

/** MANUAL "Plan all": the API proposes a driver for each of today's New Orders; the dispatcher keeps or skips each row and
 * Approve all assigns the kept rows one at a time, in the plan's order, through the same approval as a single recommendation. */
export function FleetPlanDialog({ slug, orderNumber, onClose, onFinished }: {
  slug: string; orderNumber: (orderId: string) => string; onClose: () => void; onFinished: (assigned: number, failed: number) => Promise<unknown> | void;
}) {
  const plan = useQuery({ queryKey: ['operations', slug, 'dispatch-plan'], queryFn: () => operations.dispatchPlan(slug), gcTime: 0, retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false });
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const close = () => { if (!running) onClose(); };
  useEntityDialog(true, close);
  const rows = plan.data ?? [];
  const selected = rows.filter(row => row.candidates.length > 0 && !skipped.has(row.id) && !outcomes[row.id]?.ok);
  const approveAll = async () => {
    setRunning(true);
    let assigned = 0, failed = 0;
    for (const row of selected) {
      try { await operations.approveDispatch(slug, row, row.candidates[0].driver_id); assigned++; setOutcomes(current => ({ ...current, [row.id]: { ok: true } })); }
      catch (failure) { failed++; setOutcomes(current => ({ ...current, [row.id]: { ok: false, message: failure instanceof Error ? failure.message : 'Could not assign the driver.' } })); }
    }
    setRunning(false); setFinished(true);
    await onFinished(assigned, failed);
  };
  const toggle = (row: DispatchDecision, keep: boolean) => setSkipped(current => { const next = new Set(current); if (keep) next.delete(row.id); else next.add(row.id); return next; });
  const assignable = rows.filter(row => row.candidates.length > 0).length;
  return <Dialog size="lg" onClose={close} label="Plan all new orders">
    <DialogHeader title="Plan today’s new orders" description="Each order gets its best driver. Skip any you want to assign yourself." onClose={close} closeDisabled={running} />
    <DialogBody className="space-y-2 text-xs">
      {plan.isPending && <p role="status" className="py-3 text-slate-500">Checking every driver for today’s new orders…</p>}
      {plan.isError && <p role="alert" className="py-2 text-rose-700">{plan.error instanceof Error ? plan.error.message : 'Could not plan the orders.'} <button type="button" className="underline" onClick={() => plan.refetch()}>Try again</button></p>}
      {plan.isSuccess && !rows.length && <p className="py-3 text-slate-500">No new orders are scheduled for today.</p>}
      {rows.length > 0 && <ul aria-label="Proposed assignments" className="divide-y divide-slate-100 rounded-xl border border-slate-200">
        {rows.map(row => {
          const best = row.candidates[0], outcome = outcomes[row.id], number = orderNumber(row.order_id);
          return <li key={row.id} className="flex items-start gap-3 px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="font-medium text-slate-900">{number}</div>
              {best ? <>
                <div className="text-slate-800">{best.driver_name} <span className="text-slate-500">· {best.driver_number} · {best.vehicle_name}</span></div>
                {best.reason && <div className="truncate text-slate-500" title={best.reason}>{best.reason}</div>}
              </> : <>
                <div className="flex items-center gap-1 font-medium text-amber-700"><AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />No driver can take this order</div>
                {row.excluded.length ? <ul className="text-slate-500">{row.excluded.slice(0, 3).map(item => <li key={item.driver_id}><span className="text-slate-700">{item.driver_name}</span> · {item.reason}</li>)}
                  {row.excluded.length > 3 && <li>{row.excluded.length - 3} more drivers cannot take it.</li>}</ul> : <div className="text-slate-500">No active drivers are registered.</div>}
              </>}
              {outcome?.ok && <div className="mt-1 flex items-center gap-1 text-emerald-700"><CheckCircle2 className="size-3.5" aria-hidden="true" />Assigned</div>}
              {outcome && outcome.ok === false && <div role="alert" className="mt-1 text-rose-700">{outcome.message}</div>}
            </div>
            {best && !outcome?.ok && <label className="flex shrink-0 items-center gap-2 text-slate-600">
              <span>{skipped.has(row.id) ? 'Skip' : 'Assign'}</span>
              <Switch checked={!skipped.has(row.id)} disabled={running} onCheckedChange={keep => toggle(row, keep)} aria-label={`Assign ${number} to ${best.driver_name}`} />
            </label>}
          </li>;
        })}
      </ul>}
      {rows.length > 0 && <p className="text-slate-400">Travel times are estimates; each assignment re-checks the route.</p>}
    </DialogBody>
    <DialogFooter note={rows.length > 0 ? `${selected.length} of ${assignable} to assign` : undefined}>
      <Button type="button" variant="outline" onClick={close} disabled={running}>{finished ? 'Close' : 'Cancel'}</Button>
      <Button type="button" onClick={approveAll} disabled={running || !selected.length} aria-busy={running}>{running ? 'Assigning…' : finished && selected.length ? 'Retry failed' : 'Approve all'}</Button>
    </DialogFooter>
  </Dialog>;
}
