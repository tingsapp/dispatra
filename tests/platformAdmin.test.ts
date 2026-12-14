import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import React from 'react';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/admin', pretendToBeVisual: true });
for (const name of ['window','document','navigator','HTMLElement','HTMLInputElement','Element','Node','NodeFilter','Event','CustomEvent','PopStateEvent','MutationObserver','getComputedStyle','localStorage','sessionStorage','location','history']) Object.defineProperty(globalThis,name,{configurable:true,writable:true,value:dom.window[name as keyof Window]});
HTMLElement.prototype.scrollIntoView=()=>{};
window.scrollTo = () => {};
const { render, screen, cleanup, waitFor, within, fireEvent } = await import('@testing-library/react');
const { default: userEvent } = await import('@testing-library/user-event');
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
const { api, ApiError } = await import('../src/portal/api');
const { integrationAdmin } = await import('../src/integrations/admin');
const originalIntegrations={...integrationAdmin};
const { AdminPortal } = await import('../src/portal/admin/AdminPortal');
const { adminRoute, isAdminPath } = await import('../src/portal/admin/adminRoutes');
const { parsePortal, loginDestination, default: PortalApp } = await import('../src/portal/PortalApp');

const ACME = '11111111-1111-4111-8111-111111111111';
const owner = { id: '99999999-9999-4999-8999-999999999999', login_id: 'owner', display_name: '', role: 'ADMIN', organization: null } as never;
const company = (overrides = {}) => ({ id: ACME, slug: 'acme', name: 'Acme Dispatch', logo_url: '', tms_workspace: false, active: true, payment_required: false, version: 1, phone: '(604) 555-0100', address: '123 Main Street, Vancouver, BC', settings_version: 1, created_at: '2026-09-01T10:00:00Z', updated_at: '2026-09-01T10:00:00Z',
  dispatcher_count: 1, active_dispatcher_count: 1, shipper_account_count: 2, driver_account_count: 3, active_session_count: 1, shipper_count: 5, driver_count: 7, order_count: 12, deletion_note: "", ...overrides, workspace_enabled: (overrides as { workspace_enabled?: boolean; active?: boolean }).workspace_enabled ?? (overrides as { active?: boolean }).active ?? true });
const person = (overrides = {}) => ({ id: '22222222-2222-4222-8222-222222222222', login_id: 'dispatcher', display_name: 'First Desk', active: true, version: 1,
  created_at: '2026-09-01T10:00:00Z', updated_at: '2026-09-01T10:00:00Z', last_login_at: null, active_session_count: 0, ...overrides });
const plan = (overrides = {}) => ({ id: '8eb730cb-226b-4ec1-a3fc-132279938d62', name: 'Monthly subscription' as const, interval: 'MONTHLY' as const, trial_days: 30, trial_enabled: true, monthly_price: null, currency: 'CAD', version: 1, updated_at: '2026-09-01T10:00:00Z', ...overrides });
const subscription = (overrides = {}) => ({ organization_id: ACME, status: 'NOT_SUBSCRIBED' as const, monthly_price: null, currency: 'CAD', starts_on: null, version: 1, updated_at: '2026-09-01T10:00:00Z', ...overrides });
const agreement = (overrides = {}) => ({ ...subscription(), company_name: 'Acme Dispatch', company_slug: 'acme', workspace_active: true, trial_ends_at: null, trial_activated_at: null, contributing: false, ...overrides });
const revenue = (overrides = {}) => ({ as_of: '2026-10-14', currencies: [], total_companies: 1, active_subscriptions: 0, scheduled_subscriptions: 0, not_subscribed: 1, paused_subscriptions: 0, cancelled_subscriptions: 0, ...overrides });
const original = { ...api };
let cache: InstanceType<typeof QueryClient>;
let calls: string[] = [];
beforeEach(() => {
  calls = [];
  integrationAdmin.providers=async()=>[];
  Object.assign(api, {
    paymentHistory: async () => ({ available: true, items: [], next_cursor: null }),
    paymentMethod: async () => ({ status: 'MISSING', required: false, setup_available: false, monthly_price:null,currency:'CAD',vehicle_count:0,monthly_total:null,terms_version:1,subscription_status:'NOT_SUBSCRIBED',sync_error:false,trial_ends_at: null }),
    monthlyPlan: async () => plan(),
    companySubscription: async (id: string) => subscription({ organization_id: id }), companySubscriptions: async () => [agreement()], platformRevenue: async () => revenue(),
    agentMonitor: async () => ({ observed_at: new Date().toISOString(), agents: [], running: 0, awaiting_approval: 0, needs_attention: 0, automatic_fixes_24h: 0, errors_24h: 0, issues: [] }),
    platformNotifications: async () => ({ items: [], unread: 0 }), organizations: async () => [company()], company: async () => company(), companyAudit: async () => [], dispatchers: async () => [person()],
  });
});
afterEach(() => { cleanup(); Object.assign(api, original); Object.assign(integrationAdmin,originalIntegrations); localStorage.clear(); sessionStorage.clear(); history.replaceState(null, '', '/admin'); });

function mount(path = '/admin') {
  history.replaceState(null, '', path);
  cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false, gcTime: 0 } } });
  return render(React.createElement(QueryClientProvider, { client: cache }, React.createElement(AdminPortal, { account: owner, onLogout: () => {}, loggingOut: false, logoutError: null })));
}

test('admin URLs parse to owner pages and stay out of company slugs', () => {
  assert.deepEqual(adminRoute('/admin'), { page: 'monitor' });
  assert.deepEqual(adminRoute('/platform'), { page: 'monitor' });
  assert.deepEqual(adminRoute('/admin/login'), { page: 'monitor' });
  assert.deepEqual(adminRoute('/admin/companies'), { page: 'companies' });
  assert.deepEqual(adminRoute('/admin/companies/'), { page: 'companies' });
  assert.deepEqual(adminRoute(`/admin/companies/${ACME}`), { page: 'company', id: ACME });
  assert.deepEqual(adminRoute('/admin/profile'), { page: 'profile' });
  assert.deepEqual(adminRoute('/admin/billing'), { page: 'billing' });
  assert.deepEqual(adminRoute('/admin/revenue'), { page: 'revenue' });
  assert.deepEqual(adminRoute(`/admin/companies/${ACME}/subscription`), { page: 'company', id: ACME, tab: 'subscription' });
  assert.equal(adminRoute(`/admin/companies/${ACME}/subscription/extra`), null);
  assert.equal(adminRoute('/admin/billing/extra'), null);
  assert.equal(adminRoute('/admin/companies/not-an-id'), null);
  assert.equal(adminRoute('/admin/companies/x/y'), null);
  assert.equal(isAdminPath('/administrator'), false);
  assert.equal(parsePortal(`/admin/companies/${ACME}`)?.portal, 'platform');
  assert.equal(parsePortal('/acme/')?.portal, 'dispatch');
});

test('owner login destinations canonicalize aliases and preserve valid admin deep links', () => {
  for (const path of ['/admin', '/admin/login', '/admin/login/', '/platform', '/platform/login', '/login', '/admin/unknown']) {
    assert.equal(loginDestination(owner, path), '/admin/monitor');
  }
  for (const path of ['/admin/companies', '/admin/billing', '/admin/revenue', '/admin/profile', '/admin/monitor', `/admin/companies/${ACME}`, `/admin/companies/${ACME}/subscription`]) {
    assert.equal(loginDestination(owner, path), path);
  }
  assert.equal(loginDestination(owner, '/platform/billing'), '/admin/billing');
  const dispatcher = { role: 'DISPATCHER', organization: { slug: 'acme' } } as never;
  assert.equal(loginDestination(dispatcher, '/admin/login'), '/acme/');
});

