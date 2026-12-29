import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import React from 'react';
import { Users } from 'lucide-react';

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost', pretendToBeVisual: true });
for (const name of ['window', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'Element', 'Node', 'NodeFilter', 'Event', 'CustomEvent', 'MutationObserver', 'getComputedStyle']) {
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: dom.window[name as keyof Window] });
}
let narrow = false;
Object.defineProperty(window, 'matchMedia', { configurable: true, value: (query: string) => ({
  matches: query.includes('max-width') ? narrow : !narrow, media: query,
  addEventListener() {}, removeEventListener() {},
}) });
const { render, screen, cleanup, within } = await import('@testing-library/react');
const { default: userEvent } = await import('@testing-library/user-event');
const { PageHeader } = await import('../src/components/layout/PageHeader');
const { PortalShell } = await import('../src/portal/PortalShell');
const { BrandLogo, BrandMark } = await import('../src/components/layout/AppBrand');
const { Switch } = await import('../src/components/ui/Switch');
const { Select } = await import('../src/components/ui/Select');
const { FloatingPanel } = await import('../src/components/ui/FloatingPanel');
const { MenuItem, MenuList } = await import('../src/components/ui/Menu');
const { Tabs } = await import('../src/components/ui/Tabs');
afterEach(() => { cleanup(); narrow = false; });
const noop = () => {};
const base = { company: 'Pacific Dispatch', login: 'dispatcher', primary: 'Carriers', icon: Users, settings: false,
  onHome: noop, onSettings: noop, onLogout: noop, loggingOut: false };

test('shared brand uses the supplied wordmark and blinking SVG while preserving compact dimensions', () => {
  const view = render(React.createElement(React.Fragment, null, React.createElement(BrandLogo), React.createElement(BrandMark, { size: 16 })));
  const images = view.container.querySelectorAll('img');
  assert.equal(images[0].getAttribute('src'), '/dispatra-logo-v3.svg');
  assert.equal(images[1].getAttribute('src'), '/dispatra-icon-v3.svg');
  assert.equal(images[2].getAttribute('src'), '/dispatra-icon-v3.svg');
  assert.equal(images[2].getAttribute('width'), '16');
  assert.equal(images[2].getAttribute('height'), '16');
});

test('page header keeps its title and page actions without a duplicate Monitor button', async () => {
  const user = userEvent.setup({ document }); let created = 0;
  render(React.createElement(PageHeader, { title: 'Orders', description: 'Current delivery orders.',
    actions: React.createElement('button', { onClick: () => { created += 1; } }, 'New order') }));
  assert.ok(screen.getByRole('heading', { level: 1, name: 'Orders' }));
  assert.ok(screen.getByText('Current delivery orders.'));
  assert.equal(screen.queryByRole('button', { name: 'Back to Monitor' }), null);
  await user.click(screen.getByRole('button', { name: 'New order' }));
  assert.equal(created, 1);
});

test('company workspaces reuse the Monitor sidebar card while platform administration keeps its own', () => {
  const frame = () => screen.getByRole('complementary', { name: 'Workspace sidebar' }).parentElement!.classList;
  render(React.createElement(PortalShell, { ...base, children: null }));
  assert.ok(frame().contains('app-monitor-nav'));
  cleanup();
  render(React.createElement(PortalShell, { ...base, monitorNav: false, children: null }));
  assert.ok(frame().contains('app-workspace'));
  assert.equal(frame().contains('app-monitor-nav'), false);
});

