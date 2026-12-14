import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { after, afterEach, beforeEach, test } from 'node:test';
import React from 'react';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/acme/', pretendToBeVisual: true });
for (const name of ['window', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'Element', 'Node', 'NodeFilter', 'Event', 'CustomEvent', 'MutationObserver', 'getComputedStyle', 'localStorage', 'location', 'history']) Object.defineProperty(globalThis, name, { configurable: true, value: dom.window[name as keyof Window] });
Object.defineProperty(globalThis, 'requestAnimationFrame', { configurable: true, value: dom.window.requestAnimationFrame.bind(dom.window) });
Object.defineProperty(globalThis, 'cancelAnimationFrame', { configurable: true, value: dom.window.cancelAnimationFrame.bind(dom.window) });
HTMLElement.prototype.scrollIntoView = () => {};
let reduced = false;
window.matchMedia = (() => ({ matches: reduced, addEventListener() {}, removeEventListener() {} })) as never;
const { render, screen, cleanup, within, waitFor, act } = await import('@testing-library/react');
const { default: userEvent } = await import('@testing-library/user-event');
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
const { operations } = await import('../src/operations/api');
const { MonitorActions } = await import('../src/components/MonitorActions');
const { ActivityLog } = await import('../src/components/activity/ActivityLog');
const { activityKey } = await import('../src/components/activity/useActivity');
const { syncKey, syncInvalidations } = await import('../src/portal/sync');
import type { CompanyActivityEntry } from '../src/operations/api';
const original = { ...operations };
let cache: InstanceType<typeof QueryClient>;
const entry = (id: string, title: string): CompanyActivityEntry => ({ id, title, source: 'AGENT', agent: 'ORDER', actor: 'AGENT', kind: 'agent.step', level: 'INFO', created_at: '2026-10-13T09:00:00Z', order_id: null, order_number: null });
const page = (items: CompanyActivityEntry[], next_before: string | null = null) => ({ items, next_before, observed_at: '2026-10-13T09:00:00Z', time_zone: 'America/Vancouver' });
beforeEach(() => { reduced = false; Object.defineProperty(document, 'hidden', { configurable: true, value: false }); operations.activity = async () => page([entry('AGENT:1', 'Reading the order queue.')]); operations.vehicles = async () => []; operations.notifications = async () => []; operations.briefing = async () => { throw new Error('briefing totals not mocked'); }; });
afterEach(() => { cleanup(); cache?.clear(); Object.assign(operations, original); });
after(() => dom.window.close());
function Actions({ active }: { active: boolean }) {
  return <MonitorActions active={active} onActionNotification={() => {}} />;
}
function mount(active = true) {
  cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  // The real workspace keeps its sync summary mounted independently of the Monitor inbox.
  cache.setQueryDefaults(syncKey('acme'), { gcTime: Infinity });
  cache.setQueryData(syncKey('acme'), { unread: 0 });
  return render(<QueryClientProvider client={cache}><Actions active={active} /></QueryClientProvider>);
}

