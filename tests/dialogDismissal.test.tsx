import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import React from 'react';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost', pretendToBeVisual: true });
for (const name of ['window', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'Element', 'Node', 'NodeFilter', 'Event', 'CustomEvent', 'MutationObserver', 'getComputedStyle', 'localStorage']) {
  Object.defineProperty(globalThis, name, { configurable: true, value: dom.window[name as keyof Window] });
}
HTMLElement.prototype.scrollIntoView = () => {};
const { render, screen, within, cleanup, act, fireEvent, waitFor } = await import('@testing-library/react');
const { default: userEvent } = await import('@testing-library/user-event');
const { ConfirmDialogHost, confirmDialog } = await import('../src/components/ui/ConfirmDialog');
const { DialogHeader } = await import('../src/components/ui/Dialog');
const { NotificationDropdown, NotificationInbox } = await import('../src/portal/Notifications');
afterEach(cleanup);
after(() => dom.window.close());

test('confirmation X cancels without confirming and returns focus to the trigger', async () => {
  let result: Promise<boolean> | undefined;
  render(<><ConfirmDialogHost /><button onClick={() => { result = confirmDialog({ title: 'Delete record?', message: 'Confirm deletion.', confirmLabel: 'Delete', tone: 'danger' }); }}>Open</button></>);
  const user = userEvent.setup({ document });
  const trigger = screen.getByRole('button', { name: 'Open' });
  await user.click(trigger);
  const popup = screen.getByRole('alertdialog', { name: 'Delete record?' });
  const close = within(popup).getByRole('button', { name: 'Close dialog' });
  assert.equal(close.textContent, '');
  assert.ok(close.querySelector('svg'));
  assert.equal(document.activeElement, within(popup).getByRole('button', { name: 'Cancel' }));
  await user.click(close);
  assert.equal(await result, false);
  assert.equal(screen.queryByRole('alertdialog'), null);
  assert.equal(document.activeElement, trigger);
});

test('confirmation tab loop includes the X while explicit confirmation still resolves true', async () => {
  render(<ConfirmDialogHost />);
  const user = userEvent.setup({ document });
  let result: Promise<boolean>;
  await act(async () => { result = confirmDialog({ title: 'Proceed?', message: 'A decision.' }); });
  const close = screen.getByRole('button', { name: 'Close dialog' });
  await user.tab({ shift: true });
  assert.equal(document.activeElement, close);
  await user.tab({ shift: true });
  assert.equal(document.activeElement, screen.getByRole('button', { name: 'Confirm' }));
  await user.tab();
  assert.equal(document.activeElement, close);
  await user.click(screen.getByRole('button', { name: 'Confirm' }));
  assert.equal(await result!, true);
});

test('informational notices use only the X, trap focus and dismiss with Escape', async () => {
  render(<ConfirmDialogHost />);
  const user = userEvent.setup({ document });
  let result: Promise<boolean>;
  await act(async () => { result = confirmDialog({ title: 'Unavailable', message: 'Try again later.', confirmLabel: null, cancelLabel: null }); });
  const popup = screen.getByRole('alertdialog', { name: 'Unavailable' });
  assert.equal(within(popup).getAllByRole('button').length, 1);
  const close = within(popup).getByRole('button', { name: 'Close dialog' });
  assert.equal(document.activeElement, close);
  await user.tab();
  assert.equal(document.activeElement, close);
  await user.tab({ shift: true });
  assert.equal(document.activeElement, close);
  await user.keyboard('{Escape}');
  assert.equal(await result!, false);
});

test('single-action notices retain their action and backdrop dismissal returns false', async () => {
  render(<ConfirmDialogHost />);
  const user = userEvent.setup({ document });
  let result: Promise<boolean>;
  await act(async () => { result = confirmDialog({ title: 'Connect first', message: 'Open integration.', confirmLabel: 'Open Integration', cancelLabel: null }); });
  assert.equal(screen.queryByRole('button', { name: 'Cancel' }), null);
  assert.equal(screen.queryByRole('button', { name: 'Close' }), null);
  await user.click(screen.getByRole('button', { name: 'Open Integration' }));
  assert.equal(await result!, true);
  await act(async () => { result = confirmDialog({ title: 'Connect first', message: 'Open integration.', cancelLabel: null }); });
  await user.click(screen.getByRole('alertdialog').parentElement!);
  assert.equal(await result!, false);
});

