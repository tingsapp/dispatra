import { addressChange, resolveStopLocation } from '../../lib/taxAddress';
import { zoneForAddress } from '../../lib/zoneAddress';
import { hasCentralZoneRates } from '../../lib/centralZoneRates';
import { applyCustomerDefaults, removeOrderStop, shipperLoadSize } from '../../domain/orderAdapters';
import React from 'react';
import { Trash2, Package, MapPin, AlertTriangle, Building2, Layers, Route, Tag, ChevronDown, Lock } from 'lucide-react';
import { PricingOrderInput, PricingPackageInput, PricingSnapshot, PricingStopInput } from '../../types/pricing';
import type { AccessorialItem } from '../../types/simplePricing';
import { PricingContext, resolveRateCard } from '../../lib/pricingEngine';
import { createStop } from '../../lib/orderPricing';
import { fromDisplayDimension, fromDisplayDistance, fromDisplayWeight, toDisplayDimension, toDisplayDistance, toDisplayWeight, Units } from '../../lib/units';
import { Select } from '../ui/Select';
import { listedVehicleTypes, offersLoadSize, suggestVehicleType } from '../../lib/vehicleTypes';
import { DateTimePicker } from '../ui/DateTimePicker';
import { AddressAutocomplete } from '../ui/AddressAutocomplete';
import { ContactInput } from '../ui/ContactInput';
import { HOLIDAY_WEEKEND_CODE, isPackageCharge, liftgateStopType, packageHasCharge, setPackageCharge, syncPackageAccessorials, syncStopAccessorials, type PackageChargeCode } from '../../lib/packageAccessorials';
import { organizationTime } from '../../lib/organizationWorkflows';
import { outsideDispatchHours } from '../../lib/operatingCalendar';
import { applyPackageType, packageTypeOptions, prefillPackageTypes } from '../../lib/packageTypes';
import { fullTruckLoad, LOAD_SIZE_OPTIONS, loadFields, type LoadSize } from '../../lib/loadSize';
import { bookedService, isSameDay, SAME_DAY_PICKUP, sameDayStops, windowChanges, windowedStops } from '../../lib/serviceWindow';
import { bookingInstant } from '../../operations/time';
import { dateTime } from '../../lib/dateTimeFormat';

/**
 * Order-facts editor for Order creation. It only edits a `PricingOrderInput`; the caller runs
 * `calculatePricing` and passes the snapshot back for the live readouts.
 */
interface OrderPricingFormProps {
  value: PricingOrderInput;
  onChange: (next: PricingOrderInput) => void;
  ctx: PricingContext;
  snapshot: PricingSnapshot;
  /** Show address fields on stops (Order form). */
  showStopAddresses?: boolean;
  /** Show the order's required vehicle type (set at booking; it decides any vehicle surcharge, never the assigned driver).
   *  Hidden (Shipper booking): a full truckload still takes the suggested type, other load sizes book none. */
  showVehicleSelection?: boolean;
  /** New orders follow the load: the smallest fitting general vehicle type is suggested until someone picks one. */
  suggestVehicle?: boolean;
  /** `self`: the signed-in shipper books for their own account, so no shipper or rate card is chosen. */
  customerMode?: 'shipper' | 'rateCard' | 'self';
  /** Extra fields for the caller's own concerns (e.g. a shipper's driver preference), placed after Service. */
  serviceExtras?: React.ReactNode;
  /** Dispatcher catalogue creation, omitted for shipper self-service. */
  onAddAccessorial?: () => void;
  /** New bookings cannot choose dates or times that have already passed. */
  futureOnly?: boolean;
  /** `block`: Shipper booking refuses a pickup outside the fixed 06:00–19:00 pickup hours, like the API; dispatchers may book any time. */
  outsideHours?: 'block';
  /** Company orders choose a load size first; Service, Vehicle type and package sizes then follow `loadFields`, and Vehicle type lists only the types offered for it. */
  loadSizes?: boolean;
}

const fieldClass = 'app-input';
const labelClass = 'app-label';
const sectionClass = 'app-panel';
const sectionTitle = 'app-section-title flex items-center gap-1.5';
const smallBtn = 'app-action app-action-compact app-secondary';
const checkbox = 'app-checkbox';

