import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import React from 'react';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost', pretendToBeVisual: true });
for (const name of ['window', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'Element', 'Node', 'NodeFilter', 'Event', 'CustomEvent', 'MutationObserver', 'getComputedStyle', 'localStorage', 'location', 'history']) {
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: dom.window[name as keyof Window] });
}
HTMLElement.prototype.scrollIntoView = () => {};
const { render: rawRender, screen, cleanup, within, waitFor } = await import('@testing-library/react');
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
const render = (ui: React.ReactElement) => rawRender(React.createElement(QueryClientProvider, { client: new QueryClient({ defaultOptions: { queries: { gcTime: 0 }, mutations: { gcTime: 0 } } }) }, ui));
const { default: userEvent } = await import('@testing-library/user-event');
const { JobsPage } = await import('../src/pages/JobsPage');
const { DriversPage } = await import('../src/pages/DriversPage');
const { CustomersPage } = await import('../src/pages/CustomersPage');
const { phoneHref } = await import('../src/lib/phone');
const { VehiclesPage } = await import('../src/pages/VehiclesPage');
const { INITIAL_DRIVERS, INITIAL_JOBS } = await import('./fixtures/mockData');
const { loadVehicles, saveVehicles } = await import('../src/lib/vehicleStorage');
const { VehicleTable } = await import('../src/components/entities/VehicleTable');
const { formatDateValue } = await import('../src/lib/dateValues');
const { loadPricingContext, createDefaultOrderInput } = await import('../src/lib/orderPricing');
const { loadCustomers, saveCustomers } = await import('../src/lib/customerStorage');
const noop = () => {};
afterEach(() => { cleanup(); localStorage.clear(); });
test('late orders carry missed pickup and delivery chips under the order number; Scheduled Window shows the ready time and delivery deadline', () => {
  const attention = [{ kind: 'LATE_START', description: 'Pickup window ended Nov 27, 12:00 PM MST; no pickup recorded.', deadline: '2026-11-27T19:00:00Z' }, { kind: 'AT_RISK', description: 'Delivery deadline Nov 27, 4:00 PM MST passed; not delivered.', deadline: '2026-11-27T23:00:00Z' },
    { kind: 'OPERATIONAL', description: 'Arrival deadline passed.' }, { kind: 'NO_DRIVER', description: 'No driver fits.' }];
  const input = createDefaultOrderInput(loadPricingContext());
  const stops = [{ ...input.stops[0], type: 'PICKUP' as const, windowStart: '2026-11-27T18:00:00Z', windowEnd: '2026-11-27T19:00:00Z' }, { ...input.stops[1], type: 'DROPOFF' as const, windowStart: undefined, windowEnd: '2026-11-27T23:00:00Z' }];
  const late = { ...INITIAL_JOBS[0], id: 'late-order', jobNumber: '#9801', status: 'at_risk' as const, lifecycleStatus: 'ASSIGNED' as const, riskText: 'Delivery deadline Nov 27, 4:00 PM MST passed; not delivered.', attention,
    pricingInput: { ...input, scheduledAt: '2026-11-27T18:00:00Z', stops } };
  const fine = { ...INITIAL_JOBS[1], id: 'fine-order', jobNumber: '#9802', status: 'no_driver' as const, lifecycleStatus: 'NEW' as const, assignedDriverId: undefined, pricingInput: undefined, stopsCount: 4 };
  render(React.createElement(JobsPage, { jobs: [late, fine], drivers: INITIAL_DRIVERS, onSelectJob: noop, onUpdateJob: noop, onCreateJob: noop, onNotification: noop }));
  const rows = Array.from(screen.getByRole('table', { name: 'Loads' }).querySelectorAll('tbody tr')) as HTMLElement[];
  const [lateRow, fineRow] = ['#9801', '#9802'].map(number => rows.find(row => row.textContent?.includes(number))!);
  const cells = lateRow.querySelectorAll('td');
  const status = cells[0] as HTMLElement, schedule = cells[1] as HTMLElement;
  assert.deepEqual(['Pickup missed', 'Delivery missed'].map(label => within(status).getByText(label).getAttribute('title')), ['Pickup window ended Nov 27, 12:00 PM MST; no pickup recorded.', 'Delivery deadline Nov 27, 4:00 PM MST passed; not delivered.']);
  assert.ok(within(status).getByText('No driver'));
  assert.equal(within(status).queryByText('Operational risk'), null, 'The missed chips already say what the operational alerts report');
  assert.equal(within(status).queryByText(/passed; not delivered/), null);
  assert.equal(within(schedule).queryByText(/missed/), null);
  const zone = loadPricingContext().billing.general.timeZone;
  const full = (value: string) => new Date(value).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23', timeZone: zone });
  // A pickup has a ready time only; an older saved pickup end is not shown.
  assert.equal(within(schedule).getByTitle('Pickup').textContent, full('2026-11-27T18:00:00Z'));
  assert.equal(within(schedule).getByTitle('Delivery').textContent, `by ${full('2026-11-27T23:00:00Z')}`, 'Delivery shows its date and time like the pickup');
  assert.equal(document.body.textContent?.includes('stops on manifest'), false);
  assert.ok(within(fineRow.querySelectorAll('td')[1] as HTMLElement).getByText('+2 more stops'));
  assert.equal(within(fineRow.querySelectorAll('td')[0] as HTMLElement).queryByText(/missed/), null);
});