test('successful owner login immediately opens the admin monitor without reloading the login page', async () => {
  const user = userEvent.setup({ document });
  let reads = 0;
  api.me = async () => { reads++; throw new ApiError(401, 'Please sign in.'); };
  api.login = async () => owner;
  history.replaceState(null, '', '/admin/login');
  render(React.createElement(PortalApp));
  await screen.findByRole('heading', { name: 'Platform administration' });
  await user.type(screen.getByLabelText('Email'), 'owner');
  await user.type(screen.getByLabelText('Password'), 'Example-Password-99');
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  await screen.findByRole('heading', { level: 1, name: 'One connected machine.' });
  assert.equal(location.pathname, '/admin/monitor');
  assert.equal(reads, 1, 'the successful account response replaces the unauthenticated read');
  assert.equal(screen.queryByRole('heading', { name: 'Platform administration' }), null);
  assert.ok(await screen.findByRole('region', { name: 'Agent activity' }));
});

test('Subscription navigation shows both plan pricing cards with a configurable trial card', async () => {
  const user = userEvent.setup({ document });
  let subscriptionReads = 0;
  api.companySubscriptions = async () => { subscriptionReads++; return [agreement()]; };
  mount();
  await user.click(screen.getByRole('link', { name: 'Subscription' }));
  assert.equal(location.pathname, '/admin/billing');
  await screen.findByLabelText('TMS + Smart Dispatching price per vehicle per month');
  assert.ok(screen.getByRole('heading', { name: 'Subscription', level: 1 }));
  assert.equal((screen.getByLabelText('TMS + Smart Dispatching price per vehicle per month') as HTMLInputElement).value, '');
  assert.ok(screen.getByRole('heading', { name: 'TMS + Smart Dispatching' }));
  assert.ok(screen.getByRole('heading', { name: 'Smart Dispatching' }));
  assert.ok(screen.getByRole('heading', { name: 'Free trial' }));
  assert.ok(screen.getByLabelText('Smart Dispatching price per vehicle per month'));
  assert.equal((screen.getByLabelText('Smart Dispatching currency') as HTMLInputElement).value, 'CAD');
  assert.equal(screen.getByRole('switch', {name:'Enable free trial'}).getAttribute('aria-checked'),'true');
  assert.equal((screen.getByLabelText('Trial length (days)') as HTMLInputElement).value,'30');
  assert.equal(screen.getByRole('link', {name:'View public plans'}).getAttribute('href'), '/plans');
  assert.equal(screen.queryByText(/Payment collection has not been configured/), null);
  assert.equal(screen.queryByRole('heading', { name: 'Company subscriptions' }), null);
  assert.equal(screen.queryByRole('table', { name: 'Company subscriptions' }), null);
  assert.equal(screen.queryByLabelText('Search company subscriptions'), null);
  assert.equal(subscriptionReads, 0);
});

test('billing plan saves exact decimal strings and currency through typed transport', async () => {
  const user = userEvent.setup({ document });
  let saved: unknown;
  api.updateMonthlyPlan = async (body, key) => { saved = body; assert.ok(key); return plan({ monthly_price: body.monthly_price, currency: body.currency, version: 2 }) as never; };
  mount('/admin/billing');
  await screen.findByLabelText('TMS + Smart Dispatching price per vehicle per month');
  await user.type(screen.getByLabelText('TMS + Smart Dispatching price per vehicle per month'), '49.95');
  await user.clear(screen.getByLabelText('TMS + Smart Dispatching currency'));
  await user.type(screen.getByLabelText('TMS + Smart Dispatching currency'), 'usd');
  await user.click(screen.getByRole('button', { name: 'Save plans' }));
  await screen.findByText('Subscription plans saved.');
  assert.deepEqual(saved, { version: 1, monthly_price: '49.95', currency: 'USD', dispatch_monthly_price: null, dispatch_currency: 'CAD', trial_enabled: true, trial_days: 30 });
  assert.equal((screen.getByRole('button', { name: 'Save plans' }) as HTMLButtonElement).disabled, true);
});

test('billing conflict preserves draft until explicit reload and uncertain retries reuse key', async () => {
  const user = userEvent.setup({ document });
  const keys: string[] = [];
  api.updateMonthlyPlan = async (_body, key) => { keys.push(key); throw new ApiError(503, 'Connection interrupted.'); };
  mount('/admin/billing');
  await screen.findByLabelText('TMS + Smart Dispatching price per vehicle per month');
  await user.type(screen.getByLabelText('TMS + Smart Dispatching price per vehicle per month'), '39.99');
  await user.click(screen.getByRole('button', { name: 'Save plans' }));
  await screen.findByText('Connection interrupted.');
  await user.click(screen.getByRole('button', { name: 'Save plans' }));
  await waitFor(() => assert.equal(keys.length, 2));
  assert.equal(keys[0], keys[1]);
  api.updateMonthlyPlan = async () => { throw new ApiError(409, 'Subscription plan changed. Reload before saving.'); };
  await user.click(screen.getByRole('button', { name: 'Save plans' }));
  await screen.findByRole('button', { name: 'Reload latest' });
  api.monthlyPlan = async () => plan({ monthly_price: '80.00', version: 2 }) as never;
  await cache.invalidateQueries({ queryKey: ['platform', 'billing', 'plan'] });
  assert.equal((screen.getByLabelText('TMS + Smart Dispatching price per vehicle per month') as HTMLInputElement).value, '39.99');
  await user.click(screen.getByRole('button', { name: 'Reload latest' }));
  await waitFor(() => assert.equal((screen.getByLabelText('TMS + Smart Dispatching price per vehicle per month') as HTMLInputElement).value, '80.00'));
});

test('subscription plan read failure offers recovery without loading company subscriptions', async () => {
  api.monthlyPlan = async () => { throw new ApiError(503, 'Plan unavailable.'); };
  let subscriptionReads = 0;
  api.companySubscriptions = async () => { subscriptionReads++; return []; };
  mount('/admin/billing');
  await screen.findByText('Plan unavailable.');
  assert.ok(screen.getByRole('button', { name: 'Try again' }));
  assert.equal(screen.queryByRole('table', { name: 'Company subscriptions' }), null);
  assert.equal(subscriptionReads, 0);
});

test('admin root canonicalizes to Monitor with full-bleed canvas and the Dispatra logo navigates back to Monitor', async () => {
  const user = userEvent.setup({ document });
  const { container } = mount('/admin');
  await screen.findByRole('heading', { level: 1, name: 'One connected machine.' });
  assert.equal(location.pathname, '/admin/monitor');
  assert.ok(container.querySelector('.app-portal-workspace.app-portal-canvas'));
  await user.click(screen.getByRole('link', { name: 'Companies' }));
  await screen.findByRole('heading', { level: 1, name: 'Companies' });
  assert.equal(container.querySelector('.app-portal-workspace.app-portal-canvas'), null);
  await user.click(screen.getByRole('button', { name: 'Dispatra, Companies' }));
  await screen.findByRole('heading', { level: 1, name: 'One connected machine.' });
  assert.equal(location.pathname, '/admin/monitor');
  assert.ok(container.querySelector('.app-portal-workspace.app-portal-canvas'));
  await user.click(screen.getByRole('link', { name: 'Companies' }));
  await screen.findByRole('heading', { level: 1, name: 'Companies' });
  await user.click(screen.getByRole('button', { name: 'Collapse menu' }));
  await user.click(screen.getByRole('button', { name: 'Dispatra, Companies' }));
  await screen.findByRole('heading', { level: 1, name: 'One connected machine.' });
  assert.equal(location.pathname, '/admin/monitor');
});

