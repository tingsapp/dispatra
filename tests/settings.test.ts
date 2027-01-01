import { formatWeight } from '../src/lib/units';
import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import React from 'react';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost', pretendToBeVisual: true });
for (const name of ['window', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'HTMLButtonElement', 'Element', 'Node', 'NodeFilter', 'Event', 'CustomEvent', 'MouseEvent', 'KeyboardEvent', 'MutationObserver', 'getComputedStyle', 'localStorage', 'FileReader']) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: dom.window[name as keyof Window] });
HTMLElement.prototype.scrollIntoView = () => { };
window.confirm = () => true;
const { render: rawRender, screen, cleanup, within, waitFor } = await import('@testing-library/react');
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
const render = (ui: React.ReactElement) => rawRender(React.createElement(QueryClientProvider, { client: new QueryClient({ defaultOptions: { queries: { gcTime: 0 }, mutations: { gcTime: 0 } } }) }, ui));
const { default: userEvent } = await import('@testing-library/user-event');
const { VehiclesPage } = await import('../src/pages/VehiclesPage');
const { loadVehicles } = await import('../src/lib/vehicleStorage');
const { CompanyIdentity } = await import('../src/components/settings/CompanyIdentity');
const { ConfirmDialogHost } = await import('../src/components/ui/ConfirmDialog');
const { loadBillingConfig, saveBillingConfig } = await import('../src/lib/billingStorage');
const { loadSimplePricingConfig, saveSimplePricingConfig } = await import('../src/lib/simplePricingStorage');
const { SETTINGS_NAVIGATION_EVENT } = await import('../src/components/settings/useSettingsGuard');
const noop = () => { };
afterEach(() => { cleanup(); localStorage.clear(); window.confirm = () => true; });
// These established fixtures exercise metric entry; the product defaults are tested separately.
function useMetricCompany() {
  const config = loadBillingConfig();
  Object.assign(config.general, { weightUnit: 'kg', dimensionUnit: 'cm', distanceUnit: 'km' });
  saveBillingConfig(config);
}
async function select(user: ReturnType<typeof userEvent.setup>, label: string, option: string) {
  await user.click(screen.getByRole('combobox', { name: label })); await user.click(screen.getByRole('option', { name: option }));
}
function assertFieldIssue(label: string, issue: string | null) {
  const input = screen.getByLabelText(label);
  assert.equal(input.getAttribute('aria-invalid'), String(!!issue), label);
  if (issue) {
    const hint = document.getElementById(input.getAttribute('aria-describedby')!)!;
    assert.ok(hint.classList.contains('sr-only'), 'Validation descriptions must not occupy layout space');
    assert.match(hint.textContent!, new RegExp(issue));
  }
}

test('driver details have no order limit field and saving keeps an existing individual limit', async () => {
  const { DriverEditor } = await import('../src/components/entities/DriverEditor');
  const { INITIAL_DRIVERS } = await import('./fixtures/mockData');
  const { normalizeDriver } = await import('../src/lib/driverStorage');
  const driver = normalizeDriver({ ...INITIAL_DRIVERS[0], maxActiveOrders: 8, address: '100 Main St, Vancouver, BC V6A 2S5', email: 'driver@example.ca' }); let saved: typeof driver | undefined;
  const user = userEvent.setup({ document });
  render(React.createElement(DriverEditor, { driver, drivers: [driver], onSave: (value: typeof driver) => { saved = value; }, onCancel: noop }));
  assert.equal(screen.queryByLabelText('Maximum Active Orders'), null);
  await user.click(screen.getByRole('button', { name: 'Save driver' }));
  assert.equal(saved?.maxActiveOrders, 8);
});

