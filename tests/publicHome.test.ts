import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { after, afterEach, beforeEach, test } from 'node:test';
import React from 'react';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost', pretendToBeVisual: true });
for (const name of ['window', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'Element', 'Node', 'Event', 'CustomEvent', 'localStorage', 'HTMLCanvasElement', 'requestAnimationFrame', 'cancelAnimationFrame']) {
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: dom.window[name as keyof Window] });
}
Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { configurable: true, value: () => null });
// Scene motion is covered in the browser; keep these interaction checks deterministic.
Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
const { render, screen, cleanup, waitFor, within, configure, fireEvent } = await import('@testing-library/react');
// Visibility and animation are checked in the real-browser smoke test.
configure({ defaultHidden: true });
after(() => dom.window.close());
const { accountWorkspace, verifiedWorkspace, signupDestination } = await import('../src/lib/workspaceEntry');
const { PublicHome } = await import('../src/pages/PublicHome');
const { api, ApiError } = await import('../src/portal/api');
import type { Account } from '../src/portal/api';
const originalMe = api.me;
const originalPlan = api.subscriptionPlan;
beforeEach(()=>{api.subscriptionPlan=async()=>({name:'Monthly subscription',interval:'MONTHLY',trial_enabled:true,trial_days:30,monthly_price:null,currency:'CAD',dispatch_monthly_price:null,dispatch_currency:'CAD'});});
const anonymous = async () => { throw new ApiError(401, 'Sign in'); };
const account = (role: Account['role']): Account => ({ id: 'user-1', login_id: 'user@example.com', display_name: 'User', role,
  organization: role === 'ADMIN' ? null : { id: 'company-1', name: 'Acme', slug: 'acme', active: true, payment_required: false } });
afterEach(() => { cleanup(); localStorage.clear(); api.me = originalMe; api.subscriptionPlan = originalPlan; });