test('companies list canonicalizes the URL, opens a company and supports Back', async () => {
  const user = userEvent.setup({ document });
  mount('/platform/companies');
  await screen.findByRole('cell', { name: 'Acme Dispatch' });
  assert.equal(location.pathname, '/admin/companies');
  assert.equal(screen.getByRole('heading', { level: 1 }).textContent, 'Companies');
  const header = screen.getByRole('banner', { name: 'Workspace header' });
  const bell = within(header).getByRole('button', { name: 'Notifications' });
  assert.ok(bell.classList.contains('app-icon-button-surface'));
  assert.equal(within(header).queryByRole('button', { name: 'Add company' }), null);
  await user.click(screen.getByRole('link', { name: 'Manage Acme Dispatch' }));
  assert.equal(location.pathname, `/admin/companies/${ACME}`);
  await user.click(await screen.findByRole('tab', { name: 'Overview' }));
  await screen.findByRole('region', { name: 'Company details' });
  await waitFor(() => assert.equal(screen.getByRole('heading', { level: 1 }).textContent, 'Acme Dispatch'));
  assert.equal(within(screen.getByRole('banner', { name: 'Workspace header' })).getByRole('button', { name: 'Notifications' }), bell);
  history.back();
  await waitFor(() => assert.equal(location.pathname, '/admin/companies'));
  await screen.findByRole('table', { name: 'Dispatch companies' });
});

test('company names show saved logos and use a fallback for missing or failed images', async () => {
  let logo = 'https://example.com/acme.png';
  api.organizations = async () => [company({ logo_url: logo }), company({ id: '33333333-3333-4333-8333-333333333333', name: 'No Logo', slug: 'no-logo' })];
  mount('/admin/companies');
  const cell = await screen.findByRole('cell', { name: 'Acme Dispatch' });
  const image = cell.querySelector('img')!;
  assert.equal(image.getAttribute('src'), logo);
  assert.equal(image.getAttribute('alt'), '');
  assert.equal(image.getAttribute('referrerpolicy'), 'no-referrer');
  assert.equal(screen.getByRole('cell', { name: 'No Logo' }).querySelector('img'), null);
  assert.ok(screen.getByRole('cell', { name: 'No Logo' }).querySelector('svg'));
  fireEvent.error(image);
  await waitFor(() => assert.equal(cell.querySelector('img') === null, true, 'still present'));
  assert.ok(cell.querySelector('svg'));
  logo = 'https://example.com/replaced.png';
  await cache.invalidateQueries({ queryKey: ['platform', 'companies'] });
  await waitFor(() => assert.equal(cell.querySelector('img')?.getAttribute('src'), logo));
});

test('empty, search and first-load error states are explicit', async () => {
  const user = userEvent.setup({ document });
  api.organizations = async (filter = {}) => { calls.push(JSON.stringify(filter)); return filter.search ? [] : []; };
  mount('/admin/companies');
  await screen.findByText('No companies yet. Add your first dispatch company.');
  await user.type(screen.getByLabelText('Search companies'), 'zz');
  await screen.findByText('No companies match these filters.');
  await waitFor(() => assert.ok(calls.some(call => call.includes('"search":"zz"'))));
  cleanup();
  api.organizations = async () => { throw new ApiError(503, 'Database unavailable. Please try again.'); };
  mount('/admin/companies');
  await screen.findByText('Database unavailable. Please try again.');
  assert.ok(screen.getByRole('button', { name: 'Try again' }));
});

test('Overview combines prefilled company and dispatcher fields and preserves drafts across History', async () => {
  const user = userEvent.setup({ document });
  mount(`/admin/companies/${ACME}`);
  const name = await screen.findByLabelText('Company name') as HTMLInputElement;
  assert.equal(name.value, 'Acme Dispatch');
  assert.equal((screen.getByLabelText('Full name') as HTMLInputElement).value, 'First Desk');
  assert.equal((screen.getByLabelText('Email') as HTMLInputElement).value, 'dispatcher');
  assert.equal(screen.queryByLabelText('Company access'), null);
  assert.deepEqual(screen.getAllByRole('tab').map(tab => tab.textContent), ['Overview', 'Subscription & billing', 'History']);
  await user.clear(name); await user.type(name, 'Unsaved name');
  screen.getByRole('tab', { name: 'Overview' }).focus();
  await user.keyboard('{End}');
  assert.equal(document.activeElement, screen.getByRole('tab', { name: 'History' }));
  assert.equal(screen.queryByRole('form', { name: 'Company overview' }), null);
  await screen.findByText('No administration events yet.');
  await user.keyboard('{Home}');
  assert.equal((screen.getByLabelText('Company name') as HTMLInputElement).value, 'Unsaved name');
});

test('summary cards stay above all company tabs and all account records and actions are visible in Overview', async () => {
  const user = userEvent.setup({ document });
  mount(`/admin/companies/${ACME}`);
  await screen.findByLabelText('Company name');
  for (const name of ['Overview', 'Subscription & billing', 'History']) {
    await user.click(screen.getByRole('tab', { name }));
    const summary = screen.getByLabelText('Company totals');
    assert.deepEqual(within(summary).getAllByRole('term').map(row => row.textContent), ['Total shippers', 'Total drivers', 'Total orders']);
    assert.deepEqual(within(summary).getAllByRole('definition').map(row => row.textContent), ['5', '7', '12']);
    assert.equal(summary.closest('[role="tabpanel"]'), null);
    assert.ok(summary.compareDocumentPosition(screen.getByRole('tablist', { name: 'Company administration' })) & Node.DOCUMENT_POSITION_FOLLOWING);
  }
  await user.click(screen.getByRole('tab', { name: 'Overview' }));
  assert.equal(screen.queryByRole('table'), null);
  for (const label of ['Company created', 'Company updated', 'Last sign-in']) assert.ok(screen.getByText(label));
  assert.equal((screen.getByLabelText('Company identifier') as HTMLInputElement).readOnly, true);
  assert.equal(screen.queryByRole('button', { name: 'Edit dispatcher' }), null);
  for (const label of ['Workspace URL', 'Dispatcher status', 'Dispatcher created', 'Dispatcher updated']) assert.equal(screen.queryByText(label), null);
  for (const label of ['Reset password', 'Sign out sessions', 'Discard']) assert.equal(screen.queryByRole('button', { name: label }), null);
  assert.equal(screen.getAllByRole('button', { name: 'Save changes' }).length, 1);
  assert.equal(screen.getByRole('button', { name: 'Save changes' }).closest('.app-panel'), null);
  assert.ok(screen.getByLabelText('Company identifier').parentElement!.textContent!.includes('http://localhost/'));
  assert.equal((screen.getByLabelText('Company identifier') as HTMLInputElement).value, 'acme');
  assert.equal(screen.getByRole('form', { name: 'Company overview' }).closest('.app-panel'), null);
  assert.equal(screen.getByRole('tabpanel').querySelectorAll('.app-panel').length, 1);
  assert.equal(screen.getByLabelText('Company record dates').classList.contains('app-panel'), true);
});