test('portal shell preserves form drafts while toggling navigation and exposes the current destination', async () => {
  const user = userEvent.setup({ document }); let home = 0, settings = 0, logout = 0;
  const props = { ...base, onHome: () => { home += 1; }, onSettings: () => { settings += 1; }, onLogout: () => { logout += 1; } };
  const view = render(React.createElement(PortalShell, { ...props, children: React.createElement('input', { 'aria-label': 'Customer name' }) }));
  assert.equal(screen.getByRole('button', { name: 'Carriers' }).getAttribute('aria-current'), 'page');
  await user.type(screen.getByLabelText('Customer name'), 'Unsaved customer');
  await user.click(screen.getByRole('button', { name: 'Collapse menu' }));
  assert.ok(screen.getByRole('navigation', { name: 'Portal navigation' }));
  assert.equal(screen.getByRole('complementary', { name: 'Workspace sidebar' }).getAttribute('data-collapsed'), 'true');
  const logo = screen.getByRole('button', { name: 'Expand menu' });
  assert.equal(logo.querySelector('img')?.getAttribute('src')?.split('?')[0], '/dispatra-icon-v3.svg');
  assert.equal(logo.querySelector('img')?.getAttribute('width'), '32');
  assert.equal(logo.querySelector('img')?.getAttribute('height'), '32');
  assert.equal(logo.querySelector('svg'), null);
  assert.equal(screen.getByRole('button', { name: 'Carriers' }).title, 'Carriers');
  assert.equal((screen.getByLabelText('Customer name') as HTMLInputElement).value, 'Unsaved customer');
  await user.click(screen.getByRole('button', { name: 'Account settings' }));
  logo.focus(); await user.keyboard('{Enter}');
  assert.equal(home, 0, 'The collapsed logo expands without navigating home');
  await user.click(screen.getByRole('button', { name: 'Dispatra, Carriers' }));
  await user.click(screen.getByRole('button', { name: 'Sign out' }));
  assert.deepEqual([home, settings, logout], [1, 1, 1]);
  assert.equal((screen.getByLabelText('Customer name') as HTMLInputElement).value, 'Unsaved customer');
  view.rerender(React.createElement(PortalShell, { ...props, settings: true, loggingOut: true, children: null }));
  assert.equal(screen.getByRole('button', { name: 'Account settings' }).getAttribute('aria-current'), 'page');
  assert.equal((screen.getByRole('button', { name: 'Sign out' }) as HTMLButtonElement).disabled, true);
});

test('workspace header controls persist outside page headings when portal pages change', () => {
  const props = { ...base, primary: 'Orders', headerActions: React.createElement('button', null, 'Notifications'),
    actions: React.createElement('button', null, 'New order'), children: React.createElement('p', null, 'Orders content') };
  const view = render(React.createElement(PortalShell, props));
  const header = screen.getByRole('banner', { name: 'Workspace header' });
  const bell = within(header).getByRole('button', { name: 'Notifications' });
  assert.equal(header.contains(screen.getByRole('button', { name: 'New order' })), false);
  view.rerender(React.createElement(PortalShell, { ...props, primary: 'Profile', reading: true, actions: null }));
  assert.equal(screen.getByRole('banner', { name: 'Workspace header' }), header);
  assert.equal(screen.getByRole('button', { name: 'Notifications' }), bell);
  assert.ok(screen.getByRole('heading', { name: 'Profile' }));
  assert.equal(screen.queryByRole('button', { name: 'New order' }), null);
});

test('mobile workspace sidebar traps focus, dismisses with Escape and closes after navigation', async () => {
  narrow = true;
  const user = userEvent.setup({ document }); let visited = 0;
  render(React.createElement(PortalShell, { ...base, onSettings: () => { visited += 1; }, children: React.createElement('input', { 'aria-label': 'Customer name' }) }));
  assert.equal(screen.queryByRole('navigation'), null);
  const open = screen.getByRole('button', { name: 'Open menu' });
  await user.click(open);
  const dialog = screen.getByRole('dialog', { name: 'Workspace sidebar' });
  const brand = within(dialog).getByRole('button', { name: 'Dispatra, Carriers' });
  assert.equal(document.activeElement, brand);
  await user.keyboard('{Shift>}{Tab}{/Shift}');
  assert.equal(document.activeElement, within(dialog).getByRole('button', { name: 'Sign out' }));
  await user.keyboard('{Tab}'); assert.equal(document.activeElement, brand);
  await user.keyboard('{Escape}');
  assert.equal(screen.queryByRole('dialog'), null); assert.equal(document.activeElement, open);
  await user.click(open); await user.click(screen.getByRole('button', { name: 'Account settings' }));
  assert.equal(visited, 1); assert.equal(screen.queryByRole('dialog'), null);
  await user.click(open); await user.click(screen.getByRole('button', { name: 'Close navigation' }));
  assert.equal(screen.queryByRole('dialog'), null);
});

