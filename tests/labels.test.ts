import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost', pretendToBeVisual: true });
for (const name of ['window', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'Element', 'Node', 'NodeFilter', 'Event', 'CustomEvent', 'MutationObserver', 'getComputedStyle', 'localStorage']) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: dom.window[name as keyof Window] });
HTMLElement.prototype.scrollIntoView = () => {};
const { render, screen, cleanup } = await import('@testing-library/react');
const { default: userEvent } = await import('@testing-library/user-event');
const { PrintMenu } = await import('../src/components/orders/PrintMenu');
const { code128Values, code128Modules, labelCode, shippingDocument, shippingLabels, labelsPdf, billOfLadingPdf } = await import('../src/lib/labels');
const { loadPricingContext, createDefaultOrderInput } = await import('../src/lib/orderPricing');
const latin1 = (bytes: Uint8Array) => Array.from(bytes, b => String.fromCharCode(b)).join('');

function order() {
  const ctx = loadPricingContext();
  ctx.billing.company = { ...ctx.billing.company, name: 'Fraser Freight', phone: '604-555-0100' };
  const input = createDefaultOrderInput(ctx);
  const [pickup, drop] = input.stops;
  input.stops = [{ ...pickup, label: '100 Main St, Vancouver', contactName: 'Pat' }, { ...drop, label: '200 Pine Ave, Burnaby', contactName: 'Lee Wong', contactPhone: '604-555-0199', referenceNumber: 'PO-77', instructions: 'Ring the side bell' }];
  input.packages = [
    { ...input.packages[0], id: 'a', description: 'Crate', quantity: 2, weightKg: 20, pickupStopId: pickup.id, deliveryStopId: drop.id },
    { ...input.packages[0], id: 'b', description: 'Battery pack', quantity: 1, weightKg: 5, handlingTags: ['DANGEROUS_GOODS'] },
  ];
  const job = { id: 'o1', jobNumber: 'DDO-4297', customerName: 'Acme', serviceLevel: 'Same Day', pricingInput: input } as unknown as Parameters<typeof shippingDocument>[0];
  return { ctx, job };
}

test('Code 128 set B adds the start, weighted check and stop symbols', () => {
  // PJJ123C: 104 + 48·1 + 42·2 + 42·3 + 17·4 + 18·5 + 19·6 + 35·7 = 879, and 879 mod 103 = 55.
  assert.deepEqual(code128Values('PJJ123C'), [104, 48, 42, 42, 17, 18, 19, 35, 55, 106]);
  const modules = code128Modules('A');
  // Start B, "A", check, stop: three 11-module symbols and the 13-module stop.
  assert.equal(modules.reduce((a, b) => a + b, 0), 11 * 3 + 13);
  assert.deepEqual(modules.slice(0, 6), [2, 1, 1, 2, 1, 4]);
  assert.deepEqual(modules.slice(-7), [2, 3, 3, 1, 1, 1, 2]);
  assert.throws(() => code128Values('é'), /cannot encode/);
});

test('one label per piece with order-item-piece codes; missing links fall back to the first pickup and last drop-off', () => {
  const { ctx, job } = order();
  const doc = shippingDocument(job, ctx)!;
  const labels = shippingLabels(doc);
  assert.deepEqual(labels.map(l => l.code), ['DDO-4297-1-1', 'DDO-4297-1-2', 'DDO-4297-2-1']);
  assert.deepEqual(labels.map(l => `${l.n}/${l.total}`), ['1/3', '2/3', '3/3']);
  assert.equal(labelCode('DDO-1', 3, 2), 'DDO-1-3-2');
  assert.equal(doc.items[1].delivery.contactName, 'Lee Wong');
  assert.equal(doc.items[1].dangerous, true);
  assert.equal(shippingDocument({ ...job, pricingInput: undefined }, ctx), null);
});

test('labels are 4×6 pages and the bill of lading lists parties, items and signatures', () => {
  const { ctx, job } = order();
  const doc = shippingDocument(job, ctx)!;
  const labels = latin1(labelsPdf(doc));
  assert.equal(labels.match(/\/Type \/Page /g)?.length, 3);
  assert.match(labels, /\/MediaBox \[0 0 288 432\]/);
  assert.match(labels, /\(DDO-4297-1-2\) Tj/);
  assert.match(labels, /\(Lee Wong\) Tj/);
  assert.match(labels, / re f/);
  const bol = latin1(billOfLadingPdf(doc));
  assert.match(bol, /\/MediaBox \[0 0 612 792\]/);
  for (const text of ['Bill of lading', 'Order DDO-4297', 'Acme', '100 Main St, Vancouver', 'Ref PO-77', 'Battery pack', 'Delivery: Ring the side bell', 'Consignee signature', 'dangerous goods']) assert.ok(bol.includes(text), text);
});

test('Print offers labels and the bill of lading and saves each as a PDF; cancelled orders have no Print', async () => {
  const { ctx, job } = order();
  const saved: Array<[string, string]> = [];
  const view = render(React.createElement(PrintMenu, { job, ctx, saveFile: (name: string, file: Blob) => { saved.push([name, file.type]); } }));
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Print' }));
  await user.click(await screen.findByRole('menuitem', { name: /Shipping labels \(4×6\) · 3 labels/ }));
  await user.click(screen.getByRole('button', { name: 'Print' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Bill of lading' }));
  assert.deepEqual(saved, [['Labels-DDO-4297.pdf', 'application/pdf'], ['BOL-DDO-4297.pdf', 'application/pdf']]);
  view.rerender(React.createElement(PrintMenu, { job: { ...job, lifecycleStatus: 'CANCELLED' }, ctx }));
  assert.equal(screen.queryByRole('button', { name: 'Print' }), null);
  cleanup();
});