test('shipper create and edit forms have no payment-term controls', async () => {
  const { CustomersPage } = await import('../src/pages/CustomersPage');
  const user = userEvent.setup({ document });
  render(React.createElement(CustomersPage, {}));
  await user.click(screen.getByRole('button', { name: 'New carrier' }));
  assert.equal(screen.queryByRole('combobox', { name: /payment terms/i }), null);
  assert.equal(screen.queryByText(/payment terms/i), null);
  await user.keyboard('{Escape}');
  await user.click(screen.getAllByTitle('Open details')[0]).then(()=>user.click(screen.getByRole('button',{name:'Edit'}))).then(()=>screen.findByRole('dialog',{name:'Edit carrier'}));
  assert.equal(screen.queryByRole('combobox', { name: /payment terms/i }), null);
  assert.equal(screen.queryByText(/payment terms/i), null);
  assert.ok(screen.getByRole('textbox', { name: 'Carrier name' }));
});

test('sidebar brand replaces Monitor navigation and supports logo, wordmark and keyboard activation', async () => {
  const { Sidebar } = await import('../src/components/Sidebar');
  const user = userEvent.setup({ document });
  const visited: string[] = []; let hidden = 0;
  const props = { activeTab: 'customers', isOpen: true, onToggle: () => { hidden += 1; },
    setActiveTab: (tab: string) => visited.push(tab), showAccountPopover: false, setShowAccountPopover: noop,
    onActionNotification: noop, dispatchMode: 'AUTO' as const, onDispatchModeChange: noop };
  const view = render(React.createElement(Sidebar, props));
  const navigation = within(screen.getByRole('navigation'));
  assert.deepEqual(navigation.getAllByRole('button').map(button => button.textContent), ['Loads', 'Trucks', 'Carriers', 'Brokers', 'Invoices', 'Analytics']);
  await user.click(navigation.getByRole('button', { name: 'Carriers' }));
  await user.click(navigation.getByRole('button', { name: 'Analytics' }));
  assert.deepEqual(visited.splice(0), ['customers', 'reports']);
  const brand = screen.getByRole('button', { name: 'Dispatra, Monitor' });
  assert.equal(brand.getAttribute('aria-current'), null);
  await user.click(brand.querySelector('img')!);
  await user.click(within(brand).getAllByRole('img', { name: 'Dispatra' }).find(image => image.getAttribute('src')?.split('?')[0] === '/dispatra-icon-v3.svg')!);
  brand.focus(); await user.keyboard('{Enter}'); await user.keyboard(' ');
  assert.deepEqual(visited, ['monitor', 'monitor', 'monitor', 'monitor']);
  assert.equal(hidden, 0);
  await user.click(screen.getByRole('button', { name: 'Collapse menu' }));
  assert.equal(hidden, 1); assert.equal(visited.length, 4);
  view.rerender(React.createElement(Sidebar, { ...props, activeTab: 'monitor' }));
  assert.equal(screen.getByRole('button', { name: 'Dispatra, Monitor' }).getAttribute('aria-current'), 'page');
  view.rerender(React.createElement(Sidebar, { ...props, isOpen: false }));
  assert.equal(screen.getByRole('complementary', { name: 'Main navigation' }).getAttribute('data-collapsed'), 'true');
  const collapsedLogo = screen.getByRole('button', { name: 'Expand menu' });
  assert.ok(collapsedLogo.querySelector('img'));
  assert.equal(collapsedLogo.querySelector('svg'), null);
  assert.equal(screen.getByRole('button', { name: 'Trucks' }).title, 'Trucks');
  await user.click(screen.getByRole('button', { name: 'Trucks' }));
  assert.equal(visited.at(-1), 'vehicles');
  assert.ok(screen.getByRole('button', { name: 'Dispatcher account' }));
  await user.click(screen.getByRole('button', { name: 'Expand menu' }));
  assert.equal(hidden, 2);
  assert.equal(visited.at(-1), 'vehicles', 'Expanding from the logo preserves the active page');
});

