import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/acme', pretendToBeVisual: true });
for (const name of ['window','document','navigator','HTMLElement','HTMLInputElement','Element','Node','NodeFilter','Event','CustomEvent','MutationObserver','getComputedStyle','localStorage','sessionStorage','location','history','MessageEvent']) Object.defineProperty(globalThis, name, { configurable: true, value: dom.window[name as keyof Window] });
HTMLElement.prototype.scrollIntoView = () => {};
window.matchMedia = (() => ({ matches: true, addEventListener() {}, removeEventListener() {} })) as never;
const { render, screen, cleanup, within, waitFor } = await import('@testing-library/react');
const { default: userEvent } = await import('@testing-library/user-event');
const { operations } = await import('../src/operations/api');
const { ConfirmDialogHost } = await import('../src/components/ui/ConfirmDialog');
const { LoadBoardsPage } = await import('../src/freight/LoadBoardsPage');
const { LoadBoardDrafts } = await import('../src/components/monitor/LoadBoardDrafts');
import type { BoardDraft, Connector, LoadBoardState } from '../src/operations/api';

const original = { ...operations };
let cache: QueryClient;
function mount(node: React.ReactElement) { cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } }); render(<QueryClientProvider client={cache}><ConfirmDialogHost />{node}</QueryClientProvider>); return userEvent.setup({ document }); }
afterEach(() => { cleanup(); cache?.clear(); Object.assign(operations, original); });
after(() => dom.window.close());

const board = (status: Connector['status'], extra: Partial<Connector> = {}): Connector => ({ id: 'testboard', name: 'Test Load Board', initials: 'TLB', kind: 'load_board', auth: 'api_key', ready: true, paused: false, imported: 0, review_count: 0, sign_in: false,
  description: 'Invented loads for trying the load board flow.', status, version: status === 'NOT_CONNECTED' ? null : 3, account: status === 'NOT_CONNECTED' ? null : 'Test Load Board account',
  message: status === 'CONNECTED' ? 'Connected. Loads near your trucks appear on the Monitor as drafts.' : null, last_sync_at: null,
  credential_fields: [{ key: 'base_url', label: 'Board address', secret: false }, { key: 'api_key', label: 'API key', secret: true }], ...extra });
const samsara = { ...board('NOT_CONNECTED'), id: 'samsara', name: 'Samsara', kind: 'eld', credential_fields: [] } as Connector;

test('Integration connects the Test Load Board: test the key, then connect', async () => {
  let connected = false; const tested: Record<string, string>[] = [];
  operations.connectors = async () => [samsara, board(connected ? 'CONNECTED' : 'NOT_CONNECTED')];
  operations.testConnector = async (_slug, _provider, credentials) => { tested.push(credentials); if (credentials.api_key === 'bad') throw new Error('The board refused this API key. Check the key and try again.'); return { account_id: 'acct_1', account: 'Test Load Board account' }; };
  operations.connectConnector = async () => { connected = true; return { connector: board('CONNECTED'), authorization_url: null }; };
  const user = mount(<LoadBoardsPage slug="acme" />);
  const section = within(await screen.findByRole('region', { name: 'Load boards' }));
  await section.findByRole('heading', { level: 3, name: 'Test Load Board' });
  assert.deepEqual(section.getAllByRole('heading', { level: 3 }).map(h => h.textContent), ['Test Load Board', 'DAT One', 'Loadlink', 'Truckstop', '123Loadboard']);
  await user.click(within(section.getByRole('heading', { name: 'Test Load Board' }).closest('li')!).getByRole('button', { name: 'Connect' }));
  const dialog = within(await screen.findByLabelText('Connect Test Load Board'));
  assert.equal((dialog.getByLabelText('Board address') as HTMLInputElement).value, 'https://test-loadboard-pied.vercel.app');
  assert.equal(dialog.getByRole('button', { name: 'Connect' }).hasAttribute('disabled'), true);
  await user.type(dialog.getByLabelText('API key'), 'bad');
  await user.click(dialog.getByRole('button', { name: 'Test connection' }));
  assert.match((await dialog.findByRole('alert')).textContent!, /refused this API key/);
  await user.clear(dialog.getByLabelText('API key')); await user.type(dialog.getByLabelText('API key'), 'tlb_good');
  await user.click(dialog.getByRole('button', { name: 'Test connection' }));
  assert.match((await dialog.findByRole('status')).textContent!, /Key works: Test Load Board account/);
  assert.deepEqual(tested.at(-1), { base_url: 'https://test-loadboard-pied.vercel.app', api_key: 'tlb_good' });
  await user.click(dialog.getByRole('button', { name: 'Connect' }));
  await waitFor(() => assert.equal(screen.queryByLabelText('Connect Test Load Board'), null));
  assert.ok(await screen.findByText('Connected'));
  assert.ok(screen.getByRole('button', { name: 'Disconnect' }));
  assert.ok(screen.getByText(/First search runs when the Monitor opens/));
});