test('resume destinations use the authenticated role and company rather than remembered entry', () => {
  assert.deepEqual((['DISPATCHER', 'SHIPPER', 'DRIVER', 'ADMIN'] as const).map(role => accountWorkspace(account(role))), ['/acme/', '/acme/shipper', '/acme/driver', '/admin']);
  assert.equal(accountWorkspace(), undefined);
  assert.equal(accountWorkspace({ ...account('DRIVER'), role: 'UNKNOWN' } as unknown as Account), undefined);
  assert.equal(accountWorkspace({ ...account('DRIVER'), organization: null }), undefined);
  assert.equal(accountWorkspace({ ...account('SHIPPER') }), '/acme/shipper');
  assert.equal(accountWorkspace({ ...account('DRIVER') }), '/acme/driver');
});
test('verified full-workspace dispatchers start in Settings without changing later login or restricted destinations', () => {
  const dispatcher = account('DISPATCHER');
  assert.equal(verifiedWorkspace(dispatcher), '/acme/settings');
  assert.equal(accountWorkspace(dispatcher), '/acme/');
  assert.equal(verifiedWorkspace({...dispatcher,organization:{...dispatcher.organization!,payment_required:true}}), '/acme/profile');
  assert.equal(verifiedWorkspace({...dispatcher,organization:null}), undefined);
  for(const role of ['SHIPPER','DRIVER','ADMIN'] as const) assert.equal(verifiedWorkspace(account(role)),accountWorkspace(account(role)));
});
test('homepage speaks to carriers and sends them to a dispatcher', async () => {
  api.me = anonymous;
  render(React.createElement(PublicHome));
  const hero = screen.getByRole('heading', { level: 1, name: /Your trucks loaded\. Your paperwork done\./ }).closest('section')!;
  const talk = await within(hero).findByRole('link', { name: 'Talk to a dispatcher' }, { timeout: 30000 });
  assert.equal(talk.getAttribute('href'), '/contact');
  assert.equal(within(hero).getByRole('link', { name: 'How it works' }).getAttribute('href'), '#how-it-works');
  assert.equal(screen.queryByRole('textbox'), null);
  assert.equal(screen.getByRole('link', { name: 'Sign in to your workspace' }).getAttribute('href'), '/login');
  const footer = within(screen.getByRole('contentinfo'));
  assert.ok(footer.getByText(`Dispatra © ${new Date().getFullYear()}`));
  assert.equal(footer.getByRole('link', { name: 'For dispatchers' }).getAttribute('href'), '/plans');
  assert.deepEqual(['Dispatchers', 'Carriers', 'Drivers'].map(name => footer.getByRole('link', { name }).getAttribute('href')), ['/dispatch', '/shipper', '/driver']);
  const header = within(screen.getByRole('banner'));
  assert.equal(header.getByRole('link', { name: 'Let’s talk' }).getAttribute('href'), '/contact');
  assert.equal(header.getByRole('link', { name: 'For dispatchers' }).getAttribute('href'), '/plans');
  assert.equal(header.queryByRole('navigation'), null);
});
test('homepage never talks about fees or pricing to carriers', () => {
  api.me = anonymous;
  render(React.createElement(PublicHome));
  const text = document.querySelector('main')!.textContent ?? '';
  for (const word of [/\bfee/i, /percentage/i, /pricing/i, /what it costs/i]) assert.doesNotMatch(text, word);
  assert.equal(document.getElementById('pricing'), null);
});
test('company identifiers produce signup destinations and reject URLs or reserved names', () => {
  assert.equal(signupDestination(' My-Company '), '/plans?company=my-company');
  for (const invalid of ['', 'admin', 'signup', 'plans', 'contact', 'driver', 'a', 'x'.repeat(64), 'https://dispatra.com/acme/', '/acme', 'my company', 'acme?redirect=evil']) {
    assert.equal(signupDestination(invalid), undefined, invalid);
  }
});
test('authenticated resume uses the session company even with a remembered company', async () => {
  localStorage.setItem('dispatra_public_workspace_v1', JSON.stringify({ slug: 'last-company', role: 'shipper' }));
  api.me = async () => account('DRIVER');
  render(React.createElement(PublicHome));
  assert.equal(screen.queryByRole('textbox'), null);
  assert.equal((await within(document.querySelector('.hero-wrap')!).findByRole('link', { name: 'Talk to a dispatcher' }, {timeout:30000})).getAttribute('href'), '/contact');
  await waitFor(() => assert.equal(screen.getByRole('link', { name: 'Open my workspace' }).getAttribute('href'), '/acme/driver'));
});

test('homepage explains the carrier workflow, the portal and the dispatcher offer', () => {
  api.me = anonymous;
  render(React.createElement(PublicHome));
  const steps = screen.getByRole('region', { name: 'From load board to paid invoice' });
  assert.deepEqual(Array.from(steps.querySelectorAll('h3'), heading => heading.textContent), ['We find the load', 'A dispatcher calls the broker', 'Booked in your name', 'Delivered and invoiced']);
  assert.match(steps.textContent ?? '', /No bots call or email brokers/);
  const portal = screen.getByRole('region', { name: 'Every load and paper, where you can see it' });
  assert.equal(within(portal).getByRole('link', { name: 'Sign in as a carrier' }).getAttribute('href'), '/shipper');
  assert.equal(portal.querySelectorAll('tbody tr').length, 3);
  const dispatchers = screen.getByRole('region', { name: 'Run a dispatch desk of your own?' });
  assert.equal(within(dispatchers).getByRole('link', { name: 'Dispatra for dispatchers' }).getAttribute('href'), '/plans');
  const questions = screen.getByRole('region', { name: 'Questions from carriers' });
  assert.equal(questions.querySelectorAll('details').length, 5);
  assert.match(questions.textContent ?? '', /Dispatra is a dispatcher/);
  assert.equal(screen.queryByText(/Order Agent|Route Agent|External TMS/), null);
});