test('shared switch supports keyboard changes and cannot change while disabled', async () => {
  const user = userEvent.setup({ document });
  function Example() {
    const [checked, setChecked] = React.useState(false);
    return React.createElement(Switch, { checked, onCheckedChange: setChecked, 'aria-label': 'Auto dispatch' });
  }
  const view = render(React.createElement(Example));
  const control = screen.getByRole('switch', { name: 'Auto dispatch' });
  await user.tab(); assert.equal(document.activeElement, control);
  await user.keyboard(' '); assert.equal(control.getAttribute('aria-checked'), 'true');
  await user.keyboard('{Enter}'); assert.equal(control.getAttribute('aria-checked'), 'false');
  let changes = 0;
  view.rerender(React.createElement(Switch, { checked: false, disabled: true, onCheckedChange: () => { changes += 1; }, 'aria-label': 'Auto dispatch' }));
  await user.click(screen.getByRole('switch')); assert.equal(changes, 0);
});

test('animated select retains keyboard selection and hides closed options from navigation', async () => {
  HTMLElement.prototype.scrollIntoView = () => {};
  const user = userEvent.setup({ document });
  function Example() {
    const [value, setValue] = React.useState('one');
    return React.createElement(Select, { value, onValueChange: setValue, 'aria-label': 'Selection', options: [
      { value: 'one', label: 'One' }, { value: 'two', label: 'Two', disabled: true }, { value: 'three', label: 'Three' },
    ] });
  }
  render(React.createElement(Example));
  assert.equal(screen.queryByRole('listbox'), null);
  const trigger = screen.getByRole('combobox');
  await user.tab(); await user.keyboard('{ArrowDown}{ArrowDown}');
  assert.equal(screen.getByRole('option', { name: 'Three' }).id, trigger.getAttribute('aria-activedescendant'));
  await user.keyboard('{Enter}'); assert.match(trigger.textContent!, /Three/);
  assert.equal(screen.queryByRole('listbox'), null); assert.equal(document.activeElement, trigger);
  await user.click(trigger); await user.keyboard('{Escape}');
  assert.equal(screen.queryByRole('option'), null);
  await user.click(trigger); await user.click(document.body);
  assert.equal(screen.queryByRole('listbox'), null);
});

test('shared menus portal outside clipping parents, navigate commands, and restore focus', async () => {
  const user = userEvent.setup({ document });
  function Example() {
    const [open, setOpen] = React.useState(false);
    return React.createElement('div', { 'data-testid': 'clipping-parent', style: { overflow: 'hidden' } },
      React.createElement(FloatingPanel, { open, onOpenChange: setOpen, label: 'Actions',
        trigger: React.createElement('button', null, 'Open actions'),
        children: React.createElement(MenuList, { children: [
          React.createElement(MenuItem, { key: 'first' }, 'First action'),
          React.createElement(MenuItem, { key: 'disabled', disabled: true }, 'Disabled action'),
          React.createElement(MenuItem, { key: 'last' }, 'Last action'),
        ] }),
      }), React.createElement('button', null, 'Outside'));
  }
  render(React.createElement(Example));
  const trigger = screen.getByRole('button', { name: 'Open actions' });
  await user.click(trigger);
  const menu = screen.getByRole('dialog', { name: 'Actions' });
  assert.equal(menu.closest('[data-testid="clipping-parent"]'), null);
  assert.equal(trigger.getAttribute('aria-controls'), menu.id);
  assert.equal(document.activeElement, screen.getByRole('button', { name: 'First action' }));
  await user.keyboard('{ArrowDown}'); assert.equal(document.activeElement, screen.getByRole('button', { name: 'Last action' }));
  await user.keyboard('{Home}'); assert.equal(document.activeElement, screen.getByRole('button', { name: 'First action' }));
  await user.keyboard('{Escape}'); assert.equal(screen.queryByRole('dialog'), null); assert.equal(document.activeElement, trigger);
  await user.click(trigger); await user.click(screen.getByRole('button', { name: 'Outside' }));
  assert.equal(screen.queryByRole('dialog'), null); assert.equal(document.activeElement, screen.getByRole('button', { name: 'Outside' }));
});