test('Connect opens the board sign-in in a pop-up; the pop-up finishes and the list refreshes', async () => {
  let connected = false; const opened: { location: { href: string }; closed: boolean; focus(): void; close(): void }[] = []; const asked: (number | null | undefined)[] = [];
  operations.connectors = async () => [board(connected ? 'CONNECTED' : 'NOT_CONNECTED', { sign_in: true })];
  operations.connectorSignIn = async (_slug, _provider, version) => { asked.push(version); return { authorization_url: 'https://board.example/api/oauth/authorize?state=s' }; };
  const realOpen = window.open;
  window.open = (() => { const popup = { location: { href: '' }, closed: false, focus() {}, close() { this.closed = true; } }; opened.push(popup); return popup; }) as never;
  try {
    const user = mount(<LoadBoardsPage slug="acme" />);
    const section = within(await screen.findByRole('region', { name: 'Load boards' }));
    assert.ok(await section.findByRole('button', { name: 'Use an API key' }));
    await user.click(within(section.getByRole('heading', { name: 'Test Load Board' }).closest('li')!).getByRole('button', { name: 'Connect' }));
    await waitFor(() => assert.equal(opened[0]?.location.href, 'https://board.example/api/oauth/authorize?state=s'));
    assert.deepEqual(asked, [null]);
    assert.equal(screen.queryByLabelText('Connect Test Load Board'), null);
    assert.ok(section.getByRole('button', { name: /Waiting/ }));
    connected = true;
    window.dispatchEvent(new MessageEvent('message', { origin: window.location.origin, data: { type: 'dispatra:connector-signed-in' } }));
    assert.ok(await screen.findByText('Connected'));
  } finally { window.open = realOpen; }
});

test('Back from the board with a code: this tab finishes the sign-in and cleans the address', async () => {
  const finished: string[][] = [];
  operations.connectors = async () => [board(finished.length ? 'CONNECTED' : 'NOT_CONNECTED', { sign_in: true })];
  operations.finishConnectorSignIn = async (slug, provider, code, state) => { finished.push([slug, provider, code, state]); return { connector: board('CONNECTED'), authorization_url: null }; };
  window.history.replaceState(null, '', '/acme/integrations?code=tlb_code.a.b&state=sealed');
  mount(<LoadBoardsPage slug="acme" />);
  await waitFor(() => assert.deepEqual(finished, [['acme', 'testboard', 'tlb_code.a.b', 'sealed']]));
  assert.equal(window.location.search, '');
  assert.ok(await screen.findByText('Connected'));
  window.history.replaceState(null, '', '/acme');
});

test('A cancelled sign-in says so', async () => {
  operations.connectors = async () => [board('NOT_CONNECTED', { sign_in: true })];
  window.history.replaceState(null, '', '/acme/integrations?error=access_denied&state=s');
  mount(<LoadBoardsPage slug="acme" />);
  assert.match((await screen.findByRole('alert')).textContent!, /Sign-in was cancelled/);
  window.history.replaceState(null, '', '/acme');
});

test('Disconnect asks first', async () => {
  let disconnected: number | null = null;
  operations.connectors = async () => [board(disconnected ? 'DISCONNECTED' : 'CONNECTED', { last_sync_at: '2027-01-05T14:05:00Z' })];
  operations.disconnectConnector = async (_slug, _provider, version) => { disconnected = version; return board('DISCONNECTED'); };
  const user = mount(<LoadBoardsPage slug="acme" />);
  await user.click(await screen.findByRole('button', { name: 'Disconnect' }));
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Disconnect' }));
  await waitFor(() => assert.equal(disconnected, 3));
  assert.ok((await screen.findAllByRole('button', { name: 'Connect' })).length > 0);
});

const draft = (id: string, extra: Partial<BoardDraft['listing']> = {}): BoardDraft => ({ id, version: 1, status: 'NEW', provider: 'testboard', board: 'Test Load Board', deadhead_miles: 12,
  found_at: new Date(Date.now() - 5 * 60_000).toISOString(), seen_at: new Date().toISOString(),
  truck: { vehicle_id: 'v1', unit_number: '101', driver_id: 'd1', driver_name: 'Harjit Sandhu', carrier_id: 'c1', carrier_name: 'ALX Ltd.' },
  listing: { external_id: `TLB-${id}`, posted_at: new Date(Date.now() - 20 * 60_000).toISOString(), expires_at: null, load_type: 'FULL', length_ft: 53, weight_lbs: 38400, commodity: 'Paper products', trip_miles: 141, comments: 'Must have load locks', test: true,
    origin: { city: 'Vancouver', state: 'BC', country: 'CA', lat: 49.28, lng: -123.12 }, destination: { city: 'Seattle', state: 'WA', country: 'US', lat: 47.6, lng: -122.33 },
    pickup: { earliest: '2027-01-06T16:00:00Z', latest: null }, delivery: null, equipment: { code: 'V', name: 'Dry van' },
    rate: { amount: 650, currency: 'USD', per_mile: 4.61 }, broker: { name: 'Bluewater Test Logistics', contact: 'Maria Lopez', phone: '(214) 555-0101', email: '', mc: '900101' }, ...extra } });
