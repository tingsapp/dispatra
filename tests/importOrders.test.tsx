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
const { ImportOrdersDialog, fileProblem } = await import('../src/components/orders/ImportOrdersDialog');
const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false } } });
const wrap = (ui: React.ReactElement) => React.createElement(QueryClientProvider, { client }, ui);
const originals = { shippers: allOperations.shippers, importOrders: operations.importOrders };
afterEach(() => { cleanup(); client.clear(); Object.assign(allOperations, { shippers: originals.shippers }); Object.assign(operations, { importOrders: originals.importOrders }); });

test('only a csv or xlsx within the 4 MB cap can be chosen', () => {
  assert.equal(fileProblem(null), 'Choose a .csv or .xlsx file.');
  assert.equal(fileProblem(new File(['%PDF'], 'orders.pdf')), 'Choose a .csv or .xlsx file.');
  assert.equal(fileProblem(new File([], 'orders.csv')), 'The file is empty.');
  assert.equal(fileProblem(new File(['x'.repeat(4_000_001)], 'orders.xlsx')), 'The file is larger than 4 MB.');
  assert.equal(fileProblem(new File(['reference\nA'], 'Orders.CSV')), null);
});

test('import uploads the chosen file for an active Shipper', async () => {
  const sent: unknown[] = []; const queued: string[] = [];
  Object.assign(allOperations, { shippers: async () => [
    { id: 'fresh', name: 'Fresh', company_name: 'Fresh Test', status: 'ACTIVE', warehouse: {} },
    { id: 'held', name: 'Held', company_name: 'On Hold Co', status: 'ON_HOLD', warehouse: {} }] });
  Object.assign(operations, { importOrders: async (slug: string, body: unknown) => { sent.push([slug, body]); return { id: 'intake-1', subject: 'Imported file: orders.csv' }; } });
  const user = userEvent.setup();
  render(wrap(React.createElement(ImportOrdersDialog, { slug: 'acme', onClose: () => {}, onQueued: row => queued.push(row.id) })));
  await user.click(screen.getByRole('button', { name: 'Import' }));
  assert.equal(screen.getByRole('alert').textContent, 'Choose the Shipper these orders are for.');
  await user.click(screen.getByRole('combobox', { name: 'Shipper' }));
  assert.equal(screen.queryByRole('option', { name: 'On Hold Co' }), null);
  await user.click(await screen.findByRole('option', { name: 'Fresh Test' }));
  await user.upload(screen.getByLabelText(/^File/), new File(['reference,quantity\nA,2'], 'orders.csv', { type: 'text/csv' }));
  await user.click(screen.getByRole('button', { name: 'Import' }));
  await waitFor(() => assert.deepEqual(queued, ['intake-1']));
  assert.deepEqual(sent, [['acme', { shipper_id: 'fresh', filename: 'orders.csv', content_base64: btoa('reference,quantity\nA,2') }]]);
});