test('one Save changes request saves company and dispatcher edits with both versions', async () => {
  const user = userEvent.setup({ document });
  let companyData = company();
  let account = person();
  let submitted: unknown;
  api.company = async () => companyData;
  api.dispatchers = async () => [account];
  api.updateCompanyOverview = async (_id, body) => {
    submitted = body; companyData = company({ name: body.name, active: body.active, version: 2 });
    account = person({ ...body.dispatcher, version: 2 }); return { company: companyData, dispatcher: account };
  };
  mount(`/admin/companies/${ACME}`);
  const name = await screen.findByLabelText('Company name');
  await user.clear(name); await user.type(name, 'Saved company');
  const dispatcher = screen.getByLabelText('Full name');
  await user.clear(dispatcher); await user.type(dispatcher, 'Saved dispatcher');
  const login = screen.getByLabelText('Email');
  await user.clear(login); await user.type(login, 'Main@Example.com');
  assert.equal((screen.getByRole('button', { name: 'Suspend' }) as HTMLButtonElement).disabled, true);
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  await screen.findByText('Changes saved.');
  assert.deepEqual(submitted, { name: 'Saved company', active: true, version: 1,
    dispatcher: { id: person().id, login_id: 'main@example.com', display_name: 'Saved dispatcher', version: 1 } });
  await waitFor(() => assert.equal((screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement).disabled, true));
  assert.equal((screen.getByLabelText('Full name') as HTMLInputElement).value, 'Saved dispatcher');
});

test('company phone/address are prefilled and saved with the shared settings version', async () => {
  const user = userEvent.setup({ document });
  let latest = company();
  let submitted: Parameters<typeof api.updateCompanyOverview>[1] | undefined;
  api.company = async () => latest;
  api.updateCompanyOverview = async (_id, body) => {
    submitted = body; latest = company({ phone: body.phone, address: body.address, settings_version: 2, version: 2 });
    return { company: latest, dispatcher: person() };
  };
  mount(`/admin/companies/${ACME}`);
  const phone = await screen.findByLabelText('Company phone') as HTMLInputElement;
  assert.equal(phone.value, '(604) 555-0100');
  assert.equal((screen.getByLabelText('Company address') as HTMLInputElement).value, '123 Main Street, Vancouver, BC');
  await user.clear(phone); await user.type(phone, '6045550199');
  await user.clear(screen.getByLabelText('Company address')); await user.type(screen.getByLabelText('Company address'), '456 Saved Street');
  await user.click(screen.getByRole('tab', { name: 'History' }));
  await user.click(screen.getByRole('tab', { name: 'Overview' }));
  assert.equal((screen.getByLabelText('Company address') as HTMLInputElement).value, '456 Saved Street');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  await screen.findByText('Changes saved.');
  assert.equal(submitted?.phone, '(604) 555-0199');
  assert.equal(submitted?.address, '456 Saved Street');
  assert.equal(submitted?.settings_version, 1);
  await waitFor(() => assert.equal((screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement).disabled, true));
});

test('Add company includes optional company phone and address in creation', async () => {
  const user = userEvent.setup({ document });
  let submitted: Parameters<typeof api.createOrganization>[0] | undefined;
  api.createOrganization = async body => { submitted = body; return company({ name: body.name, slug: body.slug }); };
  mount('/admin/companies');
  await screen.findByRole('cell', { name: 'Acme Dispatch' });
  await user.click(screen.getByRole('button', { name: 'Add company' }));
  const form = within(screen.getByRole('form', { name: 'Add company' }));
  const tms = form.getByRole('radio', { name: 'TMS + Smart Dispatching' }) as HTMLInputElement;
  assert.equal(tms.checked, true);
  await user.click(form.getByRole('radio', { name:'Smart Dispatching only' }));
  await user.type(form.getByLabelText('Company name'), 'New company');
  await user.type(form.getByLabelText('Company identifier'), 'new-company');
  await user.type(form.getByLabelText('Phone number'), '6045550188');
  await user.type(form.getByLabelText('Address'), '789 New Street');
  await user.type(form.getByLabelText('Email'), 'first@example.com');
  await user.click(form.getByRole('button', { name: 'Create company' }));
  await screen.findByLabelText('Login details');
  assert.equal(submitted?.phone, '(604) 555-0188');
  assert.equal(submitted?.address, '789 New Street');
  assert.equal(submitted?.tms_workspace, true);
});

test('a first dispatcher password is shown once and never persisted or used as a query key', async () => {
  const user = userEvent.setup({ document });
  const secret = 'Generated-Secret-Password-42';
  let body: unknown;
  api.company = async () => company({ dispatcher_count: 0, active_dispatcher_count: 0 });
  api.dispatchers = async () => [];
  api.createDispatcher = async (_id, submitted) => { body = submitted; return { ...person({ id: '33333333-3333-4333-8333-333333333333', login_id: 'second' }), initial_password: secret }; };
  mount(`/admin/companies/${ACME}`);
  await user.click(await screen.findByRole('tab', { name: 'Overview' }));
  await user.click(await screen.findByRole('button', { name: 'Add dispatcher' }));
  const dialog = screen.getByRole('form', { name: 'Add dispatcher' });
  await user.type(within(dialog).getByLabelText('Login ID'), 'Second');
  await user.type(within(dialog).getByLabelText('Name'), 'Second Desk');
  await user.click(within(dialog).getByRole('button', { name: 'Create dispatcher' }));
  const details = await screen.findByLabelText('Login details') as HTMLTextAreaElement;
  assert.deepEqual(body, { login_id: 'second', display_name: 'Second Desk' });
  assert.match(details.value, new RegExp(`/login[\\s\\S]*second[\\s\\S]*${secret}`));
  const stored = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + JSON.stringify(cache.getQueryCache().getAll().map(q => q.queryKey)) + location.href;
  assert.ok(!stored.includes(secret));
  await user.click(screen.getByRole('tab', { name: 'History' }));
  assert.equal(screen.queryByRole('textbox', { name: 'Login details' }), null);
  await user.click(screen.getByRole('tab', { name: 'Overview' }));
  assert.equal((screen.getByLabelText('Login details') as HTMLTextAreaElement).value, details.value);
  await user.click(screen.getByRole('button', { name: 'Done' }));
  assert.equal(screen.queryByLabelText('Login details'), null);
  assert.ok(!document.body.innerHTML.includes(secret));
});

test('password changes use the single Save button without a reset popup and clear secrets after saving', async () => {
  const user = userEvent.setup({ document });
  const secret = 'Chosen-secret-Password-42';
  let companyData = company(); let account = person();
  let submitted: Parameters<typeof api.updateCompanyOverview>[1] | undefined;
  api.company = async () => companyData;
  api.dispatchers = async () => [account];
  api.updateCompanyOverview = async (_id, body) => {
    submitted = body; companyData = company({ version: 2 }); account = person({ version: 2 });
    return { company: companyData, dispatcher: account };
  };
  mount(`/admin/companies/${ACME}`);
  await screen.findByLabelText('New password');
  await user.type(screen.getByLabelText('New password'), secret);
  await user.type(screen.getByLabelText('Confirm password'), 'Different-password-42');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  await screen.findByText('Passwords do not match.');
  assert.equal(submitted, undefined);
  await user.clear(screen.getByLabelText('Confirm password'));
  await user.type(screen.getByLabelText('Confirm password'), secret);
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  await screen.findByText('Changes saved.');
  assert.equal(submitted?.dispatcher?.new_password, secret);
  assert.equal(screen.queryByRole('alertdialog'), null);
  assert.equal(screen.queryByLabelText('Login details'), null);
  for (const label of ['New password', 'Confirm password']) assert.equal((screen.getByLabelText(label) as HTMLInputElement).value, '');
  const stored = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + JSON.stringify(cache.getQueryCache().getAll().map(q => ({ key: q.queryKey, data: q.state.data }))) + location.href;
  assert.ok(!stored.includes(secret));
});

