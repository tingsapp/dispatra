import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import React from 'react';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost', pretendToBeVisual: true });
for (const name of ['window','document','navigator','HTMLElement','HTMLInputElement','Element','Node','Event','CustomEvent','MutationObserver','getComputedStyle','localStorage']) Object.defineProperty(globalThis,name,{configurable:true,writable:true,value:dom.window[name as keyof Window]});
const { render, screen, cleanup, fireEvent } = await import('@testing-library/react');
const { RouteTimeline } = await import('../src/components/monitor/RouteTimeline');
afterEach(() => cleanup());

const address = (text: string) => ({ text, city: '', province: 'BC', postal_code: '', country: 'CA' as const });
const visit = (id: string, stop: string, position: number, kind: 'PICKUP' | 'DROPOFF', text: string, planned: string, status = 'PENDING', completed: string | null = null) =>
  ({ id, version: 1, created_at: planned, route_id: 'r1', stop_id: stop, position, status, planned_at: planned, arrived_at: null, completed_at: completed, movements: {},
    stop: { id: stop, kind, address: address(text) } }) as never;
const job = (id: string, number: string, stops: string[]) => ({ id, jobNumber: number, pricingInput: { stops: stops.map(stop => ({ id: stop })) } }) as never;
const jobs = [job('o5', 'DTO-2065', ['p5', 'd5']), job('o2', 'DTO-9663', ['p2', 'd2'])];
const route = (stops: never[], status = 'PLANNED') => ({ id: 'r1', version: 1, status, stops }) as never;

test('a route reads as its orders in stop order, with time and street, and opens an order on click', () => {
  const opened: string[] = [];
  // Saved out of order: the timeline follows the planned position.
  render(<RouteTimeline timeZone="UTC" jobs={jobs} onSelectJob={number => opened.push(number)} route={route([
    visit('v3', 'd5', 2, 'DROPOFF', '10840 Anahim Dr, Richmond, BC V7A 3C5, Canada', '2026-12-11T16:22:00Z'),
    visit('v1', 'p5', 0, 'PICKUP', '1055 Canada Place, Vancouver, BC V6C 0C3, Canada', '2026-12-11T15:04:00Z'),
    visit('v2', 'p2', 1, 'PICKUP', '4151 Hazelbridge Way, Richmond, BC V6X 4J7, Canada', '2026-12-11T15:39:00Z'),
    visit('v4', 'd2', 3, 'DROPOFF', '6576 Nanaimo St, Vancouver, BC V5P 4L2, Canada', '2026-12-11T16:51:00Z'),
  ])} />);
  assert.ok(screen.getByText('Not started · 2 orders · 4 stops'));
  const steps = screen.getAllByRole('button');
  assert.deepEqual(steps.map(step => step.getAttribute('aria-label')), ['Stop 1, Pickup DTO-2065, 15:04', 'Stop 2, Pickup DTO-9663, 15:39',
    'Stop 3, Delivery DTO-2065, 16:22', 'Stop 4, Delivery DTO-9663, 16:51']);
  assert.match(steps[0].textContent!, /^1Pickup · DTO-2065Next15:04 · 1055 Canada Place, Vancouver$/);
  assert.match(steps[1].textContent!, /Upcoming/);
  assert.match(steps[0].querySelector('[aria-hidden]')!.className, /bg-app-accent/, 'The next stop is highlighted');
  fireEvent.click(steps[2]);
  assert.deepEqual(opened, ['DTO-2065']);
});

test('completed stops are filled, show when they were done, and the next one is highlighted', () => {
  render(<RouteTimeline timeZone="UTC" jobs={jobs} route={route([
    visit('v1', 'p5', 0, 'PICKUP', '1055 Canada Place, Vancouver, BC V6C 0C3, Canada', '2026-12-11T15:04:00Z', 'COMPLETED', '2026-12-11T15:10:00Z'),
    visit('v2', 'd5', 1, 'DROPOFF', '10840 Anahim Dr, Richmond, BC V7A 3C5, Canada', '2026-12-11T16:22:00Z'),
  ], 'IN_PROGRESS')} />);
  assert.ok(screen.getByText('On route · 1 order · 1 of 2 stops done'));
  const [first, second] = screen.getAllByRole('listitem');
  const circle = (item: HTMLElement) => item.querySelector('span.rounded-full')!;
  assert.match(circle(first).className, /bg-slate-900/);
  assert.match(first.textContent!, /CompletedDone 15:10 · 1055 Canada Place, Vancouver/);
  assert.match(circle(second).className, /bg-app-accent/);
  assert.match(second.textContent!, /Next/);
  assert.equal(screen.queryAllByRole('button').length, 0, 'Without a handler the steps are plain text');
});
