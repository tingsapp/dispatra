import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { components } from '../src/portal/schema';
import { assignableRoute } from '../src/operations/assignment';

type Route = components['schemas']['RouteView'];
const route = (status: Route['status'], driver_id = 'driver-1', vehicle_id = 'vehicle-1'): Route =>
  ({ id: 'route-1', driver_id, vehicle_id, status, version: 2, locked: false } as Route);

test('an existing planned route is selected for an additional order', () => {
  const planned = route('PLANNED');
  assert.equal(assignableRoute([route('COMPLETED'), planned], 'driver-1', 'vehicle-1'), planned);
});

test('an in-progress route cannot accept another order', () => {
  assert.throws(() => assignableRoute([route('IN_PROGRESS')], 'driver-1', 'vehicle-1'), /update the app before work is added/);
});

test('a vehicle attached to a different active route cannot be reused', () => {
  assert.throws(() => assignableRoute([route('PLANNED', 'driver-2')], 'driver-1', 'vehicle-1'), /another active route/);
});

test('closed orders cannot be unassigned, and only unassigned ones request assignment', async () => {
  const { changeAssignment, assignToDriver } = await import('../src/operations/assignment');
  const { operations, allOperations } = await import('../src/operations/api');
  const originals = { unassign: operations.unassignOrder, assign: operations.assignOrder, routes: allOperations.routes };
  let calls = 0;
  operations.unassignOrder = async () => { calls++; throw new Error('Unexpected unassign'); };
  operations.assignOrder = async () => { calls++; throw new Error('Unexpected assignment'); };
  allOperations.routes = async () => { calls++; return []; };
  try {
    for (const status of ['COMPLETED', 'CANCELLED'] as const) {
      const order = { id: 'order-1', status } as components['schemas']['OrderView'];
      await assert.rejects(changeAssignment('acme', order, 'driver-2', 'vehicle-2', route('PLANNED')), /unavailable/);
      await assert.rejects(changeAssignment('acme', order, null, null, route('PLANNED')), /unavailable/);
    }
    for (const status of ['IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const)
      await assert.rejects(assignToDriver('acme', { id: 'order-1', status } as components['schemas']['OrderView'], 'driver-2', 'vehicle-2'), /Only unassigned/);
    assert.equal(calls, 0);
  } finally { operations.unassignOrder = originals.unassign; operations.assignOrder = originals.assign; allOperations.routes = originals.routes; }
});

test('unassigning takes only this order off its planned route without requesting a new assignment', async () => {
  const { changeAssignment } = await import('../src/operations/assignment');
  const { operations } = await import('../src/operations/api');
  const originals = { unassign: operations.unassignOrder, assign: operations.assignOrder };
  const calls: string[] = [];
  operations.unassignOrder = (async (_slug: string, order: components['schemas']['OrderView']) => { calls.push(`unassign:${order.id}`); return {}; }) as typeof operations.unassignOrder;
  operations.assignOrder = async () => { calls.push('assign'); throw new Error('Unexpected assignment'); };
  try {
    const order = { id: 'order-1', status: 'ASSIGNED', route_id: 'route-1', booking: {} } as components['schemas']['OrderView'];
    await changeAssignment('acme', order, null, null, route('PLANNED'));
    assert.deepEqual(calls, ['unassign:order-1']);
    await assert.rejects(changeAssignment('acme', order, null, null, { ...route('PLANNED'), locked: true }), /unlocked planned route/);
    await assert.rejects(changeAssignment('acme', { ...order, status: 'NEW', route_id: null }, null, null), /already unassigned/);
    assert.deepEqual(calls, ['unassign:order-1']);
  } finally { operations.unassignOrder = originals.unassign; operations.assignOrder = originals.assign; }
});

test('an order not yet picked up leaves a route underway; a picked-up one is refused', async () => {
  const { changeAssignment, PICKED_UP } = await import('../src/operations/assignment');
  const { operations } = await import('../src/operations/api');
  const original = operations.unassignOrder;
  const calls: string[] = [];
  operations.unassignOrder = (async (_slug: string, order: components['schemas']['OrderView']) => { calls.push(`unassign:${order.id}`); return {}; }) as typeof operations.unassignOrder;
  try {
    const order = { id: 'order-1', status: 'IN_PROGRESS', route_id: 'route-1', booking: {}, facts: { stops: [{ id: 'pickup' }, { id: 'drop' }] } } as unknown as components['schemas']['OrderView'];
    const live = (status: string) => ({ ...route('IN_PROGRESS'), stops: [{ stop_id: 'other', status: 'COMPLETED' }, { stop_id: 'pickup', status }] } as unknown as Route);
    await changeAssignment('acme', order, null, null, live('PENDING'));
    assert.deepEqual(calls, ['unassign:order-1']);
    await assert.rejects(changeAssignment('acme', order, null, null, live('COMPLETED')), new RegExp(PICKED_UP.slice(0, 30)));
    assert.deepEqual(calls, ['unassign:order-1']);
  } finally { operations.unassignOrder = original; }
});

test('a move the new driver cannot take is refused first; one that fails after unassign goes back to the old driver', async () => {
  const { changeAssignment } = await import('../src/operations/assignment');
  const { operations, allOperations } = await import('../src/operations/api');
  const originals = { unassign: operations.unassignOrder, assign: operations.assignOrder, get: operations.getOrder, routes: allOperations.routes };
  const calls: string[] = [];
  const order = { id: 'order-1', number: 'DDO-1', status: 'ASSIGNED', route_id: 'route-1', booking: {} } as components['schemas']['OrderView'];
  let routes: Route[] = [];
  operations.unassignOrder = (async () => { calls.push('unassign'); return {}; }) as unknown as typeof operations.unassignOrder;
  operations.getOrder = (async () => ({ ...order, status: 'NEW', route_id: null })) as typeof operations.getOrder;
  operations.assignOrder = (async (_slug: string, _order: unknown, driverId: string) => { calls.push(`assign:${driverId}`); if (driverId === 'driver-2') throw new Error('Vehicle is full.'); return {}; }) as unknown as typeof operations.assignOrder;
  allOperations.routes = async () => routes;
  try {
    routes = [route('PLANNED'), { ...route('PLANNED', 'driver-3', 'vehicle-2'), id: 'route-2' }];
    await assert.rejects(changeAssignment('acme', order, 'driver-2', 'vehicle-2', route('PLANNED')), /another active route/);
    assert.deepEqual(calls, []);
    routes = [route('PLANNED')];
    await assert.rejects(changeAssignment('acme', order, 'driver-2', 'vehicle-2', route('PLANNED')), /DDO-1 stays with its driver; .*Vehicle is full/);
    assert.deepEqual(calls, ['unassign', 'assign:driver-2', 'assign:driver-1']);
  } finally { operations.unassignOrder = originals.unassign; operations.assignOrder = originals.assign; operations.getOrder = originals.get; allOperations.routes = originals.routes; }
});

test('the confirmation says how many orders stay on the driver’s route', async () => {
  const { keptOnRoute } = await import('../src/operations/assignment');
  assert.equal(keptOnRoute(1), '');
  assert.equal(keptOnRoute(2), ' The driver keeps the other order on the route.');
  assert.equal(keptOnRoute(4), ' The driver keeps the other 3 orders on the route.');
});
