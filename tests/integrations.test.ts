import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import React from 'react';

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/acme/integrations', pretendToBeVisual: true });
for (const name of ['window', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'Element', 'Node', 'Event', 'CustomEvent', 'MutationObserver', 'getComputedStyle', 'localStorage', 'location', 'history']) Object.defineProperty(globalThis, name, { configurable: true, value: dom.window[name as keyof Window] });
HTMLElement.prototype.scrollIntoView = () => {};
const { render, screen, cleanup, fireEvent, within } = await import('@testing-library/react');
const { default: userEvent } = await import('@testing-library/user-event');
const { Sidebar } = await import('../src/components/Sidebar');
const { ConfirmDialogHost } = await import('../src/components/ui/ConfirmDialog');
afterEach(() => cleanup());

test('collapsed sidebar opens Integration in the account menu', async () => {
  const user = userEvent.setup({ document }); let destination = '';
  function Harness() {
    const [open, setOpen] = React.useState(false);
    return React.createElement(Sidebar, { activeTab: 'integrations', isOpen: false, onToggle: () => {}, setActiveTab: (page: string) => { destination = page; },
      showAccountPopover: open, setShowAccountPopover: setOpen, onActionNotification: () => {}, dispatchMode: 'MANUAL', onDispatchModeChange: () => {} });
  }
  render(React.createElement(Harness));
  assert.equal(screen.queryByRole('button', { name: 'Integrations' }), null);
  assert.ok(screen.getByRole('switch', { name: 'Auto dispatch' }));
  assert.equal(screen.getByRole('button', { name: 'Dispatcher account' }).getAttribute('title'), 'Dispatcher account');
  await user.click(screen.getByRole('button', { name: 'Dispatcher account' }));
  assert.equal(screen.getByRole('menuitem', { name: 'Integration' }).getAttribute('data-active'), 'true');
  await user.click(screen.getByRole('menuitem', { name: 'Integration' }));
  assert.equal(destination, 'integrations');
});