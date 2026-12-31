import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import React from 'react';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/acme/orders', pretendToBeVisual: true });
for (const name of ['window','document','navigator','HTMLElement','HTMLInputElement','Element','Node','Event','CustomEvent','MutationObserver','getComputedStyle','localStorage']) Object.defineProperty(globalThis,name,{configurable:true,writable:true,value:dom.window[name as keyof Window]});
Object.defineProperty(globalThis, 'location', { configurable: true, writable: true, value: dom.window.location });
HTMLElement.prototype.scrollIntoView = () => {};
const { render: rawRender, screen, cleanup, within, waitFor } = await import('@testing-library/react');
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
const render = (ui: React.ReactElement) => rawRender(React.createElement(QueryClientProvider, { client: new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } }) }, ui));
const { default: userEvent } = await import('@testing-library/user-event');
const { FreightLoadDialog } = await import('../src/components/orders/FreightLoadDialog');
const { JobsPage } = await import('../src/pages/JobsPage');
const { operations } = await import('../src/operations/api');
const { INITIAL_JOBS, INITIAL_DRIVERS } = await import('./fixtures/mockData');
afterEach(() => cleanup());

const address = (text: string, city: string, lat: number) => ({ text, city, province: 'ON', postal_code: 'L6T 1A1', country: 'CA' as const, latitude: lat, longitude: -79.7 });
const facts = {
  shipper_id: 'carrier-1', billing_shipper_id: 'carrier-1', load_size: 'FTL' as const, rate_card_id: null, service_id: null, vehicle_type_id: 'dry-van', preferred_driver_id: null,
  scheduled_at: '2027-01-04T20:00:00Z', accessorials: [], adjustments: [], internal_notes: 'Dock 4', imported_total: '1620.0000', imported_tax: '0.0000', external_reference: 'NL-55821',
  broker: { name: 'Northline Logistics', contact: 'Dana', phone: '905-555-0142', email: '' }, papers: { rate_con: '2027-01-03T15:00:00Z', bol: null, pod: null },
  stops: [{ id: 'p1', kind: 'PICKUP' as const, address: address('100 Main St, Brampton', 'Brampton', 43.7), window_start: '2027-01-04T20:00:00Z', window_end: null },
    { id: 'd1', kind: 'DROPOFF' as const, address: address('1 Rue Sainte-Catherine, Montréal', 'Montréal', 45.5), window_start: null, window_end: '2027-01-05T13:00:00Z' }],
  items: [{ id: 'i1', pickup_id: 'p1', delivery_id: 'd1', quantity: 1, weight_kg: '18000.0000' }],
};
const carriers = [{ id: 'carrier-1', name: 'Lakeshore Haulage', status: 'Active', archived_at: null }] as never;
const vehicleTypes = [{ id: 'dry-van', kind: 'VEHICLE_TYPE', code: 'DRY_VAN_53FT', active: true, data: { name: 'Dry Van Trailer' } }] as never;

test('a new load lists what the rate con must give before it saves', async () => {
  const user = userEvent.setup({ document });
  let calls = 0;
  operations.createOrder = (async () => { calls += 1; }) as never;
  render(React.createElement(FreightLoadDialog, { slug: 'acme', timeZone: 'America/Toronto', carriers, vehicleTypes, onClose: () => {}, onSaved: () => {} }));
  await user.click(screen.getByRole('button', { name: 'Create load' }));
  const alert = screen.getByRole('alert').textContent ?? '';
  for (const text of ['Choose the carrier', 'Enter the broker.', "broker's load number", 'rate agreed with the broker', 'Choose the equipment', 'pickup address', 'pickup appointment', 'delivery address']) assert.ok(alert.includes(text), text);
  assert.equal(calls, 0);
});

test('editing a load keeps its stop ids and sends the broker, load number and agreed rate with no tax', async () => {
  const user = userEvent.setup({ document });
  let sent: Record<string, unknown> | undefined;
  operations.updateOrder = (async (_slug: string, _order: unknown, booking: Record<string, unknown>) => { sent = booking; return { number: 'O-1' }; }) as never;
  const job = { ...INITIAL_JOBS[0], id: 'load-1', version: 4, jobNumber: 'O-1', broker: facts.broker, papers: facts.papers, bookingFacts: facts } as never;
  let saved = false;
  render(React.createElement(FreightLoadDialog, { slug: 'acme', timeZone: 'America/Toronto', carriers, vehicleTypes, job, onClose: () => {}, onSaved: () => { saved = true; } }));
  assert.equal((screen.getByLabelText("Broker's load number") as HTMLInputElement).value, 'NL-55821');
  await user.clear(screen.getByLabelText('Agreed rate (CAD)'));
  await user.type(screen.getByLabelText('Agreed rate (CAD)'), '1700');
  await user.click(screen.getByRole('button', { name: 'Save load' }));
  assert.ok(saved && sent);
  assert.equal(sent.imported_total, '1700'); assert.equal(sent.imported_tax, '0'); assert.equal(sent.external_reference, 'NL-55821'); assert.equal(sent.load_size, 'FTL');
  assert.deepEqual(sent.broker, { name: 'Northline Logistics', contact: 'Dana', phone: '905-555-0142', email: '' });
  assert.deepEqual((sent.stops as { id: string }[]).map(stop => stop.id), ['p1', 'd1']);
  assert.equal((sent.items as { weight_kg: string }[])[0].weight_kg, '18000');
});

