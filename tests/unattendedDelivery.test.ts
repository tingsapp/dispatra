import assert from 'node:assert/strict';
import { test } from 'node:test';
import { draftToInput, inputToBooking, orderToInput } from '../src/operations/orderAdapters';
import type { Order } from '../src/operations/api';

const pickup = '11111111-1111-4111-8111-111111111111', dropoff = '22222222-2222-4222-8222-222222222222', item = '33333333-3333-4333-8333-333333333333';
const warehouse = { text: '123 Main Street, Vancouver, BC V5Y 1V4, Canada', city: 'Vancouver', province: 'BC', postal_code: 'V5Y 1V4', country: 'CA', latitude: 49.26, longitude: -123.11 };
const input = draftToInput({ shipper_id: 'shipper-1', service_id: 'service-1', vehicle_type_id: null, scheduled_at: '2026-10-06T09:00:00-07:00', external_reference: '',
  stops: [{ id: pickup, kind: 'PICKUP', address: warehouse }, { id: dropoff, kind: 'DROPOFF', address: { ...warehouse, text: '500 Granville Street, Vancouver, BC V6C 1W6, Canada', postal_code: 'V6C 1W6' } }],
  items: [{ id: item, pickup_id: pickup, delivery_id: dropoff, quantity: 1, weight_kg: '5', length_cm: '30', width_cm: '20', height_cm: '10', pallets: 0, fragile: false, dangerous_goods: false, description: '' }] });

test('a drop-off marked for unattended delivery is booked with unattended_allowed', () => {
  const allowed = { ...input, stops: input.stops.map(stop => ({ ...stop, unattendedAllowed: true })) };
  const stops = inputToBooking(allowed).stops;
  assert.equal(stops.find(stop => stop.kind === 'DROPOFF')!.unattended_allowed, true);
  // Only a drop-off can be left unattended.
  assert.equal(stops.find(stop => stop.kind === 'PICKUP')!.unattended_allowed, false);
  assert.equal(inputToBooking(input).stops.find(stop => stop.kind === 'DROPOFF')!.unattended_allowed, false);
});

test('editing an order keeps its unattended and photo rules', () => {
  const booked = inputToBooking({ ...input, stops: input.stops.map(stop => stop.type === 'DROPOFF' ? { ...stop, unattendedAllowed: true, podRequirement: 'PHOTO' as const } : stop) });
  const order = { shipper_id: 'shipper-1', billing_shipper_id: 'shipper-1', service_id: 'service-1', scheduled_at: booked.scheduled_at, source: 'DISPATCHER',
    facts: { ...booked, adjustments: [], accessorials: booked.accessorials ?? [] }, booking: {}, pricing: { stage: 'PRICED' } } as unknown as Order;
  const again = inputToBooking(orderToInput(order)).stops.find(stop => stop.kind === 'DROPOFF')!;
  assert.equal(again.unattended_allowed, true);
  assert.equal(again.photo_required, true);
});
