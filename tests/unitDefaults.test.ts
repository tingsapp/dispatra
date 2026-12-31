import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import React from 'react';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost', pretendToBeVisual: true });
for (const name of ['window', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'Element', 'Node', 'NodeFilter', 'Event', 'CustomEvent', 'MutationObserver', 'getComputedStyle', 'localStorage']) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: dom.window[name as keyof Window] });
HTMLElement.prototype.scrollIntoView = () => {};
const { render, screen, cleanup } = await import('@testing-library/react');
const { default: userEvent } = await import('@testing-library/user-event');
const { BILLING_STORAGE_KEY, loadBillingConfig, saveBillingConfig } = await import('../src/lib/billingStorage');
const { VehicleEditor } = await import('../src/components/entities/VehicleEditor');
const { loadVehicles } = await import('../src/lib/vehicleStorage');
const { fromDisplayDivisor } = await import('../src/lib/units');
afterEach(() => { cleanup(); localStorage.clear(); });
test('company defaults use pounds and inches while preserving explicit saved units', () => {
  let config = loadBillingConfig();
  assert.deepEqual([config.general.weightUnit, config.general.dimensionUnit, config.general.distanceUnit], ['lb', 'in', 'km']);
  localStorage.setItem(BILLING_STORAGE_KEY, JSON.stringify({ company: { name: 'Existing company' }, general: { distanceUnit: 'mi' } }));
  config = loadBillingConfig();
  assert.equal(config.company.name, 'Existing company');
  assert.deepEqual([config.general.weightUnit, config.general.dimensionUnit, config.general.distanceUnit], ['lb', 'in', 'mi']);
  Object.assign(config.general, { weightUnit: 'kg', dimensionUnit: 'cm' });
  saveBillingConfig(config);
  assert.deepEqual([loadBillingConfig().general.weightUnit, loadBillingConfig().general.dimensionUnit], ['kg', 'cm']);
});
test('settings saved before the pound/inch defaults migrate once to lb and in', () => {
  localStorage.setItem(BILLING_STORAGE_KEY, JSON.stringify({ company: { name: 'Older save' }, general: { distanceUnit: 'km', weightUnit: 'kg', dimensionUnit: 'cm' } }));
  const config = loadBillingConfig();
  assert.deepEqual([config.general.weightUnit, config.general.dimensionUnit, config.general.distanceUnit], ['lb', 'in', 'km']);
  assert.equal(config.company.name, 'Older save');
  saveBillingConfig(config);
  assert.equal(JSON.parse(localStorage.getItem(BILLING_STORAGE_KEY)!).unitsDefaultVersion, 1);
});

test('vehicle type limits display in company units and stored cargo dimensions survive an edit', async () => {
  const vehicle = { ...loadVehicles()[0], parkingAddress: '123 Main St, Vancouver, BC V5Y 1V4', cargoLengthCm: 254, cargoWidthCm: 127, cargoHeightCm: 101.6 };
  let saved: typeof vehicle | undefined;
  const user = userEvent.setup({ document });
  render(React.createElement(VehicleEditor, { vehicle, vehicles: [vehicle], onCancel: () => {}, onSave: next => { saved = next as typeof vehicle; } }));
  assert.ok(Number((screen.getByLabelText('Max payload') as HTMLInputElement).value) > 0);
  assert.equal((screen.getByLabelText('Box length (in)') as HTMLInputElement).value, '100');
  await user.click(screen.getByRole('button', { name: 'Save vehicle' }));
  assert.ok(saved);
  assert.equal(saved.cargoLengthCm, vehicle.cargoLengthCm);
});

test('retired invoicing settings preserve currency and tax as Quote settings without late fees', () => {
  localStorage.setItem(BILLING_STORAGE_KEY,JSON.stringify({invoicing:{currency:'USD',taxRegistrationNumber:'OLD-TAX',quoteValidityDays:21,latePaymentFeePercent:1.5,defaultPaymentTerms:'NET30'}}));
  const config=loadBillingConfig();
  assert.equal(config.quoteSettings.currency,'USD');
  assert.equal(config.quoteSettings.taxRegistrationNumber,'OLD-TAX');
  assert.equal(config.quoteSettings.quoteValidityDays,21);
  assert.equal('latePaymentFeePercent' in config.quoteSettings,false);
  assert.equal('defaultPaymentTerms' in config.quoteSettings,false);
  saveBillingConfig(config);
  const saved=JSON.parse(localStorage.getItem(BILLING_STORAGE_KEY)!);
  assert.equal('invoicing' in saved,false);
  assert.equal(saved.quoteSettings.currency,'USD');
});