test('shared header X respects pending locks and never submits its surrounding form', async () => {
  let closes = 0, submissions = 0;
  const view = (pending: boolean) => <form onSubmit={event => { event.preventDefault(); submissions++; }}><DialogHeader title="Edit record" closeDisabled={pending} onClose={() => closes++} /></form>;
  const { rerender } = render(view(true));
  const user = userEvent.setup({ document });
  const close = screen.getByRole('button', { name: 'Close dialog' });
  await user.click(close);
  assert.equal(closes, 0);
  rerender(view(false));
  await user.click(close);
  assert.equal(closes, 1);
  assert.equal(submissions, 0);
});

test('notification X closes the popup without reading or opening a notification', async () => {
  let reads = 0, opens = 0;
  render(<NotificationDropdown unread={1}>{close => <NotificationInbox rows={[]} unread={1} loading={false} loadError={null} readError={null} readingAll={false} onClose={close} onMarkAllRead={() => reads++} onOpen={() => opens++} />}</NotificationDropdown>);
  const user = userEvent.setup({ document });
  const trigger = screen.getByRole('button', { name: 'Notifications, 1 unread' });
  await user.click(trigger);
  const popup = screen.getByRole('dialog', { name: 'Notifications' });
  await user.click(within(popup).getByRole('button', { name: 'Close notifications' }));
  assert.equal(screen.queryByRole('dialog'), null);
  assert.equal(reads, 0);
  assert.equal(opens, 0);
  assert.equal(document.activeElement, trigger);
});

test('submission feedback stays inside the topmost popup and can be dismissed', async () => {
  const { Dialog } = await import('../src/components/ui/Dialog');
  const { showPopupFeedback } = await import('../src/components/ui/popupFeedback');
  render(<><Dialog onClose={() => {}}>Parent form</Dialog><Dialog onClose={() => {}}>Child form</Dialog></>);
  await act(async () => { assert.equal(showPopupFeedback('Assignment saved.'), true); });
  const message = screen.getByRole('status');
  assert.equal(message.textContent, 'Assignment saved.');
  assert.ok(message.closest('[data-popup-feedback]')?.textContent?.includes('Child form'));
  await userEvent.setup({ document }).click(screen.getByRole('button', { name: 'Dismiss message' }));
  assert.equal(screen.queryByRole('status'), null);
  cleanup();
  assert.equal(showPopupFeedback('Page feedback'), false);
});

test('driver selection is pending until Confirm and closing discards it', async () => {
  const { OrderDetailsDialog } = await import('../src/components/orders/OrderDetailsDialog');
  const { INITIAL_JOBS, INITIAL_DRIVERS } = await import('./fixtures/mockData');
  const { loadPricingContext } = await import('../src/lib/orderPricing');
  const calls: string[] = [];
  const props = { job: { ...INITIAL_JOBS[0], assignedDriverId: undefined }, ctx: loadPricingContext(), drivers: INITIAL_DRIVERS,
    onClose: () => {}, onReassign: async (_job: unknown, driver: string) => { calls.push(driver); } };
  const view = render(<OrderDetailsDialog {...props} />);
  const user = userEvent.setup({ document });
  assert.equal((screen.getByRole('button', { name: /^Confirm$/ }) as HTMLButtonElement).disabled, true);
  await user.click(screen.getByRole('combobox', { name: 'Reassign driver' }));
  await user.click(screen.getByRole('option', { name: new RegExp(INITIAL_DRIVERS[0].name) }));
  assert.deepEqual(calls, []);
  view.unmount();
  render(<OrderDetailsDialog {...props} />);
  assert.equal((screen.getByRole('button', { name: /^Confirm$/ }) as HTMLButtonElement).disabled, true);
  await user.click(screen.getByRole('combobox', { name: 'Reassign driver' }));
  await user.click(screen.getByRole('option', { name: new RegExp(INITIAL_DRIVERS[0].name) }));
  await user.click(screen.getByRole('button', { name: /^Confirm$/ }));
  assert.deepEqual(calls, [INITIAL_DRIVERS[0].id]);
});

