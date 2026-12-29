import { ActionButton } from './components/ui/button';
import { showPopupFeedback, type Notify } from './components/ui/popupFeedback';
import { ChatWorkspace } from './components/chat/ChatWorkspace';
import { PageHeader } from './components/layout/PageHeader';
import { DispatcherChatPopup } from './components/chat/DispatcherChatPopup';
import { LiveNotices, type LiveFeedback } from './components/chat/LiveNotices';
import { useUnreadMessages } from './chat/api';
import { openDispatcherChat, type ChatTarget } from './chat/navigation';
import { NotificationBell } from './portal/Notifications';
import { changeDispatchMode } from './operations/changeDispatchMode';
import { dateTime } from './lib/dateTimeFormat';
import { PanelLeft,} from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { lazy,Suspense,useCallback,useEffect,useMemo,useRef,useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { companySlugForCurrentPath, pathForPage } from './lib/pageRoutes';
import { allOperations, operations } from './operations/api';
import { changeAssignment, keptOnRoute, routeChangeBlocked } from './operations/assignment';
import { driverMoves, driverToUi } from './operations/adapters';
import { vehicleMapLocations } from './components/monitor/mapLocations';
import { monitorTiming } from './operations/monitorTiming';
import { api } from './portal/api';
import { companySettingsKey, useWorkspaceAccount } from './portal/WorkspaceAccount';
import { useWorkspaceTransition } from './components/layout/WorkspaceTransition';
import { orderToUi } from './operations/orderAdapters';
import { MonitorActions } from './components/MonitorActions';
import { DetailModalDialog } from './components/DetailModalDialog';
import { MonitorReviewNotice, MonitorReviewDialog, useMonitorReview } from './components/monitor/MonitorReview';
import { MonitorOrderDetails } from './components/orders/MonitorOrderDetails';
import { DriverPopover } from './components/DriverPopover';
import { JobDetailPopover } from './components/JobDetailPopover';
import { MapControls } from './components/MapControls';
import { ConfirmDialogHost, confirmDialog } from './components/ui/ConfirmDialog';
import { DispatchRecommendation } from './components/monitor/DispatchRecommendation';
import { FleetPlanDialog } from './components/monitor/FleetPlanDialog';
import { Sidebar } from './components/Sidebar';
import { useOrdersAttentionCount } from './components/monitor/useOrdersAttentionCount';
import { TopMetrics } from './components/TopMetrics';
import { TodaysPlan } from './components/monitor/TodaysPlan';
import { GoogleMonitorMap, type MapController, VANCOUVER_CENTER_LNG_LAT } from './components/GoogleMonitorMap';
import { companyMapCenter } from './components/monitor/mapScene';
import { isTodaysMonitorOrder } from './components/monitor/orderVisibility';
import { useCompanyDay } from './components/monitor/useCompanyDay';
import { isTodaysOrder } from './components/monitor/todaysPlanData';
import { loadPricingContext } from './lib/orderPricing';
import { usePageNavigation } from './lib/usePageNavigation';
import { BrokersPage } from './freight/BrokersPage';
import { useCarrierPaperAlerts } from './freight/CarrierDocuments';
import { CarrierFile, DeskDrivers, DeskTrucks } from './freight/DeskPages';
import { InvoicesPage } from './freight/InvoicesPage';
import type { Customer } from './lib/customerStorage';
import { useSync } from './portal/sync';
import { CustomersPage } from './pages/CustomersPage';
import { DriversPage } from './pages/DriversPage';
import { HelpSupportPage } from './pages/HelpSupportPage';
import { JobsPage } from './pages/JobsPage';
import { SubscriptionPage } from './pages/SubscriptionPage';
import { CompanyProfilePage } from './portal/CompanyProfilePage';
import { RateCardsPage } from './pages/RateCardsPage';
import { VehiclesPage } from './pages/VehiclesPage';
import { IntegrationsPage } from './pages/IntegrationsPage';
import { Driver,Job,MapLayerConfig,ModalDialogState,NeedsAttentionItem } from './types';

const ReportsPage = lazy(() => import('./pages/ReportsPage').then(module => ({ default: module.ReportsPage })));

/** API attention kinds as dispatcher-facing labels. */
const attentionLabel = (kind: string) => ({ OVERDUE: 'Overdue', LATE_START: 'Pickup missed', AT_RISK: 'Delivery at risk', PRICING: 'Pricing review', OPEN_ISSUE: 'Open issue', OPERATIONAL: 'Operational risk', NO_DRIVER: 'No driver', DUE: 'Pickup due' } as Record<string, string>)[kind] ?? kind.charAt(0) + kind.slice(1).toLowerCase().replace(/_/g, ' ');

export default function App({ onSignOut, loggingOut = false, logoutError }: { onSignOut?: () => void; loggingOut?: boolean; logoutError?: unknown } = {}) {
  const savedTmsWorkspace = useWorkspaceAccount()?.settings.data.tms_workspace === true;
  const presentation = useWorkspaceTransition();
  const tmsWorkspace = presentation ? !presentation.displayedMode : savedTmsWorkspace;
  // Rendered only inside a company workspace (`/{slug}/…`).
  const slug = companySlugForCurrentPath()!;
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = usePageNavigation();
  const unreadMessages = useUnreadMessages(slug);
  const {count:ordersAttentionCount,capped:ordersAttentionCapped,attention:orderAttentionReasons} = useOrdersAttentionCount(slug);
  const [chatTarget] = useState<ChatTarget | null>(() => {
    const id = new URLSearchParams(location.search).get('conversation');
    return id ? { conversationId: id } : null;
  });
  // Record changes arrive through /sync; only driver locations and time-based attention still need a Monitor refresh.
  const liveRefresh = activeTab === 'monitor' ? 30_000 : false;
  const driverQuery = useQuery({ queryKey: ['operations', slug, 'drivers'], queryFn: () => allOperations.drivers(slug), refetchInterval: liveRefresh });
  const vehicleQuery = useQuery({ queryKey: ['operations', slug, 'vehicles'], queryFn: () => allOperations.vehicles(slug) });
  const shipperQuery = useQuery({ queryKey: ['operations', slug, 'shippers'], queryFn: () => allOperations.shippers(slug) });
  const paperAlerts = useCarrierPaperAlerts(slug, (shipperQuery.data ?? []).filter(row => !row.archived_at).map(row => row.id));
  const catalogQuery = useQuery({ queryKey: ['operations', slug, 'catalog'], queryFn: () => allOperations.catalog(slug) });
  const rateQuery = useQuery({ queryKey: ['operations', slug, 'rates'], queryFn: () => allOperations.rates(slug) });
  const orderQuery = useQuery({ queryKey: ['operations', slug, 'orders'], queryFn: () => allOperations.orders(slug) });
  const routeQuery = useQuery({ queryKey: ['operations', slug, 'routes'], queryFn: () => allOperations.routes(slug) });
  const monitorQuery = useQuery({ queryKey: ['operations', slug, 'monitor'], queryFn: () => operations.monitor(slug), refetchInterval: liveRefresh });
  const settingsQuery = useQuery({ queryKey: companySettingsKey(slug), queryFn: () => api.companySettings(slug) });
  const [mapEverOpened, setMapEverOpened] = useState(() => activeTab === 'monitor');
  useEffect(() => { if (activeTab === 'monitor') setMapEverOpened(true); }, [activeTab]);
  const [sidebarOpen, setSidebarOpen] = useState(() => !window.matchMedia('(max-width: 639px)').matches);
  useEffect(() => {
    if (activeTab === 'monitor') return;
    const mobile = window.matchMedia('(max-width: 639px)');
    const fitSettings = () => { if (mobile.matches) setSidebarOpen(false); };
    fitSettings();
    mobile.addEventListener('change', fitSettings);
    return () => mobile.removeEventListener('change', fitSettings);
  }, [activeTab]);
  const jobs = (orderQuery.data ?? []).map(row => orderToUi(row, shipperQuery.data ?? [], catalogQuery.data ?? [], rateQuery.data ?? [], routeQuery.data?.find(route => route.id === row.route_id), orderAttentionReasons.get(row.id)));
  const [hiddenOrderIds, setHiddenOrderIds] = useState<ReadonlySet<string>>(() => new Set());
  const monitorTimeZone = settingsQuery.data?.data.time_zone ?? loadPricingContext().billing.general.timeZone;
  const { day: monitorDay } = useCompanyDay(monitorTimeZone);
  const todaysJobs = jobs.filter(job => isTodaysOrder(job, monitorDay, monitorTimeZone));
  const todaysJobIds = new Set(todaysJobs.map(job => job.id));
  const todaysStopIds = new Set(todaysJobs.flatMap(job => job.pricingInput?.stops.map(stop => stop.id) ?? []));
  const todaysRouteIds = new Set((orderQuery.data ?? []).filter(order => todaysJobIds.has(order.id)).map(order => order.route_id));
  const monitorRoutes = (routeQuery.data ?? []).filter(route => todaysRouteIds.has(route.id));
  const drivers = (driverQuery.data ?? []).map(row => {
    const current = (activeTab === 'monitor' ? monitorRoutes : routeQuery.data)?.find(route => route.driver_id === row.id && ['PLANNED', 'IN_PROGRESS'].includes(route.status));
    const vehicle = vehicleQuery.data?.find(item => item.id === row.vehicle_id);
    const driver = driverToUi(row, vehicle, monitorQuery.data?.drivers.find(item => item.id === row.id), current, vehicleQuery.isSuccess);
    const onRoute = driver.status === 'on_route';
    const nextVisit = current?.stops.find(stop => stop.status !== 'COMPLETED' && (activeTab !== 'monitor' || todaysStopIds.has(stop.stop_id)));
    const timing = monitorTiming(onRoute && !nextVisit?.arrived_at && !monitorQuery.isError
      ? monitorQuery.data?.routes.find(route => route.id === current?.id)?.estimate : null,
      nextVisit?.stop_id, loadPricingContext().billing.general, settingsQuery.data?.data.time_zone);
    return { ...driver,
      currentJob: orderQuery.data?.find(order => order.route_id === current?.id && (activeTab !== 'monitor' || todaysJobIds.has(order.id)))?.number,
      nextStop: nextVisit?.stop.address.text ?? 'Not set', routeId: current?.id, ...timing,
      lastUpdate: row.last_seen_at ? dateTime(row.last_seen_at) : 'Not set' };
  });
  // The map shows only today's orders, matching the Active loads panel.
  const mapOrders = jobs.filter(job => isTodaysMonitorOrder(job, monitorDay, monitorTimeZone) && !hiddenOrderIds.has(job.id));
  const [dossierJob, setDossierJob] = useState<Job | null>(null);
  const review = useMonitorReview(slug, monitorTimeZone);
  const reviewAttention = {
    reviewLatestAt: [...(review.drafts.data ?? []), ...(review.imports.data ?? [])].map(row => row.received_at).sort((a,b) => Date.parse(b)-Date.parse(a))[0],
    reviewCount: (review.drafts.data?.length ?? 0) + (review.imports.data?.length ?? 0),
    reviewCapped: (review.drafts.data?.length ?? 0) >= 200 || (review.imports.data?.length ?? 0) >= 50,
    reviewPending: review.drafts.isPending || review.imports.isPending,
    reviewFailed: review.drafts.isError || review.imports.isError,
  };
  const [reviewOpen, setReviewOpen] = useState(false);
  const [fleetPlanOpen, setFleetPlanOpen] = useState(false);
  const [recordOverlay, setRecordOverlay] = useState<{ kind: 'draft' | 'order' | 'driver' | 'vehicle' | 'shipper'; id?: string; key: number } | null>(null);
  const openRecordOverlay = (kind: NonNullable<typeof recordOverlay>['kind'], id: string) => {
    setReviewOpen(false); setDossierJob(null); setShowJobDetail(false); setShowDriverPopover(false);
    setRecordOverlay({ kind, id, key: Date.now() });
  };
  const recordOpened = () => setRecordOverlay(current => current?.key === recordOverlay?.key && current ? { ...current, id: undefined } : current);
  useEffect(() => { setRecordOverlay(null); setReviewOpen(false); }, [activeTab]);

  // Overdue items are open Orders from earlier pickup days; they stay off the map but keep needing attention.
  const needsAttentionItems: NeedsAttentionItem[] = (monitorQuery.data?.needs_attention ?? []).filter(item => todaysJobIds.has(item.order_id) || item.kind === 'OVERDUE').map(item => {
    const order = orderQuery.data?.find(row => row.id === item.order_id);
    return { id: item.id ?? `${item.order_id}-${item.kind}`, jobNumber: order?.number ?? '', at: item.at, statusType: 'at_risk' as const, statusLabel: attentionLabel(item.kind), subtitle: item.description,
      pickupAddress: order?.facts.stops.find(stop => stop.kind === 'PICKUP')?.address.text ?? '', badgeColor: item.kind === 'AT_RISK' || item.kind === 'OVERDUE' ? 'red' as const : 'amber' as const,
      ...(item.id && item.version != null ? { issue: { id: item.id, version: item.version }, photoIds: item.photo_ids ?? [] } : {}) };
  });

  // Active Jobs & Driver counts
  const availableDriversCount = drivers.filter(driver => driver.status === 'available').length;
  const dispatchMode = settingsQuery.data?.data.dispatch_mode ?? 'MANUAL';

  // Full closable modal dialog state
  const [modalDialog, setModalDialog] = useState<ModalDialogState>({ isOpen: false, type: null });

  // Menu & Popover Visibility States (Default: false - clean map on initialize, menus only appear on click)
  const [showAvailableDriversMenu, setShowAvailableDriversMenu] = useState<boolean>(false);
  const [showNeedsAttentionPopover, setShowNeedsAttentionPopover] = useState<boolean>(false);
  const [showNotificationPopover, setShowNotificationPopover] = useState<boolean>(false);
  const [showActivityPopover, setShowActivityPopover] = useState(true);
  const [planFocusVersion, setPlanFocusVersion] = useState(0);
  const focusIncomingDispatchWork = useCallback(() => {
    setShowActivityPopover(false);
    setPlanFocusVersion(version => version + 1);
  }, []);
  useSync(slug, 'DISPATCHER', focusIncomingDispatchWork);
  useEffect(() => {
    if (activeTab !== 'monitor') setShowActivityPopover(false);
  }, [activeTab]);
  const [showAccountPopover, setShowAccountPopover] = useState<boolean>(false);
  const [showDriverPopover, setShowDriverPopover] = useState<boolean>(false);
  const [showJobDetail, setShowJobDetail] = useState<boolean>(false);
  const [showAssignDriver, setShowAssignDriver] = useState<boolean>(false);
  const [showAiRecommendation, setShowAiRecommendation] = useState<boolean>(false);
  const [showMapSettings, setShowMapSettings] = useState<boolean>(false);

  // Selected Entities
  const [selectedDriverId, setSelectedDriverId] = useState<string>('');
  const [selectedJobId, setSelectedJobId] = useState<string>('');

  // Interactive Map Controller ref for smooth animations and zooms
  const mapRef = useRef<MapController | null>(null);

  useEffect(() => {
    if (activeTab !== 'monitor' || !mapEverOpened) return;
    const frame = requestAnimationFrame(() => mapRef.current?.resize());
    return () => cancelAnimationFrame(frame);
  }, [activeTab, mapEverOpened]);

  // Dynamic screen positions for popovers
  type ScreenPoint = { x: number; y: number } | null;
  const [markerPositions, setMarkerPositions] = useState<{ driver?: ScreenPoint; job?: ScreenPoint }>({ driver: null, job: null });
  const handleMarkerPositionsUpdate = useCallback((positions: { driver?: ScreenPoint; job?: ScreenPoint }) => setMarkerPositions(positions), []);

  // Map Controls State
  const [layerConfig, setLayerConfig] = useState<MapLayerConfig>({
    mode: 'map',
    traffic: false,
    labels: true
  });

  // Notification Toast state
  const [toastMessage, setToastMessage] = useState<LiveFeedback | null>(null);

  const showToast: Notify = (msg, tone = 'info') => {
    if (showPopupFeedback(msg, tone)) { setToastMessage(null); return; }
    const feedback = { text: msg, tone };
    setToastMessage(feedback);
    setTimeout(() => setToastMessage(current => current === feedback ? null : current), 4000);
  };

  // Selecting driver: Opens primary popover, ensures child menu is CLOSED on-demand
  const handleSelectDriver = useCallback((id: string, markerPosition?: [number, number]) => {
    setSelectedDriverId(id);
    setShowDriverPopover(true);
    setShowJobDetail(false);

    const found = drivers.find((d) => d.id === id);
    if (found && mapRef.current && Number.isFinite(found.lng) && Number.isFinite(found.lat)) {
      const [lng, lat] = markerPosition ?? [found.lng, found.lat];
      if (!markerPosition) mapRef.current.flyTo({ center: [lng, lat], zoom: 13.5, duration: 800, essential: true });
      const pt = mapRef.current.project([lng, lat]);
      if (pt && (pt.x !== 0 || pt.y !== 0)) setMarkerPositions((curr) => ({ ...curr, driver: pt }));
    }
    showToast(`Selected Driver ${id}`);
  }, [drivers]);

  // Selecting job: Opens primary popover, ensures child and grandchild are CLOSED on-demand
  const [planAssignment, setPlanAssignment] = useState(false);
  const [assignmentAnchor, setAssignmentAnchor] = useState<HTMLButtonElement | null>(null);
  const handleSelectJob = useCallback((jobNumber: string, markerPosition?: [number, number]) => {
    setPlanAssignment(false);
    const found = jobs.find((j) => j.jobNumber === jobNumber);
    if (found && !mapOrders.some(job => job.id === found.id)) {
      setShowJobDetail(false);
      setShowAssignDriver(false);
      setShowAiRecommendation(false);
      setDossierJob(found);
      return;
    }
    setSelectedJobId(jobNumber);
    setShowJobDetail(true);
    setShowAssignDriver(false); // Child only displayed on-demand
    setShowAiRecommendation(false); // Grandchild only displayed on-demand
    setShowDriverPopover(false);

    if (found && mapRef.current && Number.isFinite(found.lng) && Number.isFinite(found.lat)) {
      const [lng, lat] = markerPosition ?? [found.lng, found.lat];
      // From a list or search, show the whole trip: every located pickup and drop-off.
      if (!markerPosition) {
        const stops = (found.pricingInput?.stops ?? []).filter(stop => stop.latitude != null && stop.longitude != null).map(stop => [stop.longitude!, stop.latitude!] as [number, number]);
        mapRef.current.fitPoints(stops.length ? stops : [[lng, lat]]);
      }
      const pt = mapRef.current.project([lng, lat]);
      if (pt && (pt.x !== 0 || pt.y !== 0)) setMarkerPositions((curr) => ({ ...curr, job: pt }));
    }
    showToast(`Selected Job ${jobNumber}`);
  }, [jobs, mapOrders]);

  const handleOrderVisibilityChange = (id: string, visible: boolean) => {
    setHiddenOrderIds(current => {
      const next = new Set(current);
      if (visible) next.delete(id); else next.add(id);
      return next;
    });
    if (!visible && jobs.find(job => job.id === id)?.jobNumber === selectedJobId) {
      setShowJobDetail(false);
      setShowAssignDriver(false);
      setShowAiRecommendation(false);
      setMarkerPositions(current => ({ ...current, job: null }));
    }
  };

  useEffect(() => {
    if (activeTab !== 'monitor' || (!showDriverPopover && !showJobDetail)) return;
    const dismissOutside = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const overlay = target.closest<HTMLElement>('[data-map-detail-overlay]');
      if (overlay) {
        if (overlay.dataset.mapDetailOverlay === 'job') {
          if (!target.closest('[data-map-detail-toggle="assignment"]')) setShowAssignDriver(false);
          if (!target.closest('[data-map-detail-toggle="recommendation"]')) setShowAiRecommendation(false);
        } else if (overlay.dataset.mapDetailOverlay === 'assignment' && !target.closest('[data-map-detail-toggle="recommendation"]')) {
          setShowAiRecommendation(false);
        }
        return;
      }
      if (target.closest('[data-slot="popover-content"][aria-label="Driver actions"], [data-entity-dialog]')) return;
      setShowDriverPopover(false);
      setShowJobDetail(false);
      setShowAssignDriver(false);
      setShowAiRecommendation(false);
    };
    document.addEventListener('pointerdown', dismissOutside, true);
    return () => document.removeEventListener('pointerdown', dismissOutside, true);
  }, [activeTab, showDriverPopover, showJobDetail]);

  const handleMapBackgroundClick = useCallback(() => {
    setShowDriverPopover(false);
    setShowJobDetail(false);
    setShowAssignDriver(false);
    setShowAiRecommendation(false);
    setShowMapSettings(false);
  }, []);

  // Cascading close: closing parent driver popover closes all its children
  const handleCloseDriverPopover = useCallback(() => {
    setShowDriverPopover(false);
  }, []);

  // Cascading close: closing parent job detail popover closes all its children and grandchildren
  const handleCloseJobDetailPopover = useCallback(() => {
    setShowJobDetail(false);
    setShowAssignDriver(false);
    setShowAiRecommendation(false);
  }, []);

  // Modal dialog triggers
  // Monitor reuses the list pages’ record dialogs while keeping the map mounted.
  const [editJobId, setEditJobId] = useState<string | null>(null);
  // Freight desk: the open carrier file, and a carrier whose edit form opens on the list.
  const [carrierFile, setCarrierFile] = useState<Customer | null>(null);
  const [carrierEditId, setCarrierEditId] = useState<string | null>(null);
  useEffect(() => { if (activeTab !== 'customers') { setCarrierFile(null); setCarrierEditId(null); } }, [activeTab]);
  const [openDriverId, setOpenDriverId] = useState<string | null>(null);
  const handleOpenJobDossier = (job?: Job) => {
    const target = job || activeJob;
    if (target) setDossierJob(target);
  };

  const handleOpenDriverProfile = (driver?: Driver) => {
    setModalDialog({
      isOpen: true,
      type: 'driver_detail',
      data: driver || activeDriver
    });
  };

  const handleOpenAllJobs = () => {
    setModalDialog({
      isOpen: true,
      type: 'all_jobs'
    });
  };

  const mapVehicles = useMemo(() => vehicleMapLocations(vehicleQuery.data ?? [], driverQuery.data ?? [], monitorQuery.isError ? [] : monitorQuery.data?.drivers ?? []), [vehicleQuery.data, driverQuery.data, monitorQuery.isError, monitorQuery.data]);
  const [focusedVehicle, setFocusedVehicle] = useState<{ id: string; key: number } | null>(null);
  const handleSelectVehicle = useCallback((vehicleId: string) => {
    setShowJobDetail(false);
    setShowAssignDriver(false);
    setShowAiRecommendation(false);
    setShowDriverPopover(false);
    const found = mapVehicles?.find(vehicle => vehicle.id === vehicleId);
    if (!found) {
      showToast('This vehicle has no map location yet. Add a start and return address or wait for live GPS.', 'warning');
      return;
    }
    if (mapRef.current) {
      mapRef.current.flyTo({ center: [found.lng, found.lat], zoom: 13.5, duration: 800, essential: true });
    }
    setFocusedVehicle({ id: found.id, key: Date.now() });
    showToast(`Located vehicle ${found.label}`);
  }, [mapVehicles]);

  // Navigating from a list page to the Monitor map with the entity selected.
  // The map is unmounted while a list page is open, so the selection is queued
  // and applied once the remounted map can project coordinates again.
  const [pendingLocate, setPendingLocate] = useState<{ type: 'job' | 'driver' | 'vehicle'; id: string } | null>(null);

  const handleLocateJobOnMap = useCallback((jobNumber: string) => {
    setActiveTab('monitor');
    setPendingLocate({ type: 'job', id: jobNumber });
  }, []);

  const handleLocateDriverOnMap = useCallback((driverId: string) => {
    setActiveTab('monitor');
    setPendingLocate({ type: 'driver', id: driverId });
  }, []);

  const handleLocateVehicleOnMap = useCallback((vehicleId: string) => {
    setActiveTab('monitor');
    setPendingLocate({ type: 'vehicle', id: vehicleId });
  }, []);

  useEffect(() => {
    if (activeTab !== 'monitor' || !pendingLocate) return;

    let attempts = 0;
    const apply = () => {
      const pt = mapRef.current?.project?.(VANCOUVER_CENTER_LNG_LAT);
      const mapReady = !!pt && (pt.x !== 0 || pt.y !== 0);
      if (!mapReady) {
        attempts += 1;
        if (attempts >= 80) {
          showToast('Map is unavailable. Check the Google Maps configuration and try again.', 'error');
          setPendingLocate(null);
          return true;
        }
        return false;
      }
      if (pendingLocate.type === 'job') {
        handleSelectJob(pendingLocate.id);
      } else if (pendingLocate.type === 'vehicle') {
        handleSelectVehicle(pendingLocate.id);
      } else {
        handleSelectDriver(pendingLocate.id);
      }
      setPendingLocate(null);
      return true;
    };

    if (apply()) return;
    const timer = window.setInterval(() => {
      if (apply()) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [activeTab, pendingLocate, handleSelectJob, handleSelectDriver, handleSelectVehicle]);

  // Job & Driver mutations coming from the Jobs / Drivers pages
  const handleMonitorAssignDriver = async (job: Job, driverId: string) => {
    const record = orderQuery.data?.find(order => order.id === job.id);
    const driver = drivers.find(item => item.id === driverId);
    if (!record || !driver) return;
    const route = routeQuery.data?.find(item => item.id === record.route_id);
    try {
      if (!['NEW', 'ASSIGNED', 'IN_PROGRESS'].includes(record.status)) throw new Error('Driver changes are unavailable after an order closes.');
      const blocked = routeChangeBlocked(record, route);
      if (blocked) throw new Error(blocked);
      if (route) {
        const affected = orderQuery.data?.filter(order => order.route_id === route.id).length ?? 1;
        if (!(await confirmDialog({ title: 'Change driver?', message: `${job.jobNumber} moves to ${driver.name}.${keptOnRoute(affected)}`, confirmLabel: 'Change driver' }))) return;
      }
      await changeAssignment(slug, record, driverId, driver.currentVehicleId ?? null, route);
      showToast(`Assigned ${job.jobNumber} to ${driver.name}.`, 'success');
    } catch (error) { showToast(error instanceof Error ? error.message : 'Could not assign driver.', 'error'); }
    finally { await refreshDispatch(); }
  };
  const handleMonitorUnassignDriver = async (job: Job) => {
    const record = orderQuery.data?.find(order => order.id === job.id);
    if (!record) return;
    const route = routeQuery.data?.find(item => item.id === record.route_id);
    try {
      const affected = route ? orderQuery.data?.filter(order => order.route_id === route.id).length ?? 1 : 1;
      if (!(await confirmDialog({ title: 'Unassign driver?', message: `${job.jobNumber} goes back to Unassigned.${keptOnRoute(affected)}`, confirmLabel: 'Unassign' }))) return;
      await changeAssignment(slug, record, null, null, route);
      showToast(`${job.jobNumber} is unassigned.`, 'success');
    } catch (error) { showToast(error instanceof Error ? error.message : 'Could not unassign the driver.', 'error'); }
    finally { await refreshDispatch(); }
  };
  const refreshDispatch = () => Promise.all(['orders', 'routes', 'monitor'].map(name => queryClient.invalidateQueries({ queryKey: ['operations', slug, name] })));
  const resolveIssue = async (item: NeedsAttentionItem, resolution: string) => {
    if (!item.issue) return;
    await operations.resolveIssue(slug, item.issue, resolution);
    showToast(`Issue on ${item.jobNumber} resolved.`, 'success');
    await refreshDispatch();
  };
  const handleRecommendationAssigned = async (message: string) => {
    setShowAiRecommendation(false); setShowAssignDriver(false); setShowJobDetail(false);
    showToast(message, 'success');
    await refreshDispatch();
  };
  const dispatchModePendingRef = useRef(false);
  const [dispatchModePending, setDispatchModePending] = useState(false);
  const handleDispatchModeChange = async (mode: 'AUTO' | 'MANUAL') => {
    if (dispatchModePendingRef.current) return;
    const current = settingsQuery.data;
    if (!current || mode === current.data.dispatch_mode) return;
    dispatchModePendingRef.current = true; setDispatchModePending(true);
    try {
      const saved = await changeDispatchMode(slug, current, mode, () => setActiveTab('integrations'));
      if (!saved) return;
      queryClient.setQueryData(companySettingsKey(slug), saved);
      showToast(mode === 'AUTO' ? 'Auto dispatch is on.' : 'Auto dispatch is off. Orders wait for a dispatcher.', 'success');
    } catch (error) { showToast(error instanceof Error ? error.message : 'Could not change the dispatch mode.', 'error'); }
    finally { dispatchModePendingRef.current = false; setDispatchModePending(false); }
  };

  const handleOpenProfile = () => {
    setShowAccountPopover(false);
    setModalDialog({ isOpen: false, type: null });
    setActiveTab('profile');
  };

  const handleOpenHelp = () => {
    setShowAccountPopover(false);
    setModalDialog({ isOpen: false, type: null });
    setActiveTab('help');
  };

  const handleCloseModal = () => {
    setModalDialog({ isOpen: false, type: null });
  };

  const companyLocation = useMemo(() => companyMapCenter(settingsQuery.data?.data.address, settingsQuery.data?.data.time_zone), [settingsQuery.data]);

  const handleResetSpecView = () => {
    mapRef.current?.flyTo({ center: companyLocation.center, zoom: 12, pitch: 0, bearing: 0, duration: 1200, essential: true });
    showToast(`Map centered to ${companyLocation.label}`);
  };

  const handleZoomIn = () => {
    if (mapRef.current) mapRef.current.zoomIn({ duration: 300 });
  };

  const handleZoomOut = () => {
    if (mapRef.current) mapRef.current.zoomOut({ duration: 300 });
  };

  const activeDriver = drivers.find((d) => d.id === selectedDriverId) || drivers[0];
  const activeJob = jobs.find((j) => j.jobNumber === selectedJobId) || jobs[0];
  const activeRecord = activeJob ? orderQuery.data?.find(order => order.id === activeJob.id) : undefined;

  return (
    <div className={`relative flex h-dvh w-full overflow-hidden bg-app-canvas font-sans text-app-text antialiased ${activeTab === 'monitor' && !tmsWorkspace ? 'dispatcher-monitor' : 'app-workspace dispatcher-workspace app-monitor-nav'}`} data-sidebar-open={sidebarOpen}>
      <ConfirmDialogHost />
      {sidebarOpen && <button type="button" aria-label="Close navigation" className="fixed inset-0 z-40 bg-black/20 sm:hidden" onClick={() => setSidebarOpen(false)} />}
      {(orderQuery.error || driverQuery.error || monitorQuery.error) && <div role="alert" className="absolute top-3 left-1/2 z-50 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs text-rose-700">Could not load workspace data. <ActionButton type="button" className="underline" onClick={() => queryClient.invalidateQueries({ queryKey: ['operations', slug] })}>Retry</ActionButton></div>}
      {/* LEFT NAVIGATION SIDEBAR */}
      <Sidebar
        tmsWorkspace={tmsWorkspace}
        unreadMessages={unreadMessages}
        ordersAttentionCount={ordersAttentionCount}
        ordersAttentionCapped={ordersAttentionCapped}
        carrierPaperAlerts={paperAlerts}
        loggingOut={loggingOut}
        logoutError={logoutError}
        activeTab={activeTab}
        isOpen={sidebarOpen}
        onToggle={() => setSidebarOpen((prev) => !prev)}
        setActiveTab={setActiveTab}
        showAccountPopover={showAccountPopover}
        setShowAccountPopover={setShowAccountPopover}
        onActionNotification={showToast}
        onLogout={onSignOut}
        onOpenPricing={() => { setModalDialog({ isOpen: false, type: null }); setActiveTab('rate-cards'); }}
        dispatchMode={dispatchMode}
        dispatchModePending={dispatchModePending || !settingsQuery.data}
        onDispatchModeChange={handleDispatchModeChange}
        onOpenProfile={handleOpenProfile}
        onOpenHelp={handleOpenHelp}
      />

      {/* MAIN VIEWPORT / MAP STAGE OR DEDICATED SETTINGS / PROFILE / HELP PAGE */}
      <main
        className={`relative min-w-0 flex-1 h-full overflow-hidden ${!sidebarOpen ? 'menu-hidden' : ''}`}
      >
        {/* Mobile drawer trigger. Desktop expansion lives in the persistent icon rail. */}
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          aria-label="Open menu"
          aria-hidden={sidebarOpen}
          tabIndex={sidebarOpen ? -1 : 0}
          title="Open menu"
          className={`absolute z-40 flex sm:hidden items-center justify-center text-slate-700 transition-all duration-300 ease-in-out ${activeTab === 'monitor'
              ? 'top-5 left-3 w-10 h-10 rounded-xl bg-white border border-slate-200/90 shadow-md shadow-slate-900/5 hover:bg-slate-50'
              : 'top-4 left-3 w-9 h-9 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-app-hover'
            } ${sidebarOpen ? 'opacity-0 -translate-x-4 pointer-events-none' : 'opacity-100 translate-x-0'}`}
        >
          <PanelLeft className="w-4.5 h-4.5" strokeWidth={1.5} />
        </button>

        {<DispatcherChatPopup key={slug} slug={slug} timeZone={settingsQuery.data?.data.time_zone} />}
        {activeTab !== 'monitor' && (activeTab === 'messages' ? (
          <div className="app-page app-list-page flex h-full w-full flex-col overflow-hidden">
            <PageHeader title="Chat" description="Conversations with your drivers, carriers and Dispatra." actions={<NotificationBell slug={slug} onOpen={row => {
              if (row.conversation_id) openDispatcherChat({ conversationId: row.conversation_id });
              else if (row.order_id) { const order = jobs.find(job => job.id === row.order_id); if (order) handleOpenJobDossier(order); }
            }} />} />
            <div className="min-h-0 flex-1 pt-6"><div className="page-content h-full"><ChatWorkspace slug={slug} initialTarget={chatTarget} timeZone={settingsQuery.data?.data.time_zone} onOpenOrder={id => { const order = jobs.find(job => job.id === id); if (order) handleOpenJobDossier(order); }} /></div></div>
          </div>
        ) : activeTab === 'rate-cards' ? (
          <RateCardsPage freight onNotification={showToast} />
        ) : activeTab === 'integrations' ? (
          <IntegrationsPage rates={rateQuery.data ?? []} />
        ) : activeTab === 'subscription' ? (
          <SubscriptionPage />
        ) : activeTab === 'profile' ? (
          <CompanyProfilePage initialSection={new URLSearchParams(window.location.search).get('section') === 'security' ? 'security' : 'company'} />
        ) : activeTab === 'help' ? (
          <HelpSupportPage
            onNotification={showToast}
          />
        ) : activeTab === 'customers' && carrierFile ? (
          <CarrierFile key={carrierFile.id} carrier={carrierFile} jobs={jobs} onBack={() => setCarrierFile(null)}
            onEdit={() => { setCarrierEditId(carrierFile.id); setCarrierFile(null); }} onOpenLoad={handleOpenJobDossier} />
        ) : activeTab === 'customers' ? (
          <CustomersPage
            onOpenCarrier={carrier => { setCarrierEditId(null); setCarrierFile(carrier); }}
            editCustomerId={carrierEditId}
            jobs={jobs}
            onNotification={showToast}
            onSelectJob={number => { const order = jobs.find(job => job.jobNumber === number); if (order) handleOpenJobDossier(order); }}
          />
        ) : activeTab === 'jobs' ? (
          <JobsPage
            jobs={jobs}
            drivers={drivers}
            onSelectJob={handleLocateJobOnMap}
            onNotification={showToast}
            editJobId={editJobId}
            onEditHandled={() => setEditJobId(null)}
          />
        ) : activeTab === 'drivers' ? (
          <DeskDrivers />
        ) : activeTab === 'vehicles' ? (
          <DeskTrucks jobs={jobs} />
        ) : activeTab === 'invoices' ? (
          <InvoicesPage slug={slug} onOpenSettings={() => setActiveTab('rate-cards')} />
        ) : activeTab === 'brokers' ? (
          <BrokersPage jobs={jobs} timeZone={monitorTimeZone} loading={orderQuery.isPending} />
        ) : activeTab === 'reports' ? (
          <Suspense fallback={<p role="status" className="page-content py-10 text-sm text-slate-500">Loading analytics…</p>}><ReportsPage /></Suspense>
        ) : null)}

        {mapEverOpened && <div className={`absolute inset-0 z-0 ${activeTab === 'monitor' ? '' : 'hidden'}`} aria-label="Monitor map">
            {/* GOOGLE INTERACTIVE MAP CANVAS */}
            <GoogleMonitorMap
              mapRef={mapRef}
              mapInstanceRef={mapRef}
              drivers={drivers}
              jobs={mapOrders}
              routes={monitorRoutes}
              timeZone={monitorTimeZone}
              vehicles={mapVehicles}
              focusVehicle={focusedVehicle}
              onOpenVehicle={id => openRecordOverlay('vehicle', id)}
              selectedDriverId={selectedDriverId}
              selectedJobId={selectedJobId}
              layerConfig={layerConfig}
              onSelectDriver={handleSelectDriver}
              onSelectJob={handleSelectJob}
              onMapClick={handleMapBackgroundClick}
              onPositionsUpdate={handleMarkerPositionsUpdate}
              onUpdatePositions={handleMarkerPositionsUpdate}
              active={activeTab === 'monitor'}
            />

            {activeTab === 'monitor' && <>
            <TodaysPlan reviewNotice={<MonitorReviewNotice review={review} onOpen={() => setReviewOpen(true)} />} attentionItems={needsAttentionItems} drivers={drivers} hiddenOrderIds={hiddenOrderIds} onOrderVisibilityChange={handleOrderVisibilityChange} chatOpen={showActivityPopover} onCloseChat={() => setShowActivityPopover(false)} focusVersion={planFocusVersion} jobs={jobs} timeZone={monitorTimeZone}
              allOrders={{ href: pathForPage('jobs', location.pathname) ?? '#', open: () => setActiveTab('jobs') }}
              attentionIds={new Set(jobs.filter(job => needsAttentionItems.some(item => item.jobNumber === job.jobNumber)).map(job => job.id))}
              loading={orderQuery.isPending || settingsQuery.isPending || monitorQuery.isPending}
              error={orderQuery.isError || settingsQuery.isError || monitorQuery.isError}
              onRetry={() => Promise.all([orderQuery.refetch(), settingsQuery.refetch(), monitorQuery.refetch()])}
              onPlanAll={dispatchMode === 'MANUAL' ? () => setFleetPlanOpen(true) : undefined}
              onSelectOrder={handleOpenJobDossier} onLocateOrder={job => { handleOrderVisibilityChange(job.id, true); handleLocateJobOnMap(job.jobNumber); }} onAssignOrder={(job, anchor) => { setAssignmentAnchor(anchor); setSelectedJobId(job.jobNumber); setPlanAssignment(true); setShowJobDetail(true); setShowDriverPopover(false); setShowAiRecommendation(false); setShowAssignDriver(true); }} />
            {/* Driver marker flow */}
            <AnimatePresence>
              {showDriverPopover && (
                <DriverPopover
                  driver={activeDriver}
                  onClose={handleCloseDriverPopover}
                  onOpenFullProfile={() => handleOpenDriverProfile(activeDriver)}
                  onMessage={() => openDispatcherChat({ driverId: activeDriver.id })}
                  position={markerPositions.driver ?? undefined}
                />
              )}
            </AnimatePresence>

            {/* Order marker flow: details, Assign driver and the dispatch recommendation */}
            <AnimatePresence>
              {showJobDetail && (
                <JobDetailPopover
                  job={activeJob}
                  assignmentOnly={planAssignment}
                  assignmentAnchor={planAssignment ? assignmentAnchor : null}
                  drivers={drivers}
                  stopStatuses={Object.fromEntries((routeQuery.data?.find(route => route.id === activeJob.routeId)?.stops ?? []).map(visit => [visit.stop_id, visit.status]))}
                  stopMoves={driverMoves(routeQuery.data?.find(route => route.id === activeJob.routeId)?.plan)}
                  onAssignDriver={driverId => handleMonitorAssignDriver(activeJob, driverId)}
                  onUnassignDriver={() => handleMonitorUnassignDriver(activeJob)}
                  onClose={handleCloseJobDetailPopover}
                  showAssignDriver={showAssignDriver}
                  setShowAssignDriver={setShowAssignDriver}
                  showAiRecommendation={showAiRecommendation}
                  setShowAiRecommendation={setShowAiRecommendation}
                  onOpenFullDetails={() => handleOpenJobDossier(activeJob)}
                  onMessage={kind => openDispatcherChat(kind === 'DISPATCH_SHIPPER' && activeJob.customerId ? { shipperId: activeJob.customerId } : { orderId: activeJob.id, kind, driverId: kind === 'DISPATCH_DRIVER' ? activeJob.assignedDriverId : undefined })}
                  position={markerPositions.job ?? undefined}
                  timeZone={settingsQuery.data?.data.time_zone}
                  recommendation={activeRecord?.status === 'NEW' ? <DispatchRecommendation slug={slug} order={activeRecord} onClose={() => setShowAiRecommendation(false)} onAssigned={handleRecommendationAssigned} /> : undefined}
                />
              )}
            </AnimatePresence>

            {/* MAP CONTROLS & SETTINGS (BOTTOM-RIGHT) */}
            <MapControls
              layerConfig={layerConfig}
              setLayerConfig={setLayerConfig}
              showSettingsPopover={showMapSettings}
              setShowSettingsPopover={setShowMapSettings}
              onZoomIn={handleZoomIn}
              onZoomOut={handleZoomOut}
              onFocusMap={handleResetSpecView}
              focusLabel={`Focus map on ${companyLocation.label}`}
              onActionNotification={showToast}
            />
            </>}
            {/* MONITOR ACTIVITY AND NOTIFICATIONS */}
            <MonitorActions
              active={activeTab === 'monitor'}
              metrics={activeTab === 'monitor' && <TopMetrics
                {...reviewAttention}
                onOpenReview={() => setReviewOpen(true)}
                drivers={drivers}
                availableDriversCount={availableDriversCount}
                needsAttentionCount={needsAttentionItems.length}
                needsAttentionItems={needsAttentionItems}
                onResolveIssue={resolveIssue}
                showAvailableDriversMenu={showAvailableDriversMenu}
                setShowAvailableDriversMenu={setShowAvailableDriversMenu}
                showNeedsAttentionPopover={showNeedsAttentionPopover}
                setShowNeedsAttentionPopover={setShowNeedsAttentionPopover}
                onSelectJob={(num) => {
                  handleSelectJob(num);
                  setShowNeedsAttentionPopover(false);
                }}
                onSelectDriver={(id) => {
                  handleSelectDriver(id);
                  setShowAvailableDriversMenu(false);
                }}
                onActionNotification={showToast}
              />}
              onSelectReference={reference => {
                if (reference.kind === 'ORDER' && reference.order_number) {
                  if (jobs.some(job => job.id === reference.id)) handleSelectJob(reference.order_number);
                  else void operations.getOrder(slug, reference.id).then(row => setDossierJob(orderToUi(row, shipperQuery.data ?? [], catalogQuery.data ?? [], rateQuery.data ?? [], undefined, orderAttentionReasons.get(row.id)))).catch(error => showToast(error instanceof Error ? error.message : 'Order details are unavailable.', 'error'));
                } else if (reference.kind === 'DRIVER') {
                  if (drivers.some(driver => driver.id === reference.id)) handleSelectDriver(reference.id);
                  else openRecordOverlay('driver', reference.id);
                }
                else if (reference.kind === 'VEHICLE') openRecordOverlay('vehicle', reference.id);
                else if (reference.kind === 'SHIPPER') openRecordOverlay('shipper', reference.id);
              }}
              timeZone={settingsQuery.data?.data.time_zone ?? loadPricingContext().billing.general.timeZone}
              showActivityPopover={showActivityPopover}
              setShowActivityPopover={setShowActivityPopover}
              showNotificationPopover={showNotificationPopover}
              setShowNotificationPopover={setShowNotificationPopover}
              onSelectJob={jobNum => { const job = jobs.find(row => row.jobNumber === jobNum); if (job) handleOpenJobDossier(job); }}
              onOpenEmailDrafts={() => setReviewOpen(true)}
              jobs={jobs}
              selectedOrderId={showJobDetail ? activeJob.id : dossierJob?.id ?? null}
              selectedDriverId={showDriverPopover ? activeDriver.id : null}
            />

          </div>}

        {/* Page feedback and new notifications share the Monitor’s bottom-right stack. */}
        <LiveNotices slug={slug} feedback={toastMessage} onOpen={row => {
          if (row.conversation_id) openDispatcherChat({ conversationId: row.conversation_id });
          else if (row.order_id) { const order = jobs.find(job => job.id === row.order_id); if (order) handleOpenJobDossier(order); }
        }} />
      </main>

      {dossierJob && <MonitorOrderDetails job={dossierJob} jobs={jobs} drivers={drivers} onClose={() => setDossierJob(null)}
        onEdit={job => { setDossierJob(null); if (activeTab === 'monitor') openRecordOverlay('order', job.id); else { setEditJobId(job.id); setActiveTab('jobs'); } }} onNotification={showToast} />}


      {activeTab === 'monitor' && fleetPlanOpen && <FleetPlanDialog slug={slug} orderNumber={id => jobs.find(job => job.id === id)?.jobNumber ?? 'Order'} onClose={() => setFleetPlanOpen(false)}
        onFinished={(assigned, failed) => { if (assigned || failed) showToast(failed ? `Assigned ${assigned}; ${failed} could not be assigned.` : `Assigned ${assigned} ${assigned === 1 ? 'order' : 'orders'}.`, failed ? 'error' : 'success'); return refreshDispatch(); }} />}
      {activeTab === 'monitor' && reviewOpen && <MonitorReviewDialog slug={slug} review={review} timeZone={settingsQuery.data?.data.time_zone}
        onClose={() => setReviewOpen(false)} onOpenDraft={id => openRecordOverlay('draft', id)} />}
      {activeTab === 'monitor' && recordOverlay && <div key={recordOverlay.key} className="contents">
        {(['draft', 'order'] as string[]).includes(recordOverlay.kind) && <JobsPage dialogsOnly onDialogsClose={() => setRecordOverlay(null)}
          jobs={jobs} drivers={drivers} onSelectJob={handleLocateJobOnMap} onNotification={showToast}
          draftId={recordOverlay.kind === 'draft' ? recordOverlay.id : undefined} onDraftHandled={recordOpened}
          editJobId={recordOverlay.kind === 'order' ? recordOverlay.id : undefined} onEditHandled={recordOpened} />}
        {recordOverlay.kind === 'vehicle' && <VehiclesPage dialogsOnly onDialogsClose={() => setRecordOverlay(null)} drivers={drivers} onNotification={showToast}
          openVehicleId={recordOverlay.id} onOpenHandled={recordOpened} onLocateVehicle={id => { setRecordOverlay(null); handleSelectVehicle(id); }} />}
        {recordOverlay.kind === 'shipper' && <CustomersPage dialogsOnly onDialogsClose={() => setRecordOverlay(null)} jobs={jobs} onNotification={showToast}
          openCustomerId={recordOverlay.id} onOpenHandled={recordOpened}
          onSelectJob={number => { setRecordOverlay(null); const job = jobs.find(row => row.jobNumber === number); if (job) handleOpenJobDossier(job); }} />}
        {recordOverlay.kind === 'driver' && <DriversPage dialogsOnly onDialogsClose={() => setRecordOverlay(null)} drivers={drivers} jobs={jobs} onNotification={showToast}
          openDriverId={recordOverlay.id} onOpenHandled={recordOpened} onSelectDriver={handleSelectDriver} />}
      </div>}

      {/* FULL CLOSABLE DETAIL MODAL DIALOG (Z-[100] PORTAL OVERLAY) */}
      <DetailModalDialog
        state={modalDialog}
        onClose={handleCloseModal}
        drivers={drivers}
        jobs={jobs}
        hiddenOrderIds={hiddenOrderIds}
        onOrderVisibilityChange={handleOrderVisibilityChange}
        needsAttentionItems={needsAttentionItems}
        onResolveIssue={resolveIssue}
        {...reviewAttention}
        onOpenReview={() => setReviewOpen(true)}
        timeZone={settingsQuery.data?.data.time_zone}
        onMessageDriver={driver => openDispatcherChat({ driverId: driver.id })}
        onEditDriver={driver => { handleCloseModal(); if (activeTab === 'monitor') openRecordOverlay('driver', driver.id); else { setOpenDriverId(driver.id); setActiveTab('drivers'); } }}
        onSelectJob={(jobNum) => {
          handleCloseModal();
          handleSelectJob(jobNum);
        }}
        onSelectDriver={(driverId) => {
          handleCloseModal();
          handleSelectDriver(driverId);
        }}
        onActionNotification={showToast}
      />
    </div>
  );
}
