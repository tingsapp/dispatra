import { scopedStorageKey } from './scopedStorage';
import { SimplePricingConfig, VehicleType } from '../types/simplePricing';

export const SIMPLE_PRICING_STORAGE_KEY = 'dispatra_simple_pricing_v4';

export const INITIAL_VEHICLES: VehicleType[] = [
  {
    id: 'veh_1_ton',
    name: 'Cargo Van',
    payloadCapacityKg: 1587.573295,
    palletCapacity: 3,
    cargoBedFeet: 14.33,
    cargoVolumeCbm: 15.98,
    cargoLengthCm: 436.88,
    cargoWidthCm: 177.8,
    cargoHeightCm: 205.74,
    baseSurcharge: 0,
    fuelEligible: true,
    hasLiftgate: false,
    requiresCommercialLicense: false,
    description: 'Enclosed van (Ford Transit, Mercedes-Benz Sprinter, Ram ProMaster) for parcels, courier work and small moves.',
    active: true
  },
  {
    id: 'veh_reefer_van',
    name: 'Refrigerated Van',
    payloadCapacityKg: 1360.77711,
    palletCapacity: 3,
    cargoBedFeet: 13.83,
    cargoVolumeCbm: 13.06,
    cargoLengthCm: 421.64,
    cargoWidthCm: 162.56,
    cargoHeightCm: 190.5,
    baseSurcharge: 20,
    fuelEligible: true,
    hasLiftgate: false,
    requiresCommercialLicense: false,
    description: 'Insulated cargo van with a refrigeration unit for food, flowers and pharmaceuticals.',
    equipment: ['Refrigeration'],
    active: true
  },
  {
    id: 'veh_2_ton',
    name: 'Cube Van',
    payloadCapacityKg: 1950.447191,
    palletCapacity: 8,
    cargoBedFeet: 16.0,
    cargoVolumeCbm: 22.33,
    cargoLengthCm: 487.68,
    cargoWidthCm: 231.14,
    cargoHeightCm: 198.12,
    baseSurcharge: 25,
    fuelEligible: true,
    hasLiftgate: false,
    requiresCommercialLicense: false,
    description: 'Box body on a van cutaway chassis; the common local delivery and apartment moving truck.',
    active: true
  },
  {
    id: 'veh_3_ton',
    name: 'Box Truck',
    payloadCapacityKg: 4535.9237,
    palletCapacity: 12,
    cargoBedFeet: 25.92,
    cargoVolumeCbm: 50.92,
    cargoLengthCm: 789.94,
    cargoWidthCm: 246.38,
    cargoHeightCm: 261.62,
    baseSurcharge: 60,
    fuelEligible: true,
    hasLiftgate: true,
    requiresCommercialLicense: false,
    description: 'Straight truck with an enclosed dry box for furniture, household moves and LTL freight.',
    equipment: ['Liftgate'],
    active: true
  },
  {
    id: 'veh_reefer_truck',
    name: 'Refrigerated Truck',
    payloadCapacityKg: 1646.540303,
    palletCapacity: 8,
    cargoBedFeet: 16.0,
    cargoVolumeCbm: 22.17,
    cargoLengthCm: 487.68,
    cargoWidthCm: 220.98,
    cargoHeightCm: 205.74,
    baseSurcharge: 60,
    fuelEligible: true,
    hasLiftgate: false,
    requiresCommercialLicense: false,
    description: 'Straight truck with an insulated box and nose-mounted reefer unit for temperature-controlled loads.',
    equipment: ['Refrigeration'],
    active: true
  },
  {
    id: 'veh_flatbed_truck',
    name: 'Flatbed Truck',
    payloadCapacityKg: 4535.9237,
    palletCapacity: 12,
    cargoBedFeet: 24.0,
    cargoVolumeCbm: 46.21,
    cargoLengthCm: 731.52,
    cargoWidthCm: 243.84,
    cargoHeightCm: 259.08,
    baseSurcharge: 60,
    fuelEligible: true,
    hasLiftgate: false,
    requiresCommercialLicense: false,
    description: 'Straight truck with an open deck for building materials, machinery and oversized items.',
    equipment: ['Open deck'],
    active: true
  },
  {
    id: 'veh_53_trailer',
    name: 'Dry Van Trailer',
    payloadCapacityKg: 20411.65665,
    palletCapacity: 26,
    cargoBedFeet: 52.5,
    cargoVolumeCbm: 113.56,
    cargoLengthCm: 1600.2,
    cargoWidthCm: 254.0,
    cargoHeightCm: 279.4,
    baseSurcharge: 250,
    fuelEligible: true,
    hasLiftgate: false,
    requiresCommercialLicense: true,
    description: 'Enclosed semi-trailer pulled by a tractor for full truckload freight; Class 1 / AZ licence.',
    active: true
  },
  {
    id: 'veh_reefer_trailer',
    name: 'Refrigerated Trailer',
    payloadCapacityKg: 18506.568696,
    palletCapacity: 26,
    cargoBedFeet: 52.0,
    cargoVolumeCbm: 101.17,
    cargoLengthCm: 1584.96,
    cargoWidthCm: 246.38,
    cargoHeightCm: 259.08,
    baseSurcharge: 300,
    fuelEligible: true,
    hasLiftgate: false,
    requiresCommercialLicense: true,
    description: 'Insulated reefer semi-trailer for temperature-controlled truckload freight; Class 1 / AZ licence.',
    equipment: ['Refrigeration'],
    active: true
  },
  {
    id: 'veh_flatbed_trailer',
    name: 'Flatbed Trailer',
    payloadCapacityKg: 21772.43376,
    palletCapacity: 26,
    cargoBedFeet: 53.0,
    cargoVolumeCbm: 108.43,
    cargoLengthCm: 1615.44,
    cargoWidthCm: 259.08,
    cargoHeightCm: 259.08,
    baseSurcharge: 250,
    fuelEligible: true,
    hasLiftgate: false,
    requiresCommercialLicense: true,
    description: 'Open-deck semi-trailer for steel, lumber and machinery; Class 1 / AZ licence.',
    equipment: ['Open deck'],
    active: true
  },
  {
    id: 'veh_5_ton',
    name: 'Box Truck (retired preset)',
    payloadCapacityKg: 4535.9237,
    palletCapacity: 12,
    cargoBedFeet: 25.92,
    cargoVolumeCbm: 50.92,
    cargoLengthCm: 789.94,
    cargoWidthCm: 246.38,
    cargoHeightCm: 261.62,
    baseSurcharge: 90,
    fuelEligible: true,
    hasLiftgate: true,
    requiresCommercialLicense: false,
    description: 'Retired preset kept so older records still resolve; use Box Truck.',
    equipment: ['Liftgate'],
    active: false
  }
];

