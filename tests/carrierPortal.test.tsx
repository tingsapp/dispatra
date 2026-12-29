import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import React from 'react';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/demo/shipper', pretendToBeVisual: true });
for (const name of ['window','document','navigator','HTMLElement','HTMLInputElement','Element','Node','Event','CustomEvent','MutationObserver','getComputedStyle','localStorage']) Object.defineProperty(globalThis,name,{configurable:true,writable:true,value:dom.window[name as keyof Window]});
Object.defineProperty(globalThis, 'location', { configurable: true, writable: true, value: dom.window.location });
globalThis.fetch = async () => new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
const { render: rawRender, screen, cleanup, within } = await import('@testing-library/react');
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
const render = (ui: React.ReactElement) => rawRender(React.createElement(QueryClientProvider, { client: new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } }) }, ui));
const { allOperations, operations } = await import('../src/operations/api');
const { CarrierBilling, CarrierEarnings, CarrierLoadsPage, CarrierNewLoads, CarrierSettings, plannedTimes } = await import('../src/freight/CarrierLoads');
const { shipperPages } = await import('../src/portal/ShipperPortal');
afterEach(() => cleanup());

const stop = (id: string, kind: string, city: string, province: string, window: Record<string, string>) => ({ id, kind, address: { text: `1 Main St, ${city}, ${province}`, city, province }, ...window });
const load = (id: string, number: string, status: string, papers = {}) => ({ id, number, status, scheduled_at: '2026-12-30T15:00:00Z', facts: {
  broker: { name: 'Northline Logistics', contact: 'Jordan', phone: '6045550142', email: 'j@example.com' }, external_reference: 'NL-1', imported_total: '2450', papers,
  stops: [stop(`${id}p`, 'PICKUP', 'Vancouver', 'BC', { window_start: '2026-12-30T15:00:00Z' }), stop(`${id}d`, 'DROPOFF', 'Calgary', 'AB', { window_end: '2026-12-31T22:00:00Z' })] } });
const prefs = { time_zone: 'America/Vancouver', distance_unit: 'mi', dispatch_fee_percent: '8.9' };

test('carrier menu has no Offers tab', () => {
  assert.equal(shipperPages.some(page => page.path === 'offers'), false);
});

test('Home lists new loads first and stops show the load times, not "Not yet scheduled"', () => {
  const picked: string[] = [];
  render(React.createElement(CarrierNewLoads, { orders: [load('a', 'DDO-1', 'NEW'), load('b', 'DDO-2', 'ASSIGNED')] as never, timeZone: 'America/Vancouver', onSelect: id => picked.push(id) }));
  const list = within(screen.getByRole('region', { name: 'New loads' }));
  assert.equal(list.getAllByRole('button').length, 1);
  assert.match(list.getByRole('button').textContent!, /Vancouver, BC → Calgary, AB.*DDO-1 · pickup Dec 30, 07:00 · \$2,450/);
  const times = plannedTimes(load('a', 'DDO-1', 'NEW') as never, 'America/Vancouver');
  assert.deepEqual(times, { ap: 'Pickup Dec 30, 07:00', ad: 'Delivery by Dec 31, 14:00' });
});

test('Loads shows lane, times, rate, what the carrier keeps, missing papers and status', async () => {
  allOperations.orders = (async () => [load('a', 'DDO-1', 'NEW'), load('b', 'DDO-2', 'COMPLETED', { rate_con: 'x', bol: 'x' })]) as never;
  operations.bookingPreferences = (async () => prefs) as never;
  render(React.createElement(CarrierLoadsPage, { slug: 'demo', onOpen: () => {} }));
  const table = await screen.findByRole('table', { name: 'Loads' });
  const row = (number: string) => within(within(table).getByText(number).closest('tr')!).getAllByRole('cell').map(cell => cell.textContent);
  assert.deepEqual(row('DDO-1').slice(2), ['Dec 30, 07:00', 'by Dec 31, 14:00', '$2,450.00', '$2,231.95', 'Missing rate con', 'Needs a driver']);
  assert.equal(row('DDO-2')[6], 'Missing POD');
  assert.equal(row('DDO-2')[7], 'Delivered');
});

test('Earnings and Billing read the carrier\'s own weekly invoices', async () => {
  operations.ownFeeInvoices = (async () => [{ carrier_id: 'c', carrier_name: 'Alex', carrier_email: '', number: 'DFI-7', week_start: '2026-12-21', week_end: '2026-12-27', status: 'SENT', overdue: false,
    fee_percent: '8.9', gross: '2450', fee: '218.05', tax: '10.90', total: '228.95', loads: [{}], due_on: '2027-01-03' }]) as never;
  render(React.createElement(CarrierEarnings, { slug: 'demo' }));
  const earnings = await screen.findByRole('table', { name: 'Earnings by week' });
  assert.deepEqual(within(earnings).getAllByRole('cell').map(cell => cell.textContent), ['Dec 21 – Dec 27', '1', '$2,450.00', '$218.05 (8.9 %)', '$2,231.95']);
  cleanup();
  render(React.createElement(CarrierBilling, { slug: 'demo' }));
  const bills = await screen.findByRole('table', { name: 'Dispatch invoices' });
  assert.deepEqual(within(bills).getAllByRole('cell').map(cell => cell.textContent), ['DFI-7', 'Dec 21 – Dec 27', '1', '$218.05', '$10.90', '$228.95', 'Due Jan 3']);
  assert.equal(screen.queryByText(/Visa|4242/), null);
});

test('Settings shows the carrier\'s real file read-only and its own documents without delete', async () => {
  operations.ownShipper = (async () => ({ id: 'c', name: 'Alex Trucking', phone: '6043587654', email: 'alex@example.com', freight: { contact_name: 'Alex', dot_number: '123', mc_number: '', nsc_number: 'BC-9',
    fee_percent: null, factoring_company: '', factoring_email: '', cost_per_km: '1.2', min_rate_per_km: '1.5', max_deadhead_km: 160, lanes: [] } })) as never;
  operations.bookingPreferences = (async () => prefs) as never;
  operations.ownCarrierDocuments = (async () => [{ id: 'd1', version: 1, carrier_id: 'c', kind: 'INSURANCE', file_name: 'COI.pdf', media_type: 'application/pdf', size: 10, expires_on: '2027-06-01', created_at: '2026-12-01T10:00:00Z' }]) as never;
  render(React.createElement(CarrierSettings, { slug: 'demo' }));
  assert.ok(await screen.findByText('Alex Trucking'));
  assert.equal(screen.queryByText(/Lakeshore/), null);
  assert.ok(screen.getByText('8.9 % of each load\'s rate'));
  assert.ok(screen.getByText('$2.41 per mi'));
  screen.getByRole('button', { name: 'Documents' }).click();
  const table = await screen.findByRole('table', { name: 'Documents' });
  assert.equal(within(table).getByRole('link', { name: /View/ }).getAttribute('href'), '/api/v1/companies/demo/shipper/documents/d1/file');
  assert.equal(within(table).queryByRole('button', { name: /Delete/ }), null);
});