test('Monitor briefs once per page load; focusing the composer does not expand or request a briefing', async () => {
  const requests: string[] = [];
  operations.assistant = async (_slug, body) => {
    requests.push(body.kind ?? 'CHAT');
    return { message: body.kind === 'BRIEFING' ? 'Review the waiting orders.' : 'Your orders are ready.', references: [], mode: 'AI', observed_at: new Date().toISOString(), limited: false,
      briefing: body.kind === 'BRIEFING' ? { day: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Vancouver', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()), time_zone: 'America/Vancouver', evening: false, received: 15, unassigned: 12, assigned: 1, in_progress: 1, completed: 1, overdue_count: 0, open_incidents: 2, dispatch_mode: 'AUTO', assigned_by_driver: [{ driver_name: 'Alex Chen', orders: 2 }, { driver_name: 'Sam Lee', orders: 1 }] } : null };
  };
  mount(); const user = userEvent.setup({ document });
  await screen.findByLabelText('Daily briefing');
  assert.deepEqual(requests, ['BRIEFING']);
  assert.equal(screen.getByRole('dialog', {name:'Dispatra'}).getAttribute('data-view'),'briefing');
  assert.ok(screen.getByText('2 open issues to review'));
  assert.ok(screen.getByText('Auto dispatch is on. 2 orders assigned to Alex Chen, 1 to Sam Lee. You can still change them.'));
  assert.equal(screen.queryByRole('heading', { name: 'Dispatra' }), null);
  assert.equal(screen.queryByRole('button', { name: 'Show unassigned' }), null);
  const input = screen.getByRole('textbox', { name: 'Message Dispatra' });
  assert.equal(screen.queryByLabelText('Suggested questions'), null);
  await user.type(input, 'List all new orders.{Enter}');
  await screen.findByText('Your orders are ready.');
  assert.equal(screen.getByRole('dialog', {name:'Dispatra'}).getAttribute('data-view'),'conversation');
  assert.deepEqual(requests, ['BRIEFING', 'CHAT']);
  await user.type(input, 'Next question');
  await user.click(screen.getByRole('button', { name: 'Close Dispatra' }));
  await user.click(input);
  assert.equal(screen.queryByRole('dialog', { name: 'Dispatra' }), null);
  assert.equal((input as HTMLTextAreaElement).value, 'Next question');
  assert.deepEqual(requests, ['BRIEFING', 'CHAT']);
  await user.keyboard('{Enter}');
  await waitFor(() => assert.equal(screen.getAllByText('Your orders are ready.').length, 2));
  assert.equal(screen.getAllByLabelText('Daily briefing').length, 1);
  assert.deepEqual(requests, ['BRIEFING', 'CHAT', 'CHAT']);
  cleanup(); cache.clear();
  mount();
  await screen.findByLabelText('Daily briefing');
  assert.deepEqual(requests, ['BRIEFING', 'CHAT', 'CHAT', 'BRIEFING']);
});

test('secure account requests link to the existing form without a chat write', async () => {
  operations.assistant = async (_slug, body) => body.kind === 'BRIEFING'
    ? { message: 'Briefing ready.', references: [], mode: 'SEARCH', observed_at: new Date().toISOString(), limited: false }
    : { message: 'Open your secure Profile form to finish this request.', references: [], mode: 'SEARCH', observed_at: new Date().toISOString(), limited: false,
        handoff: { destination: 'profile', label: 'Security and account deletion' } };
  mount();
  const user = userEvent.setup({ document });
  await screen.findByText('Briefing ready.');
  await user.type(screen.getByRole('textbox', { name: 'Message Dispatra' }), 'Delete our company account{Enter}');
  const link = await screen.findByRole('link', { name: 'Security and account deletion' });
  assert.equal(link.getAttribute('href'), '/acme/profile?section=security');
  assert.equal(screen.queryByRole('button', { name: 'Confirm' }), null);
});

test('the open briefing follows workspace changes and leaves overdue orders out of the card', async () => {
  const opening = { day: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Vancouver', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()), time_zone: 'America/Vancouver', evening: false, received: 1, unassigned: 1, assigned: 0, in_progress: 0, completed: 0, overdue_count: 0, open_incidents: 0, dispatch_mode: 'MANUAL' as const, assigned_by_driver: [] as { driver_name: string; orders: number }[] };
  let totals = opening;
  let briefingFetches = 0;
  operations.assistant = async () => ({ message: 'Assign the waiting order.', references: [], mode: 'AI', observed_at: '2026-11-04T17:00:00Z', limited: false, briefing: opening });
  operations.briefing = async () => {
    briefingFetches++;
    const briefing = { ...totals, overdue_count: 1, overdue_orders: [{ order_number: 'ORD-OLD', scheduled_at: '2026-11-03T16:00:00Z', status: 'ASSIGNED' as const }] };
    return { briefing, observed_at: new Date().toISOString() };
  };
  mount();
  await screen.findByText('Auto dispatch is off. 1 order waiting for you to assign.');
  assert.equal(briefingFetches, 0, 'the opening reply already contains the fresh briefing');
  assert.equal(screen.queryByText('Assign the waiting order.'), null);
  const count = (label: string) => within(screen.getByLabelText('Status of today’s orders')).getByText(label).nextElementSibling?.textContent;
  totals = { ...opening, received: 2, unassigned: 1, assigned: 1, overdue_count: 0, open_incidents: 1, assigned_by_driver: [{ driver_name: 'Alex Chen', orders: 1 }] };
  await act(() => cache.invalidateQueries({ queryKey: syncInvalidations('DISPATCHER', 'acme', [{ entity: 'route', type: 'route.assigned' } as never]).find(key => key.includes('briefing')) }));
  await screen.findByText('1 open issue to review');
  assert.equal(briefingFetches, 1, 'a workspace change refetches the briefing');
  assert.equal(count('Assigned'), '1');
  assert.ok(screen.getByText('Auto dispatch is off. 1 order assigned to Alex Chen. You can still change them.'));
  assert.ok(screen.getByText('orders for today').parentElement?.textContent?.startsWith('2'));
  assert.equal(screen.queryByText('Assign the waiting order.'), null);
  // A newly detected incident alone refreshes the open-issue line, without a page reload.
  totals = { ...totals, overdue_count: 0, open_incidents: 2 };
  await act(() => Promise.all(syncInvalidations('DISPATCHER', 'acme', [{ entity: 'watch', type: 'watch.detected' } as never]).map(queryKey => cache.invalidateQueries({ queryKey }))));
  await screen.findByText('2 open issues to review');
  assert.equal(screen.queryByRole('region', { name: 'Overdue orders' }), null);
  assert.equal(screen.queryByText('ORD-OLD'), null);
  assert.ok(screen.getByText('for today’s orders'));
});

test('a briefing never keeps yesterday’s totals after company midnight, including when refresh fails', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-19T04:59:00Z') });
  const { BriefingCard } = await import('../src/components/activity/BriefingCard');
  const briefing = { day:'2026-11-18',time_zone:'America/Toronto',evening:true,received:11,unassigned:10,assigned:1,in_progress:0,completed:0,overdue_count: 0, open_incidents:14,dispatch_mode:'AUTO' as const,assigned_by_driver:[] };
  const reply = {briefing,message:'',references:[],mode:'AI' as const,observed_at:'2026-11-19T04:59:00Z',limited:false};
  operations.briefing = async()=>({briefing,observed_at:reply.observed_at});
  cache = new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0}}});
  render(<QueryClientProvider client={cache}><BriefingCard slug="acme" reply={reply}/></QueryClientProvider>);
  await screen.findByText('14 open issues to review');
  t.mock.timers.setTime(new Date('2026-11-19T05:01:00Z').getTime());
  await act(async()=>window.dispatchEvent(new Event('focus')));
  assert.equal(screen.queryByLabelText('Daily briefing'),null);
  operations.briefing=async()=>{throw Error('Offline');};
  await act(async()=>cache.invalidateQueries({queryKey:['operations','acme','briefing']}));
  assert.ok((await screen.findByRole('alert')).textContent?.includes('Today’s briefing is unavailable'));
  assert.equal(screen.queryByText('14 open issues to review'),null);
  operations.briefing=async()=>({briefing:{...briefing,day:'2026-11-19',received:0,unassigned:0,assigned:0,overdue_count: 0, open_incidents:0},observed_at:new Date().toISOString()});
  await act(async()=>cache.invalidateQueries({queryKey:['operations','acme','briefing']}));
  assert.ok(await screen.findByText('No open issues recorded'));
  assert.ok(screen.getByText('orders for today').parentElement?.textContent?.startsWith('0'));
});

