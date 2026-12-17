import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import React from 'react';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost', pretendToBeVisual: true });
for (const name of ['window','document','navigator','HTMLElement','HTMLInputElement','Element','Node','Event','CustomEvent','MutationObserver','getComputedStyle','localStorage']) Object.defineProperty(globalThis,name,{configurable:true,writable:true,value:dom.window[name as keyof Window]});
HTMLElement.prototype.scrollIntoView=()=>{};
const { render: rawRender, screen, cleanup } = await import('@testing-library/react');
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
const { default: userEvent } = await import('@testing-library/user-event');
const { IntakeDialog } = await import('../src/components/orders/EmailIntake');
const api = await import('../src/operations/api');
const render = (ui: React.ReactElement) => rawRender(React.createElement(QueryClientProvider, { client: new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } }) }, ui));
afterEach(() => cleanup());

const reply = { id: 'intake-2', version: 3, received_at: '2026-12-17T17:00:00Z', from_address: 'alice@example.com', from_name: 'Alice', subject: 'Re: DDO-2032',
  status: 'NEEDS_REVIEW', sender_verified: true, shipper_id: 'shipper-1', shipper_name: 'Fresh Test', summary: 'Asks to cancel DDO-2032: The customer closed today.',
  missing: ['The Shipper asks to cancel order DDO-2032. Review the request and update the order.'], order_id: null, order_number: null, error_code: null, draft: null,
  reply_to_order_id: 'order-1', reply_order_number: 'DDO-2032', reply_intent: 'CANCEL', body: 'Please cancel it.' };

test('a cancel request opens its order or is dismissed; nothing is offered as a new booking', async () => {
  const ops = api.operations as Record<string, unknown>, all = api.allOperations as Record<string, unknown>;
  const discarded: string[] = [], shown: string[] = [];
  ops.emailIntake = async () => reply; all.shippers = async () => []; ops.discardEmailIntake = async (_: string, row: { id: string }) => { discarded.push(row.id); return reply; };
  render(React.createElement(IntakeDialog, { slug: 'acme', id: 'intake-2', onClose: () => {}, onChanged: () => {}, onNotification: () => {}, onCompleteDraft: () => assert.fail('not a draft'), onShowOrder: (number: string) => { shown.push(number); } }));
  assert.ok(await screen.findByText('Shipper asks to cancel DDO-2032'));
  assert.ok(screen.getByText('The customer closed today.'));
  assert.equal(screen.queryByText(/Needed before this can become an Order/), null);
  assert.equal(screen.queryByRole('button', { name: 'Complete order' }), null);
  const user = userEvent.setup({ document });
  await user.click(screen.getByRole('button', { name: 'Open DDO-2032' }));
  assert.deepEqual(shown, ['DDO-2032']);
  await user.click(screen.getByRole('button', { name: 'Dismiss' }));
  assert.deepEqual(discarded, ['intake-2']);
});

test('a mailbox signed in with Microsoft shows who it is, the sign-in result, and hides the app password until asked', async () => {
  const { MailboxSettings } = await import('../src/components/orders/EmailIntake');
  const ops = api.operations as Record<string, unknown>;
  ops.mailbox = async () => ({ auth_kind: 'MICROSOFT', host: 'outlook.office365.com', port: 993, username: 'dispatch@carrier.test', folder: 'INBOX', smtp_host: 'smtp.office365.com', smtp_port: 587,
    enabled: true, last_polled_at: null, last_error: null, version: 2 });
  ops.emailIntakes = async () => [];
  window.history.replaceState(null, '', '/acme/settings?tab=mailbox&mailbox=CONNECTED');
  render(React.createElement(MailboxSettings, { slug: 'acme' }));
  assert.ok(await screen.findByText('Mailbox connected. New emails are read about once a minute.'));
  assert.equal(window.location.search, '?tab=mailbox', 'The result is shown once, not again on reload');
  assert.ok(screen.getByText('dispatch@carrier.test'));
  assert.ok(screen.getByRole('button', { name: 'Sign in with Microsoft again' }));
  assert.ok(screen.getByRole('button', { name: 'Sign in with Google' }));
  assert.equal(screen.queryByLabelText('App password'), null);
  const user = userEvent.setup({ document });
  await user.click(screen.getByRole('button', { name: 'Use an app password instead' }));
  assert.ok(screen.getByLabelText('App password'));
});