test('select typeahead finds enabled options and empty dropdowns explain their state', async () => {
  const user = userEvent.setup({ document });
  let value = '';
  const props = { value: '', onValueChange: (next: string) => { value = next; }, 'aria-label': 'Province',
    options: [{ value: 'bc', label: 'British Columbia' }, { value: 'ab', label: 'Alberta', disabled: true }, { value: 'on', label: 'Ontario' }] };
  const view = render(React.createElement(Select, props));
  await user.tab(); await user.keyboard('ont{Enter}'); assert.equal(value, 'on');
  view.rerender(React.createElement(Select, { ...props, options: [] }));
  await user.click(screen.getByRole('combobox')); assert.ok(screen.getByText('No options available'));
  await user.keyboard('{ArrowDown}{Enter}'); assert.equal(value, 'on');
});

test('shared tabs skip disabled sections, expose linked panels, and retain drafts', async () => {
  const user = userEvent.setup({ document });
  render(React.createElement(Tabs, { label: 'Sections', items: [
    { id: 'general', label: 'General', content: React.createElement('input', { 'aria-label': 'Draft name' }) },
    { id: 'disabled', label: 'Unavailable', disabled: true, content: null },
    { id: 'taxes', label: 'Taxes', content: 'Tax content' },
  ] }));
  await user.type(screen.getByRole('textbox'), 'Unsaved');
  const general = screen.getByRole('tab', { name: 'General' }); general.focus();
  await user.keyboard('{ArrowRight}');
  const taxes = screen.getByRole('tab', { name: 'Taxes' });
  assert.equal(document.activeElement, taxes); assert.equal(taxes.getAttribute('aria-selected'), 'true');
  assert.equal(screen.getByRole('tabpanel').id, taxes.getAttribute('aria-controls'));
  await user.keyboard('{Home}'); assert.equal(document.activeElement, general);
  assert.equal((screen.getByRole('textbox') as HTMLInputElement).value, 'Unsaved');
});