test('account menu offers direct Profile and Settings destinations and dismisses correctly', async () => {
  const { Sidebar } = await import('../src/components/Sidebar');
  const user = userEvent.setup({ document });
  const visited: string[] = [];
  function Example() {
    const [open, setOpen] = React.useState(false);
    return React.createElement(React.Fragment, null,
      React.createElement(Sidebar, { activeTab: 'rate-cards', isOpen: true, onToggle: noop, setActiveTab: page => visited.push(page),
        showAccountPopover: open, setShowAccountPopover: setOpen, onActionNotification: noop,
        onOpenPricing: () => visited.push('rate-cards'), dispatchMode: 'AUTO', onDispatchModeChange: noop }),
      React.createElement('button', null, 'Outside content'));
  }
  render(React.createElement(Example));
  const trigger = screen.getByTitle('Dispatcher account');
  await user.click(trigger);
  const menu = screen.getByRole('menu', { name: 'Account menu' });
  assert.deepEqual(within(menu).getAllByRole('menuitem').map(item => item.textContent), ['Profile', 'Settings', 'Integration', 'Help', 'Logout']);
  await user.click(within(menu).getByRole('menuitem', { name: 'Settings' }));
  assert.deepEqual(visited, ['rate-cards']);
  await user.click(trigger); await user.click(within(screen.getByRole('menu', { name: 'Account menu' })).getByRole('menuitem', { name: 'Integration' }));
  assert.deepEqual(visited, ['rate-cards', 'integrations']);
  assert.equal(screen.queryByRole('menu'), null);
  await user.click(trigger); await user.click(screen.getByRole('button', { name: 'Outside content' }));
  assert.equal(screen.queryByRole('menu'), null);
  await user.click(trigger); await user.keyboard('{Escape}');
  assert.equal(screen.queryByRole('menu'), null);
  assert.equal(document.activeElement, trigger);
});

test('Integration lists the load boards and ELDs; Connect on one not open yet explains and links to its website', async () => {
  const user = userEvent.setup({ document });
  const { LoadBoardsPage } = await import('../src/freight/LoadBoardsPage');
  const { DialogPageHost } = await import('../src/components/ui/Dialog');
  const host = document.createElement('div'); document.body.append(host);
  render(React.createElement(DialogPageHost.Provider, { value: host }, React.createElement(LoadBoardsPage)));
  const boards = within(screen.getByRole('region', { name: 'Load boards' }));
  assert.deepEqual(boards.getAllByRole('heading', { level: 3 }).map(heading => heading.textContent), ['DAT One', 'Loadlink', 'Truckstop', '123Loadboard']);
  assert.equal(boards.getAllByText('Coming soon').length, 4);
  assert.equal(boards.queryByRole('link'), null);
  assert.equal(boards.getAllByRole('button', { name: 'Connect' }).length, 4);
  await user.click(boards.getAllByRole('button', { name: 'Connect' })[0]);
  const dialog = within(screen.getByLabelText('Connect DAT One'));
  assert.ok(!host.contains(screen.getByLabelText('Connect DAT One')), 'a pop-up, not a page');
  assert.match(dialog.getByText(/can’t be connected yet/).textContent!, /DAT One approves Dispatra/);
  const dat = dialog.getByRole('link', { name: /Open DAT One/ });
  assert.equal(dat.getAttribute('href'), 'https://one.dat.com'); assert.equal(dat.getAttribute('target'), '_blank'); assert.match(dat.getAttribute('rel')!, /noopener/);
  await user.click(dialog.getByRole('button', { name: 'Close' }));
  assert.equal(screen.queryByLabelText('Connect DAT One'), null);
  host.remove();
  const elds = within(screen.getByRole('region', { name: 'ELD' }));
  assert.deepEqual(elds.getAllByRole('heading', { level: 3 }).map(heading => heading.textContent), ['Samsara', 'Motive', 'Geotab']);
});

