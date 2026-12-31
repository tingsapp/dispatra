import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BILLING_STORAGE_KEY, loadBillingConfig } from '../src/lib/billingStorage';
import { resolveStopLocation } from '../src/lib/taxAddress';

// Company tax settings and typed-address reading; kept from the retired local-delivery pricing tests (2026-12-31).

test('typed address parsing detects postal/province conflicts, foreign addresses and ambiguous territories', () => {
  assert.equal(resolveStopLocation({ label: '123 Main St, Toronto, Ontario M5V 2T6 Canada' }).province, 'ON');
  assert.equal(resolveStopLocation({ label: '123 Main St, M5V 2T6' }).province, 'ON');
  assert.equal(resolveStopLocation({ label: '123 Main St, BC M5V 2T6' }).conflict, true);
  assert.equal(resolveStopLocation({ label: '123 Main St, Seattle, WA 98101 USA' }).country, 'US');
  assert.equal(resolveStopLocation({ label: '10 Main St, X0A 0H0' }).province, undefined);
  assert.equal(resolveStopLocation({ label: '10 Main St, X0A 0H0', provinceCode: 'BC', countryCode: 'CA' }).conflict, true);
  assert.equal(resolveStopLocation({ label: '100 Ontario Street' }).province, undefined);
});

test('storage upgrades preserve the previous home rate and explicit company rate including zero', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let raw: string | null = null;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => key === BILLING_STORAGE_KEY ? raw : null } });
  try {
    assert.deepEqual(loadBillingConfig().companyTax, { enabled: true, ratePercent: 5, provincialEnabled: false, provincialRatePercent: 0 });
    for (const rate of [0, 7.25]) {
      raw = JSON.stringify({ destinationTaxRates: { BC: rate, ON: 13 } });
      assert.deepEqual(loadBillingConfig().companyTax, { enabled: true, ratePercent: rate, provincialEnabled: false, provincialRatePercent: 0 });
    }
    for (const rate of [0, 6, null]) {
      raw = JSON.stringify({ companyTax: { ratePercent: rate }, destinationTaxRates: { BC: 7.25 } });
      assert.equal(loadBillingConfig().companyTax.ratePercent, rate);
    }
    raw = JSON.stringify({ destinationTaxRates: { BC: -1 } });
    assert.equal(loadBillingConfig().companyTax.ratePercent, 5);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});
