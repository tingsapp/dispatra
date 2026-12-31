import { Children, isValidElement, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { allOperations, operations, type Address, type CatalogItem, type Driver, type DriverInput, type Shipper, type Vehicle, type VehicleInput } from '../operations/api';
import { AddressField, CredentialCard, Field, Notice, type Credentials } from '../portal/ui';
import type { SelectedAddress } from '../lib/googlePlaces';
import { Chip, Row, Table } from './ui';
import { Pencil, Phone } from 'lucide-react';
import { DetailsButton } from '../components/ui/DetailsButton';
import { SearchInput } from '../components/ui/SearchInput';
import { api } from '../portal/api';
import { companySettingsKey } from '../portal/WorkspaceAccount';
import { CANADIAN_PROVINCES, US_STATES } from '../lib/northAmerica';
import { fromDisplayDimension, fromDisplayWeight, toDisplayDimension, toDisplayWeight, type Units } from '../lib/units';
import { formatPhone } from '../lib/phone';
import { orderLifecycle } from '../domain/validation';
import type { Job } from '../types';
import { Dialog, DialogBody, DialogFooter, DialogHeader } from '../components/ui/Dialog';
import { Button as FooterButton } from '../components/ui/button';
import { Select as AppSelect } from '../components/ui/Select';
import { OrderStatusBadge } from '../components/orders/OrderStatusBadge';

/** Add or edit a truck or driver in a popup; the form's own buttons sit in the footer. */
function FormDialog({ title, description, formId, submitLabel, saving, disabled, onClose, children }: {
  title: string; description: string; formId: string; submitLabel: string; saving: boolean; disabled: boolean; onClose: () => void; children: ReactNode;
}) {
  return <Dialog size="form" onClose={onClose} label={title}>
    <DialogHeader onClose={onClose} title={title} description={description} />
    <div className="app-dialog-body overflow-y-auto p-6 text-sm">{children}</div>
    <DialogFooter>
      <FooterButton type="button" variant="outline" onClick={onClose}>Cancel</FooterButton>
      <FooterButton type="submit" form={formId} loading={saving} disabled={disabled}>{submitLabel}</FooterButton>
    </DialogFooter>
  </Dialog>;
}

/**
 * Drivers and trucks, each owned by one carrier.
 * Carrier session (role SHIPPER): the API returns only this carrier's rows.
 * Desk session: every carrier's rows; `carrierId` narrows to one carrier, otherwise a Carrier column and picker show.
 */
export type FleetScope = { kind: 'carrier' } | { kind: 'desk'; carrierId?: string };

function useFleet(slug: string, scope: FleetScope, wantTypes: boolean) {
  const desk = scope.kind === 'desk';
  const keys = desk ? { drivers: ['operations', slug, 'drivers'], trucks: ['operations', slug, 'vehicles'] } : { drivers: ['carrier-drivers', slug], trucks: ['carrier-trucks', slug] };
  const own = <T extends { carrier_id?: string | null; archived_at?: string | null }>(rows?: T[]) => rows?.filter(row => !row.archived_at && (!desk || !scope.carrierId || row.carrier_id === scope.carrierId));
  const drivers = useQuery({ queryKey: keys.drivers, queryFn: () => desk ? allOperations.drivers(slug) : operations.carrierDrivers(slug) });
  const trucks = useQuery({ queryKey: keys.trucks, queryFn: () => desk ? allOperations.vehicles(slug) : operations.carrierVehicles(slug) });
  // The desk shares the workspace catalog cache. Every active type names trucks; only `offered` ones (the platform equipment list) can be picked.
  const types = useQuery({ queryKey: desk ? ['operations', slug, 'catalog'] : ['carrier-truck-types', slug], enabled: wantTypes,
    queryFn: (): Promise<unknown[]> => desk ? allOperations.catalog(slug) : operations.carrierVehicleTypes(slug),
    select: rows => desk ? (rows as CatalogItem[]).filter(row => row.kind === 'VEHICLE_TYPE' && row.active).map(row => ({ id: row.id, name: row.data.name, size: preset(row.data), offered: row.platform !== false }))
      : (rows as { id: string; name: string; offered?: boolean }[]).map(row => ({ ...row, offered: row.offered !== false, size: preset(row as Record<string, unknown>) })) });
  // Weights and sizes show in the company's units; the carrier portal keeps kg and cm.
  const settings = useQuery({ queryKey: companySettingsKey(slug), queryFn: () => api.companySettings(slug), enabled: desk && wantTypes, retry: false });
  const units: Units = { distanceUnit: 'km', weightUnit: settings.data?.data.weight_unit === 'lb' ? 'lb' : 'kg', dimensionUnit: settings.data?.data.dimension_unit === 'in' ? 'in' : 'cm' };
  const carriers = useQuery({ queryKey: ['operations', slug, 'shippers'], queryFn: () => allOperations.shippers(slug), enabled: desk });
  return {
    desk, keys, types, units,
    drivers: { ...drivers, rows: own(drivers.data as Driver[] | undefined) },
    trucks: { ...trucks, rows: own(trucks.data as Vehicle[] | undefined) },
    showCarrier: desk && !scope.carrierId,
    fixedCarrier: desk ? scope.carrierId : undefined,
    carrierName: (id?: string | null) => (carriers.data as Shipper[] | undefined)?.find(row => row.id === id)?.name ?? 'No carrier',
    activeCarriers: ((carriers.data ?? []) as Shipper[]).filter(row => !row.archived_at),
    saveDriver: (data: DriverInput, row?: Driver) => row ? desk ? operations.updateDriver(slug, row, data) : operations.updateCarrierDriver(slug, row, data) : desk ? operations.createDriver(slug, data) : operations.createCarrierDriver(slug, data),
    saveTruck: (data: VehicleInput, row?: Vehicle) => row ? desk ? operations.updateVehicle(slug, row, data) : operations.updateCarrierVehicle(slug, row, data) : desk ? operations.createVehicle(slug, data) : operations.createCarrierVehicle(slug, data),
  };
}

/** Active drivers and trucks of one carrier, for the desk's carrier file. */
export function useCarrierFleetRows(slug: string, carrierId: string) {
  const fleet = useFleet(slug, { kind: 'desk', carrierId }, false);
  return { drivers: fleet.drivers.rows ?? [], trucks: fleet.trucks.rows ?? [], loading: fleet.drivers.isPending || fleet.trucks.isPending };
}

function toAddress(text: string, selected?: SelectedAddress): Address | null {
  if (!selected?.city || !selected.province || !selected.postalCode) return null;
  return { text, city: selected.city, province: selected.province, postal_code: selected.postalCode, country: selected.country === 'US' ? 'US' : 'CA',
    latitude: selected.latitude ?? undefined, longitude: selected.longitude ?? undefined } as Address;
}

/** Keeps the saved address until a new one is picked from the suggestions. */
function AddressInput({ label, initial, onChange }: { label: string; initial?: Address | null; onChange: (value: Address | null) => void }) {
  const [text, setText] = useState(initial?.text ?? '');
  return <AddressField label={label} value={text} required onChange={(value, selected) => { setText(value); onChange(toAddress(value, selected)); }} />;
}

/** The app's own dropdown, fed from `<option>` children so each field reads like a plain select. */
const Select = ({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: ReactNode; required?: boolean }) => {
  const options = Children.toArray(children).flatMap(child => isValidElement<{ value?: string; children?: ReactNode; disabled?: boolean }>(child)
    ? [{ value: String(child.props.value ?? ''), label: Children.toArray(child.props.children).join(''), disabled: child.props.disabled }] : []);
  return <div className="grid gap-1.5 text-sm text-slate-700"><span>{label}</span><AppSelect aria-label={label} className="w-full" value={value} onValueChange={onChange} options={options} /></div>;
};

const Empty = ({ children }: { children: string }) => <p className="px-4 py-12 text-center text-sm text-app-muted">{children}</p>;

const Search = ({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) =>
  <div className="app-list-toolbar"><SearchInput className="app-list-search" value={value} onChange={onChange} placeholder={label} aria-label={label} /></div>;

const matches = (query: string, ...values: (string | null | undefined)[]) => !query.trim() || values.some(value => value?.toLowerCase().includes(query.trim().toLowerCase()));

/** The fields the driver form does not show, kept as saved. */
function driverData(row: Driver | undefined, form: { name: string; email: string; phone: string; vehicle_id: string; carrier_id: string; active: boolean }, address: Address, desk: boolean): DriverInput {
  const old = (row?.data ?? {}) as Partial<DriverInput>;
  return { avatar_url: old.avatar_url ?? '', qualifications: old.qualifications ?? [], crew_size: old.crew_size ?? 1, load_sizes: old.load_sizes ?? ['FTL', 'LTL', 'SMALL_PARCEL'], maximum_work_minutes: old.maximum_work_minutes ?? 480,
    name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim(), address, vehicle_id: form.vehicle_id || null, active: form.active, ...(desk ? { carrier_id: form.carrier_id || null } : {}) };
}

export function CarrierDrivers({ slug, adding, onDone, scope = { kind: 'carrier' } }: { slug: string; adding: boolean; onDone: () => void; scope?: FleetScope }) {
  const cache = useQueryClient();
  const fleet = useFleet(slug, scope, false);
  const blank = { name: '', email: '', phone: '', vehicle_id: '', carrier_id: fleet.fixedCarrier ?? '', active: true };
  const [editing, setEditing] = useState<Driver | null>(null);
  const [form, setForm] = useState(blank);
  const [address, setAddress] = useState<Address | null>(null);
  const [credential, setCredential] = useState<Credentials | null>(null);
  const [query, setQuery] = useState('');
  const open = adding || !!editing;
  const close = () => { setEditing(null); setForm(blank); setAddress(null); onDone(); };
  const edit = (row: Driver) => { setEditing(row); setAddress(row.address); setForm({ name: row.name, email: row.email, phone: row.phone, vehicle_id: row.vehicle_id ?? '', carrier_id: row.carrier_id ?? '', active: row.active }); };
  const save = useMutation({
    mutationFn: () => fleet.saveDriver(driverData(editing ?? undefined, form, address!, fleet.desk), editing ?? undefined),
    onSuccess: row => { cache.invalidateQueries({ queryKey: fleet.keys.drivers }); if (!editing && row.data.initial_password) setCredential({ url: `${location.origin}/${slug}/driver`, login: row.email, password: String(row.data.initial_password) }); close(); },
  });
  const unit = (id?: string | null) => fleet.trucks.rows?.find(row => row.id === id)?.data.unit_number ?? '—';
  // A driver can only drive one of its own carrier's trucks.
  const truckChoices = fleet.trucks.rows?.filter(row => !fleet.desk || row.carrier_id === form.carrier_id) ?? [];
  const submit = (event: FormEvent) => { event.preventDefault(); if (address) save.mutate(); };
  const rows = (fleet.drivers.rows ?? []).filter(row => matches(query, row.name, row.phone, row.email, unit(row.vehicle_id), fleet.showCarrier ? fleet.carrierName(row.carrier_id) : ''));
  const [viewingId, setViewingId] = useState<string | null>(null);
  const viewing = fleet.drivers.rows?.find(row => row.id === viewingId);
  const status = (row: Driver) => <Chip tone={!row.active ? 'grey' : row.data.on_duty ? 'blue' : 'green'}>{!row.active ? 'Inactive' : row.data.on_duty ? 'On duty' : 'Off duty'}</Chip>;
  return <>
    {credential && <CredentialCard value={credential} onDismiss={() => setCredential(null)} />}
    {viewing && !open && <Dialog size="md" onClose={() => setViewingId(null)} label={viewing.name}>
      <DialogHeader backLabel="All drivers" onClose={() => setViewingId(null)} title={<>{viewing.name}<span className="text-sm font-normal">{status(viewing)}</span></>}
        description={fleet.showCarrier ? fleet.carrierName(viewing.carrier_id) : undefined}>
        <FooterButton type="button" variant="outline" onClick={() => edit(viewing)}><Pencil /> Edit driver</FooterButton>
      </DialogHeader>
      <DialogBody>
        <section aria-label="Driver details" className="app-detail-panel">
          <Row label="Phone">{viewing.phone ? <a href={`tel:${viewing.phone}`} className="inline-flex items-center gap-1 text-app-accent hover:underline"><Phone className="h-3.5 w-3.5" aria-hidden="true" />{formatPhone(viewing.phone)}</a> : '—'}</Row>
          <Row label="Email">{viewing.email || '—'}</Row>
          <Row label="Truck">{unit(viewing.vehicle_id)}</Row>
          {fleet.showCarrier && <Row label="Carrier">{fleet.carrierName(viewing.carrier_id)}</Row>}
          <Row label="Home address">{viewing.address?.text || '—'}</Row>
        </section>
      </DialogBody>
    </Dialog>}
    {open && <FormDialog title={editing ? `Edit ${editing.name}` : 'Add driver'} description={editing ? 'Changes reach the driver app at once.' : 'The driver signs in to the Dispatra driver app with this email.'}
      formId="driver-form" submitLabel={editing ? 'Save changes' : 'Add driver'} saving={save.isPending} disabled={!address || (fleet.desk && !form.carrier_id)} onClose={close}>
      <form id="driver-form" key={editing?.id ?? 'new'} onSubmit={submit} className="app-detail-panel grid gap-4 md:grid-cols-2">
        <h2 className="app-section-title md:col-span-2">Driver</h2>
        {fleet.showCarrier && <div className="md:col-span-2"><Select label="Carrier" required value={form.carrier_id} onChange={carrier_id => setForm({ ...form, carrier_id, vehicle_id: '' })}>
          <option value="">Choose a carrier</option>{fleet.activeCarriers.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</Select></div>}
        <Field label="Full name" required value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} />
        <Field label="Phone" required value={form.phone} onChange={event => setForm({ ...form, phone: event.target.value })} />
        <Field label="Email" type="email" required value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} />
        <Select label="Truck" value={form.vehicle_id} onChange={vehicle_id => setForm({ ...form, vehicle_id })}>
          <option value="">No truck yet</option>{truckChoices.map(row => <option key={row.id} value={row.id}>{row.data.unit_number} · {row.plate}</option>)}</Select>
        <div className="md:col-span-2"><AddressInput label="Home address" initial={editing?.address} onChange={setAddress} /></div>
        {editing && <Select label="Status" value={form.active ? 'active' : 'inactive'} onChange={value => setForm({ ...form, active: value === 'active' })}><option value="active">Active</option><option value="inactive">Inactive: cannot sign in or get loads</option></Select>}
        <div className="md:col-span-2"><Notice error={save.error} /></div>
      </form>
    </FormDialog>}
    <Notice error={fleet.drivers.error} />
    {fleet.drivers.isPending ? <p role="status" className="text-sm text-app-muted">Loading drivers…</p>
      : !fleet.drivers.rows?.length ? <Empty>{fleet.desk ? 'No drivers yet. Add each driver to the carrier they drive for.' : 'No drivers yet. Add the drivers who drive your trucks.'}</Empty>
      : <div className="space-y-4"><Search label="Search drivers" value={query} onChange={setQuery} />
        <Table label="Drivers" onOpen={index => setViewingId(rows[index].id)} head={['Driver', ...(fleet.showCarrier ? ['Carrier'] : []), 'Phone', 'Email', 'Truck', 'Status', '']} rows={rows.map(row => [
          <span className="font-medium">{row.name}</span>, ...(fleet.showCarrier ? [fleet.carrierName(row.carrier_id)] : []), formatPhone(row.phone), row.email, unit(row.vehicle_id),
          status(row), <DetailsButton name={row.name} onClick={() => setViewingId(row.id)} />])} /></div>}
  </>;
}

const TRUCK = { unit_number: '', type_id: '', plate: '', province: '', payload: '', length: '', width: '', height: '', availability: 'AVAILABLE', reason: '', carrier_id: '' };
type Size = { payload_kg: number; length_cm: number; width_cm: number; height_cm: number } | null;
/** A vehicle type's own size, when the catalog gives one. */
function preset(data: { payload_kg?: unknown; length_cm?: unknown; width_cm?: unknown; height_cm?: unknown }): Size {
  const [payload_kg, length_cm, width_cm, height_cm] = [data.payload_kg, data.length_cm, data.width_cm, data.height_cm].map(Number);
  return payload_kg > 0 && length_cm > 0 && width_cm > 0 && height_cm > 0 ? { payload_kg, length_cm, width_cm, height_cm } : null;
}
const REGION_OPTIONS = [...Object.entries(CANADIAN_PROVINCES), ...Object.entries(US_STATES)].map(([code, name]) => ({ value: code, label: `${code} · ${name}` }));

/** The load a driver is on now, else their next booked one. */
function loadOf(jobs: Job[] | undefined, driverId?: string) {
  if (!jobs || !driverId) return undefined;
  const mine = jobs.filter(job => job.assignedDriverId === driverId && ['ASSIGNED', 'IN_PROGRESS'].includes(orderLifecycle(job)));
  return mine.find(job => orderLifecycle(job) === 'IN_PROGRESS') ?? mine.sort((a, b) => (a.scheduledTime ?? '').localeCompare(b.scheduledTime ?? ''))[0];
}
const city = (job: Job) => { const drop = [...(job.pricingInput?.stops ?? [])].reverse().find(stop => stop.type === 'DROPOFF'); return drop?.city ? [drop.city, drop.provinceCode].filter(Boolean).join(', ') : job.dropoffAddress; };

export function CarrierTrucks({ slug, adding, onDone, scope = { kind: 'carrier' }, jobs }: { slug: string; adding: boolean; onDone: () => void; scope?: FleetScope; jobs?: Job[] }) {
  const cache = useQueryClient();
  const fleet = useFleet(slug, scope, true);
  const blank = { ...TRUCK, carrier_id: fleet.fixedCarrier ?? '' };
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [form, setForm] = useState(blank);
  const [parking, setParking] = useState<Address | null>(null);
  const [query, setQuery] = useState('');
  const u = fleet.units;
  const showW = (kg: number) => String(Math.round(toDisplayWeight(kg, u)));
  const showD = (cm: number) => String(Math.round(toDisplayDimension(cm, u)));
  // Choosing a type fills in its size; the dispatcher only corrects what differs.
  const withSize = (base: typeof TRUCK, type_id: string) => {
    const size = fleet.types.data?.find(row => row.id === type_id)?.size;
    return size ? { ...base, type_id, payload: showW(size.payload_kg), length: showD(size.length_cm), width: showD(size.width_cm), height: showD(size.height_cm) } : { ...base, type_id };
  };
  const offered = fleet.types.data?.filter(row => row.offered) ?? [];
  const defaultType = (offered.find(row => /dry van/i.test(row.name)) ?? offered[0])?.id ?? '';
  const typeId = form.type_id || defaultType;
  const size = form.payload ? form : withSize(form, typeId);
  const open = adding || !!editing;
  const close = () => { setEditing(null); setForm(blank); setParking(null); onDone(); };
  const edit = (row: Vehicle) => { setEditing(row); setParking(row.data.parking_address ?? null); setForm({ unit_number: row.data.unit_number, type_id: row.type_id, plate: row.plate, province: row.province, payload: showW(Number(row.data.payload_kg)),
    length: showD(Number(row.data.length_cm)), width: showD(Number(row.data.width_cm)), height: showD(Number(row.data.height_cm)), availability: row.data.availability, reason: row.data.unavailable_reason ?? '', carrier_id: row.carrier_id ?? '' }); };
  const save = useMutation({
    mutationFn: () => fleet.saveTruck({ ...(editing?.data ?? {}), name: form.unit_number.trim(), unit_number: form.unit_number.trim(), type_id: typeId, plate: form.plate.trim().toUpperCase(), province: form.province,
      payload_kg: Math.round(fromDisplayWeight(Number(size.payload), u) * 100) / 100, length_cm: Math.round(fromDisplayDimension(Number(size.length), u)), width_cm: Math.round(fromDisplayDimension(Number(size.width), u)), height_cm: Math.round(fromDisplayDimension(Number(size.height), u)),
      parking_address: parking, availability: form.availability, unavailable_reason: form.availability === 'UNAVAILABLE' ? form.reason.trim() : '',
      ...(fleet.desk ? { carrier_id: form.carrier_id || null } : {}) } as never, editing ?? undefined),
    onSuccess: () => { cache.invalidateQueries({ queryKey: fleet.keys.trucks }); close(); },
  });
  const set = (key: keyof typeof TRUCK) => (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value });
  const driverRow = (id: string) => fleet.drivers.rows?.find(row => row.vehicle_id === id);
  const driverOf = (id: string) => driverRow(id)?.name ?? '—';
  const driverCell = (id: string) => { const driver = driverRow(id); return driver ? <><div>{driver.name}</div>{driver.phone && <a href={`tel:${driver.phone}`} className="inline-flex items-center gap-1 text-xs text-slate-500 hover:underline" aria-label={`Call ${driver.name}`}><Phone className="h-3 w-3" aria-hidden="true" />{formatPhone(driver.phone)}</a>}</> : <span className="text-slate-400">No driver</span>; };
  const statusCell = (row: Vehicle) => {
    if (row.data.availability === 'UNAVAILABLE') return <Chip tone="grey">Unavailable</Chip>;
    const load = loadOf(jobs, driverRow(row.id)?.id);
    if (!load) return <Chip tone="green">Available</Chip>;
    const moving = orderLifecycle(load) === 'IN_PROGRESS';
    return <div><Chip tone={moving ? 'blue' : 'amber'}>{moving ? 'On the road' : 'Booked'}</Chip><div className="mt-0.5 text-xs text-slate-500">{load.jobNumber} → {city(load)}</div></div>;
  };
  const typeName = (id: string) => fleet.types.data?.find(row => row.id === id)?.name ?? '—';
  const [viewingId, setViewingId] = useState<string | null>(null);
  const viewing = fleet.trucks.rows?.find(row => row.id === viewingId);
  const rows = (fleet.trucks.rows ?? []).filter(row => matches(query, row.data.unit_number, row.plate, typeName(row.type_id), driverOf(row.id), fleet.showCarrier ? fleet.carrierName(row.carrier_id) : ''));
  const dims = (row: Vehicle) => [row.data.length_cm, row.data.width_cm, row.data.height_cm].map(cm => Math.round(toDisplayDimension(Number(cm), u))).join(' × ') + ` ${u.dimensionUnit}`;
  const truckLoads = (row: Vehicle) => { const driver = driverRow(row.id); return driver ? (jobs ?? []).filter(job => job.assignedDriverId === driver.id).sort((a, b) => (b.scheduledTime ?? '').localeCompare(a.scheduledTime ?? '')) : []; };
  const shortDate = (job: Job) => job.scheduledTime ? new Date(job.scheduledTime).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '—';
  return <>
    {viewing && !open && (() => {
      const driver = driverRow(viewing.id), loads = truckLoads(viewing);
      const delivered = loads.filter(job => orderLifecycle(job) === 'COMPLETED').length;
      return <Dialog size="lg" onClose={() => setViewingId(null)} label={`Truck ${viewing.data.unit_number}`}>
        <DialogHeader backLabel="All trucks" onClose={() => setViewingId(null)} title={<>Truck {viewing.data.unit_number || viewing.number}<span className="text-sm font-normal">{statusCell(viewing)}</span></>}
          description={[typeName(viewing.type_id), fleet.showCarrier ? fleet.carrierName(viewing.carrier_id) : ''].filter(Boolean).join(' · ')}>
          <FooterButton type="button" variant="outline" onClick={() => edit(viewing)}><Pencil /> Edit truck</FooterButton>
        </DialogHeader>
        <DialogBody className="space-y-6">
          <dl className="app-list-summary" aria-label="Truck at a glance">
            <div><dt>Payload</dt><dd>{Math.round(toDisplayWeight(Number(viewing.data.payload_kg), u)).toLocaleString()} {u.weightUnit}</dd></div>
            <div><dt>Inside size</dt><dd className="!text-lg">{dims(viewing)}</dd></div>
            <div><dt>Loads</dt><dd>{loads.length}</dd></div>
            <div><dt>Delivered</dt><dd>{delivered}</dd></div>
          </dl>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <section aria-label="Truck details" className="app-detail-panel"><h2 className="mb-2 text-sm font-semibold">Truck</h2>
              <Row label="Unit number">{viewing.data.unit_number || viewing.number}</Row>
              <Row label="Type">{typeName(viewing.type_id)}</Row>
              <Row label="Plate">{viewing.plate} · {viewing.province}</Row>
              {fleet.showCarrier && <Row label="Carrier">{fleet.carrierName(viewing.carrier_id)}</Row>}
              <Row label="Parked at">{viewing.data.parking_address?.text || '—'}</Row>
              {viewing.data.availability === 'UNAVAILABLE' && <Row label="Why unavailable">{viewing.data.unavailable_reason || '—'}</Row>}
            </section>
            <section aria-label="Driver" className="app-detail-panel"><h2 className="mb-2 text-sm font-semibold">Driver</h2>
              {driver ? <>
                <Row label="Name">{driver.name}</Row>
                <Row label="Phone">{driver.phone ? <a href={`tel:${driver.phone}`} className="inline-flex items-center gap-1 text-app-accent hover:underline"><Phone className="h-3.5 w-3.5" aria-hidden="true" />{formatPhone(driver.phone)}</a> : '—'}</Row>
                <Row label="Email">{driver.email || '—'}</Row>
              </> : <p className="py-3 text-sm text-app-muted">No driver drives this truck yet. Pick the truck on a driver to link them.</p>}
            </section>
          </div>
          <section aria-label="Truck loads"><h2 className="mb-3 text-sm font-semibold">Loads</h2>
            {loads.length ? <Table label="Truck loads" head={['Load', 'Delivery', 'Pickup date', 'Status']} rows={loads.map(job => [
              <span className="font-medium">{job.jobNumber}</span>, city(job), shortDate(job), <OrderStatusBadge order={job} />])} />
              : <p className="py-6 text-center text-sm text-app-muted">No loads for this truck yet.</p>}
          </section>
        </DialogBody>
      </Dialog>;
    })()}
    {open && <FormDialog title={editing ? `Edit truck ${editing.data.unit_number}` : 'Add truck'} description="Loads are matched to the size and type of each truck."
      formId="truck-form" submitLabel={editing ? 'Save changes' : 'Add truck'} saving={save.isPending} disabled={!parking || !form.province || (fleet.desk && !form.carrier_id) || (form.availability === 'UNAVAILABLE' && !form.reason.trim())} onClose={close}>
      <form id="truck-form" key={editing?.id ?? 'new'} onSubmit={event => { event.preventDefault(); if (parking) save.mutate(); }} className="space-y-4">
        <section aria-label="Truck" className="app-detail-panel grid gap-4 md:grid-cols-2"><h2 className="app-section-title md:col-span-2">Truck</h2>
        {fleet.showCarrier && <div className="md:col-span-2"><Select label="Carrier" required value={form.carrier_id} onChange={carrier_id => setForm({ ...form, carrier_id })}>
          <option value="">Choose a carrier</option>{fleet.activeCarriers.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</Select></div>}
        <Field label="Unit number" required value={form.unit_number} onChange={set('unit_number')} />
        <Select label="Type" required value={typeId} onChange={type_id => setForm(withSize(form, type_id))}>{fleet.types.data?.filter(row => row.offered || row.id === typeId).map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</Select>
        <Field label="Plate" required value={form.plate} onChange={set('plate')} />
        <Select label="Province or state" required value={form.province} onChange={province => setForm({ ...form, province })}><option value="">Choose…</option>{REGION_OPTIONS.map(row => <option key={row.value} value={row.value}>{row.label}</option>)}</Select>
        </section>
        <section aria-label="Size and payload" className="app-detail-panel grid gap-4 md:grid-cols-2"><h2 className="app-section-title md:col-span-2">Size and payload</h2>
        <Field label={`Payload (${u.weightUnit})`} type="number" min={1} required value={size.payload} onChange={event => setForm({ ...size, payload: event.target.value })} />
        <Field label={`Inside length (${u.dimensionUnit})`} type="number" min={1} required value={size.length} onChange={event => setForm({ ...size, length: event.target.value })} />
        <Field label={`Inside width (${u.dimensionUnit})`} type="number" min={1} required value={size.width} onChange={event => setForm({ ...size, width: event.target.value })} />
        <Field label={`Inside height (${u.dimensionUnit})`} type="number" min={1} required value={size.height} onChange={event => setForm({ ...size, height: event.target.value })} />
        </section>
        <section aria-label={editing ? "Parking and availability" : "Parking"} className="app-detail-panel grid gap-4 md:grid-cols-2"><h2 className="app-section-title md:col-span-2">{editing ? "Parking and availability" : "Parking"}</h2>
        <div className="md:col-span-2"><AddressInput label="Parking address" initial={editing?.data.parking_address} onChange={value => { setParking(value); if (value?.province && !form.province) setForm(current => ({ ...current, province: value.province })); }} /></div>
        {editing && <Select label="Availability" value={form.availability} onChange={availability => setForm({ ...form, availability })}><option value="AVAILABLE">Available for loads</option><option value="UNAVAILABLE">Unavailable: no loads offered</option></Select>}
        {editing && form.availability === 'UNAVAILABLE' && <Field label="Why unavailable" required value={form.reason} onChange={set('reason')} placeholder="In the shop, driver on leave…" />}
        </section>
        <Notice error={save.error ?? fleet.types.error} />
      </form>
    </FormDialog>}
    <Notice error={fleet.trucks.error} />
    {fleet.trucks.isPending ? <p role="status" className="text-sm text-app-muted">Loading trucks…</p>
      : !fleet.trucks.rows?.length ? <Empty>{fleet.desk ? 'No trucks yet. Add each truck to the carrier that owns it.' : 'No trucks yet. Add each truck you want loads for.'}</Empty>
      : <div className="space-y-4"><Search label="Search trucks" value={query} onChange={setQuery} />
        <Table label="Trucks" onOpen={index => setViewingId(rows[index].id)} head={['Truck', ...(fleet.showCarrier ? ['Carrier'] : []), 'Type', 'Plate', 'Payload', 'Driver', 'Status', '']} rows={rows.map(row => [
          <span className="font-medium">{row.data.unit_number || row.number}</span>, ...(fleet.showCarrier ? [fleet.carrierName(row.carrier_id)] : []), typeName(row.type_id), `${row.plate} · ${row.province}`, `${Math.round(toDisplayWeight(Number(row.data.payload_kg), fleet.units)).toLocaleString()} ${fleet.units.weightUnit}`, driverCell(row.id),
          statusCell(row),
          <DetailsButton name={`truck ${row.data.unit_number || row.number}`} onClick={() => setViewingId(row.id)} />])} /></div>}
  </>;
}