test('Vehicles tab shows type pricing columns and retains search and registration', async () => {
  const user = userEvent.setup({ document });
  const asset = loadVehicles().find(vehicle => vehicle.vehicleTypeId)!;
  const type = loadSimplePricingConfig().vehicles.find(item => item.id === asset.vehicleTypeId)!;
  const billing = loadBillingConfig(); billing.operatingCost.costPerKmByVehicleId[type.id] = 1.25; saveBillingConfig(billing);
  const before = loadSimplePricingConfig();
  render(React.createElement(VehiclesPage, { drivers: [], onNotification: noop }));
  assert.equal(screen.queryByRole('tab', { name: 'Vehicle types' }), null);
  const table = within(screen.getByRole('table', { name: 'Vehicles' }));
  for (const name of ['Surcharge', 'Type limits', 'Cost / km', 'Capacity']) assert.ok(table.getByRole('columnheader', { name }));
  await user.type(screen.getByRole('searchbox'), asset.unitNumber);
  const row = screen.getByRole('button', { name: `Details for ${asset.unitNumber}` }).closest('tr')!;
  assert.ok(within(row).getByText(`${formatWeight(type.payloadCapacityKg, loadBillingConfig().general)} · ${type.palletCapacity} pallets`));
  assert.ok(within(row).getByText('$1.25'));
  await select(user, 'Filter by vehicle category', type.name);
  await user.click(screen.getByRole('button', { name: 'Register vehicle' }));
  await user.click(screen.getByRole('combobox', { name: 'Vehicle type' }));
  assert.ok(screen.getByRole('option', { name: type.name }));
  await user.keyboard('{Escape}'); await user.click(screen.getByRole('button', { name: 'Close dialog' }));
  assert.equal((screen.getByRole('searchbox') as HTMLInputElement).value, asset.unitNumber);
  assert.deepEqual(loadSimplePricingConfig(), before);
});

test('registering a vehicle saves equipment and running cost without changing the starting type', async () => {
  const user = userEvent.setup({ document });
  const seed = loadSimplePricingConfig().vehicles[0];
  render(React.createElement(VehiclesPage, { drivers: [], onNotification: noop }));
  await user.click(screen.getByRole('button', { name: 'Register vehicle' }));
  await user.type(screen.getByLabelText('Unit number'), 'V99'); await user.type(screen.getByLabelText('Licence plate'), 'TEST-99');
  await user.type(screen.getByRole('combobox', { name: 'Start and return address' }), '123 Main St, Vancouver, BC V5Y 1V4');
  await select(user, 'Vehicle type', seed.name);
  for (const [label, value] of [['Box length (in)', '100'], ['Box width (in)', '60'], ['Box height (in)', '55']]) await user.type(screen.getByLabelText(label), value);
  assert.equal(screen.queryByLabelText('Vehicle upgrade surcharge ($)'), null);
  assert.equal(screen.queryByLabelText('Running cost / km (internal)'), null);
  await user.click(screen.getByRole('checkbox', { name: 'Liftgate' }));
  await user.click(screen.getByRole('button', { name: 'Save vehicle' }));
  const asset = loadVehicles().find(vehicle => vehicle.unitNumber === 'V99')!;
  const config = loadSimplePricingConfig(); const profile = config.vehicles.find(type => type.id === asset.vehicleTypeId)!;
  assert.equal(profile.baseSurcharge, seed.baseSurcharge); assert.equal(profile.hasLiftgate, true);
  assert.equal(config.vehicles.find(type => type.id === seed.id)?.baseSurcharge, seed.baseSurcharge);
  assert.ok(asset.cargoLengthCm && asset.cargoWidthCm && asset.cargoHeightCm);
  const row = screen.getByRole('button', { name: 'Details for V99' }).closest('tr')!;
  await user.click(screen.getByRole('button', { name: 'Details for V99' }));
  assert.equal(screen.queryByLabelText('Vehicle upgrade surcharge ($)'), null);
  await user.click(screen.getByRole('button', { name: 'Save vehicle' }));
  assert.equal(loadVehicles().find(vehicle => vehicle.unitNumber === 'V99')?.vehicleTypeId, profile.id);
  assert.equal(loadSimplePricingConfig().vehicles.find(type => type.id === profile.id)?.baseSurcharge, seed.baseSurcharge);
  assert.equal(loadSimplePricingConfig().vehicles.find(type => type.id === seed.id)?.baseSurcharge, seed.baseSurcharge);
});