test('one account detail view prefers the active dispatcher and keeps inactive accounts from occupying the screen', async () => {
  const user = userEvent.setup({ document });
  api.dispatchers = async () => [person({ id: '33333333-3333-4333-8333-333333333333', login_id: 'legacy', active: false }), person()];
  mount(`/admin/companies/${ACME}`);
  await user.click(await screen.findByRole('tab', { name: 'Overview' }));
  await screen.findByRole('region', { name: 'Company details' });
  assert.equal((screen.getByLabelText('Email') as HTMLInputElement).value, 'dispatcher');
  assert.equal((screen.getByLabelText('Email') as HTMLInputElement).value.includes('legacy'), false);
  assert.equal(screen.queryByRole('table'), null);
  assert.equal(screen.queryByRole('button', { name: 'Add dispatcher' }), null);
  assert.equal(screen.queryByRole('button', { name: 'Activate dispatcher' }), null);
  cleanup();
  api.company = async () => company({ active_dispatcher_count: 0 });
  api.dispatchers = async () => [person({ active: false })];
  mount(`/admin/companies/${ACME}`);
  await user.click(await screen.findByRole('tab', { name: 'Overview' }));
  await screen.findByRole('region', { name: 'Company details' });
  assert.equal(screen.queryByRole('button', { name: 'Add dispatcher' }), null);
  assert.equal(screen.queryByRole('button', { name: 'Activate dispatcher' }), null);
});

test('a conflicting save retains the draft until Reload latest is chosen', async () => {
  const user = userEvent.setup({ document });
  let latest = company();
  api.company = async () => latest;
  api.updateCompanyOverview = async () => { throw new ApiError(409, 'Company changed. Reload before continuing.'); };
  mount(`/admin/companies/${ACME}`);
  const name = await screen.findByLabelText('Company name');
  await user.clear(name); await user.type(name, 'Draft name');
  latest = company({ name: 'Other admin edit', version: 2 });
  cache.setQueryData(['platform', 'company', ACME], latest);
  assert.equal((screen.getByLabelText('Company name') as HTMLInputElement).value, 'Draft name');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  await screen.findByText('Company changed. Reload before continuing.');
  assert.equal((screen.getByLabelText('Company name') as HTMLInputElement).value, 'Draft name');
  await user.click(screen.getByRole('button', { name: 'Reload latest' }));
  await waitFor(() => assert.equal((screen.getByLabelText('Company name') as HTMLInputElement).value, 'Other admin edit'));
});

test('Suspend/Activate is inside Overview only, updates the title badge and confirms without submitting the form', async () => {
  const user = userEvent.setup({ document });
  const changes: boolean[] = [];
  let saves = 0;
  api.updateCompanyOverview = async () => { saves++; throw new Error('Unexpected form submit'); };
  let latest = company();
  api.company = async () => latest;
  api.setCompanyActive = async (_id, active, version) => {
    changes.push(active); latest = company({ active, version: version + 1 }); return latest;
  };
  mount(`/admin/companies/${ACME}`);
  const name = await screen.findByLabelText('Company name');
  const suspend = screen.getByRole('button', { name: 'Suspend' });
  assert.equal(suspend.closest('[role="tabpanel"]'), screen.getByRole('tabpanel', { name: 'Overview' }));
  assert.ok(within(screen.getByRole('heading', { level: 1 }).parentElement!).getByText('Active'));
  await user.type(name, ' draft');
  assert.equal((suspend as HTMLButtonElement).disabled, true);
  await user.clear(name); await user.type(name, 'Acme Dispatch');
  await waitFor(() => assert.equal((suspend as HTMLButtonElement).disabled, false));
  await user.click(screen.getByRole('tab', { name: 'History' }));
  assert.equal(screen.queryByRole('button', { name: 'Suspend' }), null);
  assert.equal(screen.queryByRole('button', { name: 'Activate' }), null);
  await user.click(screen.getByRole('tab', { name: 'Overview' }));
  await user.click(suspend);
  let confirm = await screen.findByRole('alertdialog');
  assert.match(confirm.textContent!, /Everyone is signed out/);
  await user.click(within(confirm).getByRole('button', { name: 'Cancel' }));
  assert.deepEqual(changes, []);
  await user.click(suspend);
  confirm = await screen.findByRole('alertdialog');
  await user.click(within(confirm).getByRole('button', { name: 'Suspend' }));
  const activate = await screen.findByRole('button', { name: 'Activate' });
  assert.deepEqual(changes, [false]);
  assert.ok(within(screen.getByRole('heading', { level: 1 }).parentElement!).getByText('Suspended'));
  await user.click(activate);
  await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Activate' }));
  await screen.findByRole('button', { name: 'Suspend' });
  assert.deepEqual(changes, [false, true]);
  assert.equal(saves, 0);
  assert.ok(within(screen.getByRole('heading', { level: 1 }).parentElement!).getByText('Active'));
});

test('a deleted company is read only and Recover account reopens it with the chosen dispatcher email', async () => {
  const user = userEvent.setup({ document });
  const deleted = company({ active: false, workspace_enabled: false, deleted_at: '2026-12-09T10:00:00Z', deletion_reason: 'SWITCHING', deletion_note: 'Trying another tool', deleted_login_id: 'dispatcher@acme.test' });
  let latest = deleted;
  const sent: unknown[] = [];
  api.company = async () => latest;
  api.recoverCompany = async (_id, body) => {
    sent.push(body);
    if (sent.length === 1) throw new ApiError(409, 'That email is already used by a dispatcher.');
    latest = company({ version: 3 }); return latest;
  };
  mount(`/admin/companies/${ACME}`);
  const recover = await screen.findByRole('button', { name: 'Recover account' });
  assert.ok(within(screen.getByRole('heading', { level: 1 }).parentElement!).getByText('Deleted'));
  assert.ok(screen.getByText('dispatcher@acme.test'));
  assert.ok(screen.getByText('We are moving to another tool'));
  assert.ok(screen.getByText('Trying another tool'));
  assert.equal(screen.queryByLabelText('Company name'), null);
  assert.equal(screen.queryByRole('button', { name: 'Activate' }), null);
  await user.click(recover);
  const dialog = (await screen.findByText('Recover Acme Dispatch?')).closest('[data-entity-dialog]') as HTMLElement;
  const email = within(dialog).getByLabelText('Dispatcher email') as HTMLInputElement;
  assert.equal(email.value, 'dispatcher@acme.test');
  await user.click(within(dialog).getByRole('button', { name: 'Recover account' }));
  await within(dialog).findByText('That email is already used by a dispatcher.');
  await user.clear(email); await user.type(email, 'Desk@Acme.test');
  await user.click(within(dialog).getByRole('button', { name: 'Recover account' }));
  await screen.findByRole('button', { name: 'Suspend' });
  assert.deepEqual(sent, [{ version: 1, login_id: 'dispatcher@acme.test' }, { version: 1, login_id: 'desk@acme.test' }]);
  assert.equal(screen.queryByText('Recover Acme Dispatch?'), null);
  assert.ok(within(screen.getByRole('heading', { level: 1 }).parentElement!).getByText('Active'));
});

