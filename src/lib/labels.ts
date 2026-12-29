// Shipping labels (one 4×6 in page per piece) and a Letter bill of lading, generated locally from an Order's facts.
// Each label's barcode is `{orderNumber}-{item}-{piece}`: the item's position in the Order and the piece within it,
// both from 1. The driver app and the API build the same codes from the same facts to count scans.

import { PdfDocument, wrap, textWidth, PAGE_W } from './pdf';
import { formatWeight, toDisplayDimension, Units } from './units';
import { dateTime } from './dateTimeFormat';
import type { PricingContext } from './pricingEngine';
import type { Job } from '../types';

export interface ShippingStop { id: string; type: 'PICKUP' | 'DROPOFF'; address: string; contactName: string; contactPhone: string; reference: string; instructions: string }
export interface ShippingItem { number: number; description: string; quantity: number; unit: string; weightEach: number; dims: [number, number, number]; dangerous: boolean; fragile: boolean; pickup: ShippingStop; delivery: ShippingStop }
export interface ShippingDocument {
  orderNumber: string;
  company: { name: string; address: string; phone: string };
  shipper: string;
  service: string;
  scheduledAt: string | null;
  timeZone?: string;
  units: Units;
  stops: ShippingStop[];
  items: ShippingItem[];
}

/** The barcode on one label; `item` and `piece` count from 1. */
export const labelCode = (orderNumber: string, item: number, piece: number): string => `${orderNumber}-${item}-${piece}`;

/** Null when the Order has no saved facts or no items, so there is nothing to label. */
export const shippingDocument = (job: Job, ctx: PricingContext): ShippingDocument | null => {
  const input = job.pricingInput;
  if (!input?.packages.length || !input.stops.length) return null;
  const stops: ShippingStop[] = input.stops.map(s => ({ id: s.id, type: s.type, address: s.label ?? '', contactName: s.contactName ?? '', contactPhone: s.contactPhone ?? '', reference: s.referenceNumber ?? '', instructions: s.instructions ?? '' }));
  const firstPickup = stops.find(s => s.type === 'PICKUP') ?? stops[0];
  const lastDrop = [...stops].reverse().find(s => s.type === 'DROPOFF') ?? stops[stops.length - 1];
  const stop = (id: string | undefined, fallback: ShippingStop) => stops.find(s => s.id === id) ?? fallback;
  const { company } = ctx.billing;
  return {
    orderNumber: job.jobNumber,
    company: { name: company.name, address: company.address, phone: company.phone },
    shipper: job.customerName || ctx.customers.find(c => c.id === input.customerId)?.name || '',
    service: job.serviceLevel || ctx.catalogue.services.find(s => s.id === input.serviceId)?.name || '',
    scheduledAt: input.scheduledAt,
    timeZone: ctx.billing.general.timeZone,
    units: ctx.billing.general,
    stops,
    items: input.packages.map((p, i) => ({
      number: i + 1, description: p.description?.trim() || `Item ${i + 1}`, quantity: p.quantity, unit: unitName(p.handlingUnit),
      weightEach: p.weightKg, dims: [p.lengthCm, p.widthCm, p.heightCm], dangerous: !!p.handlingTags?.includes('DANGEROUS_GOODS'), fragile: !!p.fragile,
      pickup: stop(p.pickupStopId, firstPickup), delivery: stop(p.deliveryStopId, lastDrop),
    })),
  };
};

const unitName = (unit?: string) => unit ? unit.charAt(0) + unit.slice(1).toLowerCase() : 'Piece';

/** Every label in print order: one per piece. */
export const shippingLabels = (doc: ShippingDocument) => {
  const total = doc.items.reduce((sum, item) => sum + item.quantity, 0);
  let n = 0;
  return doc.items.flatMap(item => Array.from({ length: item.quantity }, (_, i) => ({ item, piece: i + 1, n: ++n, total, code: labelCode(doc.orderNumber, item.number, i + 1) })));
};

// ---- Code 128 (set B) ----

// Bar/space module widths for symbol values 0–106 (106 is the stop pattern, with its final bar).
const PATTERNS = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(' ');
const START_B = 104, STOP = 106;

/** Symbol values for `text` in Code 128 set B: start, data, check symbol and stop. */
export const code128Values = (text: string): number[] => {
  const data = [...text].map(ch => {
    const c = ch.charCodeAt(0);
    if (c < 32 || c > 126) throw new Error(`Code 128 set B cannot encode "${ch}".`);
    return c - 32;
  });
  const check = data.reduce((sum, v, i) => sum + v * (i + 1), START_B) % 103;
  return [START_B, ...data, check, STOP];
};

/** Alternating bar/space widths in modules, starting with a bar. */
export const code128Modules = (text: string): number[] => code128Values(text).flatMap(v => [...PATTERNS[v]].map(Number));

const barcode = (pdf: PdfDocument, text: string, x: number, y: number, maxWidth: number, height: number) => {
  const modules = code128Modules(text);
  const count = modules.reduce((a, b) => a + b, 0) + 20; // 10-module quiet zone each side
  const unit = Math.min(maxWidth / count, 2);
  let at = x + (maxWidth - unit * count) / 2 + unit * 10;
  modules.forEach((w, i) => { if (i % 2 === 0) pdf.box(at, y, w * unit, height); at += w * unit; });
};

