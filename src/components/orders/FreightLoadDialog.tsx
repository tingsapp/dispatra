import { useState } from 'react';
import { Dialog, DialogFooter, DialogHeader } from '../ui/Dialog';
import { Button } from '../ui/button';
import { Select } from '../ui/Select';
import { AddressAutocomplete, type SelectedAddress } from '../ui/AddressAutocomplete';
import { DateTimePicker } from '../ui/DateTimePicker';
import { operations, type Booking, type CatalogItem, type Order, type Shipper } from '../../operations/api';
import { streetAddress } from '../../operations/adapters';
import { bookingInstant } from '../../operations/time';
import type { Job } from '../../types';
import { brokerKey, type BrokerRow } from '../../freight/brokers';

type Place = { text: string; selected?: SelectedAddress };
const placeOf = (stop?: NonNullable<Job['bookingFacts']>['stops'][number]): Place => stop ? { text: stop.address.text, selected: {
  latitude: stop.address.latitude ?? null, longitude: stop.address.longitude ?? null, city: stop.address.city, province: stop.address.province,
  postalCode: stop.address.postal_code, country: stop.address.country } as SelectedAddress } : { text: '' };
const placed = (place: Place) => place.selected?.latitude != null && place.selected?.longitude != null;
const label = 'block text-xs font-medium text-slate-700 mb-1';

/**
 * New or edited freight load, entered from the broker's rate con: carrier, broker, the broker's load number,
 * the agreed rate, equipment, and the pickup and delivery appointments. The API prices it at the agreed rate.
 */
