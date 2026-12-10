import assert from 'node:assert/strict';
import { test } from 'node:test';
import { draftToInput, driverNote, inputToBooking, orderToInput, withDriverNote } from '../src/operations/orderAdapters';
import type { Order } from '../src/operations/api';

const pickup = '11111111-1111-4111-8111-111111111111', dropoff = '22222222-2222-4222-8222-222222222222', item = '33333333-3333-4333-8333-333333333333';
const warehouse = { text: '123 Main Street, Vancouver, BC V5Y 1V4, Canada', city: 'Vancouver', province: 'BC', postal_code: 'V5Y 1V4', country: 'CA', latitude: 49.26, longitude: -123.11 };
const input = draftToInput({ shipper_id: 'shipper-1', service_id: 'service-1', vehicle_type_id: null, scheduled_at: '2026-10-06T09:00:00-07:00', external_reference: '',
  stops: [{ id: pickup, kind: 'PICKUP', address: warehouse }, { id: dropoff, kind: 'DROPOFF', address: { ...warehouse, text: '500 Granville Street, Vancouver, BC V6C 1W6, Canada', postal_code: 'V6C 1W6' } }],
  items: [{ id: item, pickup_id: pickup, delivery_id: dropoff, quantity: 1, weight_kg: '5', length_cm: '30', width_cm: '20', height_cm: '10', pallets: 0, fragile: false, dangerous_goods: false, description: '' }] });

test('every drop-off is booked as allowed to be left unattended, never a pickup', () => {
  const stops = inputToBooking(input).stops;
  assert.equal(stops.find(stop => stop.kind === 'DROPOFF')!.unattended_allowed, true);
  assert.equal(stops.find(stop => stop.kind === 'PICKUP')!.unattended_allowed, false);
});

test('editing an order keeps its photo rule and unattended permission', () => {
  const booked = inputToBooking({ ...input, stops: input.stops.map(stop => stop.type === 'DROPOFF' ? { ...stop, podRequirement: 'PHOTO' as const } : stop) });
  const order = { shipper_id: 'shipper-1', billing_shipper_id: 'shipper-1', service_id: 'service-1', scheduled_at: booked.scheduled_at, source: 'DISPATCHER',
    facts: { ...booked, adjustments: [], accessorials: booked.accessorials ?? [] }, booking: {}, pricing: { stage: 'PRICED' } } as unknown as Order;
  const again = inputToBooking(orderToInput(order)).stops.find(stop => stop.kind === 'DROPOFF')!;
  assert.equal(again.unattended_allowed, true);
  assert.equal(again.photo_required, true);
});

test('the order form has no unattended delivery checkbox', async () => {
  const source = await import('node:fs').then(fs => fs.readFileSync(new URL('../src/components/pricing/OrderPricingForm.tsx', import.meta.url), 'utf8'));
  assert.doesNotMatch(source, /unattended/i);
});

test('a pickup is booked with its ready time only, and stop minutes are left to the company', () => {
  const timed = { ...input, stops: input.stops.map(stop => ({ ...stop, windowStart: '2026-12-10T11:00', windowEnd: '2026-11-20T13:00', handlingMinutes: 45 })) };
  const [pickupStop, dropStop] = inputToBooking(timed, '', 'America/Vancouver').stops;
  assert.equal(pickupStop.window_end, null);
  assert.ok(dropStop.window_end);
  assert.ok(!('service_minutes' in pickupStop) && !('service_minutes' in dropStop));
  const saved = { shipper_id: 'shipper-1', billing_shipper_id: 'shipper-1', service_id: 'service-1', scheduled_at: '2026-11-20T19:00:00Z', source: 'EMAIL',
    facts: { ...inputToBooking(input), adjustments: [], accessorials: [], stops: inputToBooking(input).stops.map(stop => ({ ...stop, window_start: '2026-11-20T19:00:00Z', window_end: '2026-11-20T21:00:00Z' })) },
    booking: {}, pricing: { stage: 'PRICED' } } as unknown as Order;
  const [reopenedPickup, reopenedDrop] = orderToInput(saved).stops;
  assert.equal(reopenedPickup.windowEnd, undefined);
  assert.equal(reopenedDrop.windowEnd, '2026-11-20T21:00:00Z');
});

test('the order has one note for the driver: saved order and stop notes merge once each, and saving puts it on every stop', () => {
  const stops = [{ instructions: 'Dock 3' }, { instructions: ' Dock 3 ' }, { instructions: 'Back door' }, { instructions: '' }];
  assert.equal(driverNote('Call on arrival', stops), 'Call on arrival\nDock 3\nBack door');
  assert.equal(driverNote(null, []), '');
  const booked = inputToBooking(withDriverNote(input, ' Ring twice '), '');
  assert.deepEqual(booked.stops.map(stop => stop.instructions), ['Ring twice', 'Ring twice']);
  assert.equal(booked.internal_notes, '');
});

test('Qty is the pallet count: a palletized piece books one pallet, any other none', () => {
  const pallets = (handlingUnit?: 'PALLET') => inputToBooking({ ...input, packages: input.packages.map(p => ({ ...p, quantity: 3, handlingUnit })) }).items[0].pallets;
  assert.deepEqual([pallets('PALLET'), pallets()], [1, 0]);
});