test('Help topic dropdown combines with search, clears correctly and supports keyboard selection', async () => {
  const { HelpSupportPage } = await import('../src/pages/HelpSupportPage');
  const user = userEvent.setup({ document });
  render(React.createElement(HelpSupportPage));
  const topic = screen.getByRole('combobox', { name: 'Help topic' });
  assert.equal(screen.queryByRole('button', { name: 'All Topics' }), null);
  assert.equal(screen.queryByText(/Sarah K\.|99\.98%/), null);
  assert.ok(screen.getByRole('heading', { name: 'Operational guides (6)' }));
  await user.click(topic);
  assert.equal(screen.getAllByRole('option').length, 6);
  await user.click(screen.getByRole('option', { name: 'Exceptions & delays' }));
  assert.ok(screen.getByRole('heading', { name: 'Operational guides (2)' }));
  const search = screen.getByRole('searchbox', { name: 'Search help articles' });
  await user.type(search, 'unattended');
  assert.ok(screen.getByRole('heading', { name: 'Operational guides (1)' }));
  const question = screen.getByRole('button', { name: /What is the Proof of Delivery/ });
  assert.equal(question.getAttribute('aria-expanded'), 'false');
  await user.click(question); assert.equal(question.getAttribute('aria-expanded'), 'true');
  assert.ok(document.getElementById(question.getAttribute('aria-controls')!));
  await user.clear(search); await user.type(search, 'privacy');
  assert.ok(screen.getByText('No matching articles found'));
  await user.click(screen.getByRole('button', { name: 'Clear search' }));
  assert.ok(screen.getByRole('heading', { name: 'Operational guides (2)' }));
  topic.focus(); await user.keyboard('{ArrowDown}{End}{Enter}');
  assert.match(topic.textContent!, /Drivers & telemetry/);
  assert.ok(screen.getByRole('heading', { name: 'Operational guides (1)' }));
  assert.ok(screen.getByRole('button', { name: /What happens when a driver ends their shift/ }));
  await user.click(topic); await user.click(screen.getByRole('option', { name: 'All topics' }));
  assert.ok(screen.getByRole('heading', { name: 'Operational guides (6)' }));
  await user.type(screen.getByLabelText('Subject'), 'Route question');
  await user.type(screen.getByLabelText('Details'), 'Order DTO-1001 did not optimize.');
  await user.click(screen.getByRole('button', { name: 'Prepare email' }));
  const mailto = screen.getByRole('link', { name: 'Open email draft' });
  assert.match(mailto.getAttribute('href') ?? '', /^mailto:contact@dispatra\.com\?subject=/);
  for (const link of screen.getAllByRole('link', { name: /Message Dispatra|Support chat/ })) {
    assert.equal(link.getAttribute('href'), '/contact');
  }
  assert.equal(screen.queryByRole('button', { name: /Message Dispatra|Support chat|Open support chat/ }), null);
});

test('driver assignment popup searches drivers, navigates by keyboard, restores focus and closes after selecting', async () => {
  const { DriverAssignmentMenu } = await import('../src/components/entities/DriverAssignmentMenu');
  const user = userEvent.setup({ document }); const selected: string[] = [];
  const names = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'];
  function Example() {
    const [open, setOpen] = React.useState(false);
    return React.createElement(DriverAssignmentMenu, { open, onOpenChange: setOpen, onSelect: id => selected.push(id),
      drivers: names.map(name => ({ id: name.toLowerCase(), name: `${name} Driver`, avatar: '/dispatra-icon-v3.svg', statusLabel: 'Available' })) });
  }
  render(React.createElement(Example));
  const trigger = screen.getByRole('button', { name: 'Assign driver' });
  await user.click(trigger);
  const popup = screen.getByRole('dialog', { name: 'Assign driver' });
  assert.equal(trigger.parentElement!.contains(popup), false, 'The popup escapes table clipping through the shared portal');
  assert.equal(document.activeElement, screen.getByRole('searchbox', { name: 'Search drivers' }));
  await user.keyboard('s');
  assert.deepEqual(within(popup).getAllByRole('button', { name: /Driver/ }).map(row => row.textContent?.split('Driver')[0]), ['First ', 'Second ', 'Sixth ']);
  await user.keyboard('{ArrowDown}{End}{Enter}');
  assert.deepEqual(selected, ['sixth']);
  assert.equal(screen.queryByRole('dialog', { name: 'Assign driver' }), null);
  assert.equal(document.activeElement, trigger);
  await user.click(trigger);
  assert.equal((screen.getByRole('searchbox', { name: 'Search drivers' }) as HTMLInputElement).value, '', 'Search resets after closing');
  await user.keyboard('{Escape}');
  assert.equal(screen.queryByRole('dialog', { name: 'Assign driver' }), null);
  assert.equal(document.activeElement, trigger);
  assert.deepEqual(selected, ['sixth']);
});