test('vehicle type columns follow company units and preserve zero and default cost semantics', async () => {
  const { VehicleTable } = await import('../src/components/entities/VehicleTable');
  const asset = loadVehicles().find(vehicle => vehicle.vehicleTypeId)!;
  const type = { ...loadSimplePricingConfig().vehicles.find(item => item.id === asset.vehicleTypeId)!, payloadCapacityKg: 45.359237, baseSurcharge: 0 };
  const billing = loadBillingConfig(); Object.assign(billing.general, { weightUnit: 'lb', distanceUnit: 'mi' });
  billing.operatingCost.costPerKmByVehicleId[type.id] = 1; saveBillingConfig(billing);
  const props = { vehicles: [asset], drivers: [], vehicleTypes: [type], onDetails: noop };
  const view = render(React.createElement(VehicleTable, props));
  assert.ok(screen.getByRole('columnheader', { name: 'Cost / mi' }));
  assert.ok(screen.getByText(`100 lb · ${type.palletCapacity} pallets`));
  assert.ok(screen.getByText('$1.61'));
  billing.operatingCost.costPerKmByVehicleId[type.id] = 0; saveBillingConfig(billing);
  view.rerender(React.createElement(VehicleTable, props)); assert.equal(screen.getAllByText('$0.00').length, 2);
  delete billing.operatingCost.costPerKmByVehicleId[type.id]; saveBillingConfig(billing);
  view.rerender(React.createElement(VehicleTable, props)); assert.ok(screen.getByText('default'));
  view.rerender(React.createElement(VehicleTable, { ...props, vehicleTypes: [] })); assert.equal(screen.getAllByText('-').length, 3);
});

test('service fee and extra-stop charges are retired from active billing', () => {
  assert.equal(loadBillingConfig().serviceCharge.enabled, false); assert.equal(loadBillingConfig().general.defaultExtraStopRate, 0);
  const old = loadBillingConfig(); old.serviceCharge.enabled = true; old.general.defaultExtraStopRate = 10; saveBillingConfig(old);
  assert.equal(loadBillingConfig().serviceCharge.enabled, false); assert.equal(loadBillingConfig().general.defaultExtraStopRate, 0);
});

test('customer create form is flat and minimal; status appears only on edit and the code is assigned in the background', async () => {
  const { CustomersPage } = await import('../src/pages/CustomersPage');
  const { loadCustomers } = await import('../src/lib/customerStorage');
  const user = userEvent.setup({ document }); const notices: string[] = [];
  render(React.createElement(CustomersPage, { onNotification: (m: string) => notices.push(m) }));
  await user.click(screen.getByRole('button', { name: 'New carrier' }));
  const dialog = screen.getByRole('dialog');
  assert.equal(dialog.querySelector('details'), null);
  for (const gone of ['Account / Code', 'Account Tier', 'Status', 'Default Accessorials / Requirements', 'Legal name', 'Saved locations & delivery defaults', 'Communication preferences']) assert.equal(within(dialog).queryByText(gone), null, gone);
  assert.equal(within(dialog).queryByRole('checkbox', { name: /tax exemption/ }), null); assert.equal(within(dialog).queryByRole('combobox', { name: 'Carrier status' }), null);
  assert.ok(within(dialog).getByRole('combobox', { name: 'Carrier type' })); assert.ok(within(dialog).getByRole('textbox', { name: 'Company name' })); assert.equal(within(dialog).queryByRole('textbox', { name: 'Contact name' }), null); assert.ok(within(dialog).getByText('Pickup & delivery notes'));
  await user.type(within(dialog).getByRole('textbox', { name: 'Carrier name' }), 'Mo Lee'); await user.type(within(dialog).getByRole('textbox', { name: 'Company name' }), 'Harbour Bakery'); await user.type(within(dialog).getByRole('textbox', { name: 'Email' }), 'mo@example.ca');
  await user.click(within(dialog).getByRole('button', { name: 'Create carrier' }));
  const created = loadCustomers().find(c => c.name === 'Mo Lee')!;
  assert.match(created.code, /^CUST-\d{4}$/); assert.equal(created.name, 'Mo Lee'); assert.equal(created.legalName, 'Harbour Bakery'); assert.equal(created.contactName, 'Mo Lee'); assert.equal(created.customerType, 'BUSINESS'); assert.equal(created.status, 'Active');
  await user.click(screen.getAllByTitle('Open details')[0]).then(()=>user.click(screen.getByRole('button',{name:'Edit'}))).then(()=>screen.findByRole('dialog',{name:'Edit carrier'}));
  const edit = screen.getByRole('dialog'); assert.ok(within(edit).getByRole('combobox', { name: 'Carrier status' })); assert.equal((within(edit).getByRole('textbox', { name: 'Company name' }) as HTMLInputElement).value, 'Harbour Bakery'); assert.equal(within(edit).queryByRole('textbox', { name: 'Contact name' }), null); assert.equal(within(edit).queryByText('Account / Code'), null);
});

