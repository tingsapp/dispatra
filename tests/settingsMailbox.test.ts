import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import React from 'react';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/acme/settings', pretendToBeVisual: true });
for (const name of ['window','document','navigator','HTMLElement','HTMLInputElement','Element','Node','Event','CustomEvent','MutationObserver','getComputedStyle','localStorage','location','history']) Object.defineProperty(globalThis,name,{configurable:true,writable:true,value:dom.window[name as keyof Window]});
HTMLElement.prototype.scrollIntoView=()=>{};
const { render, screen, cleanup, waitFor, within } = await import('@testing-library/react');
const { default: userEvent } = await import('@testing-library/user-event');
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
const { api } = await import('../src/portal/api');
const { operations, allOperations } = await import('../src/operations/api');
const { WorkspaceAccount } = await import('../src/portal/WorkspaceAccount');
const { RateCardsPage } = await import('../src/pages/RateCardsPage');
const { CompanyProfilePage } = await import('../src/portal/CompanyProfilePage');
const { ConfirmDialogHost } = await import('../src/components/ui/ConfirmDialog');
afterEach(() => cleanup());

const settings = { id: 's1', version: 1, created_at: '2026-10-06T00:00:00Z', data: { company_name: 'Acme', contact_name: '', email: '', phone: '', address: null, logo_url: '', currency: 'CAD',
  time_zone: 'America/Vancouver', weight_unit: 'lb', dimension_unit: 'in', distance_unit: 'km', tax_registration_number: '', gst_enabled: true, gst_percent: '5', provincial_enabled: false,
  provincial_percent: '0', fuel_enabled: true, fuel_percent: '28.5', extra_time_minutes: 30, extra_time_amount: '50', stop_minutes_small_parcel: 10, stop_minutes_ltl: 20, stop_minutes_ftl: 45, maximum_active_orders: 3, quote_validity_days: 14, dispatch_mode: 'MANUAL' } };
const account = { id: 'u1', login_id: 'dispatcher@example.com', display_name: 'Dispatcher', role: 'DISPATCHER', driver_id: null, shipper_id: null,
  organization: { id: 'o1', slug: 'acme', name: 'Acme', active: true, version: 1, created_at: '2026-10-06T00:00:00Z', updated_at: '2026-10-06T00:00:00Z' } };
Object.assign(api, { companySettings: async () => settings });
Object.assign(allOperations, { rates: async () => [], catalog: async () => [], shippers: async () => [] });
Object.assign(operations, { mailbox: async () => null });
const mount = (page: React.ReactElement) => render(React.createElement(QueryClientProvider, { client: new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } }) },
  React.createElement(React.Fragment, null, React.createElement(ConfirmDialogHost), React.createElement(WorkspaceAccount, { account: account as never, children: page }))));

test('company Settings has a Mailbox tab and Profile no longer does', async () => {
  const user = userEvent.setup({ document });
  const page = mount(React.createElement(RateCardsPage, {}));
  const tab = await screen.findByRole('tab', { name: 'Mailbox' });
  assert.deepEqual(screen.getAllByRole('tab').map(item => item.textContent).slice(-2), ['Preferences', 'Mailbox']);
  await user.click(tab);
  assert.equal(tab.getAttribute('aria-selected'), 'true');
  assert.ok(await screen.findByText('App password'));
  page.unmount();
  mount(React.createElement(CompanyProfilePage, {}));
  assert.deepEqual((await screen.findAllByRole('button', { pressed: true })).map(item => item.textContent), ['Company']);
  assert.equal(screen.queryByRole('button', { name: 'Mailbox' }), null);
  assert.ok(screen.getByRole('button', { name: 'Security' }));
});

