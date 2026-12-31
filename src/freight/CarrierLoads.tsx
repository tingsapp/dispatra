import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart2, ClipboardList, DollarSign, FileText, Phone, ReceiptText, Truck } from 'lucide-react';
import { allOperations, operations, type FeeInvoice } from '../operations/api';
import { ListSummary } from '../components/layout/ListSummary';
import { SearchInput } from '../components/ui/SearchInput';
import { Select } from '../components/ui/Select';
import { formatPhone } from '../lib/phone';
import { CarrierDocumentsTab } from './CarrierDocuments';
import { perUnit } from './CarrierForm';
import { cad } from './InvoicesPage';
import { Chip, Row, Table, Tabs } from './ui';

/** The carrier portal's own loads, money and papers, read from the signed-in carrier's API views. */
type Stop = { id: string; kind: string; address: { text: string; city?: string | null; province?: string | null }; window_start?: string | null; window_end?: string | null };
type Facts = { stops?: Stop[]; broker?: { name?: string; contact?: string; phone?: string; email?: string } | null; external_reference?: string | null;
  imported_total?: string | null; papers?: { rate_con?: string | null; bol?: string | null; pod?: string | null } | null };
export type CarrierOrder = { id: string; number: string; status: string; scheduled_at?: string | null; completed_at?: string | null; booking?: { outcome?: string } | null; facts: Facts };