test('a chat assignment shows one Confirm button, saves only after it and keeps refusals on the card', async () => {
  const action = { kind: 'ASSIGN' as const, order_id: '11111111-1111-4111-8111-111111111111', order_version: 3, order_number: 'ORD-1042', driver_id: '22222222-2222-4222-8222-222222222222', driver_name: 'Alex Chen', vehicle_name: 'Truck 12 (ABC123)', current_driver_name: null };
  const reply = (message: string, withAction = false) => ({ message, references: [], mode: 'AI' as const, observed_at: new Date().toISOString(), limited: false, ...(withAction ? { action } : {}) });
  operations.assistant = async (_slug, body) => body.kind === 'BRIEFING' ? reply('Briefing ready.') : reply('Alex Chen can take order ORD-1042 in Truck 12 (ABC123). Confirm below and I’ll assign it.', true);
  const confirmed: unknown[] = []; let refuse = true;
  operations.confirmAssistantAction = async (_slug, sent) => { confirmed.push(sent); if (refuse) throw new Error('Alex Chen is off duty.'); return { message: 'Done. Order ORD-1042 is now assigned to Alex Chen.', order_id: action.order_id, order_version: 4 }; };
  mount(); const user = userEvent.setup({ document });
  await screen.findByText('Briefing ready.');
  const input = screen.getByRole('textbox', { name: 'Message Dispatra' });
  await user.type(input, 'Assign 1042 to Alex{Enter}');
  const card = await screen.findByLabelText('Assign order ORD-1042');
  assert.equal(confirmed.length, 0, 'a proposal alone saves nothing');
  assert.deepEqual(within(card).getAllByRole('button').map(button => button.textContent), ['Confirm']);
  await user.click(within(card).getByRole('button', { name: 'Confirm' }));
  await within(card).findByText('Alex Chen is off duty.');
  refuse = false;
  await user.click(within(card).getByRole('button', { name: 'Confirm' }));
  await screen.findByText('Done. Order ORD-1042 is now assigned to Alex Chen.');
  assert.ok(within(card).getByText('Assigned'));
  assert.equal(within(card).queryByRole('button', { name: 'Confirm' }), null);
  assert.equal(confirmed.length, 2);
});