test('the Loads list shows the broker, the three papers, and chases a missing POD after delivery', () => {
  const delivered = { ...INITIAL_JOBS[0], id: 'load-2', jobNumber: 'O-2', lifecycleStatus: 'COMPLETED' as const, status: 'completed' as const, broker: facts.broker, papers: facts.papers, externalReference: 'NL-55821' };
  const local = { ...INITIAL_JOBS[1], id: 'local-1', jobNumber: 'O-3' };
  render(React.createElement(JobsPage, { jobs: [delivered, local], drivers: INITIAL_DRIVERS, onSelectJob: () => {}, onUpdateJob: () => {}, onNotification: () => {} }));
  const row = screen.getByText('O-2').closest('tr')!;
  assert.ok(within(row).getByText('Northline Logistics'));
  assert.ok(within(row).getByText('POD missing'));
  const papers = within(within(row).getByRole('group', { name: 'Papers for O-2' })).getAllByRole('button');
  assert.deepEqual(papers.map(button => [button.textContent, button.getAttribute('aria-pressed')]), [['Rate con', 'true'], ['BOL', 'false'], ['POD', 'false']]);
  const localRow = screen.getByText('O-3').closest('tr')!;
  assert.ok(within(localRow).getByText('No broker'));
  assert.equal(within(localRow).queryByRole('group', { name: /Papers/ }), null);
});

const { BrokersPage } = await import('../src/freight/BrokersPage');
const { brokerDirectory } = await import('../src/freight/brokers');
const load = (id: string, broker: Record<string, string>, extra: Record<string, unknown> = {}) => ({ ...INITIAL_JOBS[0], id, jobNumber: id, scheduledTime: '2027-01-04T20:00:00Z', lifecycleStatus: 'ASSIGNED' as const,
  broker: { contact: '', phone: '', email: '', ...broker }, papers: { rate_con: null, bol: null, pod: null }, pricing: { status: 'PRICED', total: 1500 }, ...extra }) as never;

test('the broker list groups spellings, takes contacts from the newest load, and leaves out cancelled loads', () => {
  const rows = brokerDirectory([
    load('A', { name: 'Northline Logistics', phone: '905-555-0142' }, { scheduledTime: '2027-01-02T20:00:00Z' }),
    load('B', { name: ' northline logistics.', contact: 'Dana' }, { lifecycleStatus: 'COMPLETED', pricing: { status: 'PRICED', total: 1700 } }),
    load('C', { name: 'Maple Freight' }, { lifecycleStatus: 'CANCELLED' }),
    { ...INITIAL_JOBS[1], id: 'local' } as never,
  ]);
  assert.equal(rows.length, 1);
  assert.deepEqual({ ...rows[0], key: undefined }, { key: undefined, name: 'northline logistics.', contact: 'Dana', phone: '905-555-0142', email: '', loads: 2, total: 3200, lastLoad: '2027-01-04T20:00:00Z', podsMissing: 1 });
});

test('the Brokers page lists real brokers and says how to get one when there are none', () => {
  const { unmount } = render(React.createElement(BrokersPage, { jobs: [], timeZone: 'America/Toronto' }));
  assert.ok(screen.getByText('No brokers yet'));
  unmount();
  render(React.createElement(BrokersPage, { jobs: [load('A', { name: 'Northline Logistics', phone: '905-555-0142' }, { lifecycleStatus: 'COMPLETED' })], timeZone: 'America/Toronto' }));
  const row = within(screen.getByRole('table', { name: 'Brokers' })).getByText('Northline Logistics').closest('tr')!;
  assert.ok(within(row).getByRole('link', { name: 'Call Northline Logistics' }));
  assert.ok(within(row).getByText('1 POD missing'));
});

