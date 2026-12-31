import { useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeft, Ban, CheckCircle2, Copy, MapPin, PackageX, RotateCcw, Truck } from 'lucide-react';
import { OrderStatusBadge } from './OrderStatusBadge';
import { Dialog, DialogBody, DialogFooter, DialogHeader } from '../ui/Dialog';
import { Button } from '../ui/button';
import { usePendingAction } from '../ui/usePendingAction';
import { Select } from '../ui/Select';
import { Detail, OrderDossierSections } from './OrderDossierSections';
import { orderAssignable, orderAttention, orderEditable, orderLifecycle, orderLocatable } from '../../domain/validation';
import { LATE_ATTENTION } from '../../domain/operations';
import { orderCancellable, orderCompletable } from './useOrderDetails';
import { ProofOfDelivery, proofAvailable } from './ProofOfDelivery';
import { ProgressUpdates } from './ProgressUpdates';
import { companySlugForCurrentPath } from '../../lib/pageRoutes';
import { Tabs } from '../ui/Tabs';
import { CompanyChatPanel } from '../chat/CompanyChatDialog';
import { OrderChat } from '../chat/OrderChat';
import type { WorkspaceContext } from '../../lib/workspaceContext';
import type { Driver, Job } from '../../types';
import { PrintMenu } from './PrintMenu';
import { FreightLoadSections } from '../../freight/LoadDetails';
import { cad } from '../../freight/InvoicesPage';