test('a chat record change shows its lines, saves once per proposal key and keeps the one-time password off the chat text', async () => {
  const change = { operation: 'DRIVER.CREATE', title: 'Add driver', subject: 'Sam Lee', target_id: null, destructive: false,
    lines: [{ field: 'Name', before: null, after: 'Sam Lee' }, { field: 'Phone', before: null, after: '604 555 0100' }], body: { name: 'Sam Lee' } };
  const reply = (message: string, withChange = false) => ({ message, references: [], mode: 'AI' as const, observed_at: new Date().toISOString(), limited: false, ...(withChange ? { change } : {}) });
  const sent: { history: string[] }[] = [];
  operations.assistant = async (_slug, body) => { sent.push({ history: (body.history ?? []).map(turn => turn.content) }); return body.kind === 'BRIEFING' ? reply('Briefing ready.') : reply('Here’s the change for Sam Lee.', true); };
  const keys: string[] = []; let refuse = true;
  operations.confirmAssistantChange = async (_slug, _change, key) => { keys.push(key); if (refuse) throw new Error('Email is already used.'); return { message: 'Done. Driver Sam Lee is added.', id: null, version: 1, initial_password: 'once-only-secret' }; };
  mount(); const user = userEvent.setup({ document });
  await screen.findByText('Briefing ready.');
  const input = screen.getByRole('textbox', { name: 'Message Dispatra' });
  await user.type(input, 'Add driver Sam Lee{Enter}');
  const card = await screen.findByLabelText('Add driver: Sam Lee');
  assert.ok(within(card).getByText('604 555 0100'));
  assert.equal(keys.length, 0, 'a proposal alone saves nothing');
  assert.deepEqual(within(card).getAllByRole('button').map(button => button.textContent), ['Confirm']);
  await user.click(within(card).getByRole('button', { name: 'Confirm' }));
  await within(card).findByText('Email is already used.');
  refuse = false;
  await user.click(within(card).getByRole('button', { name: 'Confirm' }));
  await screen.findByText('Done. Driver Sam Lee is added.');
  assert.ok(within(card).getByText('once-only-secret'));
  assert.equal(new Set(keys).size, 1, 'a retried confirmation reuses the proposal key');
  await user.type(input, 'Thanks{Enter}');
  await waitFor(() => assert.equal(sent.length, 3));
  assert.ok(sent[2].history.every(content => !content.includes('once-only-secret')), 'the password never enters chat history');
});

