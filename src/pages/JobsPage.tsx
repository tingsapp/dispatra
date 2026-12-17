import { RecordDialogBoundary } from '../components/monitor/RecordDialogBoundary';
import { usePendingAction } from '../components/ui/usePendingAction';
import { clockText, clockTime, dateTime } from '../lib/dateTimeFormat';
import { DriverAvatar } from '../components/DriverAvatar';
import { ListSummary } from '../components/layout/ListSummary';
import { DriverAssignmentMenu } from '../components/entities/DriverAssignmentMenu';
import { OrderDateFilter, type OrderDateSelection } from '../components/orders/OrderDateFilter';
import { formatDateValue } from '../lib/dateValues';
import { confirmDialog } from '../components/ui/ConfirmDialog';
import { Button } from '../components/ui/button';
import { Dialog, DialogFooter, DialogHeader } from '../components/ui/Dialog';
import {
CircleCheck,
UserRoundSearch,
AlertTriangle,
EllipsisVertical,
Clock,
MapPin,
Package,
Mail,
Phone,
Plus,
Navigation,
Upload
} from 'lucide-react';
import React,{ useEffect,useMemo,useRef,useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { companySlugForCurrentPath } from '../lib/pageRoutes';
import { allOperations, operations, type CatalogItem } from '../operations/api';
import { catalogFromUi } from '../operations/pricingAdapters';
import { assignableRoute, assignToDriver } from '../operations/assignment';
import { draftToInput, driverNote, emailDraftRow, inputToBooking, inputToDraftBooking, withDriverNote, withMatchedZones } from '../operations/orderAdapters';
import { OrderDetailsDialog } from '../components/orders/OrderDetailsDialog';
import { ArchivedOrders } from '../components/orders/ArchivedOrders';
import { EMAIL_DRAFT_STATUSES, IntakeDialog } from '../components/orders/EmailIntake';
import { EmailDraftSection, OriginalEmail } from '../components/orders/EmailDraftSection';
import type { EmailIntake, EmailIntakeDetail } from '../operations/api';
import { ImportOrdersDialog, useOrderImport } from '../components/orders/ImportOrdersDialog';
import { useCompanyPricingContext, useOrderAssignment, useOrderCancellation, useOrderCompletion, useOrderNotDelivered } from '../components/orders/useOrderDetails';
import { useOrderPreview } from '../components/orders/useOrderPreview';
import { useEntityDialog } from '../components/entities/useEntityDialog';
import { PageHeader } from '../components/layout/PageHeader';
import { OrderPricingForm } from '../components/pricing/OrderPricingForm';
import { AccessorialModal } from '../components/pricing/AccessorialModal';
import { PriceBreakdown } from '../components/pricing/PriceBreakdown';
import { withSurchargeRows } from '../lib/surchargeRows';
import { estimateAttention } from '../lib/estimateAttention';
import { actionableReviewMessages } from '../lib/emailDraftReview';
import { resolveFuelPercent } from '../lib/billingEngine';
import { QuotationMenu } from '../components/pricing/QuotationMenu';
import { buildQuotation } from '../lib/quotation';
import { SearchInput } from '../components/ui/SearchInput';
import { Select } from '../components/ui/Select';
import { companyRateRows, travelRows } from '../lib/companyTax';
import { normalizeOrderInput,rebookOrderInput,rescueOrderInput,snapshotCustomer,type CargoPlace } from '../domain/orderAdapters';
import { addressAt } from '../lib/googlePlaces';
import { lifecycleLabel,orderAttention,orderEditable,orderLifecycle,orderLocatable,validateOrderFacts } from '../domain/validation';
import { LATE_ATTENTION, ORDER_LIFECYCLES, ORDER_LIFECYCLE_LABELS } from '../domain/operations';
import {
createBookingInput,
describePrice,
loadPricingContext,
priceOrder
} from '../lib/orderPricing';
import { validateAssignment,validateBooking,validateBookingSchedule } from '../lib/organizationWorkflows';
import { formatWeight } from '../lib/units';
import { Driver,Job } from '../types';
import { PricingOrderInput } from '../types/pricing';
import { defaultRateCard } from '../lib/pricingEngine';
import { loadSimplePricingConfig, saveSimplePricingConfig } from '../lib/simplePricingStorage';
import type { AccessorialItem } from '../types/simplePricing';
import { formatPhone } from '../lib/phone';
import { formatWhen } from '../components/orders/OrderDossierSections';
import { OrderTrackingDialog, trackable } from '../components/orders/OrderTracking';
import type { Notify } from '../components/ui/popupFeedback';
import { loadSizeLabel } from '../lib/loadSize';
import { readyNowIfUnscheduled } from '../lib/serviceWindow';
import { directHolds } from '../domain/directHold';

interface JobsPageProps {
  /** Render shared record dialogs over the Monitor without the list page. */
  dialogsOnly?: boolean;
  onDialogsClose?: () => void;
  jobs: Job[];
  drivers: Driver[];
  onSelectJob: (jobNumber: string) => void;
  /** Browser-only order store (no company workspace); company workspaces refetch from the API. */
  onUpdateJob?: (updatedJob: Job) => void;
  onCreateJob?: (newJob: Job) => void;
  onNotification: Notify;
  /** Opens this order's edit form once data is ready (e.g. "Edit order" from the Monitor). */
  editJobId?: string | null;
  draftId?: string | null;
  onDraftHandled?: () => void;
  onEditHandled?: () => void;
}

/** Next order number: one past the highest existing #number. */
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
const nextJobNumber = (jobs: Job[]) => `#${jobs.reduce((max, job) => Math.max(max, Number(job.jobNumber.replace(/\D/g, '')) || 0), 1000) + 1}`;
export function JobsPage({
  dialogsOnly = false, onDialogsClose,
  jobs,
  drivers,
  onSelectJob,
  onUpdateJob,
  onCreateJob,
  onNotification,
  draftId, onDraftHandled,
  editJobId,
  onEditHandled
}: JobsPageProps) {
  const slug = companySlugForCurrentPath();
  const queryClient = useQueryClient();
  const { ctx: livePricingCtx, settings: settingsQuery, catalog: catalogQuery, rates: rateQuery, shippers: shipperQuery } = useCompanyPricingContext(slug);
  const orderQuery = useQuery({ queryKey: ['operations', slug, 'orders'], queryFn: () => allOperations.orders(slug!), enabled: !!slug });
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'in_progress' | 'at_risk' | 'archived'>('all');
  const [lifecycleFilter, setLifecycleFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<OrderDateSelection>({ kind: 'all' });
  const [createMode, setCreateMode] = useState<'order' | 'quote'>('order');
  const today = formatDateValue(new Date());

  // Selected job for detail drawer
  const [activeJobDossier, setActiveJobDossier] = useState<Job | null>(null);

  // Create Job Modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showAddAccessorial, setShowAddAccessorial] = useState(false);
  const [newScheduledTime, setNewScheduledTime] = useState('13:00 – 15:00');
  const [newDriverId, setNewDriverId] = useState<string>('unassigned');
  const [newInstructions, setNewInstructions] = useState('');
  const [orderFields, setOrderFields] = useState<Partial<Job>>({});
  const [editingOrder, setEditingOrder] = useState<Job | null>(null);
  const [emailSource, setEmailSource] = useState<EmailIntakeDetail | null>(null);
  const [showImport, setShowImport] = useState(false);
  const orderImport = useOrderImport(slug, onNotification);
  const [formErrors, setFormErrors] = useState<string[]>([]);
  // Pricing context is read fresh each time the modal opens so settings edits apply.
  const [localPricingCtx, setPricingCtx] = useState(() => loadPricingContext());
  const pricingCtx = livePricingCtx ?? localPricingCtx;
  const [newOrderInput, setNewOrderInput] = useState<PricingOrderInput>(() => createBookingInput(pricingCtx));
  const newOrderSnapshot = useOrderPreview({ slug, input: newOrderInput, ctx: pricingCtx, enabled: showCreateModal, toBooking: input => inputToBooking(readyNowIfUnscheduled(input, pricingCtx.catalogue.services), '', pricingCtx.billing.general.timeZone), rates: rateQuery.data });
  const draftReviewMessages = emailSource ? actionableReviewMessages(emailSource.missing, emailSource.shipper_id, newOrderInput.stops) : [];
  const estimateAttentionMessages = estimateAttention(newOrderSnapshot, draftReviewMessages);
  const estimateNeedsAttention = estimateAttentionMessages.length > 0;
  const newOrderHolds = directHolds({ id: editingOrder?.id, serviceId: newOrderInput.serviceId }, jobs, pricingCtx.catalogue.services);
  const pendingQuote = useRef<{ key: string; quote: Awaited<ReturnType<typeof operations.createQuote>> } | null>(null);
  const selectedCustomer = pricingCtx.customers.find((c) => c.id === newOrderInput.customerId);
  const closeCreateModal = () => { if (emailAction) return; setShowAddAccessorial(false); setShowCreateModal(false); };
  const addAccessorial = async (item: AccessorialItem) => {
    const existing = pricingCtx.catalogue.accessorials.find(row => row.code === item.code || row.name.toLowerCase() === item.name.toLowerCase());
    if (existing) throw new Error(existing.active ? 'This accessorial already exists. Select it from the list or edit it in Settings.' : 'This accessorial already exists but is inactive. Activate it in Settings.');
    let id = item.id;
    if (slug) {
      const saved = await operations.createCatalog(slug, 'ACCESSORIAL', item.code, catalogFromUi(item));
      id = saved.id;
      queryClient.setQueryData<CatalogItem[]>(['operations', slug, 'catalog'], current => current ? [...current, saved] : [saved]);
      void queryClient.invalidateQueries({ queryKey: ['operations', slug, 'catalog'] });
    } else {
      const config = loadSimplePricingConfig();
      saveSimplePricingConfig({ ...config, accessorials: [...config.accessorials, item] });
      setPricingCtx(loadPricingContext());
    }
    setNewOrderInput(current => ({ ...current, accessorials: [...current.accessorials, { accessorialId: id, quantity: 1 }] }));
    onNotification(`${item.name} added to accessorials and selected for this order.`, 'success');
  };

  const openCreateModal = (mode: 'order' | 'quote') => {
    const ctx = slug ? livePricingCtx : loadPricingContext();
    if (!ctx) { onNotification('Pricing data is still loading. Try again in a moment.', 'warning'); return; }
    setCreateMode(mode); setEditingOrder(null); setEmailSource(null); setOrderFields({}); setFormErrors([]); pendingQuote.current = null;
    setPricingCtx(ctx);
    setNewOrderInput({ ...createBookingInput(ctx), rateCardOverrideId: mode === 'quote' ? defaultRateCard(ctx.pricing.rateCards)?.id ?? null : null });
    setNewInstructions('');
    setNewDriverId('unassigned');
    setShowCreateModal(true);
  };

  const openEditOrder = (job: Job) => {
    if (!orderEditable(job) || !job.pricingInput) return;
    const ctx = slug && livePricingCtx ? livePricingCtx : loadPricingContext();
    setCreateMode('order'); setPricingCtx(ctx); setEditingOrder(job); setEmailSource(null); setOrderFields({ ...job }); setFormErrors([]);
    setNewOrderInput(normalizeOrderInput({ ...withMatchedZones(structuredClone(job.pricingInput), ctx.pricing.zones), taxCalculation: 'COMPANY' }));
    setNewInstructions(job.handlingInstructions ?? '');
    setNewScheduledTime(job.scheduledTime); setNewDriverId(job.assignedDriverId ?? 'unassigned'); setActiveJobDossier(null); setShowCreateModal(true);
  };

  /** A Not delivered order's cargo is still on its truck: the driver's last GPS fix, else the truck's parking address. */
  const cargoPlace = async (driver: Driver): Promise<CargoPlace | null> => {
    if (Number.isFinite(driver.lat) && Number.isFinite(driver.lng)) {
      const found = await addressAt(driver.lat, driver.lng).catch(() => null);
      if (found) return { address: found.address, ...found.selected };
    }
    const parking = slug && driver.currentVehicleId ? (await allOperations.vehicles(slug).catch(() => [])).find(row => row.id === driver.currentVehicleId)?.data.parking_address : null;
    return parking?.text ? { address: parking.text, latitude: parking.latitude ?? null, longitude: parking.longitude ?? null, city: parking.city ?? undefined,
      province: parking.province ?? undefined, postalCode: parking.postal_code ?? undefined, country: parking.country ?? undefined } : null;
  };

  /** A job booked again (rebook or duplicate): its shipper, stops, items and service in a new Order with a fresh schedule. */
  const openRebookOrder = async (job: Job) => {
    const ctx = slug ? livePricingCtx : loadPricingContext();
    if (!ctx || !job.pricingInput) { onNotification('Pricing data is still loading. Try again in a moment.', 'warning'); return; }
    let input = rebookOrderInput(structuredClone(job.pricingInput), createBookingInput(ctx).scheduledAt);
    if (job.outcome === 'NOT_DELIVERED') {
      const driver = drivers.find(row => row.id === job.assignedDriverId);
      const place = driver ? await cargoPlace(driver) : null;
      if (place && driver) {
        input = rescueOrderInput(input, place, `Collect the cargo of ${job.jobNumber} from ${driver.name}'s truck.`);
        onNotification(`Pickup set to ${driver.name}'s truck: ${place.address}. Check it before saving.`, 'info');
      } else onNotification('The first truck’s location is unknown. Enter where the cargo is now as the pickup.', 'warning');
    }
    setCreateMode('order'); setEditingOrder(null); setEmailSource(null); setOrderFields({}); setFormErrors([]); pendingQuote.current = null;
    setPricingCtx(ctx);
    setNewOrderInput(normalizeOrderInput({ ...withMatchedZones(input, ctx.pricing.zones), taxCalculation: 'COMPANY' }));
    setNewInstructions(job.handlingInstructions ?? '');
    setNewDriverId('unassigned'); setActiveJobDossier(null); setShowCreateModal(true);
  };

  useEffect(() => {
    if (!editJobId || (slug && !livePricingCtx)) return;
    const job = jobs.find(row => row.id === editJobId);
    if (!job) return;
    openEditOrder(job); onEditHandled?.();
  }, [editJobId, jobs, livePricingCtx]);

  // Order emails the agent could not book yet are listed as Draft orders in this same Orders list; other emails are ignored.
  const emailQuery = useQuery({ queryKey: ['operations', slug, 'email-intakes', 'drafts'], queryFn: () => operations.emailIntakes(slug!, EMAIL_DRAFT_STATUSES), enabled: !!slug });
  const lastDraftId = useRef<string | null>(null);
  const [draftOpenError, setDraftOpenError] = useState<Error | null>(null);
  const [openingEmailId, setOpeningEmailId] = useState<string | null>(null);
  const [replyIntakeId, setReplyIntakeId] = useState<string | null>(null);
  const [emailAction, setEmailAction] = useState<'save' | 'request' | 'discard' | 'retry' | null>(null);
  const [draftMessage, setDraftMessage] = useState('');
  const [trackingJob, setTrackingJob] = useState<Job | null>(null);
  const openEmailDraft = (email: EmailIntakeDetail) => {
    if (!livePricingCtx) { onNotification('Pricing data is still loading. Try again in a moment.', 'warning'); return; }
    setCreateMode('order'); setEditingOrder(null); setOrderFields({}); setFormErrors([]); pendingQuote.current = null; setPricingCtx(livePricingCtx);
    const draft = draftToInput({ ...email.draft, shipper_id: email.draft?.shipper_id ?? email.shipper_id }, email.extraction, livePricingCtx.billing.general);
    setNewOrderInput(normalizeOrderInput({ ...withMatchedZones(draft, livePricingCtx.pricing.zones), taxCalculation: 'COMPANY' }));
    setNewInstructions(driverNote(String(email.draft?.internal_notes ?? ''), draft.stops)); setNewDriverId('unassigned'); setEmailSource(email); setDraftMessage(''); setShowCreateModal(true);
  };

  const openDraft = async (id: string) => {
    if (!slug || openingEmailId) return;
    lastDraftId.current = id; setDraftOpenError(null); setOpeningEmailId(id);
    try {
      const email = await operations.emailIntake(slug, id);
      if (!EMAIL_DRAFT_STATUSES.includes(email.status)) throw new Error('This draft is gone. It was completed or discarded.');
      // A reply about an existing Order is reviewed against that Order, not completed as a new booking.
      if (email.reply_intent) setReplyIntakeId(email.id); else openEmailDraft(email);
    } catch (error) { setDraftOpenError(error instanceof Error ? error : new Error('Could not open draft.')); onNotification(error instanceof Error ? error.message : 'Could not open draft.', 'error'); }
    finally { setOpeningEmailId(null); }
  };
  useEffect(() => {
    if (!draftId || !livePricingCtx) return;
    void openDraft(draftId).finally(() => onDraftHandled?.());
  }, [draftId, !!livePricingCtx]);

  const saveEmailDraft = async (request = false) => {
    if (!slug || !emailSource || emailAction) return;
    setEmailAction(request ? 'request' : 'save'); setFormErrors([]); setDraftMessage('');
    try {
      const saved = await operations.saveEmailDraft(slug, emailSource, inputToDraftBooking(withDriverNote(newOrderInput, newInstructions), '', pricingCtx.billing.general.timeZone));
      setEmailSource(saved);
      setNewOrderInput(normalizeOrderInput({ ...withMatchedZones(draftToInput(saved.draft ?? {}), pricingCtx.pricing.zones), taxCalculation: 'COMPANY' }));
      if (request) {
        await operations.requestEmailDraftDetails(slug, saved);
        setEmailSource(await operations.emailIntake(slug, saved.id));
      }
      setDraftMessage(request ? 'Completion link queued for the shipper.' : 'Draft saved.');
      await queryClient.invalidateQueries({ queryKey: ['operations', slug, 'email-intakes'] });
    } catch (error) { setFormErrors([error instanceof Error ? error.message : 'Could not save draft.']); }
    finally { setEmailAction(null); }
  };


  const manageEmailDraft = async (action: 'discard' | 'retry') => {
    if (!slug || !emailSource || emailAction) return;
    const confirmed = await confirmDialog(action === 'discard'
      ? { title: 'Discard draft?', message: 'This draft will be removed from Orders.', confirmLabel: 'Discard draft', tone: 'danger' }
      : { title: 'Read email again?', message: 'The agent will rebuild this draft from the original email. Manual edits will be replaced.', confirmLabel: 'Read again' });
    if (!confirmed) return;
    setEmailAction(action); setFormErrors([]);
    try {
      if (action === 'discard') await operations.discardEmailIntake(slug, emailSource);
      else await operations.retryEmailIntake(slug, emailSource);
      setShowCreateModal(false); setEmailSource(null);
      await queryClient.invalidateQueries({ queryKey: ['operations', slug, 'email-intakes'] });
      onNotification(action === 'discard' ? 'Draft discarded.' : 'The agent is reading the email again.', 'success');
    } catch (error) { setFormErrors([error instanceof Error ? error.message : 'Could not update draft.']); }
    finally { setEmailAction(null); }
  };

  // Reassignment popover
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
        statusFilter === 'all' || (statusFilter === 'at_risk' ? job.status === 'at_risk' || job.status === 'late_start' : orderLifecycle(job) === 'IN_PROGRESS');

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

  const emailDrafts = useMemo(() => (emailQuery.data ?? []).filter(row => EMAIL_DRAFT_STATUSES.includes(row.status)).map(row => emailDraftRow(row, shipperQuery.data ?? [], catalogQuery.data ?? [])), [emailQuery.data, shipperQuery.data, catalogQuery.data]);
  const visibleDrafts = useMemo(() => {
    if (statusFilter !== 'all' || typeFilter !== 'all' || dateFilter.kind !== 'all' || !['all', 'draft'].includes(lifecycleFilter)) return [];
    const q = searchQuery.toLowerCase().trim();
    return emailDrafts.filter(row => !q || [row.shipper, row.from, row.pickup, row.dropoff, row.reference, row.service].join(' ').toLowerCase().includes(q));
  }, [emailDrafts, statusFilter, typeFilter, dateFilter, lifecycleFilter, searchQuery]);

  // Metrics
  const totalCount = jobs.length;
  const inProgressCount = jobs.filter(j => orderLifecycle(j) === 'IN_PROGRESS').length;
  const atRiskCount = jobs.filter((j) => j.status === 'at_risk' || j.status === 'late_start').length;
  const noDriverCount = jobs.filter(j => orderLifecycle(j) === 'NEW').length;
  const completedCount = jobs.filter((j) => j.status === 'completed').length;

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

  const handleCreateSubmitAction = usePendingAction();
  const handleCreateSubmit = async (e: React.FormEvent) => {
    return handleCreateSubmitAction.run(async () => {
    e.preventDefault();
    if (draftReviewMessages.length) {
      const message = 'Complete the items listed in “Needed before this can become an order” before creating this order.';
      setFormErrors([message]);
      onNotification(message, 'warning');
      return;
    }
    if (estimateNeedsAttention) {
      const message = 'Resolve the items in Needs attention before creating this order.';
      setFormErrors([message]);
      onNotification(message, 'warning');
      return;
    }
    // A service without a time window (Same-Day, Direct) books an order with no pickup time as ready now.
    const bookedInput = readyNowIfUnscheduled(newOrderInput, pricingCtx.catalogue.services);
    if (!editingOrder) {
      const scheduleErrors = validateBookingSchedule(bookedInput, pricingCtx.billing.general.timeZone);
      if (scheduleErrors.length) { setFormErrors(scheduleErrors); onNotification(scheduleErrors.join(' '), 'warning'); return; }
    }
    if (slug) {
      try {
        if (!newOrderInput.loadSize) throw new Error('Choose a load size.');
        const driver = newDriverId === 'unassigned' ? undefined : drivers.find(row => row.id === newDriverId);
        if (newDriverId !== 'unassigned') {
          if (!driver?.currentVehicleId) throw new Error('The selected driver needs an attached vehicle before assignment.');
          assignableRoute(await allOperations.routes(slug), driver.id, driver.currentVehicleId);
          if (driver.dutyStatus !== 'ON_DUTY' || driver.status === 'offline')
            throw new Error('The selected driver and vehicle must be available before assignment.');
        }
        const booking = inputToBooking(withDriverNote(bookedInput, newInstructions), '', pricingCtx.billing.general.timeZone);
        const previous = editingOrder ? orderQuery.data?.find(row => row.id === editingOrder.id) : undefined;
        const saved = previous ? await operations.updateOrder(slug, previous, booking)
          : emailSource ? await operations.createOrderFromEmail(slug, emailSource, booking) : await operations.createOrder(slug, booking);
        if (emailSource) { setEmailSource(null); void queryClient.invalidateQueries({ queryKey: ['operations', slug, 'email-intakes'] }); }
        closeCreateModal();
        try {
          if (newDriverId !== 'unassigned' && saved.status === 'NEW') {
            await assignToDriver(slug, saved, driver!.id, driver!.currentVehicleId!);
          }
          onNotification(`${previous ? 'Updated' : 'Created'} ${saved.number}.`, 'success');
        } catch (assignmentError) {
          onNotification(`${saved.number} saved without an assignment. ${assignmentError instanceof Error ? assignmentError.message : 'Assignment failed.'}`, 'warning');
        } finally {
          await Promise.all([queryClient.invalidateQueries({ queryKey: ['operations', slug, 'orders'] }), queryClient.invalidateQueries({ queryKey: ['operations', slug, 'routes'] }), queryClient.invalidateQueries({ queryKey: ['operations', slug, 'monitor'] })]);
        }
      } catch (error) { const message = error instanceof Error ? error.message : 'Could not save order.'; setFormErrors([message]); onNotification(message); }
      return;
    }
    // A single pickup and drop-off link the packages the form left unlinked, as the API booking does.
    const localInput = normalizeOrderInput(newOrderInput);
    const customerName = selectedCustomer?.name ?? '';
    const pickups = localInput.stops.filter((st) => st.type === 'PICKUP');
    const drops = localInput.stops.filter((st) => st.type === 'DROPOFF');
    if (!selectedCustomer) {
      onNotification('Choose a shipper. Walk-ins are added under Shippers first.', 'warning');
      return;
    }
    if (!pickups.length || !drops.length || localInput.stops.some((st) => !st.label?.trim())) {
      onNotification('Every stop needs an address, with at least one pickup and one drop-off', 'warning');
      return;
    }

    // Order numbers are assigned in the background; the API will own the sequence later.
    const normalizedNumber = editingOrder?.jobNumber ?? nextJobNumber(jobs);
    const factsErrors = validateOrderFacts(localInput);
    if (selectedCustomer && ['Inactive','On Hold'].includes(selectedCustomer.status)) factsErrors.push('Choose an active shipper.');
    const latest = editingOrder && jobs.find(j => j.id === editingOrder.id);
    if (editingOrder && (!latest || !orderEditable(latest) || (latest.version ?? 1) !== (editingOrder.version ?? 1))) factsErrors.push('Order changed while editing. Close and reopen it before saving.');
    setFormErrors(factsErrors);
    if (factsErrors.length) { onNotification(factsErrors.join(' '), 'warning'); return; }
    const bookingErrors = validateBooking(localInput, pricingCtx);
    if (bookingErrors.length) { onNotification(bookingErrors.join(' '), 'warning'); return; }
    const assignedDriver = drivers.find((d) => d.id === newDriverId);
    const service = pricingCtx.catalogue.services.find((sv) => sv.id === localInput.serviceId);
    const snapshot = priceOrder(localInput, pricingCtx);
    if (assignedDriver) { const errors = validateAssignment({ ...orderFields, version: (editingOrder?.version ?? 0) + 1, id: editingOrder?.id ?? 'new', status: 'no_driver', pricing: snapshot, pricingInput: localInput }, assignedDriver, jobs, pricingCtx); if (errors.length) { onNotification(errors.join(' '), 'warning'); return; } }
    const totalKg = localInput.packages.reduce((n, p) => n + p.quantity * p.weightKg, 0);
    const mapStop = drops[drops.length - 1];

    const newJob: Job = {
      ...editingOrder,
      ...orderFields,
      priority: editingOrder?.priority ?? 'NORMAL',
      id: editingOrder?.id ?? crypto.randomUUID(),
      lifecycleStatus: assignedDriver ? 'ASSIGNED' : 'NEW',
      version: (editingOrder?.version ?? 0) + 1,
      createdAt: editingOrder?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      customerSnapshot: editingOrder && editingOrder.customerId === localInput.customerId ? editingOrder.customerSnapshot : snapshotCustomer(selectedCustomer)!,
      billingCustomerSnapshot: editingOrder && editingOrder.billingCustomerId === orderFields.billingCustomerId ? editingOrder.billingCustomerSnapshot : snapshotCustomer(pricingCtx.customers.find(c => c.id === orderFields.billingCustomerId)),
      jobNumber: normalizedNumber,
      status: assignedDriver ? 'on_time' : 'no_driver',
      statusLabel: assignedDriver ? 'On Time' : 'No Driver',
      riskText: assignedDriver ? `Assigned to ${assignedDriver.name}` : 'Needs dispatch',
      customerName: editingOrder && editingOrder.customerId === localInput.customerId ? editingOrder.customerName : customerName,
      customerPhone: editingOrder && editingOrder.customerId === localInput.customerId ? editingOrder.customerPhone : selectedCustomer.phone,
      customerEmail: editingOrder && editingOrder.customerId === localInput.customerId ? editingOrder.customerEmail : selectedCustomer?.email,
      pickupAddress: pickups[0].label!,
      dropoffAddress: drops[drops.length - 1].label!,
      scheduledTime: [localInput.scheduledAt, localInput.scheduledEndAt].filter(Boolean).join(' – ') || 'Unscheduled',
      jobType: service?.name ?? 'Delivery',
      serviceLevel: service?.name,
      assignedDriverId: assignedDriver ? assignedDriver.id : undefined,
      driverName: assignedDriver ? assignedDriver.name : undefined,
      cargoWeight: formatWeight(totalKg, pricingCtx.billing.general),
      palletCount: localInput.packages.reduce((n, p) => n + p.quantity, 0),
      handlingInstructions: newInstructions || undefined,
      stopsCount: localInput.stops.length,
      lat: mapStop?.latitude ?? editingOrder?.lat ?? 49.2827,
      lng: mapStop?.longitude ?? editingOrder?.lng ?? -123.1207,
      customerId: localInput.customerId,
      serviceId: localInput.serviceId,
      vehicleId: localInput.vehicleId,
      pricingInput: localInput,
      pricing: snapshot
    };

    if (editingOrder) onUpdateJob?.(newJob); else onCreateJob?.(newJob);
    closeCreateModal();
    onNotification(
      snapshot.status === 'PRICED'
        ? `${editingOrder ? 'Updated' : 'Created'} ${newJob.jobNumber}, quoted $${snapshot.total.toFixed(2)} ${snapshot.currency}`
        : `${editingOrder ? 'Updated' : 'Created'} ${newJob.jobNumber}, pricing needs attention`,
      snapshot.status === 'PRICED' ? 'success' : 'warning'
    );

    });
  };

  const sendLiveQuote = async (recipient: string) => {
    if (!slug) return;
    if (!newOrderInput.loadSize) throw new Error('Choose a load size.');
    const quoted = readyNowIfUnscheduled(newOrderInput, pricingCtx.catalogue.services);
    const scheduleErrors = validateBookingSchedule(quoted, pricingCtx.billing.general.timeZone);
    if (scheduleErrors.length) throw new Error(scheduleErrors.join(' '));
    const booking = inputToBooking(quoted, '', pricingCtx.billing.general.timeZone);
    const key = JSON.stringify(booking);
    const quote = pendingQuote.current?.key === key ? pendingQuote.current.quote : await operations.createQuote(slug, booking);
    pendingQuote.current = { key, quote };
    await operations.sendQuote(slug, quote, recipient);
    pendingQuote.current = null;
    await queryClient.invalidateQueries({ queryKey: ['operations', slug, 'quotes'] });
    closeCreateModal(); onNotification(`Quote queued for ${recipient}.`, 'success');
  };
  useEntityDialog(!!activeJobDossier || showCreateModal, () => { setActiveJobDossier(null); closeCreateModal(); });

  return (
    <div className={dialogsOnly ? "contents" : "app-page app-list-page h-full w-full flex flex-col overflow-hidden font-sans"}>
      {dialogsOnly && <RecordDialogBoundary open={showCreateModal || !!activeJobDossier} pending={!!openingEmailId || (!!slug && (settingsQuery.isPending || catalogQuery.isPending || rateQuery.isPending || shipperQuery.isPending || orderQuery.isPending))}
        error={draftOpenError || settingsQuery.error || catalogQuery.error || rateQuery.error || shipperQuery.error || orderQuery.error}
        onRetry={() => draftOpenError && lastDraftId.current ? openDraft(lastDraftId.current) : Promise.all([settingsQuery.refetch(), catalogQuery.refetch(), rateQuery.refetch(), shipperQuery.refetch(), orderQuery.refetch()])} onClose={() => onDialogsClose?.()} />}
      {!dialogsOnly && <>
      {/* HEADER BAR */}
      <PageHeader title="Orders" description="Order details, shipper pricing, time windows and assignments." actions={<>
          <Button type="button" variant="outline" onClick={() => openCreateModal('quote')} className="app-action app-secondary"><Plus className="w-3.5 h-3.5" />New quote</Button>
          {slug && <Button type="button" variant="outline" loading={orderImport.busy} onClick={() => setShowImport(true)} className="app-action app-secondary">{!orderImport.busy && <Upload className="w-3.5 h-3.5" />}{orderImport.busy ? 'Importing…' : 'Import orders'}</Button>}
          <Button
            type="button"
            onClick={() => openCreateModal('order')}
            className="app-action app-primary flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New order</span>
          </Button>
      </>} />

      {/* BODY CONTENT */}
      <div className="page-content flex-1 overflow-y-auto py-6 space-y-6">
        {slug && (orderQuery.isPending || !livePricingCtx) && <p role="status" className="text-sm text-slate-500">Loading orders and pricing…</p>}
        {slug && (orderQuery.error || settingsQuery.error || catalogQuery.error || rateQuery.error || shipperQuery.error) && <p role="alert" className="text-sm text-rose-700">Could not load order data. Retry from the workspace.</p>}
        <ListSummary label="Orders summary" items={[
          { label: 'Total', value: totalCount, icon: Package },
          { label: 'In progress', value: inProgressCount, icon: Clock },
          { label: 'At risk', value: atRiskCount, icon: AlertTriangle },
          { label: 'New', value: noDriverCount, icon: UserRoundSearch },
          { label: 'Completed', value: completedCount, icon: CircleCheck },
          ...(slug ? [{ label: 'Drafts', value: emailDrafts.length, icon: Mail }] : []),
        ]} />

        {/* SEARCH & FILTERS BAR */}
        <div className="app-list-toolbar">
          <SearchInput className="app-list-search"
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search orders, references, recipients or addresses..."
          />

          <div className="app-list-filters">
            {/* Status Filter Buttons */}
            <div className="app-list-status">
              <button
                onClick={() => setStatusFilter('all')}
                aria-pressed={statusFilter === 'all'}
                className="app-tab inline-flex items-center gap-2 whitespace-nowrap"
              >
                All ({jobs.length})
              </button>
              <button
                onClick={() => setStatusFilter('in_progress')}
                aria-pressed={statusFilter === 'in_progress'}
                className="app-tab inline-flex items-center gap-2 whitespace-nowrap"
              >
                In progress
              </button>
              <button
                onClick={() => setStatusFilter('at_risk')}
                aria-pressed={statusFilter === 'at_risk'}
                className="app-tab inline-flex items-center gap-2 whitespace-nowrap"
              >
                At risk
              </button>
              {slug && <button onClick={() => setStatusFilter('archived')} aria-pressed={statusFilter === 'archived'} className="app-tab inline-flex items-center gap-2 whitespace-nowrap">Archived</button>}
            </div>

            {statusFilter !== 'archived' && <>
            <OrderDateFilter value={dateFilter} onValueChange={setDateFilter} today={today} />
            <Select aria-label="Filter by order status" value={lifecycleFilter} onValueChange={setLifecycleFilter} options={[{ value: 'all', label: 'All order statuses' }, ...ORDER_LIFECYCLES.map(value => ({ value, label: ORDER_LIFECYCLE_LABELS[value] })), { value: 'attention', label: 'Needs attention' }, ...(slug ? [{ value: 'draft', label: 'Draft' }] : [])]} />
            {/* Service Type Filter */}
            <Select
              aria-label="Filter by service level"
              value={typeFilter}
              onValueChange={setTypeFilter}
              align="end"
              options={[
                { value: 'all', label: 'All service levels' }, ...pricingCtx.catalogue.services.map(s => ({value:s.id,label:s.name}))
              ]}
            />
            </>}
          </div>
        </div>

        {/* JOBS TABLE */}
        <div className="app-table-shell bg-white overflow-hidden">
          {statusFilter === 'archived' && slug ? <ArchivedOrders slug={slug} search={searchQuery} timeZone={pricingCtx.billing.general.timeZone} onNotification={onNotification} /> : filteredJobs.length === 0 && visibleDrafts.length === 0 ? (
            <div className="p-12 text-center">
              <Package className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <h3 className="app-section-title text-slate-800">No orders match your filter</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Try adjusting your search criteria or switch status filter tabs.
              </p>
              <button
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                  setTypeFilter('all'); setLifecycleFilter('all'); setDateFilter({ kind: 'all' });
                }}
                className="mt-4 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Clear all filters
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
            <table aria-label="Orders" className="app-table w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/75 border-b border-slate-200 text-xs font-medium text-slate-600">
                  <th className="py-3 px-4">Order / status</th>
                  <th className="py-3 px-4">Shipper</th>
                  <th className="py-3 px-4">Pickup → delivery</th>
                  <th className="py-3 px-4">Scheduled window</th>
                  <th className="py-3 px-4">Assigned driver</th>
                  <th className="py-3 px-4">Service & price</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-800">
                {visibleDrafts.map(draft => (
                  <tr key={draft.id} className="hover:bg-slate-50/80 transition-colors cursor-pointer" onClick={() => void openDraft(draft.id)}>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-slate-400">-</span>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">Draft</span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">{draft.imported && !draft.reply ? <><Upload className="w-3 h-3 text-slate-400" /> From import</> : <><Mail className="w-3 h-3 text-slate-400" /> {draft.reply ? 'Reply' : 'From email'}</>}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-slate-800">{draft.shipper}</div>
                      <div className="text-slate-500 text-xs flex items-center gap-1 mt-0.5">{draft.phone ? <><Phone className="w-3 h-3 text-slate-400" />{formatPhone(draft.phone)}</> : draft.shipper ? null : draft.from}</div>
                    </td>
                    {draft.reply ? <td className="py-3.5 px-4 max-w-xs">
                      <div className="font-medium text-amber-800">Asks to {draft.reply.intent === 'CANCEL' ? 'cancel' : 'change'} {draft.reply.order}</div>
                      <div className="truncate text-slate-500 mt-0.5">{draft.reply.summary.replace(/^Asks to \w+ [^:]+: /, '')}</div>
                    </td> : <td className="py-3.5 px-4 max-w-xs">
                      <div className="flex items-start gap-1.5 text-slate-700">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 mt-1 flex-none" />
                        <span className="truncate font-medium">{draft.pickup}</span>
                      </div>
                      <div className="flex items-start gap-1.5 text-slate-500 mt-1">
                        <span className="w-2 h-2 rounded-full bg-app-accent mt-1 flex-none" />
                        <span className="truncate">{draft.dropoff}</span>
                      </div>
                      {draft.stops > 2 && <div className="mt-0.5 pl-3.5 text-xs text-slate-400">+{draft.stops - 2} more stops</div>}
                    </td>}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1 text-slate-700 font-medium"><Clock className="w-3.5 h-3.5 text-slate-400" />{scheduleText(draft.scheduledAt, pricingCtx.billing.general.timeZone)}</div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap" />
                    <td className="py-3.5 px-4 whitespace-nowrap"><span className="font-medium text-slate-800">{draft.service}</span></td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button type="button" onClick={e => { e.stopPropagation(); void openDraft(draft.id); }} title="Review draft"
                        className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"><EllipsisVertical className="w-4 h-4" /></button>
                    </td>
                  </tr>
                ))}
                {filteredJobs.map((job) => {
                  const assignedDriver = drivers.find((d) => d.id === job.assignedDriverId);

                  return (
                    <tr
                      key={job.id}
                      className="hover:bg-slate-50/80 transition-colors group cursor-pointer"
                      onClick={() => setActiveJobDossier(job)}
                    >
                      {/* Job Number & Status Badge */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-900">{job.jobNumber}</span>
                          <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">{lifecycleLabel(job)}</span>
                        </div>
                        {statusNotes(job).length > 0 && <div className="mt-1 flex items-center gap-1.5">
                          {statusNotes(job).map(a => LATE_ATTENTION.has(a.flag) ? <span key={a.flag} className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700 ring-1 ring-inset ring-rose-200" title={a.detail}><AlertTriangle className="h-3 w-3" aria-hidden="true" />{a.label}</span> : <span key={a.flag} className="text-xs text-amber-700" title={a.detail}>{a.label}</span>)}
                        </div>}
                        {job.riskText && job.status !== 'at_risk' && job.status !== 'late_start' && (
                          <div className="text-xs text-slate-500 mt-0.5 font-normal">
                            {job.riskText}
                          </div>
                        )}
                      </td>

                      {/* Shipper */}
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-800">{job.customerName}</div>
                        <div className="text-slate-500 text-xs flex items-center gap-1 mt-0.5">
                          <Phone className="w-3 h-3 text-slate-400" />
                          {formatPhone(job.customerPhone)}
                        </div>
                      </td>

                      {/* Route Leg Addresses */}
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="flex items-start gap-1.5 text-slate-700">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 mt-1 flex-none" />
                          <span className="truncate font-medium">{job.pickupAddress}</span>
                        </div>
                        <div className="flex items-start gap-1.5 text-slate-500 mt-1">
                          <span className="w-2 h-2 rounded-full bg-app-accent mt-1 flex-none" />
                          <span className="truncate">{job.dropoffAddress}</span>
                        </div>
                        {(job.pricingInput?.stops.length ?? job.stopsCount) > 2 && <div className="mt-0.5 pl-3.5 text-xs text-slate-400">+{(job.pricingInput?.stops.length ?? job.stopsCount) - 2} more stops</div>}
                      </td>

                      {/* Scheduled Window */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {(() => {
                          // Pickup ready time, then the last delivery's window, dotted like Pickup → Delivery (which also holds the stop count).
                          const zone = pricingCtx.billing.general.timeZone, scheduled = job.pricingInput?.scheduledAt ?? job.scheduledTime;
                          const drop = [...(job.pricingInput?.stops ?? [])].reverse().find(stop => stop.type === 'DROPOFF');
                          const delivery = drop ? windowText(drop.windowStart, drop.windowEnd, zone) : '';
                          return <>
                            <div className="flex items-center gap-1.5 text-slate-700 font-medium" title="Pickup">
                              <span className="w-2 h-2 rounded-full bg-emerald-500 flex-none" aria-hidden="true" />
                              {scheduleText(scheduled, zone)}
                            </div>
                            {delivery && <div className="mt-1 flex items-center gap-1.5 text-slate-500" title="Delivery">
                              <span className="w-2 h-2 rounded-full bg-app-accent flex-none" aria-hidden="true" />
                              {delivery}
                            </div>}
                          </>;
                        })()}
                      </td>

                      {/* Assigned Driver */}
                      <td className="py-3.5 px-4 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        {assignedDriver ? (
                          <div className="flex items-center gap-2">
                            <DriverAvatar name={assignedDriver.name} avatar={assignedDriver.avatar} alt={assignedDriver.name} className="w-6 h-6 rounded-full object-cover border border-slate-200" />
                            <div>
                              <div className="font-medium text-slate-800 flex items-center gap-1">
                                {assignedDriver.name}
                                <span className="text-xs font-mono bg-slate-100 text-slate-600 px-1 py-0.2 rounded">
                                  {assignedDriver.driverNumber ?? assignedDriver.id}
                                </span>
                              </div>
                              <div className="text-xs text-slate-400">
                                {assignedDriver.vehicle.split(' ')[0]} • {assignedDriver.eta}
                              </div>
                            </div>
                          </div>
                        ) : job.lifecycleStatus === 'NEW' ? (
                          <DriverAssignmentMenu drivers={drivers} requestedId={job.pricingInput?.preferredDriverId} requiredId={job.pricingInput?.requiredDriverId} notes={reassigningJobId === job.id ? directHolds({ id: job.id, serviceId: job.serviceId ?? job.pricingInput?.serviceId }, jobs, pricingCtx.catalogue.services) : undefined} open={reassigningJobId === job.id}
                            onOpenChange={open => setReassigningJobId(open ? job.id : null)}
                            onSelect={driverId => handleReassignDriver(job, driverId)} />
                        ) : (
                          <span className="text-slate-500">{job.routeId ? 'Assigned driver unavailable' : '-'}</span>
                        )}
                      </td>

                      {/* Service & Price */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-medium text-slate-800">{[loadSizeLabel(job.loadSize), job.serviceLevel].filter(Boolean).join(' · ') || job.jobType}</span>
                        {(() => {
                          const price = describePrice(job);
                          return (
                            <div
                              className={`text-xs mt-0.5 font-medium ${
                                price.tone === 'ok' ? 'text-slate-900' : price.tone === 'warn' ? 'text-amber-700' : 'text-slate-400'
                              }`}
                            >
                              {price.tone === 'warn' && <AlertTriangle className="w-3 h-3 inline mr-1 -mt-0.5" />}
                              {price.text}
                              {job.pricing?.rateCard && (
                                <span className="text-slate-400 font-normal"> · {job.pricing.rateCard.name}</span>
                              )}
                            </div>
                          );
                        })()}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1">
                          {slug && trackable(job.lifecycleStatus) && <button type="button" onClick={() => setTrackingJob(job)} title="Track order" aria-label={`Track ${job.jobNumber}`}
                            className="p-1.5 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"><Navigation className="w-4 h-4" /></button>}
                          {orderLocatable(job) && <button
                            onClick={() => onSelectJob(job.jobNumber)}
                            title="Locate on Monitor"
                            className="p-1.5 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                          >
                            <MapPin className="w-4 h-4" />
                          </button>}
                          <button
                            onClick={() => setActiveJobDossier(job)}
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                            title="View full dossier"
                          >
                            <EllipsisVertical className="w-4 h-4" />
                          </button>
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

      {!dialogsOnly && openingEmailId && <p role="status" className="text-sm text-slate-500">Opening draft…</p>}

      {/* ORDER DETAILS DIALOG */}
      {replyIntakeId && slug && <IntakeDialog slug={slug} id={replyIntakeId} onClose={() => setReplyIntakeId(null)} onNotification={onNotification}
        onChanged={() => { void emailQuery.refetch(); }} onCompleteDraft={() => setReplyIntakeId(null)}
        onShowOrder={number => { const job = jobs.find(row => row.jobNumber === number); setReplyIntakeId(null); if (job) setActiveJobDossier(job); else onNotification(`${number} is not in the loaded orders.`, 'warning'); }} />}
      {activeJobDossier && <OrderDetailsDialog job={jobs.find(row => row.id === activeJobDossier.id) ?? activeJobDossier} ctx={pricingCtx} drivers={drivers} jobs={jobs} onClose={() => setActiveJobDossier(null)}
        onReassign={async (job, driverId) => { await handleReassignDriver(job, driverId); }} onEdit={openEditOrder} onComplete={handleCloseOrder(complete)} onNotDelivered={handleCloseOrder(notDelivered)} onCancel={handleCloseOrder(cancel)} onRebook={openRebookOrder} onLocate={job => { onSelectJob(job.jobNumber); setActiveJobDossier(null); }} />}

      {trackingJob && slug && <OrderTrackingDialog slug={slug} orderId={trackingJob.id} orderNumber={trackingJob.jobNumber} timeZone={pricingCtx.billing.general.timeZone}
        version={jobs.find(job => job.id === trackingJob.id)?.version} onClose={() => setTrackingJob(null)}
        onOpenMap={() => { onSelectJob(trackingJob.jobNumber); setTrackingJob(null); }} />}

      {/* CREATE NEW ORDER MODAL */}
      {showCreateModal && (
        <Dialog size="xl" onClose={closeCreateModal}>
          <DialogHeader onClose={closeCreateModal} title={editingOrder ? 'Edit order' : createMode === 'quote' ? 'New quote' : 'New order'} description={createMode === 'quote' ? 'Enter shipment details to prepare a quotation without creating an order.' : 'Enter the order details on the left to see its live price estimate on the right.'} />
            <form onSubmit={createMode === 'quote' ? event => event.preventDefault() : handleCreateSubmit} className="app-dialog-body bg-slate-50 pt-5">
              <fieldset disabled={!!emailAction || handleCreateSubmitAction.pending} className="min-w-0">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-7 space-y-5 text-xs">
                  {!!formErrors.length && <p role="alert" className="text-xs text-rose-700">{formErrors.join(" ")}</p>}

                  <OrderPricingForm
                    showVehicleSelection suggestVehicle={!editingOrder && !emailSource} loadSizes={!!slug}
                    customerMode={createMode === 'quote' ? 'rateCard' : 'shipper'}
                    value={newOrderInput}
                    onChange={v => { if (!emailSource && v.customerId !== newOrderInput.customerId) { const c = pricingCtx.customers.find(c => c.id === v.customerId); setOrderFields({ ...orderFields, notificationPreferences: c?.communicationPreferences }); setNewInstructions(c?.instructions ?? ''); } setNewOrderInput(v); }}
                    ctx={pricingCtx}
                    snapshot={newOrderSnapshot}
                    showStopAddresses
                    futureOnly={!editingOrder}
                    onAddAccessorial={() => setShowAddAccessorial(true)}
                  />

                  {/* Dispatch applies only when creating or editing an order. */}
                  {createMode === 'order' && <div className="app-panel space-y-3">
                    <h4 className="app-section-title text-slate-500">Dispatch</h4>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Assign driver (optional)</label>
                      <Select
                        aria-label="Assign driver"
                        className="w-full"
                        value={newDriverId}
                        onValueChange={driverId => {
                          // The required vehicle comes from the load; a driver's truck is only checked against it.
                          setNewDriverId(driverId);
                        }}
                        options={[
                          { value: 'unassigned', label: 'Leave unassigned (staged for dispatch)' },
                          ...drivers.map((d) => ({ value: d.id, label: `${d.name} (${d.driverNumber ?? d.id}) · ${d.statusLabel}${newOrderHolds.has(d.id) ? ` · ${newOrderHolds.get(d.id)}` : ''}` }))
                        ]}
                      />
                      <p className="text-xs text-slate-500 mt-1">{editingOrder ? 'Driver choice never changes the shipper price.' : 'Uses the vehicle attached to the selected driver.'}</p>
                    </div>
                    <div>
                      <label htmlFor="order-driver-notes" className="block font-medium text-slate-700 mb-1">Notes for driver</label>
                      <textarea
                        id="order-driver-notes"
                        rows={2}
                        maxLength={2000}
                        placeholder="e.g. Dock 3, call on arrival. The driver sees this at every stop."
                        value={newInstructions}
                        onChange={(e) => setNewInstructions(e.target.value)}
                        className="app-input w-full"
                      />
                    </div>
                  </div>}
                </div>

                <div className="space-y-4 lg:col-span-5 lg:sticky lg:top-0">
                  {estimateNeedsAttention ? <section className="overflow-hidden rounded-xl border border-amber-300 bg-white shadow-sm" aria-label="Order needs attention">
                    <div className="bg-amber-50 px-6 py-5 text-amber-950">
                      <div className="flex items-center gap-2 text-sm font-semibold"><AlertTriangle className="size-4" />Needs attention</div>
                      <p className="mt-2 text-xs text-amber-900">Resolve these items to calculate a live estimate and create the order.</p>
                    </div>
                    <ul className="space-y-3 px-6 py-5 text-sm text-slate-700">{estimateAttentionMessages.map(message => <li key={message} className="flex items-start gap-2"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" /><span>{message}</span></li>)}</ul>
                  </section> : <PriceBreakdown
                    snapshot={withSurchargeRows(newOrderSnapshot, pricingCtx.pricing.rateCards.find(card => card.id === newOrderSnapshot.rateCard?.id), resolveFuelPercent(pricingCtx.billing), pricingCtx.catalogue.vehicles.find(vehicle => vehicle.id === newOrderInput.vehicleId)?.name)}
                    title={createMode === 'quote' ? 'Live quote' : 'Live estimate'}
                    showPricingDetail={false}
                    rateRows={[...companyRateRows(pricingCtx.billing), ...(newOrderSnapshot.status === 'PRICED' ? travelRows(newOrderSnapshot, pricingCtx.billing.general) : [])]}
                  />}
                  {emailSource && <EmailDraftSection email={emailSource} timeZone={pricingCtx.billing.general.timeZone} showMissing={false} actions={<>
                    <Button variant="outline" disabled={!!emailAction || handleCreateSubmitAction.pending} loading={emailAction === 'discard'} onClick={() => manageEmailDraft('discard')}>Discard</Button>
                    <Button variant="outline" disabled={!!emailAction || handleCreateSubmitAction.pending} loading={emailAction === 'retry'} onClick={() => manageEmailDraft('retry')}>Read again</Button>
                  </>} />}
                  {emailSource && <OriginalEmail email={emailSource} timeZone={pricingCtx.billing.general.timeZone} />}
                </div>
              </div>
              {emailSource && draftMessage && <p role="status" className="mt-3 text-sm text-slate-600">{draftMessage}</p>}
              </fieldset>
            </form>

            <DialogFooter note={createMode === 'quote' ? 'Sending a quote does not create an order.' : undefined}>
              {emailSource && <><Button variant="outline" disabled={!!emailAction || handleCreateSubmitAction.pending} loading={emailAction === 'save'} onClick={() => saveEmailDraft()}>Save draft</Button><Button variant="outline" disabled={!!emailAction || handleCreateSubmitAction.pending || !newOrderInput.customerId} loading={emailAction === 'request'} onClick={() => saveEmailDraft(true)}>Request details</Button></>}
              {createMode === 'quote'
                ? newOrderSnapshot.status === 'PRICED' && !!newOrderInput.rateCardOverrideId
                  ? <QuotationMenu buildQuotation={() => buildQuotation(newOrderInput, newOrderSnapshot, pricingCtx)} sendEmail={slug ? sendLiveQuote : undefined} onNotification={onNotification} triggerLabel="Send quote" prominent allowRecipientEntry />
                  : <Button type="button" disabled>Send quote</Button>
                : <Button disabled={!!emailAction || estimateNeedsAttention} loading={handleCreateSubmitAction.pending} type="button" onClick={(e) => handleCreateSubmit(e as unknown as React.FormEvent)}>{editingOrder ? 'Save order' : 'Create order'}</Button>}
            </DialogFooter>
        </Dialog>
      )}
      {showImport && slug && <ImportOrdersDialog slug={slug} onClose={() => setShowImport(false)} onImport={upload => { setShowImport(false); void orderImport.start(upload); }} />}
      {showCreateModal && showAddAccessorial && <AccessorialModal isOpen initialAccessorial={null} onClose={() => setShowAddAccessorial(false)} onSave={addAccessorial} />}
    </div>
  );
}