/** The dispatcher's order details dialog, shared by the Orders list and the Monitor. */
export function OrderDetailsDialog({ job, ctx, drivers, jobs = [], onClose, onReassign, onEdit, onLocate, onComplete, onNotDelivered, onCancel, onRebook, page = false }: {
  job: Job; ctx: WorkspaceContext; drivers: Driver[]; onClose: () => void;
  /** Draw as a full page inside Loads (back link instead of a close button); the Monitor keeps the dialog. */
  page?: boolean;
  /** Open orders, so drivers held by a Direct order are labelled. */
  jobs?: Job[];
  onReassign: (job: Job, driverId: string) => void | Promise<void>; onEdit?: (job: Job) => void; onLocate?: (job: Job) => void;
  onComplete?: (job: Job) => void | Promise<void>; onNotDelivered?: (job: Job) => void | Promise<void>; onCancel?: (job: Job) => void | Promise<void>; onRebook?: (job: Job) => void;
}) {
  const savedDriver = job.assignedDriverId || 'unassigned';
  const [selectedDriver, setSelectedDriver] = useState(savedDriver);
  const [saving, setSaving] = useState(false);
  const [detailsTab, setDetailsTab] = useState('details');
  const completion = usePendingAction();
  const cancellation = usePendingAction();
  const failure = usePendingAction();
  useEffect(() => { setSelectedDriver(savedDriver); }, [job.id, savedDriver]);
  useEffect(() => { setDetailsTab('details'); }, [job.id]);
  // A load page starts at its header, not where the list was scrolled.
  useEffect(() => { if (page) { window.scrollTo?.(0, 0); document.querySelectorAll('.app-workspace main, main').forEach(node => node.scrollTo?.(0, 0)); } }, [page, job.id]);
  const assignable = orderAssignable(job);
  const changed = selectedDriver !== savedDriver;
  const confirmAssignment = async () => {
    if (!assignable || !changed || saving) return;
    setSaving(true);
    try { await onReassign(job, selectedDriver); }
    finally { setSaving(false); }
  };
  const requested = job.pricingInput?.preferredDriverId;
  const required = job.pricingInput?.requiredDriverId;
  const editable = !!onEdit && orderEditable(job);
  const completable = !!onComplete && orderCompletable(job);
  const cancellable = !!onCancel && orderCancellable(job);
  const locatable = !!onLocate && orderLocatable(job);
  const cancelled = orderLifecycle(job) === 'CANCELLED';
  // Like the API's order chats, a closed Order's messages are history only.
  const closed = cancelled ? 'cancelled' : orderLifecycle(job) === 'COMPLETED' ? 'completed' : null;
  // Freight loads open the rate-con form; the courier order form can't duplicate them.
  const freight = !!job.broker;
  const rebookable = !!onRebook && !!job.pricingInput && !freight;
  const slug = companySlugForCurrentPath();
  const late = orderAttention(job).filter(row => LATE_ATTENTION.has(row.flag));
  // One short headline; exact times stay in the stops and the Orders list.
  const lateTitle = late.length > 1 && late.every(row => row.label.endsWith(' missed')) ? 'Pickup and delivery missed' : late.map(row => row.label).join(' · ');
  const actions = <>
      {cancelled && <p className="text-sm text-slate-500 sm:mr-auto">Cancelled orders can’t be changed.</p>}
      {rebookable && <Button variant="outline" onClick={() => onRebook!(job)}>{cancelled ? <><RotateCcw /> Rebook as new order</> : <><Copy /> Duplicate</>}</Button>}
      {editable && <Button variant="outline" onClick={() => onEdit!(job)}>Edit</Button>}
      {cancellable && <Button loading={cancellation.pending} disabled={completion.pending || failure.pending} variant="outline" className="text-rose-700" onClick={() => cancellation.run(() => onCancel!(job))}><Ban /> Cancel</Button>}
      {completable && onNotDelivered && <Button loading={failure.pending} disabled={completion.pending || cancellation.pending} variant="outline" className="text-rose-700" onClick={() => failure.run(() => onNotDelivered(job))}><PackageX /> Not delivered</Button>}
      {completable && <Button loading={completion.pending} disabled={cancellation.pending || failure.pending} variant="outline" onClick={() => completion.run(() => onComplete!(job))}><CheckCircle2 /> Complete</Button>}
      {locatable && <Button onClick={() => onLocate!(job)}><MapPin /> Locate on Monitor</Button>}
  </>;
  const content = <>
      {late.length > 0 && <div role="alert" className="flex gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><div><p className="font-medium">{lateTitle}</p><p className="mt-0.5 text-rose-700">{cancellable ? 'Reschedule or cancel this order.' : 'Reschedule this order.'}</p></div></div>}
      <Tabs key={job.id} label="Order details tabs" onActiveChange={setDetailsTab} items={[
        { id: 'details', label: 'Details', content: <>
          {(() => { const dispatch = <section className={freight ? 'app-detail-panel space-y-3' : 'rounded-xl border border-slate-200 p-5 space-y-3'}>
            <h4 className="app-section-title flex items-center gap-1.5">{!freight && <Truck className="h-3.5 w-3.5" />}Dispatch</h4>
            <div>
              <label className="app-label">{freight ? `Driver${job.customerName ? ` (${job.customerName})` : ''}` : 'Assigned driver'}</label>
              {assignable ? <>
              <Select aria-label="Reassign driver" className="w-full" value={selectedDriver} disabled={saving} onValueChange={setSelectedDriver}
                options={[{ value: 'unassigned', label: 'Unassigned (needs dispatch)' },
                  ...drivers.filter(d => !freight || !job.customerId || d.carrierId === job.customerId || d.id === job.assignedDriverId).map((d) => ({ value: d.id, disabled: !!required && d.id !== required, label: `${d.name} (${d.driverNumber ?? d.id}) · ${d.statusLabel} (${d.vehicle.split(' ')[0]})${d.id === requested ? ' · Requested' : ''}` }))]} />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500" role="status">{changed ? 'Driver change ready to confirm.' : freight && !drivers.some(d => d.carrierId === job.customerId) ? `${job.customerName || 'This carrier'} has no drivers yet. Add them in the carrier file.` : 'Select a driver, then confirm to save.'}</p>
                <Button loading={saving} size="sm" disabled={!changed || saving} onClick={confirmAssignment}>{saving ? 'Confirming…' : 'Confirm'}</Button>
              </div>
              </> : <p className="text-sm text-slate-700">{drivers.find(driver => driver.id === job.assignedDriverId)?.name ?? job.driverName ?? (job.assignedDriverId ? 'Saved driver unavailable' : 'Unassigned')}<span className="mt-1 block text-xs text-slate-500">Driver changes are unavailable after an order closes.</span></p>}
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
              {required && <Detail label="Carrier's assigned driver" value={job.pricingInput?.requiredDriverName ?? drivers.find(d => d.id === required)?.name ?? 'Saved driver (unavailable)'} hint="This order requires this driver." />}
              {!required && requested && <Detail label="Carrier's requested driver" value={drivers.find(d => d.id === requested)?.name ?? 'Driver no longer available'}
                hint={job.assignedDriverId && job.assignedDriverId !== requested ? 'Assigned to a different driver' : null} />}
              <Detail label="Notes for driver" value={job.handlingInstructions} />
            </dl>
          </section>;
          return freight && slug ? <FreightLoadSections slug={slug} job={job} ctx={ctx} dispatch={dispatch} layout={page ? 'page' : 'stack'} />
            : <OrderDossierSections job={job} ctx={ctx} dispatch={dispatch} />; })()}
          {slug && proofAvailable(job.lifecycleStatus) && <ProofOfDelivery slug={slug} orderId={job.id} timeZone={ctx.billing.general.timeZone} />}
        </> },
        { id: 'progress', label: 'Progress updates', hidden: !slug, keepMounted: false,
          content: slug && <ProgressUpdates slug={slug} orderId={job.id} timeZone={ctx.billing.general.timeZone} /> },
        { id: 'shipper-message', label: 'Message carrier', hidden: !slug, keepMounted: false,
          content: slug && <div className="app-chat-card">{job.customerId
            ? <CompanyChatPanel slug={slug} shipperId={job.customerId} timeZone={ctx.billing.general.timeZone} closedReason={closed ? `This order is ${closed}. The chat is read-only.` : undefined} />
            : <OrderChat slug={slug} orderId={job.id} initialKind="DISPATCH_SHIPPER" timeZone={ctx.billing.general.timeZone} />}</div> },
        { id: 'driver-message', label: 'Message driver', hidden: !slug || !job.assignedDriverId, keepMounted: false,
          content: slug && job.assignedDriverId && <div className="app-chat-card"><OrderChat key={`${job.id}:${job.assignedDriverId}`} slug={slug} orderId={job.id} initialKind="DISPATCH_DRIVER" expectedDriverId={job.assignedDriverId} timeZone={ctx.billing.general.timeZone} /></div> },
      ]} />
  </>;
  if (page) return <div className="app-page app-list-page flex h-full w-full flex-col overflow-hidden">
    <header className="app-page-header page-content shrink-0">
      <div className="min-w-0 flex-1 basis-72">
        <button type="button" onClick={onClose} className="mb-3 inline-flex items-center gap-1.5 rounded-lg text-sm text-app-muted hover:text-slate-900"><ArrowLeft className="h-4 w-4" aria-hidden="true" />All loads</button>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><h1 className="app-page-title">{job.jobNumber}</h1><OrderStatusBadge order={job} attention={late.length > 0} /></div>
        <p className="mt-2 text-base leading-6 text-app-muted">{freight ? `${job.broker!.name}${job.customerName ? ` · ${job.customerName}` : ''}` : job.customerName || job.serviceLevel || job.jobType}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2"><PrintMenu job={job} ctx={ctx} />{detailsTab === 'details' && (editable || completable || cancellable || locatable || rebookable) && actions}</div>
    </header>
    <div className="page-content flex-1 space-y-5 overflow-y-auto pb-10 pt-2">{content}</div>
  </div>;
  return <Dialog size="lg" onClose={onClose}>
    <DialogHeader onClose={onClose} title={<>
      <span>{job.jobNumber}</span>
      {freight ? <span className="text-sm font-normal text-slate-600">{job.broker!.name} · {cad(job.bookingFacts?.imported_total ?? job.pricing?.total)}</span> : <>
      <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-slate-100 text-slate-700 border border-slate-200">{job.serviceLevel || job.jobType}</span>
      {job.pricing?.status === 'PRICED' && <span className="text-sm font-normal text-slate-600">${job.pricing.total.toFixed(2)} {job.pricing.currency}</span>}</>}
    </>}><PrintMenu job={job} ctx={ctx} /></DialogHeader>
    <DialogBody className="space-y-5">{content}</DialogBody>
    {detailsTab === 'details' && (editable || completable || cancellable || locatable || rebookable) && <DialogFooter>{actions}</DialogFooter>}
  </Dialog>;
}