// ---- PDFs ----

const LABEL_W = 288, LABEL_H = 432, INK = '0 0 0', MUTED = '0.35 0.35 0.35';

/** One 4×6 in page per piece. */
export const labelsPdf = (doc: ShippingDocument): Uint8Array => {
  const pdf = new PdfDocument(LABEL_W, LABEL_H);
  const L = 14, R = LABEL_W - 14, W = R - L;
  shippingLabels(doc).forEach((label, index) => {
    if (index) pdf.newPage();
    const { item } = label;
    let y = 28;
    pdf.text(L, y, doc.company.name || 'Shipment', 11, 'bold', INK);
    pdf.textRight(R, y, doc.orderNumber, 13, 'bold', INK);
    if (doc.company.phone) pdf.text(L, y + 12, doc.company.phone, 8, 'regular', MUTED);
    if (doc.service) pdf.textRight(R, y + 12, doc.service, 8, 'regular', MUTED);
    y += 22; pdf.rule(L, y, R, 0, 1);

    y += 14; pdf.text(L, y, 'FROM', 7, 'bold', MUTED); y += 11;
    for (const line of [item.pickup.contactName, ...wrap(item.pickup.address || 'Address to be confirmed', W, 8.5)].filter(Boolean).slice(0, 3)) { pdf.text(L, y, line, 8.5, 'regular', INK); y += 11; }
    y += 4; pdf.rule(L, y, R, 0, 1);

    y += 14; pdf.text(L, y, 'TO', 7, 'bold', MUTED); y += 16;
    if (item.delivery.contactName) { pdf.text(L, y, item.delivery.contactName, 13, 'bold', INK); y += 16; }
    for (const line of wrap(item.delivery.address || 'Address to be confirmed', W, 12, 'bold').slice(0, 3)) { pdf.text(L, y, line, 12, 'bold', INK); y += 15; }
    if (item.delivery.contactPhone) { pdf.text(L, y, item.delivery.contactPhone, 9, 'regular', INK); y += 12; }
    if (item.delivery.reference) { pdf.text(L, y, `Ref ${item.delivery.reference}`, 9, 'regular', INK); y += 12; }
    y += 4; pdf.rule(L, y, R, 0, 1);

    y += 16;
    const flags = [item.dangerous && 'DANGEROUS GOODS', item.fragile && 'FRAGILE'].filter(Boolean).join(' · ');
    pdf.text(L, y, wrap(item.description, W - 90, 9)[0] ?? '', 9, 'regular', INK);
    pdf.textRight(R, y, `Item ${item.number} · ${label.piece}/${item.quantity}`, 9, 'regular', MUTED);
    y += 12;
    pdf.text(L, y, formatWeight(item.weightEach, doc.units), 9, 'regular', MUTED);
    if (flags) pdf.textRight(R, y, flags, 9, 'bold', INK);

    // Piece count and barcode fill the foot of the label.
    pdf.text(L, 318, 'PIECE', 7, 'bold', MUTED);
    pdf.text(L, 344, `${label.n} of ${label.total}`, 24, 'bold', INK);
    barcode(pdf, label.code, L, 354, W, 52);
    pdf.text(L + (W - textWidth(label.code, 9.5)) / 2, 420, label.code, 9.5, 'regular', INK);
  });
  return pdf.build();
};