test('order details dismiss through the header X without redundant Close or completed-order location controls', async () => {
  const user = userEvent.setup({ document });
  const done = { ...INITIAL_JOBS[0], id: 'completed-order', jobNumber: '#9901', priority: 'URGENT' as const, status: 'completed' as const, lifecycleStatus: 'COMPLETED' as const };
  const open = { ...INITIAL_JOBS[1], id: 'open-order', jobNumber: '#9902', status: 'no_driver' as const, lifecycleStatus: 'NEW' as const, assignedDriverId: undefined };
  render(React.createElement(JobsPage, { jobs: [done, open], drivers: INITIAL_DRIVERS, onSelectJob: noop, onUpdateJob: noop, onCreateJob: noop, onNotification: noop }));
  const table = screen.getByRole('table', { name: 'Loads' });
  const rows = table.querySelectorAll('tbody tr');
  const completed = Array.from(rows).find(row => row.textContent?.includes('#9901'))!;
  const pending = Array.from(rows).find(row => row.textContent?.includes('#9902'))!;
  assert.equal(within(completed as HTMLElement).queryByTitle('Locate on Monitor'), null);
  assert.ok(within(pending as HTMLElement).getByTitle('Locate on Monitor'));
  await user.click(within(completed as HTMLElement).getByTitle('Open load'));
  const dialog = within(document.querySelector('[data-entity-dialog]') as HTMLElement);
  assert.equal(dialog.queryByText('Priority'), null);
  assert.equal(dialog.queryByRole('button', { name: 'Locate on Monitor' }), null);
  assert.equal(dialog.queryByRole('button', { name: /^Close$/ }), null);
  await user.click(dialog.getByRole('button', { name: 'Close dialog' }));
  await user.click(within(pending as HTMLElement).getByTitle('Open load'));
  assert.ok(within(document.querySelector('[data-entity-dialog]') as HTMLElement).getByRole('button', { name: 'Locate on Monitor' }));
  assert.equal(within(document.querySelector('[data-entity-dialog]') as HTMLElement).queryByRole('button', { name: /^Close$/ }), null);
});
test('vehicle list first column displays public ID with only year underneath', () => {
  const vehicle = { ...loadVehicles()[0], vehicleNumber: 'DDV-V12', year: 2022, makeModel: 'Ford Transit' };
  render(React.createElement(VehicleTable, { vehicles: [vehicle, { ...vehicle, id: 'unknown-year', vehicleNumber: 'DDV-V14', year: 0 }], drivers: [], vehicleTypes: [], onDetails: noop }));
  const table = screen.getByRole('table', { name: 'Vehicles' });
  assert.equal(table.querySelector('th')?.textContent, 'ID');
  const cells = table.querySelectorAll('tbody tr td:first-child');
  assert.deepEqual(Array.from(cells[0].children).map(child => child.textContent), ['DDV-V12', '2022']);
  assert.deepEqual(Array.from(cells[1].children).map(child => child.textContent), ['DDV-V14', '-']);
});
const scenarios = [
  { name: 'Loads', view: () => React.createElement(JobsPage, { jobs: INITIAL_JOBS, drivers: INITIAL_DRIVERS, onSelectJob: noop, onUpdateJob: noop, onCreateJob: noop, onNotification: noop }), total: () => INITIAL_JOBS.length },
  { name: 'Drivers', view: () => React.createElement(DriversPage, { jobs: INITIAL_JOBS, drivers: INITIAL_DRIVERS, onSelectDriver: noop, onCreateDriver: noop, onUpdateDriver: noop, onNotification: noop }), total: () => INITIAL_DRIVERS.length },
  { name: 'Carriers', view: () => React.createElement(CustomersPage, { jobs: INITIAL_JOBS }), total: () => loadCustomers().length },
  { name: 'Vehicles', view: () => React.createElement(VehiclesPage, { drivers: INITIAL_DRIVERS, onNotification: noop }), total: () => loadVehicles().length },
];
for (const scenario of scenarios) test(`${scenario.name} summary stays accurate while search filters and restores the table`, async () => {
  const user = userEvent.setup({ document });
  const total = scenario.total();
  render(scenario.view());
  if (scenario.name === 'Loads') assert.ok(screen.getByRole('columnheader', { name: 'Pickup → delivery' }));
  const summary = screen.getByLabelText(`${scenario.name} summary`);
  assert.equal(summary.tagName, 'DL');
  if (scenario.name === 'Loads') assert.ok(screen.getByRole('button', { name: `All (${total})` }));
  else assert.equal(within(summary).getByText('Total').closest('dt')!.nextElementSibling!.textContent, total.toLocaleString());
  const totals = summary.textContent;
  const rowCount = screen.getByRole('table', { name: scenario.name }).querySelectorAll('tbody tr').length;
  assert.ok(rowCount > 0);
  const search = screen.getByRole('searchbox');
  await user.type(search, 'zz-no-matching-record-987');
  assert.equal(summary.textContent, totals);
  assert.ok((screen.queryByRole('table', { name: scenario.name })?.querySelectorAll('tbody tr').length ?? 0) < rowCount);
  await user.click(screen.getByRole('button', { name: 'Clear search' }));
  assert.equal(screen.getByRole('table', { name: scenario.name }).querySelectorAll('tbody tr').length, rowCount);
  assert.equal(summary.textContent, totals);
});