export function FreightLoadDialog({ slug, timeZone, carriers, vehicleTypes, knownBrokers = [], job, onClose, onSaved }: {
  slug: string; timeZone: string; carriers: Shipper[]; vehicleTypes: CatalogItem[]; knownBrokers?: BrokerRow[]; job?: Job | null;
  onClose: () => void; onSaved: (order: Order, created: boolean) => void;
}) {
  const facts = job?.bookingFacts;
  const pickupStop = facts?.stops.find(stop => stop.kind === 'PICKUP');
  const dropStop = [...(facts?.stops ?? [])].reverse().find(stop => stop.kind === 'DROPOFF');
  const [carrierId, setCarrierId] = useState(facts?.shipper_id ?? '');
  const [broker, setBroker] = useState({ name: facts?.broker?.name ?? '', contact: facts?.broker?.contact ?? '', phone: facts?.broker?.phone ?? '', email: facts?.broker?.email ?? '' });
  const [reference, setReference] = useState(facts?.external_reference ?? '');
  const [rate, setRate] = useState(facts?.imported_total != null ? String(Number(facts.imported_total)) : '');
  const [equipmentId, setEquipmentId] = useState(facts?.vehicle_type_id ?? '');
  const [weight, setWeight] = useState(facts?.items[0]?.weight_kg != null ? String(Number(facts.items[0].weight_kg)) : '');
  const [pickup, setPickup] = useState<Place>(placeOf(pickupStop));
  const [pickupAt, setPickupAt] = useState(pickupStop?.window_start ?? facts?.scheduled_at ?? '');
  const [drop, setDrop] = useState<Place>(placeOf(dropStop));
  const [deliverBy, setDeliverBy] = useState(dropStop?.window_end ?? '');
  const [notes, setNotes] = useState(facts?.internal_notes ?? '');
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const activeCarriers = carriers.filter(row => !row.archived_at && !['Inactive', 'On Hold', 'INACTIVE', 'ON_HOLD'].includes(row.status));
  const equipment = vehicleTypes.filter(row => row.kind === 'VEHICLE_TYPE' && row.active !== false);

  // Picking a broker you have booked before reuses its spelling and fills the contact fields left empty.
  const typeBroker = (name: string) => {
    const known = knownBrokers.find(row => brokerKey(row.name) === brokerKey(name));
    setBroker(current => known && name === known.name ? { name, contact: current.contact || known.contact, phone: current.phone || known.phone, email: current.email || known.email } : { ...current, name });
  };
  const check = () => [
    !carrierId && 'Choose the carrier hauling this load.',
    !broker.name.trim() && 'Enter the broker.',
    !reference.trim() && "Enter the broker's load number.",
    !(Number(rate) > 0) && 'Enter the rate agreed with the broker.',
    !equipmentId && 'Choose the equipment.',
    weight.trim() && !(Number(weight) > 0) && 'Enter the weight in kilograms, or leave it empty.',
    !placed(pickup) && 'Choose the pickup address from the suggestions.',
    !pickupAt && 'Choose the pickup appointment.',
    !placed(drop) && 'Choose the delivery address from the suggestions.',
    deliverBy && pickupAt && bookingInstant(deliverBy, timeZone) <= bookingInstant(pickupAt, timeZone) && 'The delivery appointment must be after pickup.',
  ].filter((message): message is string => !!message);

  const save = async () => {
    const problems = check();
    setErrors(problems);
    if (problems.length) return;
    const pickupId = pickupStop?.id ?? crypto.randomUUID(), dropId = dropStop?.id ?? crypto.randomUUID();
    const stop = (id: string, kind: 'PICKUP' | 'DROPOFF', place: Place, previous?: typeof pickupStop) => ({
      ...(previous ?? {}), id, kind, address: streetAddress(place.text, previous?.address, place.selected),
      window_start: kind === 'PICKUP' ? bookingInstant(pickupAt, timeZone) : null,
      window_end: kind === 'DROPOFF' && deliverBy ? bookingInstant(deliverBy, timeZone) : null,
    });
    const item = facts?.items[0];
    const booking = {
      ...(facts ?? {}),
      shipper_id: carrierId, billing_shipper_id: carrierId, load_size: 'FTL', vehicle_type_id: equipmentId,
      scheduled_at: bookingInstant(pickupAt, timeZone),
      stops: [stop(pickupId, 'PICKUP', pickup, pickupStop), stop(dropId, 'DROPOFF', drop, dropStop)],
      items: [{ ...(item ?? {}), id: item?.id ?? crypto.randomUUID(), pickup_id: pickupId, delivery_id: dropId, quantity: 1,
        weight_kg: weight.trim() ? weight.trim() : null, length_cm: null, width_cm: null, height_cm: null }],
      internal_notes: notes.trim(), imported_total: rate.trim(), imported_tax: '0', external_reference: reference.trim(),
      broker: { name: knownBrokers.find(row => brokerKey(row.name) === brokerKey(broker.name))?.name ?? broker.name.trim(), contact: broker.contact.trim(), phone: broker.phone.trim(), email: broker.email.trim() },
    } as Booking;
    setSaving(true);
    try {
      const saved = job ? await operations.updateOrder(slug, { id: job.id, version: job.version ?? 1 } as Order, booking) : await operations.createOrder(slug, booking);
      onSaved(saved, !job);
    } catch (error) {
      setErrors([error instanceof Error ? error.message : 'Could not save the load.']);
    } finally { setSaving(false); }
  };

  return <Dialog onClose={onClose} size="md" label={job ? `Edit load ${job.jobNumber}` : 'New load'}>
    <DialogHeader onClose={onClose} backLabel={job ? 'Back' : 'All loads'} title={job ? `Edit load ${job.jobNumber}` : 'New load'} description="Copy the details from the broker's rate con. The load is billed at the agreed rate." />
    <form className="app-dialog-body space-y-4 overflow-y-auto p-6 text-sm" onSubmit={event => { event.preventDefault(); void save(); }} noValidate>
      <section className="app-detail-panel grid gap-4 sm:grid-cols-2" aria-label="Carrier and broker">
        <h2 className="app-section-title sm:col-span-2">Carrier and broker</h2>
        <div className="sm:col-span-2"><label className={label} id="load-carrier">Carrier</label>
          <Select className="w-full" aria-label="Carrier" value={carrierId} onValueChange={setCarrierId} placeholder="Choose a carrier…" options={activeCarriers.map(row => ({ value: row.id, label: row.name }))} /></div>
        <div><label className={label} htmlFor="load-broker">Broker</label><input id="load-broker" className="app-input w-full" list="load-broker-names" autoComplete="off" value={broker.name} onChange={event => typeBroker(event.target.value)} placeholder="Northline Logistics" />
          <datalist id="load-broker-names">{knownBrokers.map(row => <option key={row.key} value={row.name} />)}</datalist></div>
        <div><label className={label} htmlFor="load-reference">Broker's load number</label><input id="load-reference" className="app-input w-full" value={reference} onChange={event => setReference(event.target.value)} placeholder="Load or PO number on the rate con" /></div>
        <div><label className={label} htmlFor="load-contact">Broker contact <span className="font-normal text-slate-400">(optional)</span></label><input id="load-contact" className="app-input w-full" value={broker.contact} onChange={event => setBroker({ ...broker, contact: event.target.value })} /></div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className={label} htmlFor="load-broker-phone">Phone</label><input id="load-broker-phone" type="tel" className="app-input w-full" value={broker.phone} onChange={event => setBroker({ ...broker, phone: event.target.value })} /></div>
          <div><label className={label} htmlFor="load-broker-email">Email</label><input id="load-broker-email" type="email" className="app-input w-full" value={broker.email} onChange={event => setBroker({ ...broker, email: event.target.value })} /></div>
        </div>
      </section>
      <section className="app-detail-panel grid gap-4 sm:grid-cols-3" aria-label="Load">
        <h2 className="app-section-title sm:col-span-3">Load</h2>
        <div><label className={label} htmlFor="load-rate">Agreed rate (CAD)</label><input id="load-rate" inputMode="decimal" className="app-input w-full" value={rate} onChange={event => setRate(event.target.value.replace(/[^\d.]/g, ''))} placeholder="1620" /></div>
        <div><label className={label} id="load-equipment">Equipment</label>
          <Select className="w-full" aria-label="Equipment" value={equipmentId} onValueChange={setEquipmentId} placeholder="Choose…" options={equipment.map(row => ({ value: row.id, label: String(row.data.name ?? row.code) }))} /></div>
        <div><label className={label} htmlFor="load-weight">Weight (kg)</label><input id="load-weight" inputMode="decimal" className="app-input w-full" value={weight} onChange={event => setWeight(event.target.value.replace(/[^\d.]/g, ''))} placeholder="18000" /></div>
      </section>
      <section className="app-detail-panel grid gap-4 sm:grid-cols-2" aria-label="Pickup and delivery">
        <h2 className="app-section-title sm:col-span-2">Pickup and delivery</h2>
        <div className="space-y-2"><label className={label} htmlFor="load-pickup">Pickup</label>
          <AddressAutocomplete id="load-pickup" value={pickup.text} includeCoordinates placeholder="Shipper address" onChange={(text, selected) => setPickup({ text, selected })} />
          <DateTimePicker aria-label="Pickup appointment" value={pickupAt} onValueChange={setPickupAt} timeZone={timeZone} datePlaceholder="Date" /></div>
        <div className="space-y-2"><label className={label} htmlFor="load-delivery">Delivery</label>
          <AddressAutocomplete id="load-delivery" value={drop.text} includeCoordinates placeholder="Receiver address" onChange={(text, selected) => setDrop({ text, selected })} />
          <DateTimePicker aria-label="Delivery appointment" value={deliverBy} onValueChange={setDeliverBy} timeZone={timeZone} datePlaceholder="Date" after={pickupAt || undefined} /></div>
      </section>
      <section className="app-detail-panel" aria-label="Notes for the driver">
        <div><label className={label} htmlFor="load-notes">Notes for the driver <span className="font-normal text-slate-400">(optional)</span></label>
          <textarea id="load-notes" rows={2} className="app-input w-full" value={notes} onChange={event => setNotes(event.target.value)} placeholder="Dock hours, PU number, lumper, tracking app…" /></div>
      </section>
      {errors.length > 0 && <ul role="alert" className="space-y-1 rounded-xl bg-rose-50 px-4 py-3 text-rose-700">{errors.map(message => <li key={message}>{message}</li>)}</ul>}
    </form>
    <DialogFooter>
      <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
      <Button type="button" loading={saving} onClick={() => { void save(); }}>{job ? 'Save load' : 'Create load'}</Button>
    </DialogFooter>
  </Dialog>;
}
