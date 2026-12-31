import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import React from 'react';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/demo/carriers', pretendToBeVisual: true });
for (const name of ['window','document','navigator','HTMLElement','HTMLInputElement','Element','Node','Event','CustomEvent','MutationObserver','getComputedStyle','localStorage']) Object.defineProperty(globalThis,name,{configurable:true,writable:true,value:dom.window[name as keyof Window]});
Object.defineProperty(globalThis, 'location', { configurable: true, writable: true, value: dom.window.location });
globalThis.fetch = async () => new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
const { render: rawRender, screen, cleanup, within } = await import('@testing-library/react');
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
const render = (ui: React.ReactElement) => rawRender(React.createElement(QueryClientProvider, { client: new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } }) }, ui));
const { default: userEvent } = await import('@testing-library/user-event');
const { CarrierFile } = await import('../src/freight/DeskPages');
const { operations } = await import('../src/operations/api');
const { api } = await import('../src/portal/api');
const { DOCUMENT_KINDS, documentState } = await import('../src/freight/CarrierDocuments');
const { CarrierForm } = await import('../src/freight/CarrierForm');
const soon = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
afterEach(() => cleanup());

const carrier = { id: 'c1', name: 'Lakeshore Haulage', status: 'Active', contactName: 'Sam', phone: '', email: 'sam@example.com', address: 'Toronto' } as never;
const noop = () => {};

test('carrier file: Documents follows Overview, every packet document has a status and an upload, Overview carries the key facts', async () => {
  const user = userEvent.setup({ document });
  operations.carrierDocuments = (async () => [
    { id: 'd1', version: 1, carrier_id: 'c1', kind: 'INSURANCE', file_name: 'COI.pdf', media_type: 'application/pdf', size: 1000, expires_on: soon, created_at: '2026-12-01T10:00:00Z' },
    { id: 'd2', version: 1, carrier_id: 'c1', kind: 'DISPATCH_AGREEMENT', file_name: 'Agreement.pdf', media_type: 'application/pdf', size: 1000, expires_on: null, created_at: '2026-12-01T10:00:00Z' },
  ]) as never;
  render(React.createElement(CarrierFile, { carrier, jobs: [], onBack: noop, onEdit: noop, onOpenLoad: noop }));
  const tabs = within(screen.getByRole('group', { name: 'Carrier file' })).getAllByRole('button').map(node => node.textContent);
  assert.deepEqual(tabs, ['Overview', 'Documents', 'Trucks', 'Drivers', 'Loads', 'Rates', 'Invoices']);
  assert.ok(screen.getByRole('heading', { name: 'Authority and factoring' }));
  assert.equal(screen.queryByText('Sample data'), null);
  assert.ok(await screen.findByText('2 missing · 1 expiring soon'));
  assert.ok(within(screen.getByRole('region', { name: 'Delete carrier' })).getByRole('button', { name: 'Delete Lakeshore Haulage' }));
  await user.click(screen.getByRole('button', { name: 'Documents' }));
  const table = await screen.findByRole('table', { name: 'Documents' });
  const status = (name: string) => within(within(table).getByText(name).closest('tr')!).getAllByText(/./).map(node => node.textContent).join('|');
  assert.ok(status('Certificate of insurance').includes('Expires in 10 days'));
  assert.ok(status('Dispatch agreement').includes('Valid'));
  assert.ok(status('Operating authority').includes('Missing'));
  assert.ok(status('Void cheque').includes('Optional'));
  assert.equal(within(table).getByRole('link', { name: 'View COI.pdf' }).getAttribute('href'), '/api/v1/companies/demo/carrier-documents/d1/file');
  assert.ok(within(table).getByRole('button', { name: 'Upload Operating authority' }));
  assert.ok(within(table).getByRole('button', { name: 'Replace Certificate of insurance' }));
});

test('document status rule: Valid, Expires in N days, Expired, Missing, No expiry date, Optional', () => {
  const kinds = Object.fromEntries(DOCUMENT_KINDS.map(kind => [kind.kind, kind]));
  const file = (extra: object) => ({ id: 'x', version: 1, carrier_id: 'c1', kind: 'INSURANCE', file_name: 'f.pdf', media_type: 'application/pdf', size: 1, expires_on: null, created_at: '2026-12-01T00:00:00Z', ...extra }) as never;
  const at = '2026-12-29';
  assert.equal(documentState(kinds.INSURANCE, undefined, at).label, 'Missing');
  assert.equal(documentState(kinds.VOID_CHEQUE, undefined, at).label, 'Optional');
  assert.equal(documentState(kinds.INSURANCE, file({}), at).label, 'No expiry date');
  assert.equal(documentState(kinds.INSURANCE, file({ expires_on: '2026-12-28' }), at).state, 'Expired');
  assert.equal(documentState(kinds.INSURANCE, file({ expires_on: '2026-12-29' }), at).label, 'Expires today');
  assert.equal(documentState(kinds.INSURANCE, file({ expires_on: '2027-01-28' }), at).label, 'Expires in 30 days');
  assert.equal(documentState(kinds.INSURANCE, file({ expires_on: '2027-01-29' }), at).label, 'Valid');
  assert.equal(documentState(kinds.DISPATCH_AGREEMENT, file({ kind: 'DISPATCH_AGREEMENT' }), at).label, 'Valid');
});

