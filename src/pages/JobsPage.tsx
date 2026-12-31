import { DetailsButton } from '../components/ui/DetailsButton';
import { RecordDialogBoundary } from '../components/monitor/RecordDialogBoundary';
import { clockText, clockTime, dateTime } from '../lib/dateTimeFormat';
import { cad } from '../freight/InvoicesPage';
import { DriverAssignmentMenu } from '../components/entities/DriverAssignmentMenu';
import { OrderDateFilter, type OrderDateSelection } from '../components/orders/OrderDateFilter';
import { formatDateValue } from '../lib/dateValues';
import { Button } from '../components/ui/button';
import { AlertTriangle, MapPin, Package, Phone, Plus, Navigation, Check } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { companySlugForCurrentPath } from '../lib/pageRoutes';
import { allOperations, operations } from '../operations/api';
import { OrderDetailsDialog } from '../components/orders/OrderDetailsDialog';
import { FreightLoadDialog } from '../components/orders/FreightLoadDialog';
import { brokerDirectory } from '../freight/brokers';
import { ArchivedOrders } from '../components/orders/ArchivedOrders';
import { useCompanyWorkspaceContext, useOrderAssignment, useOrderCancellation, useOrderCompletion, useOrderNotDelivered } from '../components/orders/useOrderDetails';
import { useEntityDialog } from '../components/entities/useEntityDialog';
import { PageHeader } from '../components/layout/PageHeader';
import { SearchInput } from '../components/ui/SearchInput';
import { orderAttention, orderEditable, orderLifecycle, orderLocatable } from '../domain/validation';
import { LATE_ATTENTION } from '../domain/operations';
import { describePrice, loadWorkspaceContext } from '../lib/workspaceContext';
import { Driver, Job } from '../types';
import { formatPhone } from '../lib/phone';
import { formatWhen } from '../components/orders/OrderDossierSections';
import { OrderTrackingDialog, trackable } from '../components/orders/OrderTracking';
import type { Notify } from '../components/ui/popupFeedback';
import { StatusBadge, STATUS_TONES } from '../components/ui/StatusBadge';
import { LOAD_STAGES, loadStage } from '../components/orders/OrderStatusBadge';

interface JobsPageProps {
  /** Render shared record dialogs over the Monitor without the list page. */
  dialogsOnly?: boolean;
  onDialogsClose?: () => void;
  jobs: Job[];
  drivers: Driver[];
  onSelectJob: (jobNumber: string) => void;
  onUpdateJob?: (updatedJob: Job) => void;
  onNotification: Notify;
  /** Opens this load's edit form once data is ready (e.g. "Edit load" from the Monitor). */
  editJobId?: string | null;
  onEditHandled?: () => void;
  /** Opens this load's page (from a carrier file, chat or notification). */
  openJobId?: string | null;
  onOpenJobHandled?: () => void;
}

