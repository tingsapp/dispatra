import test from 'node:test';
import assert from 'node:assert/strict';
const { invoiceLine } = await import('../src/freight/LoadPapers');
import type { CarrierInvoice } from '../src/operations/api';

const invoice = (change: Partial<CarrierInvoice> = {}): CarrierInvoice => ({ number: 'DDO-1615', amount: '2850.00', broker_load: 'NL-48213', bill_to: 'Northline Logistics',
  factoring_company: null, send_to: 'ap@northline.example', cc: 'office@ridge.example', attached: ['rate_con', 'bol', 'pod'], blocker: null, status: 'READY',
  sent_at: null, error: null, automatic: false, ...change });

test('the invoice line says who gets it, why it waits, and whether it went out', () => {
  assert.equal(invoiceLine(invoice()), 'Ready for ap@northline.example, copying the carrier, with the rate con, BOL and POD.');
  assert.equal(invoiceLine(invoice({ factoring_company: 'Prairie Capital', send_to: 'loads@prairie.example', status: 'QUEUED' })), 'Sending to Prairie Capital (loads@prairie.example)…');
  const waiting = invoice({ status: 'NOT_READY', blocker: 'Upload the signed POD first: the broker pays on it.' });
  assert.equal(invoiceLine(waiting), waiting.blocker);
  assert.match(invoiceLine({ ...waiting, automatic: true }), /goes out by itself/);
  assert.match(invoiceLine(invoice({ status: 'SENT', sent_at: '2026-12-31T18:00:00Z' }), 'America/Vancouver'), /^Sent to ap@northline\.example on /);
  assert.equal(invoiceLine(invoice({ status: 'FAILED', error: 'Your mailbox refused the sign-in.' })), 'Your mailbox refused the sign-in.');
});
