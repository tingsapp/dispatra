import type { LoadSize } from './lib/loadSize';
import { DriverOperations, OrderOperations } from './domain/operations';
import { PricingOrderInput, PricingSnapshot } from './types/pricing';
import type { components } from './portal/schema';

export interface Driver extends DriverOperations {
  id: string;
  name: string;
  avatar: string;
  status: 'on_route' | 'assigned' | 'available' | 'idle' | 'offline';
  statusLabel: string;
  vehicle: string;
  currentJob?: string;
  nextStop: string;
  eta: string;
  distance: string;
  lastUpdate: string;
  rating?: number;
  phone?: string;
  email?: string;
  licenseClass?: string;
  hoursWorked?: string;
  speed?: number;
  completedJobsToday?: number;
  fuelBattery?: string;
  lat: number;
  lng: number;
  routeId?: string;
}

export interface Order extends OrderOperations {
  id: string;
  jobNumber: string;
  status: 'at_risk' | 'on_time' | 'late_start' | 'no_driver' | 'completed';
  statusLabel: string;
  riskText?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  pickupAddress: string;
  dropoffAddress: string;
  scheduledTime: string;
  jobType: string;
  assignedDriverId?: string;
  driverName?: string;
  serviceLevel?: string;
  /** Same-Day service: its pickup and delivery times are suggestions, never deadlines. */
  sameDay?: boolean;
  cargoDescription?: string;
  cargoWeight?: string;
  palletCount?: number;
  billingAmount?: string;
  handlingInstructions?: string;
  stopsCount: number;
  lat: number;
  lng: number;
  routeId?: string;
  /** Saved API creation channel, independent of editable pricing facts. */
  creationSource?: string;
  // ---- Commercial side (see types/pricing.ts) ----
  customerId?: string | null;
  serviceId?: string;
  vehicleId?: string | null;
  loadSize?: LoadSize | null;
  /** Order facts the price was calculated from. */
  pricingInput?: PricingOrderInput;
  /** Frozen result. Re-priced only by an explicit action; FINAL stage locks it. */
  pricing?: PricingSnapshot;
  /** Freight load: the broker it was booked with (absent on local-delivery orders). */
  broker?: components['schemas']['LoadBroker'] | null;
  /** Freight load: when its rate con, BOL and POD arrived; null while missing. */
  papers?: components['schemas']['LoadPapers'];
  /** The saved API booking, so the freight load form can edit it without losing other facts. */
  bookingFacts?: components['schemas']['Booking-Output'];
}

export interface NeedsAttentionItem {
  /** Time this alert arose, for newest-first Monitor ordering. */
  at?: string;
  id: string;
  jobNumber: string;
  statusType: 'at_risk' | 'late_start' | 'no_driver' | 'gps_stale' | 'pricing';
  statusLabel: string;
  subtitle: string;
  pickupAddress: string;
  badgeColor: 'red' | 'amber';
  /** Set for a reported issue that the dispatcher can resolve. */
  issue?: { id: string; version: number };
  /** Driver report photos of that issue. */
  photoIds?: string[];
}

export interface EligibleDriver {
  id: string;
  code: string;
  name: string;
  avatar: string;
  distance: string;
  status: 'available' | 'assigned' | 'on_route';
  eta: string;
  selected?: boolean;
}

export interface MapLayerConfig {
  mode: 'map' | 'satellite';
  traffic: boolean;
  labels: boolean;
}

export type ModalDialogType =
  | 'driver_detail'
  | 'all_jobs'
  | 'all_drivers'
  | 'all_exceptions';

export interface ModalDialogState {
  isOpen: boolean;
  type: ModalDialogType | null;
  data?: any;
}

/** Legacy Monitor adapter name; new commercial code uses Order. */
export type Job = Order;
