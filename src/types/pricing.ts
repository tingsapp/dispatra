import { StopOperations, ItemOperations } from '../domain/operations';
import type { LoadSize } from '../lib/loadSize';
// Load facts (PricingOrderInput) and the price the API saved for a load (PricingSnapshot). Loads are priced at the
// broker's agreed rate; local-delivery rate cards, zones and discounts were retired 2026-12-31. Older snapshots may still
// name a rate card or method, so those fields stay readable.

export type PricingMethod = 'BASE_PLUS_DISTANCE' | 'FIXED' | 'ZONE' | 'HOURLY' | 'IMPORTED';

export type RateCardScope = 'ORGANIZATION' | 'ORDER' | 'SHIPPER' | 'SHIPPER_GROUP';

export type RateCardStatus = 'ACTIVE' | 'DRAFT' | 'ARCHIVED';

// ---------------------------------------------------------------------------
// Order-side input
// ---------------------------------------------------------------------------

export interface PricingStopInput extends StopOperations {
  id: string;
  type: 'PICKUP' | 'DROPOFF';
  label?: string;
  zoneId: string | null;
  /** One commercial movement per unique supplying pickup and delivery pair. */
  pickupIds?: string[];
  handlingMinutes?: number;
  residential: boolean;
  /** Actual or expected waiting at this stop. */
  waitMinutes: number;
}

export interface PricingPackageInput extends ItemOperations {
  id: string;
  /** Company Package Type; describes the item and never changes price. */
  packageTypeId?: string | null;
  /** Missing email facts stay blank; numeric placeholders never become booking values. */
  missingFields?: Array<'quantity' | 'weightKg' | 'lengthCm' | 'widthCm' | 'heightCm'>;
  quantity: number;
  /** Per piece. Canonical units: kg and cm. */
  weightKg: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  declaredValue: number;
}

export interface PricingAccessorialInput {
  accessorialId: string;
  quantity: number;
}

export interface OrderPriceAdjustment {
  id: string;
  amount: number; // negative = discount
  reason: string;
  taxable: boolean;
}

