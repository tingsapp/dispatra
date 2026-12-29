import type { ReactNode } from 'react';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Circle, Handshake, Mail, MapPin, Phone, Receipt, Truck } from 'lucide-react';
import { allOperations, operations } from '../operations/api';
import { api } from '../portal/api';
import { companySettingsKey } from '../portal/WorkspaceAccount';
import { dateTime } from '../lib/dateTimeFormat';
import { formatPhone } from '../lib/phone';
import { cad } from './InvoicesPage';
import { Chip } from './ui';
import type { PricingContext } from '../lib/pricingEngine';
import type { Job } from '../types';

const KM_PER_MI = 1.609344;
type PaperKey = 'rate_con' | 'bol' | 'pod';
const PAPERS: { key: PaperKey; name: string; help: string }[] = [
  { key: 'rate_con', name: 'Rate con', help: 'Signed before the truck rolls.' },
  { key: 'bol', name: 'BOL', help: 'Signed by the shipper at pickup.' },
  { key: 'pod', name: 'POD', help: 'Signed by the receiver; the broker pays on it.' },
];

/** Road length of a route preview, in km (sum of its segments). */
export function pathKm(points: number[][]) {
  let total = 0;
  for (let at = 1; at < points.length; at++) {
    const [[aLat, aLng], [bLat, bLng]] = [points[at - 1], points[at]];
    const rad = Math.PI / 180, dLat = (bLat - aLat) * rad, dLng = (bLng - aLng) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
    total += 12_742 * Math.asin(Math.sqrt(h));
  }
  return total;
}

function Card({ title, icon: Icon, children, aside }: { title: string; icon: typeof Truck; children: ReactNode; aside?: ReactNode }) {
  return <section aria-label={title} className="rounded-xl border border-slate-200 p-5">
    <h4 className="app-section-title mb-3 flex items-center gap-1.5"><Icon className="h-3.5 w-3.5" aria-hidden="true" />{title}{aside && <span className="ml-auto font-normal">{aside}</span>}</h4>
    {children}
  </section>;
}
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return <div><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-0.5 text-sm text-slate-900 break-words">{children || '—'}</dd></div>;
}

