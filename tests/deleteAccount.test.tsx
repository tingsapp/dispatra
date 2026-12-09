import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import React from 'react';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/acme/profile', pretendToBeVisual: true });
for (const name of ['window','document','navigator','HTMLElement','HTMLInputElement','Element','Node','NodeFilter','Event','CustomEvent','MutationObserver','getComputedStyle','localStorage','sessionStorage','location','history']) Object.defineProperty(globalThis,name,{configurable:true,writable:true,value:dom.window[name as keyof Window]});
const { render, screen, cleanup, fireEvent, waitFor } = await import('@testing-library/react');
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
const { DeleteAccount, pendingWork } = await import('../src/portal/DeleteAccount');
const { api, ApiError } = await import('../src/portal/api');
const original = { ...api };
const clear = { open_orders: 0, open_routes: 0, unresolved_issues: 0, email_orders_to_review: 0, can_delete: true };
afterEach(() => { cleanup(); Object.assign(api, original); });
function mount() {
  const cache = new QueryClient({ defaultOptions:{ queries:{retry:false,gcTime:0}, mutations:{retry:false,gcTime:0} } });
  render(<QueryClientProvider client={cache}><DeleteAccount slug="acme" company="Acme Freight" /></QueryClientProvider>);
}

test('the popup lists pending work instead of the deletion form', async () => {
  api.accountDeletionCheck = async () => ({ ...clear, open_orders: 2, open_routes: 1, email_orders_to_review: 1, can_delete: false });
  mount();
  fireEvent.click(screen.getByRole('button', { name: 'Delete account' }));
  await screen.findByText('2 open orders');
  assert.ok(screen.getByText('1 planned or active route'));
  assert.ok(screen.getByText('1 email order waiting for review'));
  assert.equal(screen.queryByRole('button', { name: 'Confirm deletion' }), null);
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  assert.equal(screen.queryByText('2 open orders'), null);
  assert.deepEqual(pendingWork(clear), []);
});

test('deletion asks for a reason and password before confirming', async () => {
  api.accountDeletionCheck = async () => clear;
  const sent: unknown[] = [];
  let fail = true;
  api.deleteAccount = async (slug, body) => {
    assert.equal(slug, 'acme'); sent.push(body);
    if (fail) { fail = false; throw new ApiError(400, 'Password is incorrect.'); }
    return { deleted_at: '2026-12-09T10:00:00Z' };
  };
  mount();
  fireEvent.click(screen.getByRole('button', { name: 'Delete account' }));
  fireEvent.click(await screen.findByRole('radio', { name: 'Another reason' }));
  assert.equal((screen.getByRole('textbox', { name: 'Tell us more' }) as HTMLTextAreaElement).required, true);
  fireEvent.change(screen.getByRole('textbox', { name: 'Tell us more' }), { target: { value: '  Closing for winter  ' } });
  fireEvent.change(screen.getByLabelText('Enter your password to confirm'), { target: { value: 'wrong' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirm deletion' }));
  await screen.findByText('Password is incorrect.');
  fireEvent.change(screen.getByLabelText('Enter your password to confirm'), { target: { value: 'right-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirm deletion' }));
  await waitFor(() => assert.equal(sent.length, 2));
  // Success keeps the form locked while the page moves to /login?account=deleted.
  await waitFor(() => assert.equal((screen.getByRole('button', { name: 'Deleting…' }) as HTMLButtonElement).disabled, true));
  assert.deepEqual(sent.at(-1), { reason: 'OTHER', details: 'Closing for winter', password: 'right-password' });
});