/** A Letter bill of lading: parties, stops, items, instructions and signature lines. */
export const billOfLadingPdf = (doc: ShippingDocument, issuedAt = new Date()): Uint8Array => {
  const pdf = new PdfDocument();
  const L = 40, R = PAGE_W - 40, W = R - L, col = (W - 20) / 2;
  const units = doc.units;
  let y = 56;
  pdf.text(L, y, doc.company.name || 'Carrier', 13, 'bold', INK);
  pdf.textRight(R, y, 'Bill of lading', 18, 'bold', INK);
  let left = y + 14, right = y + 16;
  for (const line of [doc.company.address, doc.company.phone].filter(Boolean)) { pdf.text(L, left, line, 9, 'regular', MUTED); left += 12; }
  for (const line of [`Order ${doc.orderNumber}`, `Date ${(doc.scheduledAt ? new Date(doc.scheduledAt) : issuedAt).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: doc.timeZone })}`, doc.service].filter(Boolean)) { pdf.textRight(R, right, line, 9, 'regular', MUTED); right += 12; }
  y = Math.max(left, right) + 10;
  pdf.rule(L, y, R, 0, 1); y += 18;

  pdf.text(L, y, 'SHIPPER', 7.5, 'bold', MUTED); pdf.text(L + col + 20, y, 'SCHEDULED PICKUP', 7.5, 'bold', MUTED); y += 13;
  pdf.text(L, y, doc.shipper || '-', 10, 'regular', INK); pdf.text(L + col + 20, y, dateTime(doc.scheduledAt, doc.timeZone) || 'To be confirmed', 10, 'regular', INK); y += 22;

  // Ship from (pickups) and ship to (drop-offs) side by side.
  const block = (stops: ShippingStop[], title: string, x: number, top: number) => {
    let at = top; pdf.text(x, at, title, 7.5, 'bold', MUTED); at += 13;
    for (const s of stops) {
      for (const line of wrap(s.address || 'Address to be confirmed', col, 9.5)) { pdf.text(x, at, line, 9.5, 'regular', INK); at += 12; }
      const contact = [s.contactName, s.contactPhone].filter(Boolean).join(' · ');
      if (contact) { pdf.text(x, at, contact, 8.5, 'regular', MUTED); at += 11; }
      if (s.reference) { pdf.text(x, at, `Ref ${s.reference}`, 8.5, 'regular', MUTED); at += 11; }
      at += 6;
    }
    return at;
  };
  y = Math.max(block(doc.stops.filter(s => s.type === 'PICKUP'), 'SHIP FROM', L, y), block(doc.stops.filter(s => s.type === 'DROPOFF'), 'SHIP TO (CONSIGNEE)', L + col + 20, y)) + 6;

  // Items table.
  const cQty = L + 34, cUnit = L + 40, cDesc = L + 96, cWeight = R - 190, cDims = R - 50, cDg = R;
  pdf.box(L, y, W, 18, 0.94);
  y += 12;
  pdf.textRight(cQty, y, 'Qty', 8, 'bold', INK); pdf.text(cUnit, y, 'Type', 8, 'bold', INK); pdf.text(cDesc, y, 'Description', 8, 'bold', INK);
  pdf.textRight(cWeight, y, 'Weight', 8, 'bold', INK); pdf.textRight(cDims, y, `Dims (${units.dimensionUnit})`, 8, 'bold', INK); pdf.textRight(cDg, y, 'DG', 8, 'bold', INK);
  y += 18;
  let pieces = 0, weight = 0;
  for (const item of doc.items) {
    if (y > 640) { pdf.newPage(); y = 56; }
    const lines = wrap(item.description + (item.fragile ? ' (fragile)' : ''), cWeight - cDesc - 60, 9);
    pdf.textRight(cQty, y, String(item.quantity), 9, 'regular', INK); pdf.text(cUnit, y, item.unit, 9, 'regular', INK);
    lines.forEach((line, i) => pdf.text(cDesc, y + i * 11, line, 9, 'regular', INK));
    pdf.textRight(cWeight, y, formatWeight(item.weightEach * item.quantity, units), 9, 'regular', INK);
    pdf.textRight(cDims, y, item.dims.map(cm => Number(toDisplayDimension(cm, units).toFixed(1))).join(' × '), 9, 'regular', INK);
    pdf.textRight(cDg, y, item.dangerous ? 'Yes' : '', 9, item.dangerous ? 'bold' : 'regular', INK);
    y += Math.max(1, lines.length) * 11 + 3; pdf.rule(L, y, R, 0.88); y += 11;
    pieces += item.quantity; weight += item.weightEach * item.quantity;
  }
  pdf.textRight(cQty, y, String(pieces), 9, 'bold', INK); pdf.text(cUnit, y, 'Total pieces', 9, 'bold', INK);
  pdf.textRight(cWeight, y, formatWeight(weight, units), 9, 'bold', INK); y += 22;

  const instructions = doc.stops.filter(s => s.instructions.trim()).map(s => `${s.type === 'PICKUP' ? 'Pickup' : 'Delivery'}: ${s.instructions.trim()}`);
  if (instructions.length) {
    pdf.text(L, y, 'SPECIAL INSTRUCTIONS', 7.5, 'bold', MUTED); y += 13;
    for (const line of instructions.flatMap(text => wrap(text, W, 9)).slice(0, 8)) { pdf.text(L, y, line, 9, 'regular', INK); y += 12; }
    y += 8;
  }
  if (doc.items.some(i => i.dangerous)) { pdf.text(L, y, 'This shipment contains dangerous goods. Shipping documents and placards must accompany it.', 8.5, 'bold', INK); y += 16; }

  // Signatures sit at the foot of the last page.
  if (y > 650) { pdf.newPage(); }
  const sigTop = 676, sigW = (W - 40) / 3;
  pdf.text(L, sigTop - 22, 'Received in apparent good order, except as noted. Piece counts are as listed above.', 8.5, 'regular', MUTED);
  ['Carrier', 'Carrier / driver', 'Consignee'].forEach((who, i) => {
    const x = L + i * (sigW + 20);
    pdf.rule(x, sigTop + 26, x + sigW, 0, 0.75);
    pdf.text(x, sigTop + 38, `${who} signature`, 8, 'regular', MUTED);
    pdf.rule(x, sigTop + 70, x + sigW, 0, 0.75);
    pdf.text(x, sigTop + 82, 'Name and date', 8, 'regular', MUTED);
  });
  return pdf.build();
};

export const labelsFileName = (doc: ShippingDocument) => `Labels-${doc.orderNumber}.pdf`;
export const billOfLadingFileName = (doc: ShippingDocument) => `BOL-${doc.orderNumber}.pdf`;