const boards = [{ provider: 'testboard', name: 'Test Load Board', status: 'CONNECTED', last_sync_at: new Date(Date.now() - 2 * 60_000).toISOString(), error: null }];

test('Monitor rows show the lane, pay, truck and broker; Call dials and Ignore removes the card', async () => {
  const dismissed: string[] = [];
  operations.loadBoard = async () => ({ added: 0, boards, drafts: [draft('a'), draft('b', { origin: { city: 'Surrey', state: 'BC', country: 'CA', lat: 49.19, lng: -122.85 } })] }) as LoadBoardState;
  operations.dismissBoardDraft = async (_slug, row) => { dismissed.push(row.id); return { ...draft(row.id), status: 'DISMISSED', version: 2 }; };
  const user = mount(<LoadBoardDrafts slug="acme" timeZone="America/Vancouver" onOpenIntegration={() => {}} />);
  const panel = within(await screen.findByRole('region', { name: 'Load board' }));
  await waitFor(() => assert.equal(panel.getAllByRole('listitem').length, 2));
  const card = within(panel.getAllByRole('listitem')[0]);
  assert.ok(card.getByText('Vancouver, BC → Seattle, WA'));
  assert.ok(card.getByText('$650')); assert.ok(card.getByText('4.61/mi'));
  assert.ok(card.getByText('Suggested')); assert.ok(card.getByText('Harjit Sandhu')); assert.ok(card.getByText('Unit 101 · 12 mi empty · ALX Ltd.'));
  assert.match(card.getByText(/^Dry van/).textContent!, /38,400 lb/); assert.ok(card.getByText('Must have load locks'));
  assert.match(card.getByText(/Pickup/).textContent!, /Pickup (Wed, Jan 6|Today|Tomorrow) 08:00 · 141 mi/);
  assert.equal(card.getByRole('link', { name: 'Call Bluewater Test Logistics about Vancouver, BC → Seattle, WA' }).getAttribute('href'), 'tel:2145550101');
  assert.match(panel.getAllByText(/searched 2 min ago/)[0].textContent!, /Near your free trucks/);
  await user.click(card.getByRole('button', { name: 'Ignore Vancouver, BC → Seattle, WA' }));
  await waitFor(() => assert.equal(panel.getAllByRole('listitem').length, 1));
  assert.deepEqual(dismissed, ['a']);
});

test('Search now, an empty board, a refused key, and no board connected', async () => {
  let refreshed = 0;
  operations.loadBoard = async () => ({ added: 0, boards, drafts: [] }) as LoadBoardState;
  operations.refreshLoadBoard = async () => { refreshed += 1; return { added: 1, boards, drafts: [draft('c')] } as LoadBoardState; };
  const user = mount(<LoadBoardDrafts slug="acme" onOpenIntegration={() => {}} />);
  assert.ok(await screen.findByText(/No loads near your free trucks right now/));
  await user.click(screen.getByRole('button', { name: 'Search the board now' }));
  await waitFor(() => assert.equal(screen.getAllByRole('listitem').length, 1));
  assert.equal(refreshed, 1);
  cleanup(); cache.clear();

  let opened = 0;
  operations.loadBoard = async () => ({ added: 0, drafts: [], boards: [{ ...boards[0], status: 'RECONNECT_REQUIRED', error: 'The board refused the saved API key. Reconnect it under Integration.' }] }) as LoadBoardState;
  const again = mount(<LoadBoardDrafts slug="acme" onOpenIntegration={() => { opened += 1; }} />);
  assert.match((await screen.findByRole('alert')).textContent!, /refused the saved API key/);
  await again.click(screen.getByRole('button', { name: 'Open Integration' }));
  assert.equal(opened, 1);
  cleanup(); cache.clear();

  operations.loadBoard = async () => ({ added: 0, drafts: [], boards: [] }) as LoadBoardState;
  mount(<LoadBoardDrafts slug="acme" onOpenIntegration={() => {}} />);
  await waitFor(() => assert.equal(screen.queryByRole('region', { name: 'Load board' }) === null, true, 'the panel is gone'));
});