const newPackage = (): PricingPackageInput => ({
  id: `pkg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
  quantity: 0, weightKg: 0, lengthCm: 0, widthCm: 0, heightCm: 0, declaredValue: 0,
  missingFields: ['quantity', 'weightKg', 'lengthCm', 'widthCm', 'heightCm']
});

/** 'Shipper, Load & Service' style section headings from the visible field groups. */
const sectionName = (parts: string[]) => {
  const shown = parts.filter(Boolean);
  const joined = shown.length > 1 ? `${shown.slice(0, -1).join(', ')} & ${shown[shown.length - 1]}` : shown[0] ?? '';
  return joined ? joined[0].toUpperCase() + joined.slice(1) : '';
};

/** Keep a typed decimal intact until blur; display stored package measurements to one decimal. */
function PackageMeasurementInput({ value, units, kind, label, missing = false, allowBlank = false, className = 'app-input', onChange }: {
  value: number;
  units: Units;
  kind: 'weight' | 'dimension';
  label: string;
  missing?: boolean; allowBlank?: boolean; className?: string;
  onChange: (canonicalValue: number | null) => void;
}) {
  const [draft, setDraft] = React.useState<string | null>(null);
  const display = kind === 'weight' ? toDisplayWeight : toDisplayDimension;
  const canonical = kind === 'weight' ? fromDisplayWeight : fromDisplayDimension;
  return <input type="number" min={0} step="any" aria-label={label} className={className}
    value={draft ?? (missing ? '' : display(value, units).toFixed(1))}
    onChange={event => {
      setDraft(event.target.value);
      if (event.target.value !== '') onChange(Math.max(0, canonical(Number(event.target.value), units)));
      else if (allowBlank) onChange(null);
    }}
    onBlur={() => setDraft(null)} />;
}

export const OrderPricingForm: React.FC<OrderPricingFormProps> = ({ value, onChange, ctx, snapshot, showStopAddresses = false, showVehicleSelection = true, suggestVehicle = false, customerMode = 'shipper', serviceExtras, onAddAccessorial, futureOnly = false, outsideHours, loadSizes = false }) => {
  const { catalogue, pricing, customers, billing } = ctx;
  const units = billing.general;
  const timeZone = billing.general.timeZone ?? 'America/Vancouver';
  /** A Same-Day pickup time is a suggestion, so any time fits. */
  const sameDayService = isSameDay(bookedService(value, catalogue.services));
  const pickupClosed = outsideHours && value.scheduledAt && !sameDayService ? outsideDispatchHours(value.scheduledAt, timeZone) : undefined;
  const activeServices = catalogue.services.filter((s) => s.active);
  const activeVehicles = listedVehicleTypes(catalogue.vehicles);
  const activeAccessorials = catalogue.accessorials.filter((a) => a.active);
  const pieces = value.packages.reduce((sum, p) => sum + (p.missingFields?.includes('quantity') ? 0 : p.quantity), 0);
  const weightText = (kg: number) => `${toDisplayWeight(kg, units).toFixed(1)} ${units.weightUnit}`;
  const weightFree = snapshot.method === 'FIXED' || snapshot.method === 'HOURLY' || (snapshot.method === 'BASE_PLUS_DISTANCE' && snapshot.context?.distanceWeightMode === 'NONE');
  const fields = loadFields(value.loadSize);
  const showService = !loadSizes || fields.service;
  const showVehicle = showVehicleSelection && (!loadSizes || fields.vehicle !== 'hidden');
  /** A service time window sets each delivery time from its pickup; a service without one leaves both times optional. */
  const service = showService ? bookedService(value, catalogue.services) : undefined;
  const windowHours = service?.windowHours ?? null;
  const timesOptional = !!service && !windowHours;
  /** Shipper self-service keeps the form to what the shipper knows; dispatcher hints are left out. */
  const self = customerMode === 'self';
  /** A full truckload has no Packages section: the load fills the vehicle, and Fragile/DG come from Accessorials. */
  const fullTruck = loadSizes && !fields.packageSizes;
  const offeredVehicles = loadSizes ? activeVehicles.filter(type => offersLoadSize(type, value.loadSize)) : activeVehicles;
  const showPackageType = (packageTypeOptions(catalogue.packageTypes).length > 0 || value.packages.some(p => p.packageTypeId));
  const customer = customers.find(c => c.id === value.customerId);
  const card = resolveRateCard(value, ctx).card ?? undefined;
  const zonePriced = card?.pricingMethod === 'ZONE';
  const centralPickup = zonePriced && hasCentralZoneRates(card.zoneRates ?? []);
  const pickups = value.stops.filter(s => s.type === 'PICKUP');
  const drops = value.stops.filter(s => s.type === 'DROPOFF');
  /** One row per package only when every column fits; otherwise each package wraps onto labelled lines. Never a sideways scroll. */
  const packageColumns = [showPackageType && 'minmax(6.5rem, 8.5rem)', '3.5rem', '5rem', 'minmax(8.5rem, 1fr)', pickups.length > 1 && '5.5rem', drops.length > 1 && '5.5rem', '2.5rem 2.5rem', '2rem'].filter(Boolean).join(' ');
  const packageRowMinRem = (showPackageType ? 7 : 0) + 4 + 5.5 + 9 + (pickups.length > 1 ? 6 : 0) + (drops.length > 1 ? 6 : 0) + 6 + 2;
  const packageGrid = React.useRef<HTMLDivElement>(null);
  const [packagesCompact, setPackagesCompact] = React.useState(false);
  React.useLayoutEffect(() => {
    const grid = packageGrid.current; if (!grid || typeof ResizeObserver === 'undefined') return;
    const measure = () => setPackagesCompact(grid.clientWidth < packageRowMinRem * parseFloat(getComputedStyle(document.documentElement).fontSize || '16'));
    measure(); const observer = new ResizeObserver(measure); observer.observe(grid); return () => observer.disconnect();
  }, [packageRowMinRem, fullTruck]);

  const patch = (changes: Partial<PricingOrderInput>) => onChange({ ...value, ...changes });
  const wallDateTime = (wall: string) => { try { return dateTime(bookingInstant(wall, timeZone), timeZone); } catch { return wall; } };
  /** A new pickup time (or a switch to Same-Day) suggests each Same-Day delivery for 17:00 that day; both stay editable. */
  const sameDay = (stops: PricingStopInput[], next = service) => isSameDay(next) ? sameDayStops(stops, timeZone) : stops;
  /** Stops with the service window applied, and the schedule they set: the earliest pickup ready time and the latest delivery deadline. */
  const schedule = (edited: PricingStopInput[], hours = windowHours) => {
    const scheduledAt = edited.filter(s => s.type === 'PICKUP' && s.windowStart).map(s => s.windowStart!).sort()[0] ?? null;
    const stops = windowedStops(edited, hours, timeZone, scheduledAt);
    const deadlines = stops.filter(s => s.type === 'DROPOFF' && s.windowEnd).map(s => s.windowEnd!).sort();
    return { stops, scheduledAt, scheduledEndAt: deadlines[deadlines.length - 1] ?? null };
  };
  // Choosing a shipper (its default service), a load size or opening a saved order also moves a windowed or Same-Day delivery time.
  React.useEffect(() => {
    if (!windowHours && !sameDayService) return;
    const stops = sameDayService ? sameDayStops(value.stops, timeZone) : windowedStops(value.stops, windowHours, timeZone, value.scheduledAt);
    if (windowChanges(value.stops, stops, timeZone)) onChange({ ...value, stops, scheduledEndAt: stops.filter(s => s.type === 'DROPOFF' && s.windowEnd).map(s => s.windowEnd!).sort().at(-1) ?? null });
  }, [windowHours, sameDayService, value.stops, value.scheduledAt]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Stop edits; pickup ready times and delivery deadlines also set the order's schedule. */
  const updateStop = (id: string, changes: Partial<PricingStopInput>) => {
    const edited = value.stops.map((s) => (s.id === id ? { ...s, ...('label' in changes ? { ...addressChange(changes.label ?? ''), zoneId: zoneForAddress(changes.label ?? '', pricing.zones) } : {}), ...changes } : s));
    const stops = 'windowStart' in changes || 'pickupIds' in changes ? sameDay(edited) : edited;
    patch({ ...schedule(stops),
      ...('liftgate' in changes && { accessorials: syncStopAccessorials(stops, value.accessorials, catalogue.accessorials, true) }) });
  };
  const updatePackage = (id: string, changes: Partial<PricingPackageInput>) => {
    const packages = value.packages.map((p) => (p.id === id ? { ...p, ...changes } : p));
    patch({ packages, accessorials: syncPackageAccessorials(packages, value.accessorials, catalogue.accessorials) });
  };
  const updateMeasurement = (pkg: PricingPackageInput, field: NonNullable<PricingPackageInput['missingFields']>[number], next: number | null) => {
    const missingFields = (pkg.missingFields ?? []).filter(key => key !== field);
    if (next == null) missingFields.push(field);
    updatePackage(pkg.id, { [field]: next ?? 0, missingFields });
  };
  const setPackageFlag = (id: string, code: PackageChargeCode, checked: boolean) => {
    const packages = value.packages.map(pkg => pkg.id === id ? setPackageCharge(pkg, code, checked) : pkg);
    patch({ packages, accessorials: syncPackageAccessorials(packages, value.accessorials, catalogue.accessorials) });
  };
  const qtyOf = (id: string) => value.accessorials.find((a) => a.accessorialId === id)?.quantity ?? 0;
  const setQty = (id: string, quantity: number) => {
    const linked = catalogue.accessorials.find(item => item.id === id && item.active && (isPackageCharge(item) || !!liftgateStopType(item)));
    if (linked && isPackageCharge(linked)) {
      const packages = value.packages.map(pkg => setPackageCharge(pkg, linked.code as PackageChargeCode, quantity > 0));
      patch({ packages, accessorials: syncPackageAccessorials(packages, value.accessorials, catalogue.accessorials) });
      return;
    }
    // A Liftgate charge applies at every pickup (or drop-off) until one is unticked; clearing it clears them all.
    if (linked) {
      const stops = value.stops.map(stop => stop.type === liftgateStopType(linked) ? { ...stop, liftgate: quantity > 0 } : stop);
      patch({ stops, accessorials: syncStopAccessorials(stops, value.accessorials, catalogue.accessorials, true) });
      return;
    }
    patch({ accessorials: [...value.accessorials.filter((a) => a.accessorialId !== id), ...(quantity > 0 ? [{ accessorialId: id, quantity }] : [])] });
  };
  const addStop = (type: PricingStopInput['type']) => patch({ stops: windowedStops(sameDay([...value.stops, createStop(type, type === 'DROPOFF' && pickups.length === 1 ? { pickupIds: [pickups[0].id] } : {})]), windowHours, timeZone) });

  const suggested = suggestVehicleType(catalogue.vehicles, value.packages, loadSizes ? value.loadSize : null);
  /** A new load size keeps the chosen vehicle type when it is offered for it; otherwise the suggestion (new orders, or a hidden required type) or none. */
  const vehicleFor = (loadSize: LoadSize) => {
    const need = loadFields(loadSize).vehicle;
    if (need === 'hidden' || (!showVehicleSelection && need !== 'required')) return null;
    if (value.vehicleId && catalogue.vehicles.some(type => type.id === value.vehicleId && offersLoadSize(type, loadSize))) return value.vehicleId;
    return suggestVehicle || !showVehicleSelection ? suggestVehicleType(catalogue.vehicles, value.packages, loadSize) : null;
  };
  /** A new load size also brings its vehicle type and package type (see `prefillPackageTypes`). */
  const withLoadSize = (input: PricingOrderInput, loadSize: LoadSize): PricingOrderInput =>
    ({ ...input, loadSize, vehicleId: vehicleFor(loadSize), packages: prefillPackageTypes(input.packages, loadSize, catalogue.packageTypes, input.loadSize) });
  const lastSuggested = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!suggestVehicle || !(showVehicle || (!showVehicleSelection && fields.vehicle === 'required'))) return;
    if ((value.vehicleId == null || value.vehicleId === lastSuggested.current) && value.vehicleId !== suggested) onChange({ ...value, vehicleId: suggested });
    lastSuggested.current = suggested;
  }, [suggestVehicle, suggested]); // eslint-disable-line react-hooks/exhaustive-deps
  const currentVehicle = activeVehicles.find((v) => v.id === value.vehicleId);
  // A full truckload line has no quantity; it is one load (the API books it as quantity 1).
  const totalWeight = fullTruck ? 0 : value.packages.reduce((n, p) => n + p.quantity * p.weightKg, 0);
  const capacityWarning = showVehicle && currentVehicle && totalWeight > currentVehicle.payloadCapacityKg
    ? `Cargo (${Math.round(toDisplayWeight(totalWeight, units))} ${units.weightUnit}) exceeds ${currentVehicle.name} payload. Choose a larger vehicle type.` : null;
  /** Holiday / Weekend comes from the priced delivery days, so it shows as on when the price includes it. */
  const automaticOn = (acc: AccessorialItem) => snapshot.lines.some(l => l.group === 'ACCESSORIAL' && l.label === acc.name);
  /** Fragile and DG show the package flags, so a package without a Qty yet still ticks them. */
  const accessorialOn = (acc: AccessorialItem) => acc.code === HOLIDAY_WEEKEND_CODE ? automaticOn(acc)
    : isPackageCharge(acc) ? value.packages.some(pkg => packageHasCharge(pkg, acc.code as PackageChargeCode)) : qtyOf(acc.id) > 0;
  const selectedAccessorials = activeAccessorials.filter(accessorialOn);
  React.useEffect(() => {
    const packages = fullTruck ? fullTruckLoad(value.packages, value.stops) : value.packages;
    const accessorials = syncStopAccessorials(value.stops, syncPackageAccessorials(packages, value.accessorials, catalogue.accessorials), catalogue.accessorials);
    if (packages !== value.packages || JSON.stringify(accessorials) !== JSON.stringify(value.accessorials)) onChange({ ...value, packages, accessorials });
  }, [value, fullTruck, catalogue.accessorials, onChange]);

  return (
    <div className="space-y-5">
      {/* Shipper, service, vehicle */}
      <div className={sectionClass}>
        <div className="flex items-center justify-between mb-3">
          <h4 className={sectionTitle}><Building2 className="w-3.5 h-3.5 text-slate-700" /><span>{loadSizes ? sectionName([customerMode === 'rateCard' ? 'Rate card' : customerMode === 'self' ? '' : 'Shipper', 'load', showService ? 'service' : '', showVehicle ? 'vehicle' : ''])
            : customerMode === 'rateCard' ? 'Rate card & service' : customerMode === 'self' ? showVehicleSelection ? 'Service & vehicle' : 'Service' : showVehicleSelection ? 'Shipper, service & vehicle' : 'Shipper & service'}</span></h4>
        </div>
        <div className={`grid grid-cols-1 ${!loadSizes && showVehicleSelection && customerMode !== 'self' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3`}>
          {customerMode !== 'self' && <div>
            {customerMode === 'rateCard' ? <>
              <label className={labelClass}>Rate card</label>
              <Select aria-label="Rate card" className="w-full" value={value.rateCardOverrideId ?? ''} onValueChange={(v) => patch({ customerId: null, rateCardOverrideId: v || null })}
                options={[{ value: '', label: 'Choose a rate card…' }, ...pricing.rateCards.filter(c => c.status === 'ACTIVE').map(c => c.pricingMethod === 'IMPORTED' ? { value: c.id, label: `${c.name} (external price only)`, disabled: true } : { value: c.id, label: c.name })]} />
            </> : <>
              <label className={labelClass}>Shipper</label>
              <Select aria-label="Shipper" className="w-full" value={value.customerId ?? ''} onValueChange={(v) => {
              const chosen = customers.find(c => c.id === v);
              let next = value.source === 'EMAIL' ? { ...value, customerId: v || null, billingCustomerId: null, rateCardOverrideId: null } : applyCustomerDefaults(value, chosen, customer);
              // The shipper's usual load size fills an empty choice; a size the dispatcher picked stays.
              const size = loadSizes && chosen && !value.loadSize ? shipperLoadSize(chosen, pricing.rateCards) : undefined;
              if (size) next = withLoadSize(next, size);
              onChange(showStopAddresses ? { ...next, stops: next.stops.map(stop => ({ ...stop, zoneId: zoneForAddress(stop.label ?? '', pricing.zones) })) } : next);
            }}
              options={[{ value: '', label: 'Choose a shipper…' }, ...customers.filter(c => c.status !== 'Inactive' && c.status !== 'On Hold').map((c) => ({ value: c.id, label: c.name }))]} />
            </>}
          </div>}
          {loadSizes && <div>
            <label className={labelClass}>Load size</label>
            <Select aria-label="Load size" className="w-full" value={value.loadSize ?? ''} placeholder="Choose a load size"
              onValueChange={(v) => onChange(withLoadSize(value, v as LoadSize))} options={LOAD_SIZE_OPTIONS} />
          </div>}
          {showService && <div>
            <label className={labelClass}>Service</label>
            <Select aria-label="Service" className="w-full" value={value.serviceId} onValueChange={(v) => { const next = catalogue.services.find(s => s.id === v); patch({ serviceId: v, ...schedule(sameDay(value.stops, next), next?.windowHours ?? null) }); }} options={activeServices.map((s) => ({ value: s.id, label: s.name }))} />
          </div>}
          {showVehicle && <div>
            <label className={labelClass}>{loadSizes && fields.vehicle === 'optional' ? 'Vehicle type (optional)' : 'Vehicle type'}</label>
            <Select aria-label="Vehicle type" className="w-full" value={value.vehicleId ?? ''} onValueChange={(v) => patch({ vehicleId: v || null })} options={[...(loadSizes && fields.vehicle === 'optional' ? [{ value: '', label: 'Any vehicle type' }] : value.vehicleId ? [] : [{ value: '', label: 'Choose a vehicle type' }]), ...offeredVehicles.map((v) => ({ value: v.id, label: v.name })), ...(value.vehicleId && !offeredVehicles.some(v => v.id === value.vehicleId) ? [{ value: value.vehicleId, label: catalogue.vehicles.find(v => v.id === value.vehicleId)?.name ?? 'Previous vehicle type' }] : [])]} />
          </div>}
          <div>
            <label htmlFor="order-reference-number" className={labelClass}>Reference number<span className="font-normal text-slate-400"> (optional)</span></label>
            <input id="order-reference-number" type="text" maxLength={160} value={value.externalReference ?? ''} onChange={(e) => patch({ externalReference: e.target.value || null })} placeholder="PO or job number" className={`${fieldClass} w-full`} />
          </div>
          {serviceExtras}
        </div>
        {fullTruck && !self && <p className="mt-3 text-xs text-slate-500">The load fills the vehicle. Its weight and size come from the vehicle type; add Fragile or Dangerous goods under Accessorials.</p>}
        {capacityWarning && <p className="mt-3 p-2 rounded-lg text-xs flex items-center gap-2 bg-amber-50 text-amber-800 border border-amber-200"><AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />{capacityWarning}</p>}
      </div>

      {/* Stops */}
      <div className={sectionClass}>
        <div className="flex items-center justify-between mb-3">
          <h4 className={sectionTitle}><MapPin className="w-3.5 h-3.5 text-slate-700" /><span>Stops</span></h4>
          <div className="flex gap-1.5">
            <button type="button" onClick={() => addStop('PICKUP')} className={smallBtn}>+ Pickup</button>
            <button type="button" onClick={() => addStop('DROPOFF')} className={smallBtn}>+ Drop-off</button>
          </div>
        </div>
        <div className="space-y-3">
          {value.stops.map((stop, i) => {
            const location = resolveStopLocation(stop);
            const unresolved = value.taxCalculation === 'DESTINATION' && !!stop.label?.trim() && (location.conflict || !location.country || (location.country === 'CA' && !location.province));
            const sid = `stop-${stop.id}`;
            const linkedPickups = stop.type === 'DROPOFF'
              ? pickups.filter(pickup => (stop.pickupIds ?? (pickups.length === 1 ? [pickups[0].id] : [])).includes(pickup.id))
              : [];
            const latestPickup = linkedPickups.flatMap(pickup => {
              const wall = pickup.windowStart && organizationTime(pickup.windowStart, timeZone);
              return wall ? [`${wall.day}T${wall.clock}`] : [];
            }).sort().at(-1);
            return <div key={stop.id} className="rounded-lg border border-slate-200 p-4 space-y-3">
              <div className="flex items-center gap-3">
                <span className={`text-xs font-medium px-2 py-0.5 rounded-full shrink-0 ${stop.type === 'PICKUP' ? 'bg-app-accent-soft text-app-accent' : 'bg-emerald-100 text-emerald-700'}`}>{stop.type === 'PICKUP' ? 'Pickup' : 'Drop-off'}</span>
                <button type="button" disabled={value.stops.length <= 2} onClick={() => { const next = removeOrderStop(value, stop.id); onChange(stop.liftgate ? { ...next, accessorials: syncStopAccessorials(next.stops, next.accessorials, catalogue.accessorials, true) } : next); }} className="ml-auto p-1.5 -mr-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded disabled:opacity-30 shrink-0" title="Remove stop" aria-label={`Remove stop ${i + 1}`}><Trash2 className="w-4 h-4" /></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {showStopAddresses && <div className="sm:col-span-2">
                  <label htmlFor={`${sid}-address`} className={labelClass}>{stop.type === 'PICKUP' ? 'Pickup address' : 'Delivery address'}</label>
                  <AddressAutocomplete id={`${sid}-address`} value={stop.label ?? ''} includeCoordinates placeholder="Street, city, province, postal code" onChange={(address, selected) => updateStop(stop.id, { label: address, ...(selected ? { latitude: selected.latitude, longitude: selected.longitude, city: selected.city, provinceCode: selected.province, postalCode: selected.postalCode, countryCode: selected.country, normalizedAddress: address } : {}) })} className={`${fieldClass} w-full`} aria-label="Stop address" />
                  {unresolved && <p className="mt-1 text-xs text-amber-700">Include the province and postal code so tax can be calculated for this stop.</p>}
                  {zonePriced && !stop.zoneId && (!centralPickup || stop.type === 'DROPOFF') && !!stop.label?.trim() && <p className="mt-1 text-xs text-amber-700">{self ? 'No delivery zone covers this postal code.' : 'No pricing zone matches this postal code. Add it under Pricing → Zones.'}</p>}
                </div>}
                {zonePriced && !showStopAddresses && (!centralPickup || stop.type === 'DROPOFF') && <div className="sm:col-span-2">
                  <label className={labelClass}>{centralPickup ? 'Delivery zone' : 'Zone'}</label>
                  <Select aria-label={centralPickup ? 'Delivery zone' : 'Zone'} className="w-full" value={stop.zoneId ?? ''} onValueChange={(v) => updateStop(stop.id, { zoneId: v || null })} options={[{ value: '', label: centralPickup ? 'Delivery zone (required)' : 'Zone (required)' }, ...pricing.zones.map((z) => ({ value: z.id, label: z.name }))]} />
                </div>}
                <div>
                  <label htmlFor={`${sid}-contact`} className={labelClass}>Contact name</label>
                  <input id={`${sid}-contact`} type="text" value={stop.contactName ?? ''} onChange={(e) => updateStop(stop.id, { contactName: e.target.value })} className={`${fieldClass} w-full`} aria-label={`Stop ${i + 1} contact name`} />
                </div>
                <div>
                  <label htmlFor={`${sid}-phone`} className={labelClass}>Phone</label>
                  <ContactInput id={`${sid}-phone`} type="tel" value={stop.contactPhone ?? ''} onChange={(e) => updateStop(stop.id, { contactPhone: e.target.value })} className={`${fieldClass} w-full`} aria-label={`Stop ${i + 1} phone`} />
                </div>
                <div className="sm:col-span-2">
                  <span className={labelClass}>{stop.type === 'PICKUP' ? 'Ready at' : 'Deliver by'}{timesOptional && (stop.type === 'PICKUP' || !sameDayService) && <span className="font-normal text-slate-400"> (optional)</span>}</span>
                  {stop.type === 'PICKUP'
                    ? <DateTimePicker aria-label={`Stop ${i + 1} ready at`} datePlaceholder="Date" futureOnly={futureOnly} defaultTime={isSameDay(service) ? SAME_DAY_PICKUP : undefined} value={stop.windowStart ?? ''} onValueChange={windowStart => updateStop(stop.id, { windowStart: windowStart || undefined })} timeZone={timeZone} />
                    : windowHours || sameDayService ? <>
                      <div role="textbox" aria-readonly="true" aria-label={`Stop ${i + 1} deliver by`} className={`${fieldClass} flex items-center gap-2 bg-slate-50 ${stop.windowEnd ? 'text-slate-800' : 'text-slate-500'}`}><Lock aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />{stop.windowEnd ? wallDateTime(stop.windowEnd) : 'Set from the pickup time'}</div>
                      <p className="mt-1 text-xs text-slate-500">{sameDayService ? `${service!.name}: delivered the same day as the pickup.` : `${service!.name}: pickup time + ${windowHours} hour${windowHours === 1 ? '' : 's'}.`}</p>
                    </>
                    : <DateTimePicker aria-label={`Stop ${i + 1} deliver by`} datePlaceholder="Date" futureOnly={futureOnly} after={futureOnly ? latestPickup : undefined} value={stop.windowEnd ?? ''} onValueChange={windowEnd => updateStop(stop.id, { windowEnd: windowEnd || undefined })} timeZone={timeZone} />}
                  {pickupClosed && stop.type === 'PICKUP' && stop.windowStart === value.scheduledAt && <p role="alert" className="mt-1 text-xs text-rose-700">{pickupClosed} Choose a time between 6:00 AM and 7:00 PM.</p>}
                </div>
                <label className="sm:col-span-2 inline-flex items-center gap-2 cursor-pointer text-sm text-slate-700"><input type="checkbox" checked={!!stop.liftgate} onChange={e => updateStop(stop.id, { liftgate: e.target.checked })} className={checkbox} aria-label={`Stop ${i + 1} power lift gate`} />{stop.type === 'PICKUP' ? 'Power lift gate at pickup' : 'Power lift gate at drop-off'}</label>
              </div>
              {stop.type === 'DROPOFF' && pickups.length > 1 && <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600"><span>Picked up at:</span>{pickups.map(pickup => <label key={pickup.id} className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={(stop.pickupIds ?? []).includes(pickup.id)} onChange={e => updateStop(stop.id, { pickupIds: e.target.checked ? [...(stop.pickupIds ?? []), pickup.id] : (stop.pickupIds ?? []).filter(p => p !== pickup.id) })} className={checkbox} />Stop {value.stops.indexOf(pickup) + 1}</label>)}</div>}
            </div>;
          })}
        </div>
        {value.routeKm != null && <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <Route className="w-3.5 h-3.5 text-slate-400" />
          <span className="font-medium text-slate-700">Route</span>
          <span>{`${toDisplayDistance(value.routeKm, units).toFixed(1)} ${units.distanceUnit}${value.estimatedMinutes != null ? ` · ${value.estimatedMinutes} min` : ''}`}</span>
        </div>}
      </div>

      {/* Packages */}
      {!fullTruck && <div className={sectionClass}>
        <div className="flex items-center justify-between mb-3">
          <h4 className={sectionTitle}><Package className="w-3.5 h-3.5 text-slate-700" /><span>Packages</span></h4>
          <button type="button" onClick={() => patch({ packages: [...value.packages, ...prefillPackageTypes([{ ...newPackage(), pickupStopId: pickups.length === 1 ? pickups[0].id : undefined, deliveryStopId: drops.length === 1 ? drops[0].id : undefined }], value.loadSize, catalogue.packageTypes)] })} className={smallBtn}>+ Package</button>
        </div>
        <div ref={packageGrid} role="group" aria-label="Packages" className={`app-package-grid${packagesCompact ? ' is-compact' : ''}`} style={{ '--package-columns': packageColumns } as React.CSSProperties}>
          <div aria-hidden="true" className="package-head">
            {showPackageType && <span>Type</span>}
            <span>Qty</span>
            <span>Weight <span className="package-unit">{units.weightUnit}</span></span>
            <span>L × W × H <span className="package-unit">{units.dimensionUnit}</span></span>
            {pickups.length > 1 && <span>From</span>}
            {drops.length > 1 && <span>To</span>}
            <span className="text-center">Fragile</span>
            <span className="text-center"><abbr title="Dangerous goods">DG</abbr></span>
            <span />
          </div>
          {value.packages.map((p, index) => <div key={p.id} className="package-row">
            {showPackageType && <div className="package-cell package-cell-type"><span aria-hidden="true" className="package-field-label">Type</span><Select aria-label={`Package ${index + 1} type`} className="package-select" value={p.packageTypeId ?? ''} onValueChange={typeId => patch({ packages: value.packages.map(pkg => pkg.id === p.id ? applyPackageType(pkg, typeId || null, catalogue.packageTypes) : pkg) })} options={[{ value: '', label: 'Type…' }, ...packageTypeOptions(catalogue.packageTypes, p.packageTypeId).map(type => ({ value: type.id, label: type.name }))]} /></div>}
            <div className="package-cell package-cell-qty"><span aria-hidden="true" className="package-field-label">Qty</span><input type="number" min={1} step={1} value={p.missingFields?.includes('quantity') ? '' : p.quantity} onChange={(e) => updateMeasurement(p, 'quantity', !e.target.value ? null : Math.max(1, Math.round(Number(e.target.value) || 1)))} className={fieldClass} aria-label={`Package ${index + 1} quantity`} /></div>
            <div className="package-cell package-cell-weight"><span aria-hidden="true" className="package-field-label">Weight ({units.weightUnit})</span><PackageMeasurementInput key={units.weightUnit} value={p.weightKg} missing={p.missingFields?.includes('weightKg')} allowBlank units={units} kind="weight" label={`Package ${index + 1} weight`}
              onChange={weightKg => updateMeasurement(p, 'weightKg', weightKg)} /></div>
            <div className="package-cell package-cell-size"><span aria-hidden="true" className="package-field-label">L × W × H ({units.dimensionUnit})</span><div className="app-input app-input-group package-dimension-group">{(['lengthCm', 'widthCm', 'heightCm'] as const).map((k, d) => <React.Fragment key={`${k}-${units.dimensionUnit}`}>{d > 0 && <span aria-hidden="true" className="package-dimension-times">×</span>}<PackageMeasurementInput value={p[k]} missing={p.missingFields?.includes(k)} allowBlank units={units} kind="dimension" className="app-input-group-control" onChange={dimension => updateMeasurement(p, k, dimension)} label={`Package ${index + 1} ${k === 'lengthCm' ? 'length' : k === 'widthCm' ? 'width' : 'height'}`} /></React.Fragment>)}</div></div>
            {pickups.length > 1 && <div className="package-cell package-cell-from"><span aria-hidden="true" className="package-field-label">From</span><Select aria-label={`Package ${index + 1} pickup`} className="package-select" value={p.pickupStopId ?? ''} onValueChange={pickupStopId => updatePackage(p.id, { pickupStopId: pickupStopId || undefined })} options={[{ value: '', label: 'Pickup…' }, ...pickups.map(s => ({ value: s.id, label: `Stop ${value.stops.indexOf(s) + 1}` }))]} /></div>}
            {drops.length > 1 && <div className="package-cell package-cell-to"><span aria-hidden="true" className="package-field-label">To</span><Select aria-label={`Package ${index + 1} delivery`} className="package-select" value={p.deliveryStopId ?? ''} onValueChange={deliveryStopId => updatePackage(p.id, { deliveryStopId: deliveryStopId || undefined })} options={[{ value: '', label: 'Delivery…' }, ...drops.map(s => ({ value: s.id, label: `Stop ${value.stops.indexOf(s) + 1}` }))]} /></div>}
            <div className="package-cell package-cell-flags">
              <label><input type="checkbox" aria-label={`Package ${index + 1} fragile`} checked={packageHasCharge(p, 'FRAGILE')} onChange={(e) => setPackageFlag(p.id, 'FRAGILE', e.target.checked)} className={checkbox} /><span aria-hidden="true" className="package-field-label">Fragile</span></label>
              <label><input type="checkbox" aria-label={`Package ${index + 1} dangerous goods`} checked={packageHasCharge(p, 'DG')} onChange={(e) => setPackageFlag(p.id, 'DG', e.target.checked)} className={checkbox} /><span aria-hidden="true" className="package-field-label">DG</span></label>
            </div>
            <div className="package-cell package-cell-remove"><button type="button" disabled={value.packages.length <= 1} onClick={() => { const packages = value.packages.filter(x => x.id !== p.id); patch({ packages, accessorials: syncPackageAccessorials(packages, value.accessorials, catalogue.accessorials) }); }} className="text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded disabled:invisible" title="Remove package" aria-label={`Remove package ${index + 1}`}><Trash2 className="w-4 h-4" /></button></div>
          </div>)}
        </div>
        <div className="app-package-summary">
          {pieces > 0 && snapshot.inputs.actualWeightKg > 0
            ? <span>{pieces} {pieces === 1 ? 'piece' : 'pieces'} · {weightText(snapshot.inputs.actualWeightKg)}{snapshot.inputs.dimensionalPricingEnabled && <> · dimensional {weightText(snapshot.inputs.dimensionalWeightKg)}</>}</span>
            : !self && <span>Enter quantity and weight for each package.</span>}
          {self ? null : weightFree ? <span>Weight doesn’t change this rate card’s price.</span>
            : (snapshot.method === 'ZONE' || snapshot.inputs.dimensionalPricingEnabled) && snapshot.inputs.chargeableWeightKg > 0 && <span title="The larger of actual and dimensional weight is used for pricing." className="font-medium text-slate-700">Chargeable {weightText(snapshot.inputs.chargeableWeightKg)}</span>}
        </div>
      </div>}

      {/* Accessorials */}
      <details className={`${sectionClass} group/acc`}>
        <summary className="list-none cursor-pointer flex items-center justify-between gap-4 [&::-webkit-details-marker]:hidden rounded-lg">
          <span className="min-w-0">
            <span className={sectionTitle}><Tag className="w-3.5 h-3.5 text-slate-700" /><span>Accessorials</span></span>
            <span className="block text-xs text-slate-500 mt-1 truncate">{selectedAccessorials.length ? selectedAccessorials.map(a => a.name).join(' · ') : 'No extra charges added.'}</span>
          </span>
          <span className="flex items-center gap-3 shrink-0">
            {selectedAccessorials.length > 0 && <span className="text-sm text-slate-700 tabular-nums">${snapshot.accessorialsTotal.toFixed(2)}</span>}
            <ChevronDown className="h-4 w-4 text-slate-400 transition-transform group-open/acc:rotate-180" />
          </span>
        </summary>
        {activeAccessorials.length === 0 ? <p className="mt-4 rounded-lg border border-slate-200 p-4 text-xs text-slate-500">No active accessorials configured.</p> : (
          <div className="mt-4 rounded-lg border border-slate-200 p-2 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-0.5">
            {activeAccessorials.map((acc) => {
              const on = accessorialOn(acc);
              const automatic = acc.code === HOLIDAY_WEEKEND_CODE;
              return (
                <label key={acc.id} title={automatic ? 'Added automatically when the pickup or a delivery falls on a weekend or company holiday.' : undefined} className={`flex items-center gap-3 px-3 py-2.5 rounded-lg select-none min-w-0 ${automatic ? 'cursor-default' : 'hover:bg-slate-50 cursor-pointer'}`}>
                  <input type="checkbox" checked={on} disabled={automatic} onChange={() => setQty(acc.id, on ? 0 : 1)} className={checkbox} />
                  <span className="flex-1 min-w-0 truncate text-sm text-slate-800" title={acc.name}>{acc.name}{automatic && <span className="ml-1.5 text-xs text-slate-400">Auto</span>}</span>
                  <span className="shrink-0 text-sm text-slate-500 tabular-nums">${acc.rate.toFixed(2)}{!fullTruck && isPackageCharge(acc) ? ' / package' : ''}</span>
                </label>
              );
            })}
          </div>
        )}
        {onAddAccessorial && <button type="button" onClick={onAddAccessorial} className={`${smallBtn} mt-3`}>+ Add accessorial</button>}
      </details>
    </div>
  );
};
