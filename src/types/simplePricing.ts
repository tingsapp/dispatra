import type { TruckRoutingMeasurements } from '../domain/operations';
import type { VehicleLoadSize } from '../lib/loadSize';
// The company's equipment (vehicle types). Service levels, add-ons and package types were retired with local-delivery
// pricing (2026-12-31).

export interface VehicleType {
  /** Shared outside measurements for this precise vehicle configuration. */
  truckRouting?: TruckRoutingMeasurements;
  id: string;
  name: string;
  payloadCapacityKg: number; // e.g. 1000 for 1 Tonne, 2000 for 2 Tonne, etc.
  palletCapacity: number; // e.g. 2, 4, 8, 12 pallets
  cargoBedFeet?: number; // e.g. 10ft, 16ft, 20ft, 26ft
  cargoVolumeCbm?: number; // e.g. 12 m³, 22 m³, 35 m³
  /** Inside cargo dimensions, stored in cm and shown in the company dimension unit. */
  cargoLengthCm?: number; cargoWidthCm?: number; cargoHeightCm?: number;
  /** Equipment a vehicle of this kind normally has (e.g. Refrigeration); ticked when the type is chosen on a vehicle. */
  equipment?: string[];
  /** Default additive surcharge ($). A Rate Card may override per customer. */
  baseSurcharge: number;
  /** Whether the surcharge is included in the fuel-surcharge base. */
  fuelEligible: boolean;
  hasLiftgate: boolean; // Equipped with power tail-lift
  requiresCommercialLicense: boolean; // CDL / Air brakes required
  /** Load sizes an order may require this type for; missing means both. Small parcel orders choose no vehicle type. */
  loadSizes?: VehicleLoadSize[];
  description?: string;
  active: boolean;
}

/** The company's equipment list (browser-store fallback). */
export interface SimplePricingConfig {
  vehicles: VehicleType[];
}
