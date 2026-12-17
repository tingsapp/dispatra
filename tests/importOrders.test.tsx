import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import React from 'react';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/acme/orders', pretendToBeVisual: true });
for (const name of ['window','document','navigator','HTMLElement','HTMLInputElement','Element','Node','NodeFilter','Event','CustomEvent','MutationObserver','getComputedStyle','localStorage','location','history','File','FileReader','Blob']) Object.defineProperty(globalThis,name,{configurable:true,writable:true,value:dom.window[name as keyof Window]});
HTMLElement.prototype.scrollIntoView=()=>{};
const { render, screen, cleanup, waitFor } = await import('@testing-library/react');
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
const { default: userEvent } = await import('@testing-library/user-event');
const { allOperations, operations } = await import('../src/operations/api');
const { ImportOrdersDialog, fileProblem, useOrderImport } = await import('../src/components/orders/ImportOrdersDialog');
const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false } } });
const wrap = (ui: React.ReactElement) => React.createElement(QueryClientProvider, { client }, ui);
const originals = { shippers: allOperations.shippers, importOrders: operations.importOrders, emailIntake: operations.emailIntake };
afterEach(() => { cleanup(); client.clear(); Object.assign(allOperations, { shippers: originals.shippers }); Object.assign(operations, { importOrders: originals.importOrders, emailIntake: originals.emailIntake }); });

test('only a csv or xlsx within the 4 MB cap can be chosen', () => {
  assert.equal(fileProblem(null), 'Choose a .csv or .xlsx file.');
  assert.equal(fileProblem(new File(['%PDF'], 'orders.pdf')), 'Choose a .csv or .xlsx file.');
  assert.equal(fileProblem(new File([], 'orders.csv')), 'The file is empty.');
  assert.equal(fileProblem(new File(['x'.repeat(4_000_001)], 'orders.xlsx')), 'The file is larger than 4 MB.');
  assert.equal(fileProblem(new File(['reference\nA'], 'Orders.CSV')), null);
});

test('import hands the chosen file for an active Shipper to the page', async () => {
  const chosen: unknown[] = [];
  Object.assign(allOperations, { shippers: async () => [
    { id: 'fresh', name: 'Fresh', company_name: 'Fresh Test', status: 'ACTIVE', warehouse: {} },
    { id: 'held', name: 'Held', company_name: 'On Hold Co', status: 'ON_HOLD', warehouse: {} }] });
  const user = userEvent.setup();
  render(wrap(React.createElement(ImportOrdersDialog, { slug: 'acme', onClose: () => {}, onImport: upload => chosen.push(upload) })));
  await user.click(screen.getByRole('button', { name: 'Import' }));
  assert.equal(screen.getByRole('alert').textContent, 'Choose the Shipper these orders are for.');
  await user.click(screen.getByRole('combobox', { name: 'Shipper' }));
  assert.equal(screen.queryByRole('option', { name: 'On Hold Co' }), null);
  await user.click(await screen.findByRole('option', { name: 'Fresh Test' }));
  await user.upload(screen.getByLabelText(/^File/), new File(['reference,quantity\nA,2'], 'orders.csv', { type: 'text/csv' }));
  await user.click(screen.getByRole('button', { name: 'Import' }));
  await waitFor(() => assert.deepEqual(chosen, [{ shipper_id: 'fresh', filename: 'orders.csv', content_base64: btoa('reference,quantity\nA,2') }]));
});

test('the import stays busy from the upload until the Order agent has read the file', async () => {
  let finishUpload: (row: unknown) => void = () => {};
  let status = 'RECEIVED';
  const notices: string[] = [];
  Object.assign(operations, { importOrders: () => new Promise(resolve => { finishUpload = resolve; }), emailIntake: async () => ({ id: 'intake-1', status, subject: 'Imported file: orders.csv' }) });
  let state: { busy: boolean; start: (upload: { shipper_id: string; filename: string; content_base64: string }) => Promise<void> } | null = null;
  const Probe = () => { state = useOrderImport('acme', message => notices.push(message)); return React.createElement('span', null, state.busy ? 'busy' : 'idle'); };
  render(wrap(React.createElement(Probe)));
  assert.equal(screen.getByText(/busy|idle/).textContent, 'idle');
  void state!.start({ shipper_id: 'fresh', filename: 'orders.csv', content_base64: 'eA==' });
  await waitFor(() => assert.equal(screen.getByText(/busy|idle/).textContent, 'busy'));
  finishUpload({ id: 'intake-1', subject: 'Imported file: orders.csv', status: 'RECEIVED' });
  await waitFor(() => assert.equal(client.getQueryState(['operations', 'acme', 'email-intakes', 'intake-1'])?.status, 'success'));
  assert.equal(screen.getByText(/busy|idle/).textContent, 'busy');
  status = 'ORDER_CREATED';
  await client.refetchQueries({ queryKey: ['operations', 'acme', 'email-intakes', 'intake-1'] });
  await waitFor(() => assert.equal(screen.getByText(/busy|idle/).textContent, 'idle'));
  assert.deepEqual(notices, ['orders.csv was read. Its orders and drafts are in this list.']);
});