const KM_PER_MI = 1.609344;
const city = (stop?: Stop) => stop ? stop.address.city ? [stop.address.city, stop.address.province].filter(Boolean).join(', ') : stop.address.text.split(',')[0] : '—';
const pickupOf = (order: CarrierOrder) => order.facts.stops?.find(stop => stop.kind === 'PICKUP');
const dropOf = (order: CarrierOrder) => [...(order.facts.stops ?? [])].reverse().find(stop => stop.kind === 'DROPOFF');
export const lane = (order: CarrierOrder) => `${city(pickupOf(order))} → ${city(dropOf(order))}`;
export const when = (iso: string | null | undefined, timeZone: string) => iso ? new Date(iso).toLocaleString('en-CA', { timeZone, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : '';
const pickupTime = (stop: Stop | undefined, timeZone: string) => stop?.window_start ? when(stop.window_start, timeZone) : stop?.window_end ? `by ${when(stop.window_end, timeZone)}` : 'Time not set';
const deliveryTime = (stop: Stop | undefined, timeZone: string) => stop?.window_end ? `by ${when(stop.window_end, timeZone)}` : stop?.window_start ? when(stop.window_start, timeZone) : 'Time not set';

/** Planned times for the shared stops list, used until the driver is on the way. */
export const plannedTimes = (order: CarrierOrder, timeZone: string): Record<string, string> => Object.fromEntries((order.facts.stops ?? []).map(stop =>
  [stop.id, stop.kind === 'PICKUP' ? `Pickup ${pickupTime(stop, timeZone)}` : `Delivery ${deliveryTime(stop, timeZone)}`]));

export function loadStatus(order: CarrierOrder): { label: string; tone: 'grey' | 'amber' | 'blue' | 'green' | 'red' } {
  if (order.status === 'CANCELLED') return { label: 'Cancelled', tone: 'grey' };
  if (order.status === 'COMPLETED') return order.booking?.outcome === 'NOT_DELIVERED' ? { label: 'Not delivered', tone: 'red' } : { label: 'Delivered', tone: 'green' };
  if (order.status === 'IN_PROGRESS') return { label: 'On the road', tone: 'blue' };
  if (order.status === 'ASSIGNED') return { label: 'Driver assigned', tone: 'blue' };
  return { label: 'Needs a driver', tone: 'amber' };
}

/** Agreed rate, the carrier's dispatch fee and what it keeps. */
export function loadMoney(order: CarrierOrder, feePercent: string | number | null | undefined) {
  const rate = order.facts.imported_total != null ? Number(order.facts.imported_total) : null;
  const fee = rate != null && feePercent != null ? Math.round(rate * Number(feePercent)) / 100 : null;
  return { rate, fee, keep: rate != null && fee != null ? rate - fee : null };
}

const usePreferences = (slug: string) => useQuery({ queryKey: ['booking-preferences', slug], queryFn: () => operations.bookingPreferences(slug) });
const useOrders = (slug: string) => useQuery({ queryKey: ['shipper-orders', slug], queryFn: async () => (await allOperations.orders(slug)) as unknown as CarrierOrder[] });
const freight = (orders: CarrierOrder[] | undefined) => (orders ?? []).filter(order => order.facts.broker);

/** The Home panel's load block: lane, broker and the money on it. */
export function CarrierLoadFacts({ order, feePercent }: { order: CarrierOrder; feePercent?: string | null }) {
  const money = loadMoney(order, feePercent);
  const broker = order.facts.broker;
  return <div className="space-y-1 rounded-xl bg-[var(--app-soft-surface)] p-3 text-sm">
    <p className="font-medium text-slate-900">{lane(order)}</p>
    {broker?.name && <p className="text-slate-600">{broker.name}{order.facts.external_reference ? ` · load # ${order.facts.external_reference}` : ''}</p>}
    {money.rate != null && <p className="text-slate-600">{cad(money.rate)}{money.fee != null && <> · fee {cad(money.fee)} · <span className="font-medium text-slate-900">you keep {cad(money.keep)}</span></>}</p>}
  </div>;
}

/** New loads booked for the carrier that still need a driver: the first thing on Home. */
export function CarrierNewLoads({ orders, selectedId, timeZone, onSelect }: { orders: CarrierOrder[]; selectedId?: string; timeZone: string; onSelect: (id: string) => void }) {
  const open = orders.filter(order => order.facts.broker && order.status === 'NEW');
  if (!open.length) return null;
  return <section aria-label="New loads" className="mb-4 space-y-2">
    <p className="app-label">New loads · need a driver</p>
    <ul className="space-y-1.5">{open.map(order => <li key={order.id}>
      <button type="button" onClick={() => onSelect(order.id)} aria-current={order.id === selectedId ? 'true' : undefined}
        className={`w-full rounded-lg border px-3 py-2 text-left text-sm hover:border-slate-300 ${order.id === selectedId ? 'border-slate-400 bg-slate-50' : 'border-app-border bg-white'}`}>
        <span className="font-medium text-slate-900">{lane(order)}</span>
        <span className="block text-xs text-slate-500">{order.number} · pickup {pickupTime(pickupOf(order), timeZone)}{order.facts.imported_total ? ` · ${cad(order.facts.imported_total)}` : ''}</span>
      </button></li>)}</ul>
    <p className="text-xs text-slate-500">Tell your dispatcher in Chat which driver takes each load.</p>
  </section>;
}

const STATUSES = ['All loads', 'Needs a driver', 'Driver assigned', 'On the road', 'Delivered', 'Not delivered', 'Cancelled'];
const papersText = (order: CarrierOrder) => {
  const papers = order.facts.papers ?? {};
  const missing = [!papers.rate_con && 'rate con', order.status !== 'NEW' && order.status !== 'ASSIGNED' && !papers.bol && 'BOL', order.status === 'COMPLETED' && !papers.pod && 'POD'].filter(Boolean);
  return missing.length ? <span className="text-amber-700">Missing {missing.join(', ')}</span> : <span className="text-slate-500">All in</span>;
};

export function CarrierLoadsPage({ slug, onOpen }: { slug: string; onOpen: (id: string) => void }) {
  const orders = useOrders(slug); const preferences = usePreferences(slug);
  const [query, setQuery] = useState(''); const [status, setStatus] = useState(STATUSES[0]);
  const timeZone = preferences.data?.time_zone ?? 'America/Vancouver';
  const fee = preferences.data?.dispatch_fee_percent;
  const all = freight(orders.data);
  const term = query.trim().toLowerCase();
  const rows = all.filter(order => (status === STATUSES[0] || loadStatus(order).label === status)
    && (!term || [order.number, lane(order), order.facts.broker?.name, order.facts.external_reference].some(value => value?.toLowerCase().includes(term))))
    .sort((a, b) => (b.facts.stops?.[0]?.window_start ?? b.scheduled_at ?? '').localeCompare(a.facts.stops?.[0]?.window_start ?? a.scheduled_at ?? ''));
  const active = all.filter(order => ['NEW', 'ASSIGNED', 'IN_PROGRESS'].includes(order.status));
  return <div className="space-y-4">
    <ListSummary label="Loads" items={[{ label: 'In progress', value: active.length, icon: Truck }, { label: 'Need a driver', value: all.filter(order => order.status === 'NEW').length, icon: ClipboardList },
      { label: 'Delivered', value: all.filter(order => order.status === 'COMPLETED').length, icon: FileText }]} />
    <div className="app-list-toolbar flex flex-wrap items-center gap-2">
      <div className="min-w-56 flex-1"><SearchInput className="app-list-search" value={query} onChange={setQuery} placeholder="Search load, lane or broker…" aria-label="Search loads" /></div>
      <div className="w-48"><Select aria-label="Load status" value={status} onValueChange={setStatus} options={STATUSES.map(value => ({ value, label: value }))} /></div>
    </div>
    {orders.isPending ? <p role="status" className="text-sm text-app-muted">Loading loads…</p>
      : orders.isError ? <p role="alert" className="text-sm text-rose-700">Could not load your loads. <button type="button" className="underline" onClick={() => void orders.refetch()}>Try again</button></p>
      : !all.length ? <p className="px-4 py-12 text-center text-sm text-app-muted">No loads yet. Loads your dispatcher books for you appear here.</p>
      : !rows.length ? <p className="px-4 py-12 text-center text-sm text-app-muted">No loads match this search.</p>
      : <Table label="Loads" head={['Load', 'Lane', 'Pickup', 'Delivery', 'Rate', 'You keep', 'Papers', 'Status']} rows={rows.map(order => {
        const money = loadMoney(order, fee); const state = loadStatus(order);
        return [<button type="button" className="font-medium hover:underline" onClick={() => onOpen(order.id)}>{order.number}</button>,
          <>{lane(order)}<div className="text-xs text-slate-500">{order.facts.broker?.name}{order.facts.external_reference ? ` · # ${order.facts.external_reference}` : ''}</div></>,
          pickupTime(pickupOf(order), timeZone), deliveryTime(dropOf(order), timeZone), cad(money.rate), cad(money.keep), papersText(order), <Chip tone={state.tone}>{state.label}</Chip>];
      })} />}
  </div>;
}

const weekLabel = (row: FeeInvoice) => {
  const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-CA', { timeZone: 'UTC', month: 'short', day: 'numeric' });
  return `${day(row.week_start)} – ${day(row.week_end)}`;
};
const invoiceStatus = (row: FeeInvoice) => row.status === 'PAID' ? <Chip tone="green">Paid</Chip> : row.status === 'SENT' ? (row.overdue ? <Chip tone="red">Overdue</Chip> : <Chip tone="amber">Due {row.due_on ? new Date(`${row.due_on}T12:00:00Z`).toLocaleDateString('en-CA', { timeZone: 'UTC', month: 'short', day: 'numeric' }) : ''}</Chip>)
  : row.status === 'OPEN' ? <Chip tone="blue">This week</Chip> : <Chip>Not billed yet</Chip>;
const useInvoices = (slug: string) => useQuery({ queryKey: ['carrier-own-invoices', slug], queryFn: () => operations.ownFeeInvoices(slug) });

/** What the carrier earned, week by week, from its delivered loads. */
export function CarrierEarnings({ slug }: { slug: string }) {
  const invoices = useInvoices(slug);
  const weeks = invoices.data ?? [];
  const current = weeks[0];
  const keep = (row: FeeInvoice) => row.fee != null ? Number(row.gross) - Number(row.fee) : null;
  return <div className="space-y-4">
    <ListSummary label="Latest week" items={[{ label: 'Gross', value: cad(current?.gross ?? 0), icon: BarChart2 }, { label: 'Loads', value: current?.loads.length ?? 0, icon: Truck },
      { label: 'Dispatch fee', value: cad(current?.fee ?? null), icon: ReceiptText }, { label: 'You keep', value: cad(current ? keep(current) : 0), icon: DollarSign }]} />
    {invoices.isPending ? <p role="status" className="text-sm text-app-muted">Loading earnings…</p>
      : invoices.isError ? <p role="alert" className="text-sm text-rose-700">Could not load earnings. <button type="button" className="underline" onClick={() => void invoices.refetch()}>Try again</button></p>
      : !weeks.length ? <p className="px-4 py-12 text-center text-sm text-app-muted">No delivered loads yet. Each week's earnings appear here once a load is delivered.</p>
      : <Table label="Earnings by week" head={['Week', 'Loads', 'Gross', 'Dispatch fee', 'You keep']} rows={weeks.map(row => [weekLabel(row), row.loads.length, cad(row.gross),
        row.fee != null ? `${cad(row.fee)} (${Number(row.fee_percent)} %)` : '—', <span className="font-medium">{cad(keep(row))}</span>])} />}
  </div>;
}

/** The weekly dispatch fee invoices Dispatra sends the carrier. */
export function CarrierBilling({ slug }: { slug: string }) {
  const invoices = useInvoices(slug);
  const rows = invoices.data ?? [];
  const owed = rows.filter(row => row.status === 'SENT').reduce((sum, row) => sum + Number(row.total ?? 0), 0);
  return <div className="space-y-4">
    <ListSummary label="Billing" items={[{ label: 'Owed now', value: cad(owed), icon: ReceiptText }, { label: 'Overdue', value: rows.filter(row => row.overdue).length, icon: FileText }]} />
    <p className="text-sm text-app-muted">Each week's dispatch fee is invoiced by email after the week ends. Pay it by the due date shown.</p>
    {invoices.isPending ? <p role="status" className="text-sm text-app-muted">Loading invoices…</p>
      : invoices.isError ? <p role="alert" className="text-sm text-rose-700">Could not load invoices. <button type="button" className="underline" onClick={() => void invoices.refetch()}>Try again</button></p>
      : !rows.length ? <p className="px-4 py-12 text-center text-sm text-app-muted">No invoices yet.</p>
      : <Table label="Dispatch invoices" head={['Invoice', 'Week', 'Loads', 'Fee', 'Tax', 'Total', 'Status']} rows={rows.map(row => [row.number ?? '—', weekLabel(row), row.loads.length,
        cad(row.fee), cad(row.tax), <span className="font-medium">{cad(row.total)}</span>, invoiceStatus(row)])} />}
  </div>;
}

/** The carrier's own file, read-only (the dispatcher edits it), and its papers. */
export function CarrierSettings({ slug }: { slug: string }) {
  const [tab, setTab] = useState(() => new URLSearchParams(location.search).get('tab') === 'documents' ? 'Documents' : 'Company');
  const profile = useQuery({ queryKey: ['shipper-profile', slug], queryFn: () => operations.ownShipper(slug) });
  const preferences = usePreferences(slug);
  const carrier = profile.data;
  const unit = preferences.data?.distance_unit === 'mi' ? 'mi' : 'km';
  const file = carrier?.freight;
  const rate = (perKm?: string | null) => perKm ? `${cad(perUnit(perKm, unit))} per ${unit}` : '—';
  const deadhead = file?.max_deadhead_km != null ? `${Math.round(unit === 'mi' ? file.max_deadhead_km / KM_PER_MI : file.max_deadhead_km)} ${unit}` : '—';
  if (profile.isPending) return <p role="status" className="text-sm text-app-muted">Loading…</p>;
  if (!carrier) return <p role="alert" className="text-sm text-rose-700">Could not load your company. <button type="button" className="underline" onClick={() => void profile.refetch()}>Try again</button></p>;
  return <div className="space-y-4">
    <Tabs label="Settings" value={tab} options={['Company', 'Documents']} onChange={setTab} />
    {tab === 'Company' && <>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="app-detail-panel"><h2 className="app-section-title mb-2">Company</h2>
          <Row label="Company">{carrier.name}</Row><Row label="Contact">{file?.contact_name || '—'}</Row>
          <Row label="Phone">{carrier.phone ? <a className="inline-flex items-center gap-1 hover:underline" href={`tel:${carrier.phone}`}><Phone className="h-3 w-3" aria-hidden="true" />{formatPhone(carrier.phone)}</a> : '—'}</Row>
          <Row label="Email">{carrier.email || '—'}</Row></section>
        <section className="app-detail-panel"><h2 className="app-section-title mb-2">Authority and factoring</h2>
          <Row label="US DOT">{file?.dot_number || '—'}</Row><Row label="MC">{file?.mc_number || '—'}</Row><Row label="NSC / CVOR">{file?.nsc_number || '—'}</Row>
          <Row label="Factoring">{file?.factoring_company || 'None'}</Row></section>
        <section className="app-detail-panel"><h2 className="app-section-title mb-2">Dispatch fee</h2>
          <Row label="Fee">{preferences.data?.dispatch_fee_percent != null ? `${Number(preferences.data.dispatch_fee_percent)} % of each load's rate` : '—'}</Row>
          <Row label="Billed">Weekly, under Billing</Row></section>
        <section className="app-detail-panel"><h2 className="app-section-title mb-2">Rates</h2>
          <Row label={`Cost per ${unit}`}>{rate(file?.cost_per_km)}</Row><Row label={`Lowest rate per ${unit}`}>{rate(file?.min_rate_per_km)}</Row>
          <Row label={`Most empty ${unit === 'mi' ? 'miles' : 'km'} to pickup`}>{deadhead}</Row>
          <Row label="Lanes">{file?.lanes?.length ? file.lanes.map(item => `${item.origin} → ${item.destination}`).join(' · ') : '—'}</Row></section>
      </div>
      <p className="text-sm text-app-muted">To change these, message your dispatcher in Chat.</p>
    </>}
    {tab === 'Documents' && <CarrierDocumentsTab slug={slug} carrierId={carrier.id} own />}
  </div>;
}

/** How working with a Dispatra dispatcher goes, as V1 actually works. */
export function CarrierHelp() {
  return <section className="app-detail-panel"><h2 className="app-section-title mb-2">How it works</h2>
    <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-700">
      <li>Keep your papers current under Settings → Documents. Brokers ask for them before booking.</li>
      <li>Your dispatcher finds loads that fit your trucks and books them with the broker. New loads show first on Home.</li>
      <li>Tell your dispatcher in Chat which driver takes each load.</li>
      <li>Send the rate con, BOL and POD to your dispatcher. Loads shows which ones are still missing.</li>
      <li>The broker pays you, or your factoring company. Dispatra invoices its dispatch fee once a week under Billing.</li>
    </ol></section>;
}