function LogoHost({ saved }: { saved: string }) {
  const [value, setValue] = React.useState({ name: 'Acme', address: '', logoDataUrl: saved });
  return React.createElement(CompanyIdentity, { value, onChange: change => setValue(previous => ({ ...previous, ...change })) });
}

test('company logo itself opens upload with mouse and keyboard, replaces and removes the draft logo', async () => {
  const user = userEvent.setup({ document });
  const page = render(React.createElement(LogoHost, { saved: '' }));
  const logo = screen.getByRole('button', { name: 'Upload company logo' });
  assert.equal(screen.queryByText('Upload logo'), null);
  assert.ok(logo.querySelector('svg'));
  const input = page.container.querySelector('input[accept=".png,.jpg,.jpeg,image/png,image/jpeg"]') as HTMLInputElement;
  let opened = 0; input.addEventListener('click', () => { opened++; });
  await user.click(logo); logo.focus(); await user.keyboard('{Enter}'); await user.keyboard(' ');
  assert.equal(opened, 3);
  const first = new dom.window.File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], 'logo.png', { type: 'image/png' });
  await user.upload(input, first);
  await waitFor(() => assert.ok(screen.getByRole('button', { name: 'Change company logo' }).querySelector('img')));
  const firstUrl = screen.getByRole('img', { name: 'Company logo' }).getAttribute('src');
  const second = new dom.window.File([new Uint8Array([255, 216, 255, 217])], 'replacement.jpeg', { type: 'image/jpeg' });
  await user.click(screen.getByRole('button', { name: 'Change company logo' }));
  await user.upload(input, second);
  await waitFor(() => assert.notEqual(screen.getByRole('img', { name: 'Company logo' }).getAttribute('src'), firstUrl));
  const replacementUrl = screen.getByRole('img', { name: 'Company logo' }).getAttribute('src');
  page.unmount(); render(React.createElement(LogoHost, { saved: replacementUrl! }));
  assert.equal(screen.getByRole('img', { name: 'Company logo' }).getAttribute('src'), replacementUrl);
  assert.ok(screen.getByRole('button', { name: 'Change company logo' }).contains(screen.getByRole('img', { name: 'Company logo' })));
  assert.equal(screen.queryByText('Change logo'), null);
  await user.click(screen.getByRole('button', { name: 'Remove company logo' }));
  assert.ok(screen.getByRole('button', { name: 'Upload company logo' }));
});