test('Analytics replaces export and order table with a date-filtered activity chart', async () => {
  const { ReportsPage } = await import('../src/pages/ReportsPage');
  const { DEMO_ANALYTICS, analyticsBetween } = await import('./fixtures/analytics');
  const { api } = await import('../src/portal/api');
  const { operations } = await import('../src/operations/api');
  Object.assign(api, { companySettings: async () => ({ id: 'settings', version: 1, created_at: '2026-09-01T00:00:00Z', data: { time_zone: 'America/Vancouver' } }) });
  Object.assign(operations, { analytics: async (_slug: string, start?: string, end?: string) => analyticsBetween(start, end) });
  history.replaceState(null, '', '/acme/analytics');
  const user = userEvent.setup({ document });
  Object.defineProperty(globalThis, 'ResizeObserver', { configurable: true, value: class { observe() {} unobserve() {} disconnect() {} } });
  render(React.createElement(ReportsPage, { today: '2026-09-09' }));
  const summary = await screen.findByLabelText('Analytics summary');
  const before = summary.textContent;
  assert.deepEqual(Array.from(summary.querySelectorAll('dt')).map(label => label.textContent), ['Total', 'In progress', 'Completed', 'Canceled']);
  assert.equal(within(summary).getByText('Total').closest('dt')!.nextElementSibling!.textContent, '7');
  assert.equal(within(summary).getByText('In progress').closest('dt')!.nextElementSibling!.textContent, '0');
  assert.equal(within(summary).getByText('Canceled').closest('dt')!.nextElementSibling!.textContent, '0');
  assert.equal(within(summary).getByText('Completed').closest('dt')!.nextElementSibling!.textContent, '7');
  assert.equal(screen.queryByRole('region', { name: 'Order volume' }), null);
  const performance = screen.getByRole('region', { name: 'Delivery performance' });
  assert.ok(within(performance).getByText('On time'));
  assert.ok(within(performance).getByText('Late'));
  assert.ok(within(performance).getByText('Not measured'));
  assert.equal(document.querySelectorAll('section[aria-label]').length, 3);
  assert.ok(screen.getByRole('region', { name: 'Order sources' }));
  assert.equal(screen.queryByText(/billing|revenue|surcharge/i), null);
  const activity = screen.getByRole('region', { name: 'Orders, drivers & carriers' });
  assert.ok(within(activity).getByText('Drivers'));
  assert.ok(within(activity).getByText('Carriers'));
  assert.equal(screen.queryByRole('button', { name: 'Export CSV' }), null);
  assert.equal(screen.queryByRole('table', { name: 'Analytics orders' }), null);
  assert.equal(screen.queryByRole('searchbox'), null);
  const trigger = screen.getByRole('button', { name: /^Filter analytics by date:/ });
  await user.click(trigger);
  await user.click(screen.getByRole('button', { name: 'Tomorrow' }));
  await screen.findByText('No orders for these dates');
  assert.equal(screen.queryByText(DEMO_ANALYTICS.rows[0].number), null);
  assert.ok(within(screen.getByRole('region', { name: 'Delivery performance' })).getByText('No completed deliveries yet'));
  assert.deepEqual(Array.from(screen.getByLabelText('Analytics summary').querySelectorAll('dd')).map(value => value.textContent), ['0', '0', '0', '0']);
  await user.click(screen.getByRole('button', { name: /^Filter analytics by date:/ }));
  await user.click(screen.getByRole('button', { name: 'Today' }));
  await waitFor(() => assert.equal(screen.getByLabelText('Analytics summary').textContent, before));
  assert.equal(screen.queryByText('No orders for these dates'), null);
  await user.click(screen.getByRole('button', { name: /^Filter analytics by date:/ }));
  await user.click(screen.getByRole('button', { name: 'Date range' }));
  await user.click(screen.getByRole('button', { name: /September 8th, 2026/ }));
  await user.click(screen.getByRole('button', { name: /September 9th, 2026/ }));
  await user.click(screen.getByRole('button', { name: 'Apply range' }));
  await waitFor(() => assert.equal(screen.getByLabelText('Analytics summary').textContent, before));
  assert.equal(screen.queryByText('No orders for these dates'), null);
  history.replaceState(null, '', '/');
});

