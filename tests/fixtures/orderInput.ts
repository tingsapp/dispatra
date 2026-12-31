import { normalizeOrderInput } from '../../src/domain/orderAdapters';
import { loadWorkspaceContext, type WorkspaceContext } from '../../src/lib/workspaceContext';
import type { PricingOrderInput, PricingSnapshot, PricingStopInput } from '../../src/types/pricing';

// Sample loads for tests. The app no longer prices loads itself (local-delivery pricing was retired 2026-12-31).
const uid = (prefix: string) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

export const loadPricingContext = (): WorkspaceContext => loadWorkspaceContext();

export const createStop = (type: PricingStopInput['type'], partial: Partial<PricingStopInput> = {}): PricingStopInput => ({
  id: uid('stop'), type, label: '', zoneId: null, residential: false, waitMinutes: 0, ...partial,
});

export const createDefaultOrderInput = (_ctx?: WorkspaceContext): PricingOrderInput => normalizeOrderInput({
  taxCalculation: 'COMPANY', freightTaxTreatment: 'STANDARD_DOMESTIC', customerId: null, serviceId: '', vehicleId: null,
  stops: [createStop('PICKUP'), createStop('DROPOFF')],
  routeKm: null, estimatedMinutes: null, durationBasis: 'DRIVING_ONLY', handlingMinutes: null,
  packages: [{ id: uid('pkg'), quantity: 1, weightKg: 10, lengthCm: 40, widthCm: 30, heightCm: 30, declaredValue: 0 }],
  accessorials: [], scheduledAt: null, source: 'DISPATCHER', importedPrice: null, externalSource: null, externalReference: null,
  adjustments: [], rateCardOverrideId: null, stage: 'ESTIMATE',
});

/** A saved price at the agreed rate, the shape the API returns for a load. */
export const priceOrder = (input: PricingOrderInput, _ctx?: WorkspaceContext, total = input.importedPrice ?? 100): PricingSnapshot => ({
  engineVersion: 'api', pricedAt: new Date().toISOString(), stage: input.stage ?? 'ESTIMATE', status: 'PRICED', errors: [], warnings: [],
  currency: 'CAD', rateCard: null, candidates: [], method: 'IMPORTED', taxProfile: null, taxExempt: false,
  inputs: { routeKm: input.routeKm, billableKm: 0, estimatedMinutes: input.estimatedMinutes, billableMinutes: 0, actualWeightKg: 0, volumeCm3: 0,
    dimensionalWeightKg: 0, chargeableWeightKg: 0, pieces: input.packages.length, stopCount: input.stops.length, serviceMultiplier: 1, fuelPercent: 0,
    fuelBase: 0, dimensionalDivisor: 5000, dimensionalPricingEnabled: false, waitFreeMinutes: 0, waitIncrementMinutes: 0, declaredValue: 0 },
  lines: [{ key: 'FREIGHT-0', group: 'FREIGHT', label: 'Agreed broker rate', amount: total, fuelEligible: false, taxable: false }],
  freight: total, serviceFreight: total, vehicleSurcharge: 0, fuelSurcharge: 0, companyCharge: 0, accessorialsTotal: 0, minimumAdjustment: 0,
  discount: 0, adjustmentsTotal: 0, subtotal: total, taxLines: [], taxTotal: 0, total, cost: null,
});