/** Earlier preset names. A saved preset still carrying one is replaced by the current kind (surcharge and status kept); retired-only presets are deactivated. */
const RETIRED_PRESET_NAMES: Record<string, string[]> = {
  veh_1_ton: ['1 Tonne (Van / Sprinter)', 'Cargo Van – High Roof Extended'], veh_2_ton: ['2 Tonne (16ft Cube Truck)', '16 ft Cube Van'],
  veh_3_ton: ['3 Tonne (20ft Straight Truck)', '20 ft Straight Truck'], veh_5_ton: ['5 Tonne (26ft Heavy Truck)', '26 ft Straight Truck'],
  veh_53_trailer: ['53ft Dry Van Trailer', '53 ft Dry Van Trailer'], veh_cargo_van: ['Cargo Van (Small)', 'Cargo Van – Low Roof'], veh_12ft_cube: ['12 ft Cube Van'],
};
const withCurrentPreset = (vehicle: VehicleType): VehicleType => {
  if (!RETIRED_PRESET_NAMES[vehicle.id]?.includes(vehicle.name)) return vehicle;
  const preset = INITIAL_VEHICLES.find(item => item.id === vehicle.id);
  if (!preset) return { ...vehicle, active: false };
  const { baseSurcharge, fuelEligible } = vehicle;
  return { ...structuredClone(preset), baseSurcharge, fuelEligible, active: preset.active && vehicle.active };
};
/** Kinds added after a company saved its list appear once; deleted types stay as inactive records, so they are never re-added. */
const withNewPresets = (vehicles: VehicleType[]): VehicleType[] => [...vehicles, ...structuredClone(INITIAL_VEHICLES.filter(preset => preset.active && !vehicles.some(vehicle => vehicle.id === preset.id)))];
/** Fresh copies, so callers that edit a loaded config never change the built-in defaults. */
const defaultConfig = (): SimplePricingConfig => structuredClone({ vehicles: INITIAL_VEHICLES });

export function loadSimplePricingConfig(): SimplePricingConfig {
  try {
    const raw = localStorage.getItem(scopedStorageKey(SIMPLE_PRICING_STORAGE_KEY));
    if (raw) {
      const parsed = JSON.parse(raw);
      // Lists saved before 2026-12-31 also held services and add-ons; only the equipment is read.
      if (Array.isArray(parsed.vehicles) && parsed.vehicles.length > 0) return { vehicles: withNewPresets(parsed.vehicles.map(withCurrentPreset)) };
    }
  } catch (err) {
    console.warn('Could not read saved equipment, using defaults:', err);
  }

  return defaultConfig();
}

export function saveSimplePricingConfig(config: SimplePricingConfig): void {
  try {
    localStorage.setItem(scopedStorageKey(SIMPLE_PRICING_STORAGE_KEY), JSON.stringify({ vehicles: config.vehicles, schemaVersion: 6 }));
  } catch (err) {
    console.error('Could not save equipment:', err);
  }
}

export function resetSimplePricingConfig(): SimplePricingConfig {
  const defaults = defaultConfig();
  saveSimplePricingConfig(defaults);
  return defaults;
}