test('the default service is chosen in Service Level, not in Mailbox', async () => {
  const user = userEvent.setup({ document });
  const service = (id: string, code: string, name: string, created_at: string) => ({ id, kind: 'SERVICE', code, active: true, version: 1, created_at, updated_at: created_at,
    data: { name, description: '', amount: '0', taxable: true, fuel_eligible: true, exclusive_vehicle: false, payload_kg: null, volume_m3: null, length_cm: null, width_cm: null, height_cm: null,
      pallet_capacity: 0, equipment: [], required_equipment: [], required_crew: 1 } });
  const saved: unknown[] = [];
  const current = { ...settings, data: { ...settings.data, default_service_id: 'svc_b' } };
  Object.assign(api, { companySettings: async () => current, saveCompanySettings: async (_slug: string, body: { version: number; data: typeof current.data }) => { saved.push(body.data); return { ...current, version: 2, data: body.data }; } });
  Object.assign(allOperations, { catalog: async () => [service('svc_a', 'SAME_DAY', 'Same-Day Standard', '2026-10-01T00:00:00Z'), service('svc_b', 'NEXT_DAY', 'Scheduled Economy', '2026-10-02T00:00:00Z')] });
  try {
    mount(React.createElement(RateCardsPage, {}));
    await user.click(await screen.findByRole('tab', { name: 'Mailbox' }));
    await screen.findByText('App password');
    assert.equal(screen.queryByText("Service when the email doesn't say"), null);
    await user.click(screen.getByRole('tab', { name: 'Service Level' }));
    const economy = (await screen.findByText('Scheduled Economy')).closest('tr')!;
    assert.ok(economy.textContent!.includes('Default'));
    assert.equal(screen.queryByRole('button', { name: 'Set Scheduled Economy as default' }), null);
    const setDefault = screen.getByRole('button', { name: 'Set Same-Day Standard as default' });
    assert.equal(setDefault.textContent, 'Default'); assert.equal(setDefault.querySelector('svg'), null);
    await user.click(setDefault);
    assert.equal((saved[0] as { default_service_id: string }).default_service_id, 'svc_a');
    await waitFor(() => assert.equal(screen.queryByRole('button', { name: 'Set Same-Day Standard as default' }) === null, true, 'still present'));
  } finally {
    Object.assign(api, { companySettings: async () => settings });
    Object.assign(allOperations, { catalog: async () => [] });
  }
});

test('Extra time follows Accessorials and saves the free block and its charge', async () => {
  const user = userEvent.setup({ document });
  const saved: Record<string, unknown>[] = [];
  Object.assign(api, { saveCompanySettings: async (_slug: string, body: { version: number; data: typeof settings.data }) => { saved.push(body.data); return { ...settings, version: 2, data: body.data }; } });
  try {
    mount(React.createElement(RateCardsPage, {}));
    const tab = await screen.findByRole('tab', { name: 'Extra time' });
    const labels = screen.getAllByRole('tab').map(item => item.textContent);
    assert.equal(labels[labels.indexOf('Accessorials') + 1], 'Extra time');
    await user.click(tab);
    const minutes = screen.getByLabelText('Charge every (minutes)') as HTMLInputElement, amount = screen.getByLabelText('Charge per block ($)') as HTMLInputElement;
    assert.equal(minutes.value, '30'); assert.equal(amount.value, '50');
    assert.ok(screen.getByText(/No charge for the first 30 minutes at a stop, then \$50\.00 for each started 30 minutes\. Example: a 75-minute stop costs \$100\.00\./));
    await user.clear(minutes);
    assert.equal((screen.getByRole('button', { name: 'Save Extra time' }) as HTMLButtonElement).disabled, true);
    await user.type(minutes, '15'); await user.clear(amount); await user.type(amount, '25');
    await user.click(screen.getByRole('button', { name: 'Save Extra time' }));
    await waitFor(() => assert.equal(saved.length, 1));
    assert.equal(saved[0].extra_time_minutes, 15); assert.equal(saved[0].extra_time_amount, '25');
    await user.clear(amount); await user.type(amount, '0');
    assert.ok(screen.getByText('Extra time is off. Orders are not charged for time at stops.'));
  } finally { Object.assign(api, { companySettings: async () => settings }); }
});

