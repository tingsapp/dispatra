import { bookingInstant } from './time';
import type { SelectedAddress } from '../components/ui/AddressAutocomplete';
import { shipperRateCardIds, type Customer } from '../lib/customerStorage';
import type { Address, Shipper, ShipperInput } from './api';
import { type Country, normalizePostal, postalCountry, regionCountry } from '../lib/northAmerica';

export const POSTAL_TEXT = /\b[A-Z]\d[A-Z][ -]?\d[A-Z]\d\b|(?<=\b[A-Z]{2}[,\s]+)\d{5}(?:-\d{4})?\b/i;
const COUNTRY_SUFFIX = /(,\s*(?:Canada|USA|US|United States(?: of America)?))?$/i;

/** Accept the complete Canada/US address shown by the existing one-field forms. */
export function streetAddress(text: string, previous?: Address, coordinates?: SelectedAddress): Address {
  const clean = text.trim();
  if (previous && previous.text === clean && !coordinates) return previous;
  const match = clean.replace(COUNTRY_SUFFIX, '').match(/^(.*?),\s*([^,]+),\s*([A-Za-z]{2})[,\s]+([A-Za-z]\d[A-Za-z][ -]?\d[A-Za-z]\d|\d{5}(?:-\d{4})?)$/i);
  const postalInText = clean.match(POSTAL_TEXT);
  const city = coordinates?.city?.trim() || match?.[2]?.trim();
  const province = coordinates?.province?.trim().toUpperCase() || match?.[3]?.toUpperCase();
  const postal = coordinates?.postalCode?.trim() || postalInText?.[0];
  const selectedCountry = coordinates?.country?.toUpperCase();
  if (selectedCountry && selectedCountry !== 'CA' && selectedCountry !== 'US') throw new Error('Choose an address in Canada or the United States.');
  if (!city || !province || !postal || !clean) throw new Error('Enter a full address: street, city, province or state, and postal or ZIP code.');
  const country = (selectedCountry as Country | undefined) ?? postalCountry(postal);
  const postalCode = normalizePostal(postal, country);
  if (!country || !postalCode) throw new Error('Enter a valid Canadian postal code or US ZIP code.');
  const regionIn = regionCountry(province);
  if (regionIn && regionIn !== country) throw new Error('The province or state and the postal code are in different countries.');
  if (country === 'US' && !regionIn) throw new Error('Enter the two-letter US state code, such as WA.');
  const fullText = postalInText ? clean : clean.replace(COUNTRY_SUFFIX, `${clean.endsWith(',') ? '' : ' '}${postalCode}$1`);
  return { text: fullText, city, province, postal_code: postalCode, country, latitude: coordinates?.latitude ?? null, longitude: coordinates?.longitude ?? null };
}

export function shipperToCustomer(row: Shipper): Customer {
  const status = row.status === 'ON_HOLD' ? 'On Hold' : row.status === 'INACTIVE' ? 'Inactive' : 'Active';
  return {
    id: row.id, code: row.number, name: row.name, legalName: row.company_name,
    customerType: row.kind === 'INDIVIDUAL' ? 'INDIVIDUAL' : 'BUSINESS', contactName: row.name,
    email: row.email, phone: row.phone, address: row.warehouse.text, city: row.warehouse.city,
    ...(row.warehouse.latitude != null && row.warehouse.longitude != null ? { warehouse: { latitude: row.warehouse.latitude, longitude: row.warehouse.longitude, city: row.warehouse.city,
      provinceCode: row.warehouse.province, postalCode: row.warehouse.postal_code, countryCode: row.warehouse.country, normalizedAddress: row.warehouse.text } } : {}),
    accountType: 'Standard Freight', status, defaultRequirements: [], billingEmail: '',
    assignedDriverId: row.assigned_driver_id, assignedDriverName: row.assigned_driver_name,
    rateCardId: row.rate_card_id, rateCardIds: row.rate_card_ids?.length ? row.rate_card_ids : row.rate_card_id ? [row.rate_card_id] : [], rateCardLoadSizes: row.rate_card_load_sizes, discount: { type: row.discount.kind, value: Number(row.discount.value), scope: 'TRANSPORT_ONLY' },
    taxProfileId: null, taxExempt: false, totalShipments: 0, activeJobsCount: 0,
    notes: row.instructions, createdAt: row.created_at,
    communicationPreferences: { sms: false, email: row.email_updates ?? true, tracking: true },
  };
}

