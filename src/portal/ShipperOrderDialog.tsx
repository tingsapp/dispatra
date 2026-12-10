import { useRef, useState } from 'react';
import { Dialog, DialogFooter, DialogHeader } from '../components/ui/Dialog';
import { Button } from '../components/ui/button';
import { companyRateRows } from '../lib/companyTax';
import { OrderPricingForm } from '../components/pricing/OrderPricingForm';
import { PriceBreakdown } from '../components/pricing/PriceBreakdown';
import { useOrderPreview } from '../components/orders/useOrderPreview';
import { useEntityDialog } from '../components/entities/useEntityDialog';
import { operations, type Order, type ShipperDraft } from '../operations/api';
import { inputToShipperBooking, inputToDraftShipment } from '../operations/orderAdapters';
import { validateBookingSchedule } from '../lib/organizationWorkflows';
import { closedReason } from '../lib/operatingCalendar';
import { bookingInstant } from '../operations/time';
import type { PricingContext } from '../lib/pricingEngine';
import type { PricingOrderInput } from '../types/pricing';
import { bookedService, isSameDay, readyNowIfUnscheduled } from '../lib/serviceWindow';

type BookingDriver = { id: string; name: string };

/** The order form for the signed-in shipper: no shipper, rate card choice, assignment, internal notes or field hints.
 *  Their own rate card prices the order and is named in the live estimate. */
export function ShipperOrderDialog({ slug, ctx, initial, editing, drivers, rateCardName, onClose, onSaved, draft, onDraftSubmitted }: {
  slug: string; ctx: PricingContext; initial: PricingOrderInput; editing?: Order; drivers: BookingDriver[]; rateCardName: string | null;
  draft?: ShipperDraft; onDraftSubmitted?: () => void;
  onClose: () => void; onSaved: (order: Order, created: boolean) => void;
}) {
  const pendingDraft = useRef<{ payload: string; key: string } | null>(null);
  const [input, setInput] = useState(initial);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const timeZone = ctx.billing.general.timeZone;
  const snapshot = useOrderPreview({ slug, input, ctx, enabled: true, toBooking: value => inputToShipperBooking(readyNowIfUnscheduled(value, ctx.catalogue.services), timeZone), rateCardName });
  const close = () => { if (!busy) onClose(); };
  const instructionStop = [...input.stops].reverse().find(stop => stop.type === 'DROPOFF');
  const serviceExtras = input.requiredDriverId ? <div>
      <span className="app-label">Assigned driver</span>
      <p className="text-sm text-slate-700">{input.requiredDriverName ?? drivers.find(d => d.id === input.requiredDriverId)?.name ?? 'Saved driver (unavailable)'}</p>
    </div> : undefined;
  useEntityDialog(true, close);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setErrors([]); setBusy(true);
    // A service without a time window books an order with no pickup time as ready now.
    const booked = readyNowIfUnscheduled(input, ctx.catalogue.services);
    try {
      if (!draft && !booked.loadSize) throw new Error('Choose a load size.');
      if (!editing) { const scheduleErrors = validateBookingSchedule(booked, timeZone); if (scheduleErrors.length) throw new Error(scheduleErrors.join(' ')); }
      const zone = timeZone ?? 'America/Vancouver';
      // A Same-Day pickup time is a suggestion, so only its day must be open.
      const sameDay = isSameDay(bookedService(booked, ctx.catalogue.services));
      const closed = booked.scheduledAt && (!editing || bookingInstant(booked.scheduledAt, zone) !== new Date(editing.scheduled_at).toISOString()) && closedReason(booked.scheduledAt, zone, ctx.billing.general.workHours, ctx.billing.general.holidays, sameDay);
      if (closed) throw new Error(`${closed} Choose a pickup ${sameDay ? 'day' : 'time'} when we're open.`);
      const booking = inputToShipperBooking(booked, timeZone);
      if (draft) {
        const shipment = inputToDraftShipment(booked, timeZone);
        const payload = JSON.stringify(shipment);
        if (pendingDraft.current?.payload !== payload) pendingDraft.current = { payload, key: crypto.randomUUID() };
        await operations.submitShipperDraft(slug, draft, shipment, pendingDraft.current.key);
        onDraftSubmitted?.(); return;
      }
      const saved = editing ? await operations.updateOrder(slug, editing, booking) : await operations.createOrder(slug, booking);
      onSaved(saved, !editing);
    } catch (error) { setErrors([error instanceof Error ? error.message : 'Could not save order.']); }
    finally { setBusy(false); }
  };
  return <Dialog size="xl" onClose={close}>
    <DialogHeader onClose={close} title={editing ? 'Edit Order' : 'New Order'} />
    <form id="shipper-order-form" onSubmit={submit} className="app-dialog-body bg-slate-50 pt-5">
      <fieldset disabled={busy} className="min-w-0"><div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-5 text-xs">
          {!!errors.length && <p role="alert" className="text-xs text-rose-700">{errors.join(' ')}</p>}
          <OrderPricingForm customerMode="self" showVehicleSelection loadSizes={!draft} suggestVehicle={!editing && !draft} showStopAddresses futureOnly={!editing} outsideHours="block" value={input} onChange={setInput} ctx={ctx} snapshot={snapshot} serviceExtras={serviceExtras} />
          <div>
            <label className="app-label" htmlFor="shipper-order-instructions">Delivery instructions (optional)</label>
            <textarea id="shipper-order-instructions" className="app-input w-full" rows={3} maxLength={2000} value={instructionStop?.instructions ?? ''} onChange={event => setInput({ ...input, stops: input.stops.map(stop => stop.id === instructionStop?.id ? { ...stop, instructions: event.target.value } : stop) })} />
          </div>
        </div>
        <div className="lg:col-span-5 lg:sticky lg:top-0">
          <PriceBreakdown snapshot={snapshot} title="Live estimate" showMargin={false} showPricingDetail={false} rateRows={companyRateRows(ctx.billing)} />
        </div>
      </div>
      </fieldset>
    </form>
    <DialogFooter>
      <Button type="button" variant="outline" disabled={busy} onClick={close}>Cancel</Button>
      <Button loading={busy} type="submit" form="shipper-order-form" disabled={busy}>{busy ? 'Saving…' : draft ? 'Send details to dispatcher' : editing ? 'Save Order' : 'Create Order'}</Button>
    </DialogFooter>
  </Dialog>;
}