test('the opening briefing says it is checking workspace data; later questions say Thinking', async () => {
  let answer: (value: unknown) => void = () => {};
  const reply = (message: string) => ({ message, references: [], mode: 'AI' as const, observed_at: new Date().toISOString(), limited: false });
  operations.assistant = async (_slug, body) => body.kind === 'BRIEFING' ? reply('Briefing ready.') : new Promise(resolve => { answer = () => resolve(reply('Two orders are unassigned.')); }) as never;
  mount(); const user = userEvent.setup({ document });
  await screen.findByText('Briefing ready.');
  await user.type(screen.getByRole('textbox', { name: 'Message Dispatra' }), 'any unassigned orders?{Enter}');
  assert.ok(await screen.findByText('Thinking...'));
  assert.equal(screen.queryByText('Checking the latest workspace data...'), null);
  await act(async () => answer(undefined));
  await screen.findByText('Two orders are unassigned.');
  assert.equal(screen.queryByText('Thinking...'), null);
});

test('marking every notification read from chat waits for Confirm and then clears the bell', async () => {
  const change = { operation: 'NOTIFICATION.READ_ALL', title: 'Mark all notifications read', subject: 'your notifications', target_id: null, destructive: false,
    lines: [{ field: 'Unread notifications', before: '5', after: '0' }], body: {} };
  operations.assistant = async (_slug, body) => ({ message: body.kind === 'BRIEFING' ? 'Briefing ready.' : 'Here’s the change for your notifications.', references: [], mode: 'AI' as const, observed_at: new Date().toISOString(), limited: false, ...(body.kind === 'BRIEFING' ? {} : { change }) });
  const confirmed: string[] = [];
  operations.confirmAssistantChange = async (_slug, sent) => { confirmed.push(sent.operation); return { message: 'Done. 5 notifications are marked read.', id: null, version: null, initial_password: null }; };
  mount(); cache.setQueryData(syncKey('acme'), { unread: 5, unread_messages: 2 }); const user = userEvent.setup({ document });
  await screen.findByText('Briefing ready.');
  await user.type(screen.getByRole('textbox', { name: 'Message Dispatra' }), 'clean all my notifications{Enter}');
  const card = await screen.findByLabelText('Mark all notifications read: your notifications');
  assert.equal(confirmed.length, 0, 'a proposal alone marks nothing read');
  await user.click(within(card).getByRole('button', { name: 'Confirm' }));
  await screen.findByText('Done. 5 notifications are marked read.');
  assert.deepEqual(confirmed, ['NOTIFICATION.READ_ALL']);
  assert.deepEqual(cache.getQueryData(syncKey('acme')), { unread: 0, unread_messages: 2 });
});

test('deleting every notification from chat uses a red Confirm and clears the bell', async () => {
  const change = { operation: 'NOTIFICATION.DELETE_ALL', title: 'Delete all notifications', subject: 'your notifications', target_id: null, destructive: true,
    lines: [{ field: 'Notifications', before: '9', after: 'Deleted' }], body: {} };
  operations.assistant = async (_slug, body) => ({ message: body.kind === 'BRIEFING' ? 'Briefing ready.' : 'Here’s the change for your notifications.', references: [], mode: 'AI' as const, observed_at: new Date().toISOString(), limited: false, ...(body.kind === 'BRIEFING' ? {} : { change }) });
  operations.confirmAssistantChange = async () => ({ message: 'Done. 9 notifications are deleted.', id: null, version: null, initial_password: null });
  mount(); cache.setQueryData(syncKey('acme'), { unread: 3, unread_messages: 0 }); const user = userEvent.setup({ document });
  await screen.findByText('Briefing ready.');
  await user.type(screen.getByRole('textbox', { name: 'Message Dispatra' }), 'clean all my notifications{Enter}');
  const card = await screen.findByLabelText('Delete all notifications: your notifications');
  const confirm = within(card).getByRole('button', { name: 'Confirm' });
  assert.equal(confirm.dataset.variant, 'destructive');
  await user.click(confirm);
  await screen.findByText('Done. 9 notifications are deleted.');
  assert.deepEqual(cache.getQueryData(syncKey('acme')), { unread: 0, unread_messages: 0 });
});