/** A warehouse is the shipper's default pickup, so it must be on the map: an address typed without choosing a suggestion is refused. */
export function warehouseAddress(text: string, previous?: Address, coordinates?: SelectedAddress): Address {
  const address = streetAddress(text, previous, coordinates);
  if (address.latitude == null || address.longitude == null) throw new Error('Choose the warehouse address from the suggestions so it can be placed on the map.');
  return address;
}

export function customerToShipper(form: Partial<Customer>, previous?: Shipper, coordinates?: SelectedAddress): ShipperInput {
  const kind = form.customerType === 'INDIVIDUAL' ? 'INDIVIDUAL' : 'BUSINESS';
  return {
    name: form.name?.trim() ?? '', kind, company_name: kind === 'BUSINESS' ? form.legalName?.trim() ?? '' : '',
    email: form.email?.trim().toLowerCase() ?? '', phone: form.phone?.trim() ?? '',
    warehouse: warehouseAddress(form.address ?? '', previous?.warehouse, coordinates),
    rate_card_id: shipperRateCardIds({ rateCardId: form.rateCardId ?? null, rateCardIds: form.rateCardIds })[0] ?? null,
    rate_card_ids: shipperRateCardIds({ rateCardId: form.rateCardId ?? null, rateCardIds: form.rateCardIds }),
    assigned_driver_id: form.assignedDriverId === undefined ? previous?.assigned_driver_id ?? null : form.assignedDriverId,
    discount: { kind: form.discount?.type === 'PERCENT' || form.discount?.type === 'FIXED' ? form.discount.type : 'NONE', value: form.discount?.value ?? 0 },
    instructions: form.notes ?? '',
    email_updates: form.communicationPreferences?.email ?? previous?.email_updates ?? true,
  };
}

import type { Driver as UiDriver } from '../types';
import type { VehicleAsset } from '../lib/vehicleStorage';
import type { Driver as ApiDriver, DriverInput, Vehicle as ApiVehicle, VehicleInput, CatalogItem, CatalogInput } from './api';

export function driverToUi(row: ApiDriver, vehicle?: ApiVehicle, monitor?: { on_duty: boolean; location?: { latitude?: number; longitude?: number } | null }, route?: { status: string }, fleetLoaded = false): UiDriver {
  const details = row.data as Partial<DriverInput>;
  const onDuty = row.active && (monitor?.on_duty ?? row.on_duty);
  const vehicleUnavailable = fleetLoaded && (!vehicle || !vehicle.active || vehicle.data.availability === 'UNAVAILABLE');
  const status = !onDuty ? 'offline' : route?.status === 'IN_PROGRESS' ? 'on_route'
    : vehicleUnavailable ? 'offline' : route?.status === 'PLANNED' ? 'assigned' : 'available';
  const statusLabel = !row.active ? 'Inactive' : !onDuty ? 'Off duty' : status === 'on_route' ? 'On route'
    : vehicleUnavailable ? 'Vehicle unavailable' : status === 'assigned' ? 'Assigned · awaiting start' : 'Available';
  return {
    id: row.id, driverNumber: row.number, name: row.name, avatar: details.avatar_url ?? '',
    status, statusLabel, vehicle: vehicle ? `${vehicle.number} · ${vehicle.plate}` : 'Unassigned',
    currentVehicleId: row.vehicle_id, nextStop: 'Not set', eta: '-', distance: '-', lastUpdate: row.last_seen_at ?? 'Not set',
    phone: row.phone, email: row.email, address: row.address.text,
    shiftStart: details.shift_start ?? '', shiftEnd: details.shift_end ?? '',
    skills: details.qualifications ?? [], maximumWorkMinutes: details.maximum_work_minutes ?? 480, crewSize: details.crew_size ?? 1, loadSizes: details.load_sizes,
    accountStatus: row.active ? 'ACTIVE' : 'INACTIVE',
    dutyStatus: onDuty ? 'ON_DUTY' : 'OFF_DUTY', locationPermissionStatus: row.location_permission as UiDriver['locationPermissionStatus'],
    appLastSeenAt: row.last_seen_at, createdAt: row.created_at,
    lat: monitor?.location?.latitude ?? NaN, lng: monitor?.location?.longitude ?? NaN,
  };
}