test('company logo accepts only PNG and JPEG uploads and preserves its draft after invalid files', async () => {
  const user = userEvent.setup({ document, applyAccept: false });
  const saved = 'data:image/png;base64,c2F2ZWQ=';
  const page = render(React.createElement(LogoHost, { saved }));
  const input = page.container.querySelector('input[accept=".png,.jpg,.jpeg,image/png,image/jpeg"]') as HTMLInputElement;
  assert.equal(input.accept, '.png,.jpg,.jpeg,image/png,image/jpeg');
  assert.ok(screen.getByText('PNG or JPEG, up to 200 KB.'));
  for (const type of ['image/svg+xml', 'image/gif', 'image/webp', 'text/plain']) {
    await user.upload(input, new dom.window.File(['invalid'], 'wrong.png', { type }));
    assert.equal(screen.getByRole('alert').textContent, 'Choose a PNG or JPEG image.');
    assert.equal(screen.getByRole('img', { name: 'Company logo' }).getAttribute('src'), saved);
  }
  await user.upload(input, new dom.window.File([new Uint8Array(200 * 1024 + 1)], 'large.png', { type: 'image/png' }));
  assert.equal(screen.getByRole('alert').textContent, 'Choose an image up to 200 KB.');
  await user.upload(input, new dom.window.File([new Uint8Array([255, 216, 255, 217])], 'valid.jpg', { type: 'image/jpeg' }));
  await waitFor(() => assert.match(screen.getByRole('img', { name: 'Company logo' }).getAttribute('src')!, /^data:image\/jpeg;base64,/));
  assert.equal(screen.queryByRole('alert'), null);
});


test('saved tonne-named preset vehicle types migrate to Canadian classes while custom names and surcharges are kept', () => {
  const config = loadSimplePricingConfig();
  config.vehicles = [{ ...config.vehicles.find(type => type.id === 'veh_2_ton')!, name: '2 Tonne (16ft Cube Truck)', baseSurcharge: 31, payloadCapacityKg: 2000 }, { ...config.vehicles.find(type => type.id === 'veh_3_ton')!, name: 'My box truck', payloadCapacityKg: 3500 }];
  saveSimplePricingConfig(config);
  const [migrated, custom] = loadSimplePricingConfig().vehicles;
  assert.equal(migrated.name, 'Cube Van'); assert.equal(migrated.baseSurcharge, 31); assert.equal(migrated.palletCapacity, 8);
  assert.ok(Math.abs(migrated.payloadCapacityKg - 4300 * 0.45359237) < 1e-4);
  assert.equal(custom.name, 'My box truck'); assert.equal(custom.payloadCapacityKg, 3500);
});

test('vehicle registration offers active vehicle types and fills capacity and cargo size from the chosen type', async () => {
  const { VehicleEditor } = await import('../src/components/entities/VehicleEditor');
  const config = loadSimplePricingConfig(); config.vehicles = config.vehicles.map(type => type.id === 'veh_flatbed_truck' ? { ...type, active: false } : type); saveSimplePricingConfig(config);
  const user = userEvent.setup({ document });
  render(React.createElement(VehicleEditor, { vehicles: [], onSave: noop, onCancel: noop }));
  await user.click(screen.getByRole('combobox', { name: 'Vehicle type' }));
  const options = screen.getAllByRole('option').map(option => option.textContent);
  assert.ok(options.includes('Refrigerated Truck')); assert.ok(!options.includes('Flatbed Truck')); assert.ok(!options.some(name => /retired/.test(name!)));
  await user.click(screen.getByRole('option', { name: 'Refrigerated Truck' }));
  assert.equal((screen.getByLabelText('Pallet capacity') as HTMLInputElement).value, '8');
  assert.equal((screen.getByLabelText('Box length (in)') as HTMLInputElement).value, '192');
  assert.equal((screen.getByLabelText('Box width (in)') as HTMLInputElement).value, '87');
  assert.equal(screen.queryByRole('checkbox', { name: 'Refrigeration' }), null);
  assert.equal((screen.getByRole('checkbox', { name: 'Liftgate' }) as HTMLInputElement).checked, false);
});