test('When to charge: rename, a carrier reason is never charged, add a custom reason, delete one; nothing holds completion', async () => {
  const user = userEvent.setup({ document });
  const saved: Record<string, unknown>[] = [];
  const reason = (code: string, label: string, responsibility: 'SHIPPER' | 'CARRIER' | 'UNDECIDED', charge: 'AUTO' | 'REVIEW' | 'NEVER') => ({ code, base: null as string | null, label, stops: 'BOTH' as const, responsibility, charge });
  const withReasons = { ...settings, data: { ...settings.data, stop_reasons: [reason('ITEMS_NOT_READY', 'Shipment not ready', 'SHIPPER', 'AUTO'), reason('WAITING_FOR_STAFF', 'Waiting for site staff', 'SHIPPER', 'AUTO'), reason('DAMAGED_ITEM', 'Damaged items', 'UNDECIDED', 'AUTO')] } };
  Object.assign(api, { companySettings: async () => withReasons, saveCompanySettings: async (_slug: string, body: { version: number; data: typeof settings.data }) => { saved.push(body.data); return { ...withReasons, version: 2, data: body.data }; } });
  try {
    mount(React.createElement(RateCardsPage, {}));
    await user.click(await screen.findByRole('tab', { name: 'Extra time' }));
    assert.ok(screen.getByRole('heading', { name: 'When to charge' }));
    assert.equal(screen.queryByText('Delay reasons'), null);
    const names = () => (screen.getAllByLabelText('Reason name') as HTMLInputElement[]).map(input => input.value);
    assert.deepEqual(names(), ['Shipment not ready', 'Waiting for site staff', 'Damaged items']);
    // A clean list: no review amount, reorder buttons, hold/notes/photo checkboxes, active switches or hold labels.
    assert.equal(screen.queryByLabelText('Review Extra time above ($)'), null);
    assert.equal(screen.queryByRole('button', { name: /Move .* up/ }), null);
    assert.equal(screen.queryAllByRole('checkbox').length + screen.queryAllByRole('switch').length, 0);
    assert.equal(screen.queryByText(/Holds order completion/), null);
    assert.ok(screen.getByText(/Drivers also get Traffic delay, Safety concern and Other issue/));
    await user.clear(screen.getAllByLabelText('Reason name')[0]); await user.type(screen.getAllByLabelText('Reason name')[0], 'Freight not ready');
    await user.click(screen.getByRole('combobox', { name: 'Who is responsible for Freight not ready' }));
    await user.click(await screen.findByRole('option', { name: 'Carrier (us)' }));
    // A carrier reason is locked to Don't charge, with no extra label.
    assert.equal(screen.queryByText('Carrier reasons are never charged.'), null);
    assert.equal(screen.getByRole('combobox', { name: 'Extra time for Freight not ready' }).hasAttribute('disabled'), true);
    await user.click(screen.getByRole('button', { name: 'Add reason' }));
    const save = screen.getByRole('button', { name: 'Save Extra time' }) as HTMLButtonElement;
    assert.equal(save.disabled, true, 'a new reason needs a name');
    assert.deepEqual(names(), ['Freight not ready', 'Waiting for site staff', 'Damaged items', '']);
    // A platform reason's name is taken: every driver already has it.
    await user.type(screen.getAllByLabelText('Reason name')[3], 'Traffic delay');
    assert.equal(save.disabled, true, 'platform reason names are reserved');
    await user.clear(screen.getAllByLabelText('Reason name')[3]); await user.type(screen.getAllByLabelText('Reason name')[3], 'Dock busy');
    // Deleting a reason asks first; Cancel keeps the row.
    await user.click(screen.getByRole('button', { name: 'Delete Waiting for site staff' }));
    let popup = await screen.findByRole('alertdialog');
    assert.ok(within(popup).getByText('Delete reason “Waiting for site staff”?'));
    await user.click(within(popup).getByRole('button', { name: 'Cancel' }));
    assert.deepEqual(names(), ['Freight not ready', 'Waiting for site staff', 'Damaged items', 'Dock busy']);
    await user.click(screen.getByRole('button', { name: 'Delete Waiting for site staff' }));
    popup = await screen.findByRole('alertdialog');
    await user.click(within(popup).getByRole('button', { name: 'Delete reason' }));
    await user.click(save);
    await waitFor(() => assert.equal(saved.length, 1));
    const rows = saved[0].stop_reasons as ReturnType<typeof reason>[];
    assert.deepEqual(rows.map(row => [row.label, row.responsibility, row.charge]), [['Freight not ready', 'CARRIER', 'NEVER'], ['Damaged items', 'UNDECIDED', 'AUTO'], ['Dock busy', 'UNDECIDED', 'REVIEW']]);
    assert.match(String(rows[2].code), /^CUSTOM_[A-Z0-9]+$/); assert.equal(rows[2].base, 'WAITING_FOR_STAFF', 'a custom reason files as a plain delay');
    assert.equal('extra_time_review_above' in saved[0], false);
  } finally { Object.assign(api, { companySettings: async () => settings }); }
});