test('opening rows and new records slide in once, newest first; reduced motion respects visibility', async () => {
  const originalRows = [entry('AGENT:2', 'Second saved step.'), entry('AGENT:1', 'First saved step.')];
  const view = render(<ActivityLog entries={originalRows} active reducedMotion={false} />);
  await screen.findByText('First saved step.');
  assert.equal(screen.queryByText('Second saved step.'), null, 'opening rows should enter progressively');
  const next = entry('AGENT:3', 'New recorded step.');
  view.rerender(<ActivityLog entries={[next, ...originalRows]} active reducedMotion={false} />);
  await screen.findByText('New recorded step.', {}, { timeout: 4000 });
  const list = screen.getByRole('list', { name: 'Recent order and agent activity' });
  assert.deepEqual(within(list).getAllByRole('listitem').map(row => row.querySelector('p')?.textContent), ['New recorded step.', 'Second saved step.', 'First saved step.']);
  view.rerender(<ActivityLog entries={[next, ...originalRows]} active reducedMotion />);
  const last = entry('AGENT:4', 'A further recorded step.');
  view.rerender(<ActivityLog entries={[last, next, ...originalRows]} active={false} reducedMotion />);
  assert.equal(screen.queryByText('A further recorded step.'), null);
  view.rerender(<ActivityLog entries={[last, next, ...originalRows]} active reducedMotion />);
  await screen.findByText('A further recorded step.');
  assert.equal(screen.getAllByText('New recorded step.').length, 1);
});

test('reduced motion shows the latest recorded rows immediately without the opening queue', async () => {
  const entries = [entry('AGENT:2', 'Second saved step.'), entry('AGENT:1', 'First saved step.')];
  render(<ActivityLog entries={entries} active reducedMotion />);
  await screen.findByText('Second saved step.');
  assert.ok(screen.getByText('First saved step.'));
});

test('console rows retain recorded time, actor, severity and order context without inventing agent work', async () => {
  const driver: CompanyActivityEntry = { ...entry('EVENT:driver', 'Arrival recorded'), source: 'EVENT', actor: 'DRIVER', agent: null, kind: 'stop.arrived', order_number: '#1042' };
  const warning: CompanyActivityEntry = { ...entry('AGENT:warning', 'Assignment needs review'), agent: 'DISPATCH', level: 'WARNING' };
  const error: CompanyActivityEntry = { ...entry('AGENT:error', 'Email processing failed'), level: 'ERROR' };
  render(<ActivityLog entries={[error, warning, driver]} active reducedMotion timeZone="America/Vancouver" />);
  // Newest first: error, warning, then the driver arrival.
  const rows = screen.getAllByRole('listitem');
  assert.equal(rows[2].querySelector('time')?.getAttribute('dateTime'), driver.created_at);
  assert.ok(rows[2].querySelector('time')?.textContent?.startsWith('02:00:00'));
  assert.ok(within(rows[2]).getByText('[Driver]'));
  assert.ok(within(rows[2]).getByText('#1042'));
  assert.ok(within(rows[2]).getByText('INFO'));
  assert.ok(within(rows[1]).getByText('[Dispatch agent]'));
  assert.ok(within(rows[1]).getByText('WARNING').className.includes('text-amber-700'));
  assert.ok(within(rows[0]).getByText('ERROR').className.includes('text-rose-700'));
  assert.ok(rows.every(row => row.className.includes('font-mono')));
  assert.equal(screen.queryByText(/Working|Processing|Thinking/), null);
});

test('the console shows the latest six saved entries and does not replay unchanged records', async () => {
  const entries = Array.from({ length: 8 }, (_, index) => entry(`AGENT:${8 - index}`, `Saved step ${8 - index}`));
  const view = render(<ActivityLog entries={entries} active reducedMotion />);
  const identities = () => screen.getAllByRole('listitem').map(row => row.getAttribute('data-activity-entry'));
  assert.deepEqual(identities(), ['AGENT:8', 'AGENT:7', 'AGENT:6', 'AGENT:5', 'AGENT:4', 'AGENT:3']);
  view.rerender(<ActivityLog entries={[...entries]} active reducedMotion />);
  assert.deepEqual(identities(), ['AGENT:8', 'AGENT:7', 'AGENT:6', 'AGENT:5', 'AGENT:4', 'AGENT:3']);
  view.rerender(<ActivityLog entries={[entry('AGENT:9', 'New saved step'), ...entries]} active reducedMotion />);
  await screen.findByText('New saved step');
  assert.deepEqual(identities(), ['AGENT:9', 'AGENT:8', 'AGENT:7', 'AGENT:6', 'AGENT:5', 'AGENT:4']);
});