test('choosing a known broker in New load fills its contact details', async () => {
  const user = userEvent.setup({ document });
  const knownBrokers = brokerDirectory([load('A', { name: 'Northline Logistics', contact: 'Dana', phone: '905-555-0142' })]);
  render(React.createElement(FreightLoadDialog, { slug: 'acme', timeZone: 'America/Toronto', carriers, vehicleTypes, knownBrokers, onClose: () => {}, onSaved: () => {} }));
  assert.deepEqual([...document.querySelectorAll('#load-broker-names option')].map(option => option.getAttribute('value')), ['Northline Logistics']);
  await user.type(screen.getByLabelText('Broker'), 'Northline Logistics');
  assert.equal((screen.getByLabelText('Broker contact (optional)') as HTMLInputElement).value, 'Dana');
  assert.equal((screen.getByLabelText('Phone') as HTMLInputElement).value, '905-555-0142');
});

const { InvoicesPage, weekLabel } = await import('../src/freight/InvoicesPage');
const { ConfirmDialogHost } = await import('../src/components/ui/ConfirmDialog');
const { api } = await import('../src/portal/api');
const invoiceLoad = { id: 'o1', number: 'DDO-1', delivered_at: '2026-12-22T18:00:00Z', lane: 'Brampton, ON → Montréal, QC', broker: 'Northline Logistics', reference: 'NL-1', rate: '1620.00' };
const draftInvoice = { carrier_id: 'carrier-1', carrier_name: 'Lakeshore Haulage', carrier_email: '', week_start: '2026-12-21', week_end: '2026-12-27', status: 'DRAFT', overdue: false,
  fee_percent: '8.5', gross: '3320.00', fee: '282.20', tax: '14.11', total: '296.31', loads: [invoiceLoad, { ...invoiceLoad, id: 'o2', number: 'DDO-2', rate: '1700.00' }] };

test('invoice weeks read as a date range across months', () => {
  assert.equal(weekLabel({ week_start: '2026-12-21', week_end: '2026-12-27' }), 'Dec 21 – 27');
  assert.equal(weekLabel({ week_start: '2026-12-28', week_end: '2027-01-03' }), 'Dec 28 – Jan 3');
});

test('Invoices lists drafts, asks before emailing one, and shows it as sent with its due date', async () => {
  const user = userEvent.setup({ document });
  let rows: unknown[] = [draftInvoice, { ...draftInvoice, carrier_id: 'carrier-2', carrier_name: 'Patel Transport', id: 'inv-9', version: 2, number: 'DDF-1001', status: 'SENT', overdue: true, due_on: '2026-12-20', sent_at: '2026-12-13T10:00:00Z' }];
  let sent: unknown[] = [];
  operations.feeInvoices = (async () => rows) as never;
  operations.sendFeeInvoice = (async (...args: unknown[]) => { sent = args; rows = [{ ...draftInvoice, id: 'inv-10', version: 1, number: 'DDF-1002', status: 'SENT', due_on: '2027-01-05', sent_at: '2026-12-29T10:00:00Z', email_status: 'SENT' }, rows[1]]; return rows[0]; }) as never;
  api.companySettings = (async () => ({ data: { company_name: 'Acme Dispatch' } })) as never;
  render(React.createElement(React.Fragment, null, React.createElement(ConfirmDialogHost), React.createElement(InvoicesPage, { slug: 'acme' })));
  const table = await screen.findByRole('table', { name: 'Invoices' });
  const patel = within(table).getByText('Patel Transport').closest('tr')!;
  assert.ok(within(patel).getByText('Overdue since Dec 20'));
  const lakeshore = within(table).getByText('Lakeshore Haulage').closest('tr')!;
  assert.ok(within(lakeshore).getByText('$296.31')); assert.ok(within(lakeshore).getByText('8.5 % of $3,320.00')); assert.ok(within(lakeshore).getByText('2 loads'));
  await user.click(within(lakeshore).getByRole('button', { name: 'Send invoice: Lakeshore Haulage, Dec 21 – 27' }));
  assert.ok(await screen.findByText(/A PDF of the invoice goes to .* from your company mailbox/));
  await user.click(await screen.findByRole('button', { name: 'Send invoice' }));
  assert.deepEqual(sent, ['acme', 'carrier-1', '2026-12-21']);
  // The invoice opens once it is sent.
  assert.ok(await screen.findByRole('heading', { level: 1, name: 'Invoice DDF-1002' }, { timeout: 3000 }));
  assert.ok(screen.getByText(/^Lakeshore Haulage · dispatch fee/));
  assert.ok(screen.getByText(/Sent · due Jan 5/));
  assert.ok(screen.getByRole('link', { name: 'View PDF' }).getAttribute('href')?.endsWith('/fee-invoices/inv-10/pdf'));
  assert.equal(within(screen.getByRole('table', { name: 'Invoice loads', hidden: true })).getAllByRole('row', { hidden: true }).length, 3);
});