test('Preferences sets the planned stop time for each load size', async () => {
  const user = userEvent.setup({ document });
  const saved: Record<string, unknown>[] = [];
  Object.assign(api, { saveCompanySettings: async (_slug: string, body: { version: number; data: typeof settings.data }) => { saved.push(body.data); return { ...settings, version: 2, data: body.data }; } });
  try {
    mount(React.createElement(RateCardsPage, {}));
    await user.click(await screen.findByRole('tab', { name: 'Preferences' }));
    const ltl = screen.getByLabelText('LTL (minutes)') as HTMLInputElement;
    assert.deepEqual(['Small parcel (minutes)', 'LTL (minutes)', 'Full truckload (FTL) (minutes)'].map(label => (screen.getByLabelText(label) as HTMLInputElement).value), ['10', '20', '45']);
    await user.clear(ltl);
    assert.ok(screen.getByText('Enter whole minutes from 0 to 480.'));
    assert.equal((screen.getByRole('button', { name: 'Save Preferences' }) as HTMLButtonElement).disabled, true);
    await user.type(ltl, '25');
    await user.click(screen.getByRole('button', { name: 'Save Preferences' }));
    await waitFor(() => assert.equal(saved.length, 1));
    assert.equal(saved[0].stop_minutes_ltl, 25); assert.equal(saved[0].stop_minutes_ftl, 45);
  } finally { Object.assign(api, { companySettings: async () => settings }); }
});

test('a provider fills the mail servers; Other shows them and SMTP follows IMAP until edited', async () => {
  const user = userEvent.setup({ document });
  const saved: Record<string, unknown>[] = [], tested: Record<string, unknown>[] = [];
  Object.assign(operations, { saveMailbox: async (_slug: string, body: Record<string, unknown>) => { saved.push(body); return body; }, testMailbox: async (_slug: string, body: Record<string, unknown>) => { tested.push(body); return { ok: true }; } });
  mount(React.createElement(RateCardsPage, {}));
  await user.click(await screen.findByRole('tab', { name: 'Mailbox' }));
  assert.ok(await screen.findByText(/Quotes and delivery updates are sent from it too\./));
  const provider = screen.getByRole('combobox', { name: 'Email provider' });
  assert.match(provider.textContent!, /Gmail/);
  assert.equal(screen.queryByLabelText('IMAP server'), null);
  await user.type(screen.getByLabelText('Email address / username'), 'orders@icloud.com');
  await user.type(screen.getByLabelText(/^App password/), 'secret');
  await user.click(provider); await user.click(screen.getByRole('option', { name: 'iCloud' }));
  assert.ok(screen.getByText('For iCloud, create an app-specific password in your Apple Account.'));
  await user.click(screen.getByRole('button', { name: 'Test connection' }));
  assert.deepEqual([tested[0].host, tested[0].port, tested[0].smtp_host, tested[0].smtp_port], ['imap.mail.me.com', 993, 'smtp.mail.me.com', 587]);
  assert.ok(await screen.findByText('Connected. Dispatra can read and send from this mailbox.'));
  await user.click(provider); await user.click(screen.getByRole('option', { name: 'Other' }));
  const imap = screen.getByLabelText('IMAP server') as HTMLInputElement, smtp = screen.getByLabelText('SMTP server') as HTMLInputElement;
  await user.clear(imap); await user.type(imap, 'imap.example.com');
  assert.equal(smtp.value, 'smtp.example.com');
  await user.clear(smtp); await user.type(smtp, 'mail.example.com');
  await user.clear(imap); await user.type(imap, 'imap.other.com');
  assert.equal(smtp.value, 'mail.example.com');
  await user.click(screen.getByRole('button', { name: 'Connect mailbox' }));
  assert.deepEqual([saved[0].host, saved[0].smtp_host, saved[0].smtp_port], ['imap.other.com', 'mail.example.com', 587]);
});