test('admin bell shows an inbox, marks all read and follows company notifications', async () => {
  const user = userEvent.setup({ document });
  const note = (id: string) => ({ id, version: 1, created_at: new Date().toISOString(), kind: 'settings.updated', severity: 'INFO' as const,
    title: 'Company settings updated', body: 'The dispatcher updated company settings.', read_at: null as string | null, organization_id: ACME, company_name: 'Acme Dispatch', target: 'company' as const });
  let rows = [note('note-1'), note('note-2')];
  const calls: string[] = [];
  api.platformNotifications = async () => ({ items: rows, unread: rows.filter(row => !row.read_at).length });
  api.readAllPlatformNotifications = async () => { calls.push('read-all'); rows = rows.map(row => ({ ...row, read_at: 'now', version: 2 })); return { updated: 2 }; };
  api.readPlatformNotification = async row => { calls.push('read:' + row.id); rows = rows.map(item => item.id === row.id ? { ...item, read_at: 'now', version: item.version + 1 } : item); return rows.find(item => item.id === row.id)!; };
  mount('/admin/profile');
  await user.click(await screen.findByRole('button', { name: 'Notifications, 2 unread' }));
  await screen.findByRole('dialog', { name: 'Notifications' });
  assert.equal(screen.getAllByRole('button', { name: /^Unread\. Information\. Acme Dispatch/ }).length, 2);
  await user.click(screen.getByRole('button', { name: 'Mark all read' }));
  await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Mark all read' }));
  await waitFor(() => assert.equal((screen.getByRole('button', { name: 'Mark all read' }) as HTMLButtonElement).disabled, true));
  assert.deepEqual(calls, ['read-all']);
  await user.keyboard('{Escape}');
  await screen.findByRole('button', { name: 'Notifications' });
  rows = [note('note-3')];
  await cache.invalidateQueries({ queryKey: ['platform', 'notifications'] });
  await user.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }));
  await user.click(await screen.findByRole('button', { name: /^Unread\. Information\. Acme Dispatch/ }));
  await screen.findByLabelText('Company name');
  assert.equal(location.pathname, `/admin/companies/${ACME}`);
  await waitFor(() => assert.deepEqual(calls, ['read-all', 'read:note-3']));
  await screen.findByRole('button', { name: 'Notifications' });
});

test('Mark all read clears older unread notices beyond the visible page', async () => {
  const user = userEvent.setup({ document });
  let unread = 1;
  api.platformNotifications = async () => ({ items: [], unread });
  api.readAllPlatformNotifications = async () => { unread = 0; return { updated: 1 }; };
  mount('/admin/profile');
  await user.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }));
  const markAll = screen.getByRole('button', { name: 'Mark all read' });
  assert.equal((markAll as HTMLButtonElement).disabled, false);
  await user.click(markAll);
  await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Mark all read' }));
  await screen.findByRole('button', { name: 'Notifications' });
});

test('admin bell has an empty state and closes with Escape', async () => {
  const user = userEvent.setup({ document });
  mount('/admin/profile');
  await user.click(screen.getByRole('button', { name: 'Notifications' }));
  await screen.findByText("You're all caught up.");
  assert.equal((screen.getByRole('button', { name: 'Mark all read' }) as HTMLButtonElement).disabled, true);
  await user.keyboard('{Escape}');
  await waitFor(() => assert.equal(screen.queryByRole('dialog', { name: 'Notifications' }) === null, true, 'still present'));
});

test('admin bell shows a notification loading error', async () => {
  const user = userEvent.setup({ document });
  api.platformNotifications = async () => { throw new ApiError(503, 'Database unavailable.'); };
  mount('/admin/profile');
  await waitFor(() => assert.equal(cache.getQueryCache().getAll().find(query => query.queryKey[1] === 'notifications')?.state.status, 'error'));
  await user.click(screen.getByRole('button', { name: 'Notifications' }));
  await waitFor(() => assert.ok(screen.getByRole('dialog', { name: 'Notifications' })));
  await screen.findByText('Notifications could not be loaded.');
});

test('the owner profile offers password change and no company workspace actions', async () => {
  mount('/admin/profile');
  assert.equal((await screen.findByLabelText('Login ID') as HTMLInputElement).value, 'owner');
  assert.ok(screen.getByRole('button', { name: 'Change password' }));
  assert.equal(screen.queryByRole('button', { name: 'Add company' }), null);
});

test('a company dispatcher session at /admin gets no owner workspace', async () => {
  api.me = async () => ({ id: '22222222-2222-4222-8222-222222222222', login_id: 'dispatcher', display_name: '', role: 'DISPATCHER', organization: { id: ACME, slug: 'acme', name: 'Acme Dispatch', active: true } }) as never;
  let listed = false;
  api.organizations = async () => { listed = true; return []; };
  history.replaceState(null, '', `/admin/companies/${ACME}`);
  render(React.createElement(PortalApp));
  await screen.findByRole('heading', { name: 'Sign in to this workspace' });
  assert.match(document.body.textContent!, /signed in as dispatcher/);
  assert.equal(screen.queryByRole('button', { name: 'Add company' }), null);
  assert.equal(listed, false);
});

test('company subscription terms are read only and never submit account or billing changes', async () => {
  let writes = 0;
  api.companySubscription = async () => subscription({ status: 'ACTIVE', monthly_price: '89.95', currency: 'USD', starts_on: '2026-10-01' }) as never;
  api.updateCompanySubscription = async () => { writes++; throw new Error('Read-only view cannot save terms.'); };
  api.startCardSetup = async () => { writes++; throw new Error('Admin cannot add payment methods.'); };
  api.confirmCardSetup = async () => { writes++; throw new Error('Admin cannot verify setup.'); };
  mount(`/admin/companies/${ACME}/subscription?card_setup=cs_test_legacy`);
  const panel = within(await screen.findByRole('tabpanel', { name: 'Subscription & billing' }));
  await screen.findByRole('definition', { name: 'Price per vehicle per month' });
  assert.equal(panel.getByRole('definition', { name: 'Price per vehicle per month' }).textContent, 'USD 89.95');
  assert.equal(panel.getByRole('definition', { name: 'Status' }).textContent, 'Active');
  assert.equal(panel.getByRole('definition', { name: 'Start date' }).textContent, '2026-10-01');
  assert.equal(panel.getByRole('definition', { name: 'Currency' }).textContent, 'USD');
  assert.equal(panel.getByRole('definition', { name: 'Recurring billing' }).textContent, 'Authorization required from the company dispatcher');
  assert.equal(screen.getByRole('tabpanel', { name: 'Subscription & billing' }).querySelector('input, select, textarea, form'), null);
  assert.equal(panel.queryByRole('button', { name: /Save subscription|Add payment method|Replace payment method/ }), null);
  assert.equal(panel.queryByRole('tablist'), null);
  assert.equal(writes, 0);
});

test('read-only company subscription updates when the saved terms refresh', async () => {
  api.companySubscription = async () => subscription({ monthly_price: '39.99', currency: 'CAD' }) as never;
  mount(`/admin/companies/${ACME}/subscription`);
  const price = await screen.findByRole('definition', { name: 'Price per vehicle per month' });
  assert.equal(price.textContent, 'CAD 39.99');
  api.companySubscription = async () => subscription({ monthly_price: '60.00', version: 2 }) as never;
  await cache.invalidateQueries({ queryKey: ['platform', 'subscription', ACME] });
  await waitFor(() => assert.equal(price.textContent, 'CAD 60.00'));
  assert.equal(screen.queryByRole('button', { name: 'Save subscription' }), null);
});