test('carrier form requires the fee (the former standard fee prefills it) and sends company, authority, fee, factoring and lanes in per-km units', async () => {
  const user = userEvent.setup({ document });
  let sent: Record<string, any> | undefined;
  operations.updateShipper = (async (_slug: string, _row: unknown, body: Record<string, any>) => { sent = body; return { name: body.name }; }) as never;
  const record = { id: 'c1', version: 2, name: 'Lakeshore Haulage', company_name: 'Lakeshore Haulage', email: 'sam@example.com', phone: '', status: 'ACTIVE', instructions: '',
    warehouse: { text: '43 Powell St, Vancouver, BC', city: 'Vancouver', province: 'BC', postal_code: 'V6A 1E9', country: 'CA', latitude: 49.28, longitude: -123.1 }, discount: { kind: 'NONE', value: '0' }, email_updates: true,
    freight: { contact_name: 'Sam', dot_number: '', mc_number: '', nsc_number: '', fee_percent: null, factoring_company: '', factoring_email: '', cost_per_km: null, min_rate_per_km: null, max_deadhead_km: null, lanes: [] } } as never;
  let done = false;
  render(React.createElement(CarrierForm, { slug: 'demo', carrier: record, standardFee: '8.9', unit: 'mi', onClose: noop, onSaved: () => { done = true; } }));
  const fee = screen.getByLabelText('Dispatch fee (%)') as HTMLInputElement;
  assert.equal(fee.value, '8.9'); assert.equal(fee.required, true);
  for (const name of ['Company', 'Full name', 'Phone', 'Email']) assert.ok(screen.getByLabelText(name));
  assert.equal(screen.queryByText(/Home terminal|optional/i), null);
  await user.type(screen.getByLabelText(/MC number/), 'MC-123456');
  await user.clear(fee);
  await user.type(screen.getByLabelText(/Lowest rate per mi/), '2.50');
  await user.click(screen.getByRole('button', { name: 'Add lane' }));
  await user.click(screen.getByRole('button', { name: 'Save carrier' }));
  assert.ok(screen.getByRole('alert').textContent?.includes('Enter this carrier’s dispatch fee'));
  assert.ok(screen.getByRole('alert').textContent?.includes('Each lane needs a from and a to'));
  await user.type(fee, '7');
  await user.type(screen.getByLabelText('Lane 1 from'), 'Vancouver, BC');
  await user.type(screen.getByLabelText('Lane 1 to'), 'Calgary, AB');
  await user.click(screen.getByRole('button', { name: 'Save carrier' }));
  assert.ok(done && sent);
  assert.equal(sent.kind, 'BUSINESS'); assert.equal(sent.company_name, 'Lakeshore Haulage');
  assert.equal(sent.freight.mc_number, 'MC-123456'); assert.equal(sent.freight.fee_percent, '7');
  assert.equal(sent.freight.min_rate_per_km, (2.5 / 1.609344).toFixed(4));
  assert.deepEqual(sent.freight.lanes, [{ origin: 'Vancouver, BC', destination: 'Calgary, AB', min_rate_per_km: null, note: '' }]);
  assert.equal('rate_card_ids' in sent, false); assert.equal('assigned_driver_id' in sent, false); assert.equal('warehouse' in sent, false);
});

test('carrier file billing and Invoices tab show only this carrier\'s real invoices', async () => {
  const user = userEvent.setup({ document });
  const base = { carrier_email: '', week_end: '2026-12-27', overdue: false, fee_percent: '8.5', gross: '3320.00', fee: '282.20', tax: '14.11', total: '296.31', loads: [{}, {}] };
  operations.feeInvoices = (async () => [
    { ...base, carrier_id: 'c1', carrier_name: 'Lakeshore Haulage', week_start: '2026-12-21', id: 'i1', version: 1, number: 'DDF-1002', status: 'SENT', overdue: true, due_on: '2026-12-28', sent_at: '2026-12-21T10:00:00Z' },
    { ...base, carrier_id: 'c1', carrier_name: 'Lakeshore Haulage', week_start: '2026-12-28', week_end: '2027-01-03', status: 'OPEN', loads: [{}] },
    { ...base, carrier_id: 'c2', carrier_name: 'Patel Transport', week_start: '2026-12-21', id: 'i2', version: 1, number: 'DDF-1003', status: 'PAID', due_on: '2026-12-28', sent_at: '2026-12-21T10:00:00Z' },
  ]) as never;
  api.companySettings = (async () => ({ data: { dispatch_fee_percent: '8.5', invoice_week_ends: 'SUNDAY', invoice_due_days: 7 } })) as never;
  render(React.createElement(CarrierFile, { carrier, jobs: [], onBack: noop, onEdit: noop, onOpenLoad: noop }));
  assert.ok(await screen.findByText('8.5 % (former standard fee)'));
  assert.ok(screen.getByText('Weekly, week ends Sunday, due in 7 days'));
  assert.ok(await screen.findByText('$296.31 · Overdue since Dec 28'));
  await user.click(screen.getByRole('button', { name: 'Invoices' }));
  const rows = within(screen.getByRole('table', { name: 'Invoices' })).getAllByRole('row').slice(1).map(row => row.textContent);
  assert.equal(rows.length, 2);
  assert.ok(rows[0]!.startsWith('Dec 21 – 27DDF-1002'));
  assert.ok(rows[1]!.includes('This week'));
  assert.equal(screen.queryByText(/Patel|DDF-1003/), null);
  // Overdue sent invoice: Mark paid right in the carrier file.
  assert.ok(screen.getByRole('button', { name: 'Mark paid: Lakeshore Haulage, Dec 21 – 27' }));
});

test('load details measure the road path for the rate per mile', async () => {
  const { pathKm } = await import('../src/freight/LoadDetails');
  // Vancouver to Calgary in a straight line is about 675 km; a path along two legs is longer.
  const direct = pathKm([[49.2827, -123.1207], [51.0447, -114.0719]]);
  assert.ok(direct > 660 && direct < 690, String(direct));
  assert.ok(pathKm([[49.2827, -123.1207], [50.6745, -120.3273], [51.0447, -114.0719]]) > direct);
  assert.equal(pathKm([[49.28, -123.12]]), 0);
});