test('failed questions retain the draft, retry the same payload without duplicate user messages and prevent double send', async () => {
  const payloads: unknown[] = []; let fail = true;
  operations.assistant = async (_slug, body) => { if (body.kind === 'BRIEFING') return { message: 'Briefing ready.', references: [], mode: 'AI', observed_at: new Date().toISOString(), limited: false }; payloads.push(body); if (fail) throw new Error('Temporarily unavailable'); return { message: 'Recovered answer.', references: [], mode: 'AI', observed_at: new Date().toISOString(), limited: false }; };
  mount(); const user = userEvent.setup({ document });
  await screen.findByText('Briefing ready.');
  const input = screen.getByRole('textbox', { name: 'Message Dispatra' });
  await user.type(input, 'Where is my order?{Enter}');
  await screen.findByText('Temporarily unavailable');
  assert.equal((input as HTMLTextAreaElement).value, 'Where is my order?');
  fail = false;
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  await screen.findByText('Recovered answer.');
  assert.deepEqual(payloads[0], payloads[1]);
  assert.equal(screen.getAllByText('Where is my order?').length, 1);
});

test('an automatic briefing failure retries without inserting a user message', async () => {
  let fail = true;
  const bodies: unknown[] = [];
  operations.assistant = async (_slug, body) => {
    bodies.push(body);
    if (fail) throw new Error('Briefing could not load.');
    return { message: 'Current briefing.', references: [], mode: 'AI', observed_at: new Date().toISOString(), limited: false };
  };
  mount();
  await screen.findByText('Briefing could not load.');
  const input = screen.getByRole('textbox', { name: 'Message Dispatra' }) as HTMLTextAreaElement;
  assert.equal(input.value, '');
  fail = false;
  await userEvent.setup({ document }).click(screen.getByRole('button', { name: 'Try again' }));
  await screen.findByText('Current briefing.');
  assert.deepEqual(bodies[0], bodies[1]);
  assert.equal(screen.queryByLabelText('Your message'), null);
});

test('Monitor sends active order/driver selection context and summarizes cards in history', async () => {
  const sent: Array<{ kind?: string; context?: { selected_order_id?: string | null; selected_driver_id?: string | null } | null; history?: { content: string }[] }> = [];
  operations.assistant = async (_slug, body) => {
    sent.push(body);
    return { message: body.kind === 'BRIEFING' ? 'Briefing ready.' : 'Checked.', references: [], mode: 'AI', observed_at: new Date().toISOString(), limited: false,
      briefing: body.kind === 'BRIEFING' ? { day: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Vancouver', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()), time_zone: 'America/Vancouver', evening: false, received: 3, unassigned: 2, assigned: 1, in_progress: 0, completed: 0, overdue_count: 0, open_incidents: 1, dispatch_mode: 'MANUAL', assigned_by_driver: [] } : null };
  };
  cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  cache.setQueryDefaults(syncKey('acme'), { gcTime: Infinity });
  cache.setQueryData(syncKey('acme'), { unread: 0 });
  const orderId = '11111111-1111-4111-8111-111111111111';
  render(<QueryClientProvider client={cache}><MonitorActions active selectedOrderId={orderId} onActionNotification={() => {}} /></QueryClientProvider>);
  await screen.findByLabelText('Daily briefing');
  await userEvent.setup({ document }).type(screen.getByRole('textbox', { name: 'Message Dispatra' }), 'Who can take this order?{Enter}');
  await screen.findByText('Checked.');
  assert.equal(sent[0].context, undefined, 'automatic briefings omit selection context');
  assert.deepEqual(sent[1].context, { selected_order_id: orderId, selected_driver_id: null });
  assert.ok(sent[1].history?.some(turn => turn.content.includes('Daily briefing') && turn.content.includes('2 unassigned')));
});