/** A freight load's details: broker, lane, equipment, papers and money, with the dispatch block between. */
export function FreightLoadSections({ slug, job, ctx, dispatch }: { slug: string; job: Job; ctx: PricingContext; dispatch: ReactNode }) {
  const cache = useQueryClient();
  const zone = ctx.billing.general.timeZone;
  const unit = ctx.billing.general.distanceUnit === 'mi' ? 'mi' : 'km';
  const broker = job.broker!;
  const facts = job.bookingFacts;
  const stops = job.pricingInput?.stops ?? [];
  const pickup = stops.find(stop => stop.type === 'PICKUP'), drop = [...stops].reverse().find(stop => stop.type === 'DROPOFF');
  const equipment = ctx.catalogue.vehicles.find(row => row.id === (facts?.vehicle_type_id ?? job.pricingInput?.vehicleId))?.name;
  const weightKg = facts?.items[0]?.weight_kg != null ? Number(facts.items[0].weight_kg) : null;
  const rate = facts?.imported_total != null ? Number(facts.imported_total) : job.pricing?.total ?? null;

  const carriers = useQuery({ queryKey: ['operations', slug, 'shippers'], queryFn: () => allOperations.shippers(slug) });
  const company = useQuery({ queryKey: companySettingsKey(slug), queryFn: () => api.companySettings(slug) });
  const road = useQuery({ queryKey: ['operations', slug, 'road-path', job.id, job.version], queryFn: () => operations.orderRoadPath(slug, job.id), retry: false, staleTime: 600_000, refetchOnWindowFocus: false });
  const carrier = carriers.data?.find(row => row.id === job.customerId);
  const ownFee = carrier?.freight?.fee_percent, standardFee = company.data?.data.dispatch_fee_percent;
  const feePercent = ownFee != null ? Number(ownFee) : standardFee != null ? Number(standardFee) : null;
  const fee = rate != null && feePercent != null ? Math.round(rate * feePercent) / 100 : null;
  const km = road.data?.points?.length ? pathKm(road.data.points) : null;
  const distance = km != null ? (unit === 'mi' ? km / KM_PER_MI : km) : null;
  const perUnit = rate != null && distance ? rate / distance : null;
  const lowestPerUnit = carrier?.freight?.min_rate_per_km != null ? Number(carrier.freight.min_rate_per_km) * (unit === 'mi' ? KM_PER_MI : 1) : null;
  const below = perUnit != null && lowestPerUnit != null && perUnit < lowestPerUnit;

  const [busy, setBusy] = useState<PaperKey | null>(null);
  const [paperError, setPaperError] = useState('');
  const toggle = async (key: PaperKey, received: boolean) => {
    setBusy(key); setPaperError('');
    try {
      await operations.markPaper(slug, { id: job.id, version: job.version ?? 1 }, key, received);
      await cache.invalidateQueries({ queryKey: ['operations', slug, 'orders'] });
    } catch (error) { setPaperError(error instanceof Error ? error.message : 'Could not update the paper.'); }
    finally { setBusy(null); }
  };
  const stopTime = (stop: typeof pickup, prefix: string) => {
    if (!stop) return '';
    const start = stop.windowStart, end = stop.windowEnd;
    if (start && end && start !== end) return `${dateTime(start, zone)} – ${dateTime(end, zone)}`;
    return start || end ? `${prefix}${dateTime(start || end, zone)}` : '';
  };

  return <div className="space-y-5">
    <Card title="Broker" icon={Handshake}>
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-3">
        <Fact label="Broker">{broker.name}</Fact>
        <Fact label="Broker’s load number">{job.bookingFacts?.external_reference}</Fact>
        <Fact label="Contact">{broker.contact}</Fact>
        <Fact label="Phone">{broker.phone && <a className="inline-flex items-center gap-1 text-app-accent hover:underline" href={`tel:${broker.phone}`}><Phone className="h-3.5 w-3.5" aria-hidden="true" />{formatPhone(broker.phone)}</a>}</Fact>
        <Fact label="Email">{broker.email && <a className="inline-flex items-center gap-1 text-app-accent hover:underline" href={`mailto:${broker.email}`}><Mail className="h-3.5 w-3.5" aria-hidden="true" />{broker.email}</a>}</Fact>
      </dl>
    </Card>

    <Card title="Lane" icon={MapPin} aside={distance != null ? <span className="text-xs text-slate-500">{Math.round(distance).toLocaleString('en-CA')} {unit} by road</span> : road.isPending ? <span className="text-xs text-slate-400">Measuring…</span> : null}>
      <ol className="space-y-3">
        {[{ stop: pickup, label: 'Pickup', time: stopTime(pickup, ''), tone: 'bg-emerald-500' }, { stop: drop, label: 'Delivery', time: stopTime(drop, 'By '), tone: 'bg-blue-500' }].map(({ stop, label, time, tone }) => stop && <li key={label} className="flex gap-3">
          <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${tone}`} aria-hidden="true" />
          <div className="min-w-0"><div className="text-xs text-slate-500">{label}</div><div className="font-medium text-slate-900">{stop.normalizedAddress || (label === 'Pickup' ? job.pickupAddress : job.dropoffAddress)}</div>
            {time && <div className="text-sm text-slate-600">{time}</div>}
            {(stop.contactName || stop.contactPhone) && <div className="text-xs text-slate-500">{[stop.contactName, stop.contactPhone && formatPhone(stop.contactPhone)].filter(Boolean).join(' · ')}</div>}</div>
        </li>)}
      </ol>
      <dl className="mt-4 grid gap-x-6 gap-y-3 border-t border-slate-100 pt-4 sm:grid-cols-3">
        <Fact label="Equipment">{equipment}</Fact>
        <Fact label="Weight">{weightKg != null ? `${weightKg.toLocaleString('en-CA')} kg · ${Math.round(weightKg * 2.20462).toLocaleString('en-CA')} lb` : null}</Fact>
      </dl>
    </Card>

    <Card title="Papers" icon={Receipt}>
      <ul className="divide-y divide-slate-100">
        {PAPERS.map(({ key, name, help }) => {
          const at = job.papers?.[key];
          return <li key={key} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
            {at ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" /> : <Circle className="h-4 w-4 shrink-0 text-slate-300" aria-hidden="true" />}
            <div className="min-w-0 flex-1"><div className="font-medium text-slate-900">{name}</div><div className="text-xs text-slate-500">{at ? `Received ${dateTime(at, zone)}` : help}</div></div>
            <button type="button" disabled={!!busy} onClick={() => { void toggle(key, !at); }} className={`rounded-lg border px-2.5 py-1 text-xs font-medium disabled:opacity-50 ${at ? 'border-slate-200 text-slate-600 hover:bg-slate-50' : 'border-slate-300 text-slate-900 hover:bg-slate-50'}`}
              aria-label={at ? `Mark ${name} not received` : `Mark ${name} received`}>{busy === key ? 'Saving…' : at ? 'Undo' : 'Mark received'}</button>
          </li>;
        })}
      </ul>
      {paperError && <p role="alert" className="mt-2 text-xs text-rose-700">{paperError}</p>}
    </Card>

    {dispatch}

    <Card title="Money" icon={Receipt} aside={below ? <Chip tone="amber">Below carrier’s lowest rate</Chip> : null}>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
        <Fact label="Agreed rate">{rate != null ? cad(rate) : null}</Fact>
        <Fact label={`Rate per ${unit}`}>{perUnit != null ? `${cad(perUnit)}` : road.isPending ? '…' : null}{lowestPerUnit != null && <span className="block text-xs text-slate-500">Carrier’s lowest {cad(lowestPerUnit)}</span>}</Fact>
        <Fact label="Dispatch fee">{fee != null ? <>{cad(fee)}<span className="block text-xs text-slate-500">{feePercent} %{ownFee != null ? ' (this carrier)' : ''}</span></> : <span className="text-amber-700">Set your fee in Settings</span>}</Fact>
        <Fact label="Carrier keeps">{rate != null && fee != null ? cad(rate - fee) : null}</Fact>
      </dl>
      <p className="mt-3 text-xs text-slate-500">The broker pays the carrier the agreed rate. Your fee goes on the carrier’s weekly invoice once the load is delivered.</p>
    </Card>
  </div>;
}