test('platform revenue renders currencies independently, explains projections and links to company subscriptions', async () => {
  const user = userEvent.setup({ document });
  api.platformRevenue = async () => revenue({ active_subscriptions: 2, currencies: [
    { currency: 'CAD', monthly_recurring_revenue: '49.95', annualized_revenue: '599.40', active_subscriptions: 1 },
    { currency: 'USD', monthly_recurring_revenue: '10.01', annualized_revenue: '120.12', active_subscriptions: 1 },
  ] }) as never;
  mount('/admin/revenue');
  const cad = within(await screen.findByRole('region', { name: 'CAD recurring revenue' }));
  const usd = within(screen.getByRole('region', { name: 'USD recurring revenue' }));
  assert.ok(cad.getByText('CAD 49.95'));
  assert.ok(usd.getByText('USD 10.01'));
  assert.ok(cad.getByText('CAD 599.40'));
  assert.ok(usd.getByText('USD 120.12'));
  const totals = screen.getByRole('definition', { name: 'Total monthly revenue' });
  assert.ok(within(totals).getByText('CAD 49.95'));
  assert.ok(within(totals).getByText('USD 10.01'));
  const summary = screen.getByLabelText('Platform subscription totals');
  assert.deepEqual(Array.from(summary.querySelectorAll('dt')).map(item => item.textContent),
    ['Total', 'Companies', 'Active subscriptions', 'Not subscribed', 'Paused', 'Cancelled']);
  assert.ok(screen.getByRole('heading', { name: 'Revenue', level: 1 }));
  assert.ok(screen.getByText('Expected recurring revenue.'));
  assert.equal(screen.queryByRole('heading', { name: 'Company subscriptions' }), null);
  assert.ok(screen.getByRole('table', { name: 'Company subscriptions' }));
  assert.equal(screen.queryByRole('heading', { name: 'Recurring revenue' }), null);
  assert.equal(screen.queryByText(/Collected revenue is unavailable/), null);
  await user.click(screen.getByRole('link', { name: 'View Acme Dispatch subscription' }));
  await screen.findByRole('tabpanel', { name: 'Subscription & billing' });
  assert.equal(location.pathname, `/admin/companies/${ACME}/subscription`);
});

test('Revenue Total shows zero when no subscriptions contribute', async () => {
  mount('/admin/revenue');
  const total = await screen.findByRole('definition', { name: 'Total monthly revenue' });
  assert.equal(total.textContent, '0.00');
  assert.equal(screen.queryByText('Scheduled', { exact: true }), null);
});

test('subscription search, status filter and pagination use scoped typed queries', async () => {
  const user = userEvent.setup({ document });
  const read: unknown[] = [];
  api.companySubscriptions = async (filter, after) => {
    read.push({ filter, after });
    if (filter.search || filter.status) return [];
    if (after) return [agreement({ organization_id: 'next', company_name: 'Next company' })];
    return Array.from({ length: 50 }, (_, index) => agreement({ organization_id: `id-${index}`, company_name: `Company ${index}` }));
  };
  mount('/admin/revenue');
  await user.click(await screen.findByRole('button', { name: 'Load more subscriptions' }));
  await screen.findByText('Next company');
  assert.ok(read.some(value => (value as { after: string }).after === 'id-49'));
  await user.type(screen.getByLabelText('Search company subscriptions'), 'missing');
  await screen.findByText('No company subscriptions match these filters.');
  await user.clear(screen.getByLabelText('Search company subscriptions'));
  await user.click(screen.getByRole('combobox', { name: 'Filter subscription status' }));
  await user.click(screen.getByRole('option', { name: 'Paused' }));
  await waitFor(() => assert.ok(read.some(value => (value as { filter: { status: string } }).filter.status === 'PAUSED')));
});

test('platform revenue and company subscription read errors offer recovery', async () => {
  api.platformRevenue = async () => { throw new ApiError(503, 'Revenue unavailable.'); };
  mount('/admin/revenue');
  await screen.findByText('Revenue unavailable.');
  assert.ok(screen.getByRole('button', { name: 'Try again' }));
  cleanup();
  api.companySubscription = async () => { throw new ApiError(503, 'Company subscription unavailable.'); };
  mount(`/admin/companies/${ACME}/subscription`);
  await screen.findByText('Company subscription unavailable.');
  assert.ok(screen.getByRole('button', { name: 'Try again' }));
});

test('subscription money keeps exact cents for large platform sums', async () => {
  const { subscriptionMoney } = await import('../src/portal/admin/subscriptionFormat');
  assert.equal(subscriptionMoney('900719925474099.91', 'CAD'), 'CAD 900,719,925,474,099.91');
  assert.equal(subscriptionMoney('0.00', 'USD'), 'USD 0.00');
  assert.equal(subscriptionMoney(null, 'CAD'), 'Not set');
});


test('company Subscription and billing displays the saved customer payment method', async () => {
  api.paymentMethod = async () => ({status:'SAVED',required:false,setup_available:true,recurring_authorized:true,monthly_price:'10.00',currency:'CAD',vehicle_count:0,monthly_total:'0.00',terms_version:1,subscription_status:'active',sync_error:false,trial_ends_at:null,brand:'visa',last4:'4242',exp_month:12,exp_year:2030});
  mount(`/admin/companies/${ACME}/subscription`);
  await screen.findByRole('tabpanel',{name:'Subscription & billing'});
  assert.ok(await screen.findByText('visa •••• 4242'));
  const panel = screen.getByRole('tabpanel',{name:'Subscription & billing'});
  const card = within(panel).getByRole('region',{name:'Payment method'});
  const payments = within(panel).getByRole('region',{name:'Payment history'});
  assert.equal(panel.firstElementChild?.firstElementChild, card);
  const subscription = within(panel).getByRole('region',{name:'Company subscription'});
  assert.equal(card.nextElementSibling, subscription);
  assert.equal(subscription.nextElementSibling, payments);
  assert.ok(subscription.classList.contains('app-panel'));
  assert.equal(within(card).queryByRole('button'),null);
  assert.equal(within(card).queryByRole('checkbox'),null);
  assert.equal(within(panel).queryByRole('tablist'),null);
  assert.ok(within(payments).getByRole('heading',{name:'Payment history'}));
  assert.equal(screen.queryByRole('tab',{name:'Payment method'}),null);
});

test('both plan prices and currencies save independently and retain exact decimals', async () => {
  const user = userEvent.setup({ document });
  let saved: unknown;
  api.updateMonthlyPlan = async (body, key) => {
    saved = body; assert.ok(key);
    return plan({ ...body, version:2 }) as never;
  };
  mount('/admin/billing');
  await screen.findByLabelText('TMS + Smart Dispatching price per vehicle per month');
  await user.type(screen.getByLabelText('TMS + Smart Dispatching price per vehicle per month'), '99.95');
  await user.type(screen.getByLabelText('Smart Dispatching price per vehicle per month'), '29.90');
  await user.clear(screen.getByLabelText('Smart Dispatching currency'));
  await user.type(screen.getByLabelText('Smart Dispatching currency'), 'usd');
  await user.click(screen.getByRole('button', {name:'Save plans'}));
  await screen.findByText('Subscription plans saved.');
  assert.deepEqual(saved,{version:1,monthly_price:'99.95',currency:'CAD',dispatch_monthly_price:'29.90',dispatch_currency:'USD',trial_enabled:true,trial_days:30});
  assert.equal((screen.getByRole('button',{name:'Save plans'}) as HTMLButtonElement).disabled,true);
  await user.clear(screen.getByLabelText('Smart Dispatching price per vehicle per month'));
  await user.click(screen.getByRole('button',{name:'Save plans'}));
  await waitFor(()=>assert.deepEqual(saved,{version:2,monthly_price:'99.95',currency:'CAD',dispatch_monthly_price:null,dispatch_currency:'USD',trial_enabled:true,trial_days:30}));
});