/** API instants in the company time zone; offset-less wall times as written; legacy saved clock text in 24-hour form. */
const scheduleText = (value: string | undefined, timeZone: string) => {
  if (!value || Number.isNaN(new Date(value).getTime())) return clockText(value ?? '');
  const wall = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.exec(value.slice(0, 16));
  return /[zZ]$|[+-]\d\d:\d\d$/.test(value) || !wall ? formatWhen(value, timeZone) : formatWhen(`${wall[0]}Z`, 'UTC');
};
const instant = (value?: string | null): value is string => !!value && /[zZ]$|[+-]\d\d:\d\d$/.test(value);
const dayOf = (value: string, timeZone: string) => new Date(value).toLocaleDateString('en-CA', { timeZone });
/** A delivery window in the pickup line's date-and-time form; a same-day end shows only its time. */
const windowText = (start: string | undefined, end: string | undefined, timeZone: string) => {
  if (instant(start) && instant(end)) return `${dateTime(start, timeZone)}–${dayOf(start, timeZone) === dayOf(end, timeZone) ? clockTime(end, timeZone) : dateTime(end, timeZone)}`;
  return instant(end) ? `by ${dateTime(end, timeZone)}` : instant(start) ? `from ${dateTime(start, timeZone)}` : '';
};
/** Missed pickup/delivery chips replace the Operational risk alerts that describe the same lateness. */
const statusNotes = (job: Job) => {
  const notes = orderAttention(job);
  return notes.some(a => LATE_ATTENTION.has(a.flag)) ? notes.filter(a => a.flag !== 'OPERATIONAL') : notes;
};
type PaperKey = 'rate_con' | 'bol' | 'pod';
const PAPERS: [PaperKey, string][] = [['rate_con', 'Rate con'], ['bol', 'BOL'], ['pod', 'POD']];
/** Papers a dispatcher must chase: no truck rolls without a signed rate con, and nobody is paid without the POD. */
/** Freight lanes read city to city; the full address stays in the tooltip and the details. */
const place = (stop: { city?: string; provinceCode?: string } | undefined, fallback: string) => stop?.city ? [stop.city, stop.provinceCode].filter(Boolean).join(', ') : fallback;
const paperAlerts = (job: Job): string[] => {
  if (!job.broker || job.outcome === 'NOT_DELIVERED') return [];
  const lifecycle = orderLifecycle(job);
  return [['ASSIGNED', 'IN_PROGRESS'].includes(lifecycle) && !job.papers?.rate_con && 'No rate con', lifecycle === 'COMPLETED' && !job.papers?.pod && 'POD missing'].filter((text): text is string => !!text);
};
const needsAttention = (job: Job) => paperAlerts(job).length > 0 || (!['COMPLETED', 'CANCELLED'].includes(orderLifecycle(job)) && statusNotes(job).length > 0);
type LoadFilter = 'all' | 'NEW' | 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'attention' | 'archived';
export function JobsPage({ dialogsOnly = false, onDialogsClose, jobs, drivers, onSelectJob, onUpdateJob, onNotification, editJobId, onEditHandled, openJobId, onOpenJobHandled }: JobsPageProps) {
  const slug = companySlugForCurrentPath()!;
  const queryClient = useQueryClient();
  const { ctx: liveCtx, settings: settingsQuery, catalog: catalogQuery, shippers: shipperQuery } = useCompanyWorkspaceContext(slug);
  const orderQuery = useQuery({ queryKey: ['operations', slug, 'orders'], queryFn: () => allOperations.orders(slug), enabled: !!slug });
  // Outside a company workspace (tests) the list reads the browser store's pricing context.
  const [localCtx] = useState(() => loadWorkspaceContext());
  const workspaceCtx = liveCtx ?? localCtx;
  const timeZone = workspaceCtx.billing.general.timeZone;
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<LoadFilter>('all');
  const [lifecycleFilter, setLifecycleFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<OrderDateSelection>({ kind: 'all' });
  const today = formatDateValue(new Date());
  const [activeJobDossier, setActiveJobDossier] = useState<Job | null>(null);
  const [trackingJob, setTrackingJob] = useState<Job | null>(null);
  // New and edited loads use the rate-con form.
  const [freightDialog, setFreightDialog] = useState<{ job: Job | null } | null>(null);
  const closeFreightDialog = () => { setFreightDialog(null); if (dialogsOnly) onDialogsClose?.(); };
  const freightSaved = async (saved: { number: string }, created: boolean) => {
    setFreightDialog(null);
    onNotification(`${created ? 'Created' : 'Updated'} load ${saved.number}.`, 'success');
    await Promise.all([queryClient.invalidateQueries({ queryKey: ['operations', slug, 'orders'] }), queryClient.invalidateQueries({ queryKey: ['operations', slug, 'routes'] }), queryClient.invalidateQueries({ queryKey: ['operations', slug, 'monitor'] })]);
    if (dialogsOnly) onDialogsClose?.();
  };
  const openCreateModal = () => { setActiveJobDossier(null); setFreightDialog({ job: null }); };
  const openEditOrder = (job: Job) => { if (orderEditable(job)) { setActiveJobDossier(null); setFreightDialog({ job }); } };
  useEffect(() => {
    if (!editJobId) return;
    const job = jobs.find(row => row.id === editJobId);
    if (!job) return;
    openEditOrder(job); onEditHandled?.();
  }, [editJobId, jobs]);
  useEffect(() => {
    if (!openJobId) return;
    const job = jobs.find(row => row.id === openJobId);
    if (!job) return;
    setActiveJobDossier(job); onOpenJobHandled?.();
  }, [openJobId, jobs]);

  const [reassigningJobId, setReassigningJobId] = useState<string | null>(null);

  // Filtered jobs
  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        job.jobNumber.toLowerCase().includes(q) ||
        job.customerName.toLowerCase().includes(q) ||
        job.pickupAddress.toLowerCase().includes(q) ||
        job.dropoffAddress.toLowerCase().includes(q) ||
        (job.driverName && job.driverName.toLowerCase().includes(q)) ||
        (job.assignedDriverId && job.assignedDriverId.toLowerCase().includes(q)) || [job.referenceNumbers, ...(job.tags ?? []), ...(job.pricingInput?.stops.map(s => [s.label, s.contactName, s.contactPhone].join(' ')) ?? [])].join(' ').toLowerCase().includes(q);

      const matchesStatus =
        statusFilter === 'all' || (statusFilter === 'attention' ? needsAttention(job) : orderLifecycle(job) === statusFilter);

      const matchesType =
        typeFilter === 'all' || job.serviceId === typeFilter;
      // Legacy demo orders have time-only schedules; treat those as today's orders.
      const scheduledDate = job.pricingInput?.scheduledAt?.match(/^\d{4}-\d{2}-\d{2}/)?.[0]
        ?? job.scheduledTime.match(/^\d{4}-\d{2}-\d{2}/)?.[0]
        ?? today;
      const matchesDate = dateFilter.kind === 'all' || (dateFilter.kind === 'day'
        ? scheduledDate === dateFilter.date
        : scheduledDate >= dateFilter.from && scheduledDate <= dateFilter.to);

      return matchesSearch && matchesStatus && matchesType && matchesDate && (lifecycleFilter === 'all' || (lifecycleFilter === 'attention' ? orderAttention(job).length > 0 : orderLifecycle(job) === lifecycleFilter));
    }).sort((a, b) => (Date.parse(b.createdAt ?? '') || 0) - (Date.parse(a.createdAt ?? '') || 0)); // newest first
  }, [jobs, searchQuery, statusFilter, typeFilter, lifecycleFilter, dateFilter, today]);

  // Metrics
  const stageCount = (lifecycle: string) => jobs.filter(j => j.outcome !== 'NOT_DELIVERED' && orderLifecycle(j) === lifecycle).length;
  const attentionCount = jobs.filter(needsAttention).length;
  const [paperBusy, setPaperBusy] = useState('');
  const togglePaper = async (job: Job, paper: PaperKey, received: boolean) => {
    if (!slug || paperBusy) return;
    setPaperBusy(job.id + paper);
    try {
      await operations.markPaper(slug, { id: job.id, version: job.version ?? 1 }, paper, received);
      await queryClient.invalidateQueries({ queryKey: ['operations', slug, 'orders'] });
    } catch (error) { onNotification(error instanceof Error ? error.message : 'Could not update the paper.'); }
    finally { setPaperBusy(''); }
  };

  const reassign = useOrderAssignment({ slug, jobs, drivers, onUpdateJob, onNotification });
  const handleReassignDriver = async (job: Job, driverId: string) => {
    const result = await reassign(job, driverId);
    if (!result) return false;
    setReassigningJobId(null);
    if (result.updated && activeJobDossier?.id === job.id) setActiveJobDossier(result.updated);
    return true;
  };
  const complete = useOrderCompletion({ slug, onUpdateJob, onNotification });
  const cancel = useOrderCancellation({ slug, onUpdateJob, onNotification });
  const notDelivered = useOrderNotDelivered({ slug, onUpdateJob, onNotification });
  const handleCloseOrder = (close: typeof complete) => async (job: Job) => {
    const result = await close(job);
    if (!result) return;
    if (!result.updated) setActiveJobDossier(null);
    else if (activeJobDossier?.id === job.id) setActiveJobDossier(result.updated);
  };

  // Outside the Monitor a load opens as its own page in place of the list; Back returns to it.
  const loadPage = !dialogsOnly && !!activeJobDossier;
  useEffect(() => { if (!loadPage) return; const back = () => setActiveJobDossier(null); window.history.pushState({ dispatraLoad: true }, ''); window.addEventListener('popstate', back); return () => { window.removeEventListener('popstate', back); if (window.history.state?.dispatraLoad) window.history.back(); }; }, [loadPage]);
  useEntityDialog(!!activeJobDossier && !loadPage, () => setActiveJobDossier(null));

  return (
    <div className={dialogsOnly || loadPage ? "contents" : "app-page app-list-page h-full w-full flex flex-col overflow-hidden font-sans"}>
      {dialogsOnly && <RecordDialogBoundary open={!!activeJobDossier || !!freightDialog} pending={settingsQuery.isPending || catalogQuery.isPending || shipperQuery.isPending || orderQuery.isPending}
        error={settingsQuery.error || catalogQuery.error || shipperQuery.error || orderQuery.error}
        onRetry={() => Promise.all([settingsQuery.refetch(), catalogQuery.refetch(), shipperQuery.refetch(), orderQuery.refetch()])} onClose={() => onDialogsClose?.()} />}
      {!dialogsOnly && !loadPage && <>
      <PageHeader title="Loads" description="Every load from booked to delivered: lane, carrier, driver and rate." actions={<>
          <Button type="button" onClick={openCreateModal} className="app-action app-primary"><Plus className="w-3.5 h-3.5" />New load</Button>
      </>} />

      <div className="page-content flex-1 overflow-y-auto py-6 space-y-6">
        {slug && (orderQuery.isPending || !liveCtx) && <p role="status" className="text-sm text-slate-500">Loading loads…</p>}
        {(orderQuery.error || settingsQuery.error || catalogQuery.error || shipperQuery.error) && <p role="alert" className="text-sm text-rose-700">Could not load loads. Retry from the workspace.</p>}
        {/* SEARCH, DATE AND STAGE: one stage row carries the counts, so nothing is shown twice */}
        <div className="space-y-3">
          <div className="app-list-toolbar">
            <SearchInput className="app-list-search" value={searchQuery} onChange={setSearchQuery} placeholder="Search loads, carriers or drivers" />
            <div className="app-list-filters">{statusFilter !== 'archived' && <OrderDateFilter value={dateFilter} onValueChange={setDateFilter} today={today} />}</div>
          </div>
          <div className="app-list-status app-stage-tabs" role="group" aria-label="Load stage">
            {([['all', 'All', jobs.length], ...LOAD_STAGES.map(([value, label]) => [value, label, stageCount(value)]), ['attention', 'At risk', attentionCount], ...(slug ? [['archived', 'Archived', null]] : [])] as [LoadFilter, string, number | null][]).map(([value, label, count]) =>
              <button key={value} type="button" onClick={() => setStatusFilter(value)} aria-pressed={statusFilter === value} aria-label={count != null ? `${label} (${count})` : undefined} className="app-tab inline-flex items-center gap-2 whitespace-nowrap">{label}{count != null && <span className="app-tab-count" data-alert={value === 'attention' && count > 0 ? '' : undefined}>{count}</span>}</button>)}
          </div>
        </div>

        {/* JOBS TABLE */}
        <div className="app-table-shell bg-white overflow-hidden">
          {statusFilter === 'archived' && slug ? <ArchivedOrders slug={slug} search={searchQuery} timeZone={timeZone} onNotification={onNotification} /> : filteredJobs.length === 0 ? (
            <div className="p-12 text-center">
              <Package className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <h3 className="app-section-title text-slate-800">{jobs.length ? 'No loads match your filter' : 'No loads yet'}</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                {jobs.length ? 'Clear the search or pick another stage.' : 'Add a load with New load once the broker has agreed the rate.'}
              </p>
              {jobs.length > 0 && <button
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                  setTypeFilter('all'); setLifecycleFilter('all'); setDateFilter({ kind: 'all' });
                }}
                className="mt-4 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Clear all filters
              </button>}
            </div>
          ) : (
            <div className="overflow-x-auto">
            <table aria-label="Loads" className="app-table w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/75 border-b border-slate-200 text-xs font-medium text-slate-600">
                  <th className="py-3 px-4">Load</th>
                  <th className="py-3 px-4">Pickup → delivery</th>
                  <th className="py-3 px-4">Carrier · driver</th>
                  <th className="py-3 px-4">Broker · rate</th>
                  <th className="py-3 px-4">Papers</th>
                  <th className="py-3 px-4 text-right"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-800">
                {filteredJobs.map((job) => {
                  const assignedDriver = drivers.find((d) => d.id === job.assignedDriverId);
                  const stage = loadStage(job);
                  const zone = timeZone, scheduled = job.pricingInput?.scheduledAt ?? job.scheduledTime;
                  const drop = [...(job.pricingInput?.stops ?? [])].reverse().find(stop => stop.type === 'DROPOFF');
                  const pickupStop = job.pricingInput?.stops.find(stop => stop.type === 'PICKUP');
                  const delivery = drop ? windowText(drop.windowStart, drop.windowEnd, zone) : '';
                  const stops = job.pricingInput?.stops.length ?? job.stopsCount;
                  const price = describePrice(job);
                  return (
                    <tr key={job.id} className="hover:bg-slate-50/80 transition-colors group cursor-pointer" onClick={() => setActiveJobDossier(job)}>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span className="font-medium text-slate-900">{job.jobNumber}</span>
                          <StatusBadge tone={stage.tone}>{stage.label}</StatusBadge>
                        </div>
                        {paperAlerts(job).length > 0 && <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {paperAlerts(job).map(text => <StatusBadge key={text} tone="danger"><AlertTriangle className="size-3" aria-hidden="true" />{text}</StatusBadge>)}
                        </div>}
                        {statusNotes(job).length > 0 && <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {statusNotes(job).map(a => LATE_ATTENTION.has(a.flag) ? <StatusBadge key={a.flag} tone="danger" title={a.detail}><AlertTriangle className="size-3" aria-hidden="true" />{a.label}</StatusBadge> : <span key={a.flag} className="text-xs text-amber-700" title={a.detail}>{a.label}</span>)}
                        </div>}
                      </td>
                      <td className="py-3.5 px-4 max-w-sm">
                        <div className="flex items-start gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-500 mt-1 flex-none" aria-hidden="true" />
                          <div className="min-w-0"><div className="truncate font-medium text-slate-800" title={job.pickupAddress}>{job.broker ? place(pickupStop, job.pickupAddress) : job.pickupAddress}</div><div className="text-slate-500" title="Pickup">{scheduleText(scheduled, zone)}</div></div></div>
                        <div className="flex items-start gap-1.5 mt-1.5"><span className="w-2 h-2 rounded-full bg-app-accent mt-1 flex-none" aria-hidden="true" />
                          <div className="min-w-0"><div className="truncate font-medium text-slate-800" title={job.dropoffAddress}>{job.broker ? place(drop, job.dropoffAddress) : job.dropoffAddress}</div>{delivery && <div className="text-slate-500" title="Delivery">{delivery}</div>}</div></div>
                        {stops > 2 && <div className="mt-0.5 pl-3.5 text-xs text-slate-400">+{stops - 2} more stops</div>}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="font-medium text-slate-800">{job.customerName}</div>
                        {assignedDriver ? <div className="mt-0.5 text-slate-500">
                          {assignedDriver.name}{assignedDriver.vehicle ? ` · ${assignedDriver.vehicle.split(' ')[0]}` : ''}
                          {assignedDriver.phone && <a href={`tel:${assignedDriver.phone}`} className="ml-1.5 inline-flex items-center gap-1 text-slate-700 hover:underline" aria-label={`Call ${assignedDriver.name}`}><Phone className="w-3 h-3" aria-hidden="true" />{formatPhone(assignedDriver.phone)}</a>}
                        </div> : job.lifecycleStatus === 'NEW' ? <div className="mt-1">
                          <DriverAssignmentMenu drivers={job.broker && job.customerId ? drivers.filter(d => d.carrierId === job.customerId) : drivers} requestedId={job.pricingInput?.preferredDriverId} requiredId={job.pricingInput?.requiredDriverId} open={reassigningJobId === job.id}
                            onOpenChange={open => setReassigningJobId(open ? job.id : null)}
                            onSelect={driverId => handleReassignDriver(job, driverId)} />
                        </div> : <div className="mt-0.5 text-slate-500">{job.routeId ? 'Driver unavailable' : 'No driver'}</div>}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        {job.broker ? <>
                          <div className="font-medium text-slate-800">{job.broker.name}</div>
                        </> : <div className="text-slate-400">No broker</div>}
                        <div className={`mt-0.5 font-medium ${price.tone === 'ok' ? 'text-slate-900' : price.tone === 'warn' ? 'text-amber-700' : 'text-slate-400'}`}>{job.broker && job.bookingFacts?.imported_total != null ? cad(job.bookingFacts.imported_total) : price.text}</div>
                      </td>
                      <td className="py-3.5 px-4" onClick={(e) => e.stopPropagation()}>
                        {job.broker ? <div className="flex min-w-[8.5rem] flex-wrap gap-1" role="group" aria-label={`Papers for ${job.jobNumber}`}>{PAPERS.map(([key, name]) => {
                          const at = job.papers?.[key];
                          return <button key={key} type="button" aria-pressed={!!at} disabled={!slug || !!paperBusy} onClick={() => { void togglePaper(job, key, !at); }}
                            title={at ? `${name} received ${dateTime(at, zone)}. Click if it was marked by mistake.` : `Mark the ${name} received`}
                            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium transition-colors hover:brightness-95 disabled:opacity-60 ${STATUS_TONES[at ? 'success' : 'neutral']}`}>{at && <Check className="size-3" aria-hidden="true" />}{name}</button>;
                        })}</div> : <span className="text-slate-400">—</span>}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1">
                          {slug && trackable(job.lifecycleStatus) && <button type="button" onClick={() => setTrackingJob(job)} title="Track load" aria-label={`Track ${job.jobNumber}`}
                            className="p-1.5 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"><Navigation className="w-4 h-4" /></button>}
                          {orderLocatable(job) && <button type="button" onClick={() => onSelectJob(job.jobNumber)} title="Locate on Monitor"
                            className="p-1.5 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"><MapPin className="w-4 h-4" /></button>}
                          <DetailsButton name={job.jobNumber} onClick={() => setActiveJobDossier(job)} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          )}
        </div>
      </div>

      </>}

            {freightDialog && slug && <FreightLoadDialog slug={slug} timeZone={timeZone} carriers={shipperQuery.data ?? []} vehicleTypes={catalogQuery.data ?? []} knownBrokers={brokerDirectory(jobs)}         job={freightDialog.job} onClose={closeFreightDialog} onSaved={(saved, created) => { void freightSaved(saved, created); }} />}

      {activeJobDossier && <OrderDetailsDialog page={loadPage} job={jobs.find(row => row.id === activeJobDossier.id) ?? activeJobDossier} ctx={workspaceCtx} drivers={drivers} jobs={jobs} onClose={() => setActiveJobDossier(null)}
        onReassign={async (job, driverId) => { await handleReassignDriver(job, driverId); }} onEdit={openEditOrder} onComplete={handleCloseOrder(complete)} onNotDelivered={handleCloseOrder(notDelivered)} onCancel={handleCloseOrder(cancel)} onLocate={job => { onSelectJob(job.jobNumber); setActiveJobDossier(null); }} />}

      {trackingJob && slug && <OrderTrackingDialog slug={slug} orderId={trackingJob.id} orderNumber={trackingJob.jobNumber} timeZone={timeZone}
        version={jobs.find(job => job.id === trackingJob.id)?.version} onClose={() => setTrackingJob(null)}
        onOpenMap={() => { onSelectJob(trackingJob.jobNumber); setTrackingJob(null); }} />}

    </div>
  );
}