test('Orders date menu filters scheduled rows and resets with other filters', async () => {
  const user = userEvent.setup({ document });
  const today = new Date();
  const tomorrow = new Date(today); tomorrow.setDate(today.getDate() + 1);
  const nextWeek = new Date(today); nextWeek.setDate(today.getDate() + 7);
  const jobs = [
    { ...INITIAL_JOBS[0], id: 'date-today', jobNumber: '#9101', scheduledTime: `${formatDateValue(today)}T10:00` },
    { ...INITIAL_JOBS[1], id: 'date-tomorrow', jobNumber: '#9102', scheduledTime: `${formatDateValue(tomorrow)}T10:00` },
    { ...INITIAL_JOBS[2], id: 'date-next-week', jobNumber: '#9103', scheduledTime: `${formatDateValue(nextWeek)}T10:00` },
  ];
  render(React.createElement(JobsPage, { jobs, drivers: INITIAL_DRIVERS, onSelectJob: noop, onUpdateJob: noop, onCreateJob: noop, onNotification: noop }));
  const trigger = screen.getByRole('button', { name: /^Filter orders by date:/ });
  assert.ok(document.querySelector('.app-list-filters')?.contains(trigger));
  assert.equal(screen.getByRole('banner').querySelectorAll('button').length, 1);
  assert.ok(screen.getByRole('button', { name: 'New load' }));
  assert.equal(screen.queryByRole('button', { name: 'New quote' }), null);
  assert.equal(screen.queryByRole('button', { name: 'Unassigned' }), null);
  assert.deepEqual(within(screen.getByRole('group', { name: 'Load stage' })).getAllByRole('button').map(node => node.textContent), ['All (3)', 'Not dispatched', 'Dispatched', 'On the road', 'Delivered', 'Attention']);
  assert.equal(screen.queryByRole('button', { name: 'Export Manifest' }), null);
  assert.equal(screen.getByRole('table', { name: 'Loads' }).querySelectorAll('tbody tr').length, 3);
  await user.click(trigger);
  await user.click(screen.getByRole('button', { name: 'Today' }));
  assert.equal(screen.getByRole('table', { name: 'Loads' }).querySelectorAll('tbody tr').length, 1);
  assert.ok(screen.getByText('#9101'));
  await user.click(trigger);
  await user.click(screen.getByRole('button', { name: 'Tomorrow' }));
  assert.equal(screen.getByRole('table', { name: 'Loads' }).querySelectorAll('tbody tr').length, 1);
  assert.ok(screen.getByText('#9102'));
  await user.click(trigger);
  await user.click(screen.getByRole('button', { name: 'All dates' }));
  assert.equal(screen.getByRole('table', { name: 'Loads' }).querySelectorAll('tbody tr').length, 3);
});