test('admin can disable the trial and save its duration without changing either plan price', async () => {
  const user=userEvent.setup({document});let saved:unknown;
  api.monthlyPlan=async()=>plan({monthly_price:'99.95',dispatch_monthly_price:'29.90',dispatch_currency:'CAD'}) as never;
  api.updateMonthlyPlan=async(body,key)=>{assert.ok(key);saved=body;return plan({...body,version:2}) as never;};
  mount('/admin/billing');
  const days=await screen.findByLabelText('Trial length (days)');
  await user.clear(days);await user.type(days,'14');
  await user.click(screen.getByRole('switch',{name:'Enable free trial'}));
  assert.ok(screen.getByText('New free trial signups are disabled.'));
  await user.click(screen.getByRole('button',{name:'Save plans'}));
  await screen.findByText('Subscription plans saved.');
  assert.deepEqual(saved,{version:1,monthly_price:'99.95',currency:'CAD',dispatch_monthly_price:'29.90',dispatch_currency:'CAD',trial_enabled:false,trial_days:14});
  assert.equal(screen.getByRole('switch',{name:'Enable free trial'}).getAttribute('aria-checked'),'false');
  assert.equal((days as HTMLInputElement).value,'14');
});

test('company list and details show the saved plan, including the legacy full-plan default', async () => {
  const user = userEvent.setup({document});
  api.organizations = async () => [company(),company({id:'33333333-3333-4333-8333-333333333333',slug:'dispatch-only',name:'Dispatch Only',tms_workspace:true})];
  api.company = async () => company({tms_workspace:true});
  mount('/admin/companies');
  const full = (await screen.findByRole('cell',{name:'Acme Dispatch'})).closest('tr')!;
  const dispatch = screen.getByRole('cell',{name:'Dispatch Only'}).closest('tr')!;
  assert.ok(within(full).getByRole('cell',{name:'TMS + Smart Dispatching'}));
  assert.ok(within(dispatch).getByRole('cell',{name:'Smart Dispatching only'}));
  assert.ok(screen.getByRole('columnheader',{name:'Plan'}));
  await user.click(within(full).getByRole('link',{name:'Manage Acme Dispatch'}));
  assert.equal((await screen.findByRole('radio',{name:'Smart Dispatching only'}) as HTMLInputElement).checked,true);
  assert.equal(screen.getAllByText('Smart Dispatching only',{exact:true}).length,2);
});

test('Add company keeps the chosen plan on uncertain retries, changes the key when switching, and locks radios while pending', async () => {
  const user = userEvent.setup({document});
  const requests:{body:Parameters<typeof api.createOrganization>[0];key:string}[]=[];
  let reject:(error:Error)=>void=()=>{};
  api.createOrganization = (body,key) => {requests.push({body,key});return new Promise((_resolve,rejectPromise)=>{reject=rejectPromise;});};
  mount('/admin/companies');await screen.findByRole('cell',{name:'Acme Dispatch'});
  await user.click(screen.getByRole('button',{name:'Add company'}));
  const form=within(screen.getByRole('form',{name:'Add company'}));
  assert.equal((form.getByRole('radio',{name:'TMS + Smart Dispatching'}) as HTMLInputElement).checked,true);
  await user.type(form.getByLabelText('Company name'),'Plan Test');
  await user.type(form.getByLabelText('Company identifier'),'plan-test');
  await user.type(form.getByLabelText('Email'),'plan-test@example.com');
  await user.click(form.getByRole('radio',{name:'Smart Dispatching only'}));
  await user.click(form.getByRole('button',{name:'Create company'}));
  await waitFor(()=>assert.equal((form.getByRole('button',{name:'Creating…'}) as HTMLButtonElement).disabled,true));
  assert.equal((form.getByRole('radio',{name:'Smart Dispatching only'}) as HTMLInputElement).matches(':disabled'),true);
  reject(new ApiError(503,'Please retry.'));await screen.findByText('Please retry.');
  assert.equal((form.getByRole('radio',{name:'Smart Dispatching only'}) as HTMLInputElement).checked,true);
  await user.click(form.getByRole('button',{name:'Create company'}));
  await waitFor(()=>assert.equal(requests.length,2));
  assert.equal(requests[0].key,requests[1].key);assert.equal(requests[1].body.tms_workspace,true);
  reject(new ApiError(503,'Please retry.'));await screen.findByText('Please retry.');
  await user.click(form.getByRole('radio',{name:'TMS + Smart Dispatching'}));
  await user.click(form.getByRole('button',{name:'Create company'}));
  await waitFor(()=>assert.equal(requests.length,3));
  assert.notEqual(requests[2].key,requests[1].key);assert.equal(requests[2].body.tms_workspace,false);
  reject(new ApiError(503,'Please retry.'));await screen.findByText('Please retry.');
});

test('company overview switches plans through Save changes, retains conflict drafts and reloads the saved selection', async () => {
  const user=userEvent.setup({document});
  let current=company();let conflict=false;
  const submitted:Parameters<typeof api.updateCompanyOverview>[1][]=[];
  api.company=async()=>current;
  api.updateCompanyOverview=async(_id,body)=>{
    submitted.push(body);
    if(conflict)throw new ApiError(409,'Company settings changed. Reload before continuing.');
    current=company({tms_workspace:body.tms_workspace,version:body.version+1,settings_version:(body.settings_version??1)+1});
    return {company:current,dispatcher:person()};
  };
  mount(`/admin/companies/${ACME}`);
  await screen.findByRole('form',{name:'Company overview'});
  const full=screen.getByRole('radio',{name:'TMS + Smart Dispatching'});
  const dispatch=screen.getByRole('radio',{name:'Smart Dispatching only'});
  assert.equal((full as HTMLInputElement).checked,true);
  await user.click(dispatch);await user.click(screen.getByRole('button',{name:'Save changes'}));
  await screen.findByText('Changes saved.');
  assert.equal(submitted[0].tms_workspace,true);assert.equal(submitted[0].settings_version,1);
  assert.equal((screen.getByRole('button',{name:'Save changes'}) as HTMLButtonElement).disabled,true);
  conflict=true;await user.click(full);await user.click(screen.getByRole('button',{name:'Save changes'}));
  await screen.findByText('Company settings changed. Reload before continuing.');
  assert.equal((full as HTMLInputElement).checked,true);
  await user.click(screen.getByRole('button',{name:'Reload latest'}));
  await waitFor(()=>assert.equal((dispatch as HTMLInputElement).checked,true));
  conflict=false;await user.click(full);await user.click(screen.getByRole('button',{name:'Save changes'}));
  await screen.findByText('Changes saved.');
  assert.equal(submitted.at(-1)?.tms_workspace,false);
});