export interface PricingOrderInput {
  /** Absent on historical records, which retain legacy profile pricing. */
  taxCalculation?: 'COMPANY' | 'DESTINATION';
  freightTaxTreatment?: 'STANDARD_DOMESTIC' | 'REVIEW';
  billingCustomerId?: string | null;
  /** Legacy free-text reason from the removed override control; kept on historical orders only. */
  overrideReason?: string;
  scheduledEndAt?: string | null;
  customerId: string | null;
  /** FTL, LTL or Small parcel; company orders only (older orders have none). */
  loadSize?: LoadSize | null;
  serviceId: string;
  vehicleId: string | null;
  stops: PricingStopInput[];
  /** Standalone route for this order's stops. Never the driver's approach. */
  routeKm: number | null;
  estimatedMinutes: number | null;
  /** Explicit duration semantics prevent counting handling/waiting twice. */
  durationBasis?: 'DRIVING_ONLY' | 'TOTAL_SERVICE';
  handlingMinutes?: number | null;
  hourlyBillableMinutes?: number | null;
  packages: PricingPackageInput[];
  accessorials: PricingAccessorialInput[];
  /** ISO datetime the service window starts, drives after-hours / weekend rules. */
  scheduledAt: string | null;
  /** Order source, customer portal bookings can carry a channel discount later. */
  source: 'DISPATCHER' | 'SHIPPER_PORTAL' | 'EMAIL' | 'IMPORT';
  importedPrice: number | null;
  importedTaxTreatment?: 'INCLUDED' | 'EXEMPT' | 'SUPPLIED';
  importedTaxAmount?: number | null;
  externalSource: string | null;
  externalReference: string | null;
  adjustments: OrderPriceAdjustment[];
  /** Explicit Rate Card override chosen by an authorized dispatcher. */
  rateCardOverrideId: string | null;
  /** Optional driver the shipper would like; a dispatch preference, never an assignment. */
  preferredDriverId?: string | null;
  /** Server snapshot of the shipper’s standing assignment, or the browser-only booking default. */
  requiredDriverId?: string | null;
  requiredDriverName?: string | null;
  /** ESTIMATE prices from estimates; FINAL uses actuals where available. */
  stage: 'ESTIMATE' | 'FINAL';
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

export type ChargeGroupKey =
  | 'FREIGHT'
  | 'MINIMUM'
  | 'SERVICE'
  | 'VEHICLE'
  | 'FUEL'
  | 'COMPANY_CHARGE'
  | 'ACCESSORIAL'
  | 'EXTRA_TIME'
  | 'DISCOUNT'
  | 'ADJUSTMENT'
  | 'TAX';

export interface ChargeLine {
  key: string;
  group: ChargeGroupKey;
  label: string;
  detail?: string;
  quantity?: number;
  unitRate?: number;
  amount: number;
  fuelEligible: boolean;
  taxable: boolean;
}

export type PricingStatus = 'PRICED' | 'NEEDS_ATTENTION' | 'UNAVAILABLE';

export interface PricingError {
  code:
    | 'TAX_REVIEW_REQUIRED'
    | 'INVALID_CONFIGURATION'
    | 'INVALID_ORDER'
    | 'LEGACY_TIME_PRICING'
    | 'MISSING_MOVEMENTS'
    | 'MISSING_IMPORT_TAX'
    | 'NO_RATE_CARD'
    | 'RATE_CARD_CONFLICT'
    | 'MISSING_DISTANCE'
    | 'ZONE_NO_MATCH'
    | 'MISSING_ZONE'
    | 'MISSING_DURATION'
    | 'MISSING_IMPORTED_PRICE'
    | 'CURRENCY_MISMATCH'
    | 'INACTIVE_SERVICE';
  message: string;
}

export type RateCardSource =
  | 'OVERRIDE'
  | 'SHIPPER'
  | 'SHIPPER_GROUP'
  | 'ORGANIZATION_SERVICE'
  | 'ORGANIZATION_DEFAULT';

export interface ResolvedRateCard {
  id: string;
  name: string;
  version: number;
  scope: RateCardScope;
  source: RateCardSource;
  pricingMethod: PricingMethod;
}

/** One entry per card considered during resolution, shown under "View calculation". */
export interface RateCardCandidate {
  id: string;
  name: string;
  source: RateCardSource;
  eligible: boolean;
  reason: string;
}

export interface ResolvedInputs {
  routeKm: number | null;
  billableKm: number;
  estimatedMinutes: number | null;
  billableMinutes: number;
  actualWeightKg: number;
  volumeCm3: number;
  dimensionalWeightKg: number;
  chargeableWeightKg: number;
  pieces: number;
  stopCount: number;
  /** Present on new fixed-service quotes; absent on historical multiplier quotes. */
  serviceCharge?: number;
  serviceMultiplier: number;
  fuelPercent: number;
  fuelBase: number;
  dimensionalDivisor: number;
  dimensionalPricingEnabled: boolean;
  waitFreeMinutes: number;
  waitIncrementMinutes: number;
  declaredValue: number;
}

export interface CostEstimate {
  complete?: boolean;
  basis?: string;
  missingInputs?: string[];
  revenueExcludingTax?: number;
  estimatedCost: number;
  costLines: ChargeLine[];
  grossProfit: number;
  grossMarginPercent: number;
}

export interface PricingSnapshot {
  taxDecision?: import('../lib/destinationTax').DestinationTaxDecision;
  /** Frozen context allows completion to use quoted terms, not current settings. */
  context?: Record<string, unknown>;
  orderFacts?: PricingOrderInput;
  quoteExpiresAt?: string;
  imported?: { source: string | null; reference: string | null; amount: number; mode: 'FREIGHT' | 'FINAL_TOTAL' };
  /** API Extra time per stop on a completed Order (dispatcher views only). */
  extraTime?: import('../portal/schema').components['schemas']['ExtraTimeView'] | null;
  roundingAdjustment?: number;
  engineVersion: string;
  pricedAt: string;
  stage: 'ESTIMATE' | 'FINAL';
  status: PricingStatus;
  errors: PricingError[];
  warnings: string[];
  currency: 'CAD' | 'USD';
  rateCard: ResolvedRateCard | null;
  candidates: RateCardCandidate[];
  method: PricingMethod | null;
  taxProfile: { id: string; name: string } | null;
  taxExempt: boolean;
  inputs: ResolvedInputs;
  lines: ChargeLine[];
  freight: number;
  serviceFreight: number;
  vehicleSurcharge: number;
  fuelSurcharge: number;
  companyCharge: number;
  accessorialsTotal: number;
  minimumAdjustment: number;
  discount: number;
  adjustmentsTotal: number;
  /** Before tax. */
  subtotal: number;
  taxLines: ChargeLine[];
  taxTotal: number;
  total: number;
  cost: CostEstimate | null;
}