export function driverFromUi(form: UiDriver, previous?: ApiDriver, coordinates?: SelectedAddress, timeZone = 'America/Vancouver'): DriverInput {
  const old = previous?.data as Partial<DriverInput> | undefined;
  return {
    name: form.name.trim(), avatar_url: /^(https?:|data:image\/(png|jpeg);base64,)/.test(form.avatar) ? form.avatar : '', email: form.email?.trim() ?? '',
    phone: form.phone?.trim() ?? '', address: streetAddress(form.address ?? '', previous?.address, coordinates),
    vehicle_id: form.currentVehicleId || null,
    qualifications: form.skills ?? old?.qualifications ?? [], crew_size: form.crewSize ?? old?.crew_size ?? 1,
    load_sizes: form.loadSizes ?? old?.load_sizes ?? ['FTL', 'LTL', 'SMALL_PARCEL'],
    shift_start: form.shiftStart === undefined ? old?.shift_start ?? null : form.shiftStart ? bookingInstant(form.shiftStart, timeZone) : null,
    shift_end: form.shiftEnd === undefined ? old?.shift_end ?? null : form.shiftEnd ? bookingInstant(form.shiftEnd, timeZone) : null,
    maximum_work_minutes: form.maximumWorkMinutes ?? old?.maximum_work_minutes ?? 480,
    active: form.accountStatus !== 'INACTIVE',
  };
}

export function vehicleToUi(row: ApiVehicle, type?: CatalogItem, driver?: ApiDriver): VehicleAsset {
  const data = row.data;
  const available = !row.active ? 'INACTIVE' : data.availability;
  const status = available === 'UNAVAILABLE' ? 'maintenance' : available === 'INACTIVE' ? 'standby' : 'available';
  return {
    id: row.id, vehicleNumber: row.number, unitNumber: data.unit_number, plateNumber: row.plate, vin: data.vin,
    parkingAddress: data.parking_address?.text ?? '',
    parkingAddressCoordinates: data.parking_address ? { latitude: data.parking_address.latitude ?? null, longitude: data.parking_address.longitude ?? null,
      city: data.parking_address.city, province: data.parking_address.province, postalCode: data.parking_address.postal_code, country: data.parking_address.country } : undefined,
    category: (['1 Tonne Van', '2 Tonne Cube', '3 Tonne Box', '5 Tonne Freight', 'Flatbed', 'Refrigerated Reefer'] as const).find(name => name === type?.data.name) ?? (data.equipment.includes('REFRIGERATION') ? 'Refrigerated Reefer' : '1 Tonne Van'), makeModel: data.make_model, year: data.year ?? 0,
    status, statusLabel: available === 'UNAVAILABLE' ? 'Unavailable' : available === 'INACTIVE' ? 'Inactive' : 'Available',
    currentDriverId: driver?.id, currentDriverName: driver?.name, currentLocation: '',
    fuelBatteryPercent: 0, fuelType: 'Diesel', odometerKm: 0, payloadCapacityKg: Number(data.payload_kg),
    palletCapacity: data.pallet_capacity, hasLiftgate: data.equipment.includes('LIFTGATE'), hasReefer: data.equipment.includes('REFRIGERATION'),
    lastInspectionDate: '', nextServiceKm: 0, notes: data.description, createdAt: row.created_at,
    vehicleTypeId: type?.id ?? row.type_id, recordStatus: row.active ? 'ACTIVE' : 'INACTIVE',
    availability: available === 'INACTIVE' ? 'AVAILABLE' : available,
    plateProvince: row.province, maxStops: data.maximum_stops ?? undefined,
    cargoLengthCm: Number(data.length_cm), cargoWidthCm: Number(data.width_cm), cargoHeightCm: Number(data.height_cm),
    cargoVolumeM3: Number(data.volume_m3), equipment: data.equipment,
    truckRouting: data.road_profile ? { lengthM: Number(data.road_profile.length_m), widthM: Number(data.road_profile.width_m),
      heightM: Number(data.road_profile.height_m), grossWeightKg: data.road_profile.gross_weight_kg,
      axleWeightKg: data.road_profile.axle_weight_kg ?? undefined } : undefined,
    unavailableReason: data.unavailable_reason, unavailableFrom: data.unavailable_from ?? undefined,
    unavailableUntil: data.unavailable_until ?? undefined,
  };
}