test('order completion shows a spinner until settled, blocks repeats and can be retried', async () => {
  const { OrderDetailsDialog } = await import('../src/components/orders/OrderDetailsDialog');
  const { INITIAL_JOBS, INITIAL_DRIVERS } = await import('./fixtures/mockData');
  const { loadPricingContext } = await import('../src/lib/orderPricing');
  let finish!: () => void;
  let calls = 0;
  render(<OrderDetailsDialog job={{ ...INITIAL_JOBS[0], lifecycleStatus: 'ASSIGNED' }} ctx={loadPricingContext()} drivers={INITIAL_DRIVERS}
    onClose={() => {}} onReassign={() => {}} onComplete={() => { calls++; return new Promise<void>(resolve => { finish = resolve; }); }} />);
  const user = userEvent.setup({ document });
  const button = screen.getByRole('button', { name: 'Complete' }) as HTMLButtonElement;
  await user.click(button);
  assert.equal(button.disabled, true);
  assert.equal(button.getAttribute('aria-busy'), 'true');
  assert.ok(button.querySelector('[data-button-spinner]'));
  await user.click(button);
  assert.equal(calls, 1);
  await act(async () => { finish(); });
  assert.equal(button.disabled, false);
  assert.equal(button.querySelector('[data-button-spinner]'), null);
  await user.click(button);
  assert.equal(calls, 2);
  await act(async () => { finish(); });
});

test('assignment errors render as red inline alerts', async () => {
  const { Dialog } = await import('../src/components/ui/Dialog');
  const { showPopupFeedback } = await import('../src/components/ui/popupFeedback');
  render(<Dialog onClose={() => {}}>Assign driver</Dialog>);
  await act(async () => { showPopupFeedback('TomTom routing credits are exhausted.', 'error'); });
  const alert = screen.getByRole('alert');
  assert.ok(alert.classList.contains('text-red-700'));
  assert.ok(alert.classList.contains('bg-red-50'));
});

test('a late open order explains the missed windows in its details until it closes', async () => {
  const { OrderDetailsDialog } = await import('../src/components/orders/OrderDetailsDialog');
  const { INITIAL_JOBS, INITIAL_DRIVERS } = await import('./fixtures/mockData');
  const { loadPricingContext } = await import('../src/lib/orderPricing');
  const attention = [{ kind: 'LATE_START', description: 'Pickup deadline passed; no arrival.', deadline: '2026-11-27T19:00:00Z' }, { kind: 'AT_RISK', description: 'Delivery deadline missed or arrival late.', deadline: '2026-11-27T23:00:00Z' }, { kind: 'DUE', description: 'Scheduled pickup time reached; pickup is still pending.' }];
  const job = { ...INITIAL_JOBS[0], status: 'at_risk' as const, lifecycleStatus: 'ASSIGNED' as const, assignedDriverId: INITIAL_DRIVERS[0].id, attention };
  const view = render(<OrderDetailsDialog job={job} ctx={loadPricingContext()} drivers={INITIAL_DRIVERS} onClose={() => {}} onReassign={() => {}} onEdit={() => {}} onCancel={() => {}} />);
  const alert = screen.getByRole('alert');
  assert.equal(alert.textContent, 'Pickup and delivery missedReschedule or cancel this order.');
  view.rerender(<OrderDetailsDialog job={{ ...job, lifecycleStatus: 'CANCELLED' }} ctx={loadPricingContext()} drivers={INITIAL_DRIVERS} onClose={() => {}} onReassign={() => {}} onEdit={() => {}} onCancel={() => {}} />);
  assert.equal(screen.queryByRole('alert'), null);
});

test('an open order can be closed as not delivered, and a closed one is labelled so', async () => {
  const { OrderDetailsDialog } = await import('../src/components/orders/OrderDetailsDialog');
  const { INITIAL_JOBS, INITIAL_DRIVERS } = await import('./fixtures/mockData');
  const { loadPricingContext, createDefaultOrderInput } = await import('../src/lib/orderPricing');
  const { lifecycleLabel } = await import('../src/domain/validation');
  const failed: string[] = [];
  const job = { ...INITIAL_JOBS[0], lifecycleStatus: 'IN_PROGRESS' as const, assignedDriverId: INITIAL_DRIVERS[0].id, pricingInput: createDefaultOrderInput(loadPricingContext()) };
  render(<OrderDetailsDialog job={job} ctx={loadPricingContext()} drivers={INITIAL_DRIVERS} onClose={() => {}} onReassign={() => {}} onComplete={() => {}} onNotDelivered={row => { failed.push(row.id); }} onCancel={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: 'Not delivered' }));
  await waitFor(() => assert.deepEqual(failed, [job.id]));
  assert.equal(lifecycleLabel({ ...job, lifecycleStatus: 'COMPLETED', outcome: 'NOT_DELIVERED' }), 'Not delivered');
  assert.equal(lifecycleLabel({ ...job, lifecycleStatus: 'COMPLETED' }), 'Completed');
});

