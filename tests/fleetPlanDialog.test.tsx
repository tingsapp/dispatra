import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import React from 'react';
import { INITIAL_JOBS } from './fixtures/mockData';
import type { Job } from '../src/types';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/acme', pretendToBeVisual: true });
for (const name of ['window','document','navigator','HTMLElement','HTMLInputElement','Element','Node','Event','CustomEvent','MutationObserver','ResizeObserver','getComputedStyle','localStorage','location','history']) Object.defineProperty(globalThis,name,{configurable:true,writable:true,value:dom.window[name as keyof Window]});
const { render, screen, cleanup, within, waitFor } = await import('@testing-library/react');
const { default: userEvent } = await import('@testing-library/user-event');
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
const { operations } = await import('../src/operations/api');
const { FleetPlanDialog } = await import('../src/components/monitor/FleetPlanDialog');
const { TodaysPlan } = await import('../src/components/monitor/TodaysPlan');
afterEach(() => cleanup());

const candidate = (id: string, name: string) => ({ driver_id: id, driver_name: name, driver_number: `D-${id}`, vehicle_id: `v-${id}`, vehicle_name: 'Van', route_id: null,
  planned_at: '2026-10-06T16:00:00Z', first_arrival: '2026-10-06T16:00:00Z', score: 12, reason: `${name} is closest`, facts: ['Closest'], metrics: {} });
const decision = (id: string, order: string, candidates: object[], excluded: object[] = []) => ({ id, version: 1, order_id: order, order_version: 1, mode: 'MANUAL', status: candidates.length ? 'SUGGESTED' : 'NO_CANDIDATE',
  ranked_by: 'RULES', summary: '', candidates, excluded, driver_id: null, decided_by: 'u1', error_code: null, created_at: '2026-10-06T15:00:00Z' });
const plan = [decision('d1', 'o1', [candidate('a', 'Dana')]), decision('d2', 'o2', [candidate('b', 'Omar')]), decision('d3', 'o3', [candidate('a', 'Dana')]),
  decision('d4', 'o4', [], [{ driver_id: 'c', driver_name: 'Nia', driver_number: 'D-c', reason: 'Driver must be On Duty before assignment.' }])];
const numbers: Record<string, string> = { o1: 'ACO-1', o2: 'ACO-2', o3: 'ACO-3', o4: 'ACO-4' };
const mount = (onFinished: (assigned: number, failed: number) => void) => render(React.createElement(QueryClientProvider, { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
  React.createElement(FleetPlanDialog, { slug: 'acme', orderNumber: id => numbers[id], onClose: () => {}, onFinished })));

test('approves kept rows in plan order, records a failure on its row and continues', async () => {
  const approvals: string[] = [];
  Object.assign(operations, { dispatchPlan: async () => plan, approveDispatch: async (_slug: string, row: { id: string }, driverId: string) => {
    approvals.push(`${row.id}:${driverId}`);
    if (row.id === 'd1') throw new Error('Vehicle is already on another route.');
    return {};
  } });
  const results: [number, number][] = [];
  mount((assigned, failed) => { results.push([assigned, failed]); });
  const list = await screen.findByRole('list', { name: 'Proposed assignments' });
  assert.ok(within(list).getByText('No driver can take this order'));
  assert.ok(within(list).getByText(/Driver must be On Duty before assignment\./));
  assert.equal(within(list).queryByRole('switch', { name: /ACO-4/ }), null);
  const user = userEvent.setup({ document });
  await user.click(screen.getByRole('switch', { name: 'Assign ACO-2 to Omar' }));
  assert.ok(screen.getByText('2 of 3 to assign'));
  await user.click(screen.getByRole('button', { name: 'Approve all' }));
  await waitFor(() => assert.deepEqual(results, [[1, 1]]));
  assert.deepEqual(approvals, ['d1:a', 'd3:a']);
  assert.equal(screen.getByRole('alert').textContent, 'Vehicle is already on another route.');
  assert.equal(within(list).getAllByText('Assigned').length, 1);
  assert.ok(screen.getByRole('button', { name: 'Retry failed' }));
});

test('Plan all shows only when the Monitor offers it and there are New orders today', async () => {
  const today = new Date().toISOString();
  const job = (id: string, lifecycleStatus: Job['lifecycleStatus']): Job => ({ ...INITIAL_JOBS[0], id, jobNumber: `#${id}`, lifecycleStatus, status: 'on_time', assignedDriverId: undefined, pricing: undefined, pricingInput: undefined, createdAt: today, scheduledTime: today });
  let opened = 0;
  const props = { attentionIds: new Set<string>(), timeZone: 'UTC', onRetry: () => {}, onSelectOrder: () => {} };
  const view = render(React.createElement(TodaysPlan, { ...props, jobs: [job('n', 'NEW')], onPlanAll: () => { opened++; } }));
  await userEvent.setup({ document }).click(screen.getByRole('button', { name: 'Plan all' }));
  assert.equal(opened, 1);
  view.rerender(React.createElement(TodaysPlan, { ...props, jobs: [job('n', 'NEW')] }));
  assert.equal(screen.queryByRole('button', { name: 'Plan all' }), null);
  view.rerender(React.createElement(TodaysPlan, { ...props, jobs: [job('a', 'ASSIGNED')], onPlanAll: () => {} }));
  assert.equal(screen.queryByRole('button', { name: 'Plan all' }), null);
});