export function vehicleFromUi(form: VehicleAsset, previous?: ApiVehicle): VehicleInput {
  const old = previous?.data;
  return {
    name: form.unitNumber.trim(), unit_number: form.unitNumber.trim(), make_model: form.makeModel ?? '',
    parking_address: streetAddress(form.parkingAddress ?? '', old?.parking_address ?? undefined, form.parkingAddressCoordinates),
    year: form.year || null, vin: form.vin ?? '',
    availability: form.availability === 'UNAVAILABLE' ? 'UNAVAILABLE' : 'AVAILABLE',
    unavailable_reason: form.availability === 'UNAVAILABLE' ? form.unavailableReason ?? '' : '',
    unavailable_from: form.unavailableFrom || null, unavailable_until: form.unavailableUntil || null,
    type_id: form.vehicleTypeId ?? old?.type_id ?? '', plate: form.plateNumber.trim(), province: form.plateProvince || 'BC',
    payload_kg: form.payloadCapacityKg, volume_m3: form.cargoVolumeM3 ?? null,
    length_cm: form.cargoLengthCm ?? 0, width_cm: form.cargoWidthCm ?? 0, height_cm: form.cargoHeightCm ?? 0,
    pallet_capacity: form.palletCapacity, maximum_stops: form.maxStops ?? null,
    equipment: form.equipment ?? [], description: form.notes ?? '', active: form.recordStatus !== 'INACTIVE',
  };
}

import type { VehicleType } from '../types/simplePricing';
import { VEHICLE_LOAD_SIZES } from '../lib/loadSize';
export function catalogToVehicleType(row: CatalogItem): VehicleType {
  return {
    id: row.id, name: row.data.name, description: row.data.description,
    payloadCapacityKg: Number(row.data.payload_kg ?? 0), palletCapacity: row.data.pallet_capacity,
    cargoBedFeet: row.data.length_cm == null ? undefined : Number(row.data.length_cm) / 30.48,
    cargoVolumeCbm: row.data.volume_m3 == null ? undefined : Number(row.data.volume_m3),
    cargoLengthCm: row.data.length_cm == null ? undefined : Number(row.data.length_cm),
    cargoWidthCm: row.data.width_cm == null ? undefined : Number(row.data.width_cm),
    cargoHeightCm: row.data.height_cm == null ? undefined : Number(row.data.height_cm),
    truckRouting: row.data.road_profile ? { lengthM: Number(row.data.road_profile.length_m), widthM: Number(row.data.road_profile.width_m),
      heightM: Number(row.data.road_profile.height_m), grossWeightKg: row.data.road_profile.gross_weight_kg,
      axleWeightKg: row.data.road_profile.axle_weight_kg ?? undefined } : undefined,
    equipment: (row.data.equipment ?? []).map(item => item.charAt(0) + item.slice(1).toLowerCase()),
    baseSurcharge: Number(row.data.amount), fuelEligible: row.data.fuel_eligible,
    hasLiftgate: row.data.equipment.includes('LIFTGATE'), requiresCommercialLicense: false, active: row.active,
    loadSizes: row.data.load_sizes ?? VEHICLE_LOAD_SIZES,
  };
}

/** Vehicle Types form → catalogue record; fields the form does not show are carried over. */
export function vehicleTypeToCatalog(type: VehicleType, previous?: CatalogItem): CatalogInput {
  const { cargoLengthCm: l, cargoWidthCm: w, cargoHeightCm: h } = type;
  return {
    name: type.name, description: type.description ?? previous?.data.description ?? '',
    amount: type.baseSurcharge, taxable: previous?.data.taxable ?? true,
    fuel_eligible: previous?.data.fuel_eligible ?? type.fuelEligible, exclusive_vehicle: previous?.data.exclusive_vehicle ?? false,
    road_profile: type.truckRouting ? { length_m: type.truckRouting.lengthM, width_m: type.truckRouting.widthM,
      height_m: type.truckRouting.heightM, gross_weight_kg: Math.ceil(type.truckRouting.grossWeightKg),
      axle_weight_kg: type.truckRouting.axleWeightKg == null ? null : Math.ceil(type.truckRouting.axleWeightKg) } : null,
    payload_kg: type.payloadCapacityKg, volume_m3: l && w && h ? l * w * h / 1e6 : previous?.data.volume_m3 ?? null,
    length_cm: l ?? null, width_cm: w ?? null, height_cm: h ?? null, pallet_capacity: type.palletCapacity,
    equipment: previous?.data.equipment ?? [], required_equipment: previous?.data.required_equipment ?? [], required_crew: previous?.data.required_crew ?? 1,
    load_sizes: type.loadSizes ?? previous?.data.load_sizes ?? VEHICLE_LOAD_SIZES,
  };
}

/** Stop id → when the driver moved it up (`route.plan.driver_moves`, latest move wins). */
export function driverMoves(plan?: Record<string, unknown> | null): Record<string, string> {
  const moves = Array.isArray(plan?.driver_moves) ? plan.driver_moves as { stop_id?: unknown; at?: unknown }[] : [];
  return Object.fromEntries(moves.filter(move => typeof move?.stop_id === 'string' && typeof move.at === 'string').map(move => [move.stop_id as string, move.at as string]));
}