for (const lifecycleStatus of ['IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const) {
  test(`${lifecycleStatus} order details: closed orders keep reassignment read-only; only a cancelled order is locked; every order can be booked again`, async () => {
    const { OrderDetailsDialog } = await import('../src/components/orders/OrderDetailsDialog');
    const { INITIAL_JOBS, INITIAL_DRIVERS } = await import('./fixtures/mockData');
    const { loadPricingContext } = await import('../src/lib/orderPricing');
    const { createDefaultOrderInput } = await import('../src/lib/orderPricing');
    const rebooked: string[] = [];
    render(<OrderDetailsDialog job={{ ...INITIAL_JOBS[0], lifecycleStatus, assignedDriverId: INITIAL_DRIVERS[0].id, pricingInput: createDefaultOrderInput(loadPricingContext()) }} ctx={loadPricingContext()} drivers={INITIAL_DRIVERS} onClose={() => {}} onReassign={() => { throw new Error('Closed order reassigned'); }} onEdit={() => {}} onComplete={() => {}} onCancel={() => {}} onLocate={() => {}} onRebook={job => rebooked.push(job.id)} />);
    // An In Progress order not yet picked up may still change driver; the API refuses once a stop is done.
    assert.equal(!!screen.queryByRole('combobox', { name: 'Reassign driver' }), lifecycleStatus === 'IN_PROGRESS');
    assert.equal(!!screen.queryByRole('button', { name: 'Confirm' }), lifecycleStatus === 'IN_PROGRESS');
    assert.equal(!!screen.queryByRole('button', { name: 'Edit' }), lifecycleStatus !== 'CANCELLED', 'A cancelled order stays as it was cancelled');
    assert.equal(!!screen.queryByRole('button', { name: /Locate on Monitor/ }), lifecycleStatus === 'IN_PROGRESS', 'Only open orders are on the Monitor');
    assert.equal(!!screen.queryByText('Cancelled orders can’t be changed.'), lifecycleStatus === 'CANCELLED');
    // A cancelled order is rebooked; any other order is duplicated through the same draft.
    fireEvent.click(screen.getByRole('button', { name: lifecycleStatus === 'CANCELLED' ? 'Rebook as new order' : 'Duplicate' })); assert.deepEqual(rebooked, [INITIAL_JOBS[0].id]);
    assert.equal(!!screen.queryByRole('button', { name: 'Rebook as new order' }), lifecycleStatus === 'CANCELLED');
    if (lifecycleStatus !== 'IN_PROGRESS') assert.equal(screen.queryByRole('button', { name: 'Complete' }), null);
    assert.equal(!!screen.queryByRole('button', { name: 'Cancel' }), lifecycleStatus === 'IN_PROGRESS', 'Only an open order can be cancelled');
    if (lifecycleStatus !== 'IN_PROGRESS') assert.ok(screen.getByText(INITIAL_DRIVERS[0].name), 'A closed order names its driver');
  });
}

test('an order that completes while driver selection is staged loses its mutation controls', async () => {
  const { OrderDetailsDialog } = await import('../src/components/orders/OrderDetailsDialog');
  const { INITIAL_JOBS, INITIAL_DRIVERS } = await import('./fixtures/mockData');
  const { loadPricingContext } = await import('../src/lib/orderPricing');
  let calls = 0;
  const job = { ...INITIAL_JOBS[0], lifecycleStatus: 'ASSIGNED' as const, assignedDriverId: INITIAL_DRIVERS[0].id };
  const props = { job, ctx: loadPricingContext(), drivers: INITIAL_DRIVERS, onClose: () => {}, onReassign: () => { calls++; } };
  const view = render(<OrderDetailsDialog {...props} />);
  const user = userEvent.setup({ document });
  await user.click(screen.getByRole('combobox', { name: 'Reassign driver' }));
  await user.click(screen.getByRole('option', { name: /Unassigned/ }));
  assert.equal((screen.getByRole('button', { name: 'Confirm' }) as HTMLButtonElement).disabled, false);
  view.rerender(<OrderDetailsDialog {...props} job={{ ...job, lifecycleStatus: 'COMPLETED' }} />);
  assert.equal(screen.queryByRole('button', { name: 'Confirm' }), null);
  assert.equal(calls, 0);
});

for (const kind of ['select', 'menu', 'calendar'] as const) {
  test(`${kind} dismisses on the first outside click even when the page handles the pointer event`, async () => {
    const { Select } = await import('../src/components/ui/Select');
    const { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } = await import('../src/components/ui/DropdownMenu');
    const { DatePicker } = await import('../src/components/ui/DatePicker');
    render(<><div onPointerDown={event => event.stopPropagation()}>Outside target</div>
      {kind === 'select' ? <Select aria-label="Choose value" value="a" onValueChange={() => {}} options={[{value:'a',label:'Alpha'},{value:'b',label:'Beta'}]} />
        : kind === 'menu' ? <DropdownMenu modal={false}><DropdownMenuTrigger>Open menu</DropdownMenuTrigger><DropdownMenuContent><DropdownMenuItem>Action</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
        : <DatePicker aria-label="Delivery date" value="" onValueChange={() => {}} />}
    </>);
    const user = userEvent.setup({document});
    const trigger = kind === 'select' ? screen.getByRole('combobox', {name:'Choose value'})
      : screen.getByRole('button', {name:kind === 'menu' ? 'Open menu' : 'Delivery date: Pick a date'});
    await user.click(trigger);
    const role = kind === 'select' ? 'listbox' : kind === 'menu' ? 'menu' : 'dialog';
    assert.ok(screen.getByRole(role));
    await user.click(screen.getByText('Outside target'));
    assert.equal(screen.queryByRole(role) === null, true);
  });
}

test('a menu opened on pointerdown stays open when the same press ends as a click on the page root', async () => {
  const { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } = await import('../src/components/ui/DropdownMenu');
  let selected = 0;
  render(<><div>Outside target</div><DropdownMenu><DropdownMenuTrigger>Assign driver</DropdownMenuTrigger><DropdownMenuContent><DropdownMenuItem onSelect={() => { selected++; }}>Driver One</DropdownMenuItem></DropdownMenuContent></DropdownMenu></>);
  const user = userEvent.setup({document, pointerEventsCheck: 0});
  await user.pointer({keys: '[MouseLeft>]', target: screen.getByRole('button', {name: 'Assign driver'})});
  assert.ok(screen.getByRole('menu'));
  await act(async () => { document.documentElement.dispatchEvent(new dom.window.MouseEvent('click', {bubbles: true})); await Promise.resolve(); });
  assert.ok(screen.getByRole('menu'));
  await user.pointer({keys: '[/MouseLeft]', target: document.documentElement});
  await user.click(screen.getByRole('menuitem', {name: 'Driver One'}));
  assert.equal(selected, 1);
});

test('nested portalled options stay inside the parent popup and outside clicks still reach their action', async () => {
  const { FloatingPanel } = await import('../src/components/ui/FloatingPanel');
  const { Select } = await import('../src/components/ui/Select');
  let actions = 0, chosen = '';
  function View() {
    const [open, setOpen] = React.useState(false);
    return <><div onPointerDown={event => event.stopPropagation()} onClick={event => { event.stopPropagation(); actions++; }}>Outside action</div>
      <FloatingPanel open={open} onOpenChange={setOpen} label="Parent popup" trigger={<button>Open parent</button>}>
        <button onPointerDown={event => event.stopPropagation()}>Inside action</button>
        <Select aria-label="Nested choice" value="a" onValueChange={value => { chosen = value; }} options={[{value:'a',label:'Alpha'},{value:'b',label:'Beta'}]} />
      </FloatingPanel></>;
  }
  render(<View />);
  const user = userEvent.setup({document});
  await user.click(screen.getByRole('button', {name:'Open parent'}));
  await user.click(screen.getByRole('button', {name:'Inside action'}));
  await user.click(screen.getByRole('combobox', {name:'Nested choice'}));
  await user.click(screen.getByRole('option', {name:'Beta'}));
  assert.equal(chosen, 'b');
  assert.ok(screen.getByRole('dialog', {name:'Parent popup'}));
  await user.click(screen.getByText('Outside action'));
  assert.equal(actions, 1);
  assert.equal(screen.queryByRole('dialog') === null, true);
});

test('outside-click fallback respects an explicit pending dismissal lock', async () => {
  const { FloatingPanel } = await import('../src/components/ui/FloatingPanel');
  function View() {
    const [open, setOpen] = React.useState(false);
    return <><div onPointerDown={event => event.stopPropagation()}>Outside locked popup</div>
      <FloatingPanel open={open} onOpenChange={setOpen} dismissible={false} label="Saving popup" trigger={<button>Open locked</button>}>Saving</FloatingPanel></>;
  }
  render(<View />);
  const user = userEvent.setup({document});
  await user.click(screen.getByRole('button', {name:'Open locked'}));
  await user.click(screen.getByText('Outside locked popup'));
  assert.ok(screen.getByRole('dialog', {name:'Saving popup'}));
});