test('Invoices points to the carrier when drafts have no fee yet', async () => {
  operations.feeInvoices = (async () => [{ ...draftInvoice, fee_percent: null, fee: null, tax: null, total: null }]) as never;
  render(React.createElement(InvoicesPage, { slug: 'acme' }));
  const alert = await screen.findByRole('alert');
  assert.ok(alert.textContent?.includes('Edit the carrier and enter its fee'));
  assert.equal((screen.getByRole('button', { name: /Send invoice:/ }) as HTMLButtonElement).disabled, true);
});

test('Invoices offers Send again after a failed email, and the failure reason on the invoice', async () => {
  const user = userEvent.setup({ document });
  const failed = { ...draftInvoice, id: 'inv-11', version: 3, number: 'DDF-1003', status: 'SENT', due_on: '2027-01-05', sent_at: '2026-12-29T10:00:00Z', carrier_email: 'ops@lakeshore.test', email_status: 'FAILED', email_error: 'Your mailbox refused the sign-in.' };
  let resent: unknown[] = [];
  operations.feeInvoices = (async () => [failed]) as never;
  operations.emailFeeInvoice = (async (...args: unknown[]) => { resent = args; return { ...failed, email_status: 'QUEUED' }; }) as never;
  render(React.createElement(React.Fragment, null, React.createElement(ConfirmDialogHost), React.createElement(InvoicesPage, { slug: 'acme' })));
  const row = (await screen.findByText('Lakeshore Haulage')).closest('tr')!;
  assert.ok(within(row).getByText('Email failed'));
  await user.click(within(row).getByRole('button', { name: 'Send again: Lakeshore Haulage, Dec 21 – 27' }));
  await user.click(await screen.findByRole('button', { name: 'Send again' }));
  await waitFor(() => assert.deepEqual(resent, ['acme', { id: 'inv-11', version: 3 }]));
});

test('Brokers search and sort by loads or last load; Invoices search and filter', async () => {
  const user = userEvent.setup({ document });
  const recent = new Date().toISOString();
  const { unmount } = render(React.createElement(BrokersPage, { jobs: [
    load('A', { name: 'Northline Logistics', phone: '905-555-0142' }, { lifecycleStatus: 'COMPLETED', scheduledTime: recent }),
    load('B', { name: 'Maple Freight' }, { scheduledTime: '2026-01-05T20:00:00Z' }),
  ], timeZone: 'America/Toronto' }));
  const brokerNames = () => within(screen.getByRole('table', { name: 'Brokers' })).getAllByRole('row').slice(1).map(row => row.querySelector('td')!.textContent);
  await user.type(screen.getByLabelText('Search brokers'), 'maple');
  assert.deepEqual(brokerNames(), ['Maple Freight']);
  await user.clear(screen.getByLabelText('Search brokers'));
  assert.equal(screen.queryByText('PODs missing'), null);
  assert.equal(screen.queryByRole('combobox', { name: 'Filter brokers' }), null);
  await user.click(screen.getByRole('combobox', { name: 'Sort brokers' }));
  await user.click(await screen.findByRole('option', { name: 'Last load' }));
  assert.deepEqual(brokerNames(), ['Northline Logistics', 'Maple Freight']);
  unmount();
  operations.feeInvoices = (async () => [draftInvoice, { ...draftInvoice, carrier_id: 'carrier-2', carrier_name: 'Patel Transport', id: 'inv-9', version: 2, number: 'DDF-1001', status: 'SENT', overdue: true, due_on: '2026-12-20', sent_at: '2026-12-13T10:00:00Z' }]) as never;
  render(React.createElement(InvoicesPage, { slug: 'acme' }));
  const carriers = () => within(screen.getByRole('table', { name: 'Invoices' })).getAllByRole('row').slice(1).map(row => row.querySelector('td div')!.textContent);
  await screen.findByRole('table', { name: 'Invoices' });
  await user.type(screen.getByLabelText('Search invoices'), 'DDF-1001');
  assert.deepEqual(carriers(), ['Patel Transport']);
  await user.clear(screen.getByLabelText('Search invoices'));
  await user.click(screen.getByRole('combobox', { name: 'Filter by status' }));
  await user.click(await screen.findByRole('option', { name: 'To send' }));
  assert.deepEqual(carriers(), ['Lakeshore Haulage']);
});