test('drivers without photos show a first-letter avatar in the list and details', async () => {
  const user = userEvent.setup({ document });
  const withoutPhoto = { ...INITIAL_DRIVERS[0], name: 'Alice Rivera', avatar: ' ' };
  const withPhoto = INITIAL_DRIVERS[1];
  render(React.createElement(DriversPage, { jobs: [], drivers: [withoutPhoto, withPhoto], onSelectDriver: noop, onCreateDriver: noop, onUpdateDriver: noop, onNotification: noop }));
  const fallback = screen.getByRole('img', { name: withoutPhoto.name });
  assert.equal(fallback.tagName, 'SPAN');
  assert.equal(fallback.textContent?.trim(), 'A');
  assert.equal(screen.getByRole('img', { name: withPhoto.name }).tagName, 'IMG');
  await user.click(screen.getByRole('button', { name: `Details for ${withoutPhoto.name}` }));
  assert.equal(screen.getAllByRole('img', { name: withoutPhoto.name }).filter(node => node.textContent?.trim() === 'A').length, 2);
});

test('shipper details retains contact links, linked orders, notes and Details-only Edit action', async () => {
  const user = userEvent.setup({ document });
  const shipper = loadCustomers()[0];
  const jobs = [
    { ...INITIAL_JOBS[0], id: 'shipper-active', customerId: shipper.id, jobNumber: '#SHIP-1', status: 'on_time' as const, statusLabel: 'In progress' },
    { ...INITIAL_JOBS[0], id: 'shipper-completed', customerId: shipper.id, jobNumber: '#SHIP-2', status: 'completed' as const, statusLabel: 'Completed' },
    { ...INITIAL_JOBS[0], id: 'other-shipper', customerId: 'another-shipper', jobNumber: '#OTHER' },
  ];
  const selected: string[] = [];
  render(React.createElement(CustomersPage, { jobs, onSelectJob: number => selected.push(number) }));
  await user.click(screen.getByText(shipper.name));
  const dialog = screen.getByRole('dialog', { name: shipper.name });
  assert.equal(within(dialog).getByRole('link', { name: shipper.email }).getAttribute('href'), `mailto:${shipper.email}`);
  assert.ok(dialog.querySelector(`a[href="${phoneHref(shipper.phone)}"]`));
  assert.ok(within(dialog).getByText(shipper.address));
  assert.ok(within(dialog).getByText(shipper.notes!));
  assert.equal(within(dialog).queryByRole('button', { name: 'View on Map' }), null);
  assert.ok(within(dialog).getByRole('button', { name: 'Edit' }));
  await user.click(within(dialog).getByRole('tab', { name: 'Orders' }));
  assert.equal(within(dialog).queryByRole('button', { name: 'Edit' }), null);
  const summary = within(dialog).getByLabelText('Carrier order summary');
  assert.match(summary.textContent ?? '', /Total volume\s*2/);
  assert.match(summary.textContent ?? '', /Active on road\s*1/);
  const history = within(dialog).getByRole('region', { name: 'Order history' });
  assert.equal(within(history).getAllByRole('button').length, 2);
  assert.equal(within(history).queryByText(/#OTHER/), null);
  await user.click(within(history).getByRole('button', { name: /^#SHIP-1\b/ }));
  assert.deepEqual(selected, ['#SHIP-1']);
  await user.click(within(dialog).getByRole('tab', { name: 'Details' }));
  await user.click(within(dialog).getByRole('button', { name: 'Edit' }));
  assert.ok(screen.getByRole('heading', { name: 'Edit carrier' }));
  assert.equal((screen.getByLabelText('Carrier name') as HTMLInputElement).value, shipper.name);
});

test('shipper details keeps on-hold status explicit, handles empty history and closes with Escape', async () => {
  const user = userEvent.setup({ document });
  const shipper = { ...loadCustomers()[0], status: 'On Hold' as const, notes: '', rateCardId: null };
  saveCustomers([shipper]);
  render(React.createElement(CustomersPage, { jobs: [] }));
  await user.click(screen.getByText(shipper.name));
  const dialog = screen.getByRole('dialog', { name: shipper.name });
  assert.ok(within(dialog).getByText('On Hold'));
  await user.click(within(dialog).getByRole('tab', { name: 'Orders' }));
  assert.ok(within(dialog).getByText('No linked orders yet.'));
  await user.click(within(dialog).getByRole('tab', { name: 'Details' }));
  assert.ok(within(dialog).getByText(/^Default \(/));
  assert.equal(within(dialog).queryByRole('region', { name: 'Dispatch & receiving notes' }), null);
  await user.keyboard('{Escape}');
  assert.equal(screen.queryByRole('dialog'), null);
});

test('shipper list supports keyboard details, status filtering and named edit actions', async () => {
  const user = userEvent.setup({ document });
  const [active, held] = loadCustomers();
  saveCustomers([{ ...active, status: 'Active' }, { ...held, status: 'On Hold' }]);
  render(React.createElement(CustomersPage, { jobs: [] }));
  const name = screen.getByRole('button', { name: active.name });
  name.focus();
  await user.keyboard('{Enter}');
  assert.ok(screen.getByRole('dialog', { name: active.name }));
  await user.keyboard('{Escape}');
  assert.equal(document.activeElement, name);
  await user.click(screen.getByRole('combobox', { name: 'Filter by status' }));
  await user.click(screen.getByRole('option', { name: 'On hold' }));
  const table = screen.getByRole('table', { name: 'Carriers' });
  assert.equal(table.querySelectorAll('tbody tr').length, 1);
  assert.equal(within(table).queryByRole('button', { name: active.name }), null);
  assert.equal(within(table).queryByRole('button', { name: `Delete ${held.name}` }), null);
  await user.click(within(table).getByRole('button', { name: `Open ${held.name} details` }));
  await user.click(screen.getByRole('button', { name: 'Edit' }));
  assert.ok(screen.getByRole('dialog', { name: 'Edit carrier' }));
  assert.equal((screen.getByLabelText('Carrier name') as HTMLInputElement).value, held.name);
});

test('Locate on Monitor lives in Vehicle details (for active vehicles) and not in Driver details', async () => {
  const user = userEvent.setup({ document });
  const driver = INITIAL_DRIVERS[0];
  render(React.createElement(DriversPage, { jobs: [], drivers: [driver], onSelectDriver: noop, onCreateDriver: noop, onUpdateDriver: noop, onNotification: noop }));
  await user.click(screen.getByRole('button', { name: `Details for ${driver.name}` }));
  const driverDialog = screen.getByRole('dialog');
  assert.equal(within(driverDialog).queryByRole('button', { name: 'Locate on Monitor' }), null);
  assert.ok(within(driverDialog).getByRole('button', { name: 'Save driver' }));
  await user.click(within(driverDialog).getByRole('tab', { name: 'Orders' }));
  assert.equal(within(driverDialog).queryByRole('button', { name: 'Save driver' }), null);
  await user.click(within(driverDialog).getByRole('tab', { name: 'Details' }));
  assert.ok(within(driverDialog).getByRole('button', { name: 'Save driver' }));
  cleanup();

  const [active, inactive] = [
    { ...loadVehicles()[0], id: 'v-active', unitNumber: 'UNIT-1', recordStatus: 'ACTIVE' as const },
    { ...loadVehicles()[0], id: 'v-inactive', unitNumber: 'UNIT-2', vehicleNumber: 'DDV-V2', plateNumber: 'INACT-2', recordStatus: 'INACTIVE' as const },
  ];
  saveVehicles([active, inactive]);
  const located: string[] = [];
  render(React.createElement(VehiclesPage, { drivers: [], onLocateVehicle: id => located.push(id), onNotification: noop }));
  await user.click(screen.getByRole('button', { name: 'Details for UNIT-1' }));
  const activeDialog = screen.getByRole('dialog');
  await user.click(within(activeDialog).getByRole('button', { name: 'Locate on Monitor' }));
  assert.deepEqual(located, ['v-active']);
  assert.equal(screen.queryByRole('dialog'), null);

  await user.click(screen.getByRole('button', { name: 'Details for UNIT-2' }));
  const inactiveDialog = screen.getByRole('dialog');
  assert.equal(within(inactiveDialog).queryByRole('button', { name: 'Locate on Monitor' }), null);
});
