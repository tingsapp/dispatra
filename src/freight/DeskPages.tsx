import { formatPhone } from '../lib/phone';
import { useState, type ReactNode } from 'react';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { allOperations, operations, type FeeInvoice, type Shipper } from '../operations/api';
import { api } from '../portal/api';
import { companySettingsKey } from '../portal/WorkspaceAccount';
import { cad, invoiceStatus, InvoiceRowAction, useFeeInvoiceActions, weekLabel } from './InvoicesPage';
import { loadRate } from './LoadDetails';
import { loadLane } from './brokers';
import { dateTime } from '../lib/dateTimeFormat';
import { OrderStatusBadge } from '../components/orders/OrderStatusBadge';
import { CarrierDocumentsTab, documentSummary, useCarrierDocuments } from './CarrierDocuments';
import { perUnit } from './CarrierForm';
import { confirmDialog } from '../components/ui/ConfirmDialog';
import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/button';
import { companySlugForCurrentPath } from '../lib/pageRoutes';
import type { Customer } from '../lib/customerStorage';
import type { Job } from '../types';
import { CarrierDrivers, CarrierTrucks, useCarrierFleetRows } from './CarrierFleet';
import { Chip, Row, Table, Tabs } from './ui';

/** Desk pages for the freight dispatcher: trucks, drivers and the carrier file, all on live data. */

function Page({ title, description, actions, children }: { title: string; description: string; actions?: ReactNode; children: ReactNode }) {
  return <div className="app-page app-list-page flex h-full w-full flex-col overflow-hidden">
    <PageHeader title={title} description={description} actions={actions} />
    <div className="page-content flex-1 space-y-6 overflow-y-auto py-6">{children}</div>
  </div>;
}


export function DeskTrucks({ jobs }: { jobs: Job[] }) {
  const slug = companySlugForCurrentPath()!;
  const [adding, setAdding] = useState(false);
  return <Page title="Trucks" description="Every truck across your carriers: who drives it, and whether it is free or on a load." actions={<Button type="button" onClick={() => setAdding(true)}><Plus /> Add truck</Button>}>
    <CarrierTrucks slug={slug} scope={{ kind: 'desk' }} adding={adding} onDone={() => setAdding(false)} jobs={jobs} />
  </Page>;
}

export function DeskDrivers() {
  const slug = companySlugForCurrentPath()!;
  const [adding, setAdding] = useState(false);
  return <Page title="Drivers" description="Every driver, the carrier they drive for, and their truck." actions={<Button type="button" onClick={() => setAdding(true)}><Plus /> Add driver</Button>}>
    <CarrierDrivers slug={slug} scope={{ kind: 'desk' }} adding={adding} onDone={() => setAdding(false)} />
  </Page>;
}


const TABS = ['Overview', 'Documents', 'Trucks', 'Drivers', 'Loads', 'Rates', 'Invoices'];

/** One number in a flat key-numbers strip (`app-list-summary`); a clickable one opens its tab. */
const Stat = ({ label, value, onClick }: { label: string; value: ReactNode; onClick?: () => void }) =>
  <div><dt>{label}</dt><dd>{onClick ? <button type="button" onClick={onClick} className="text-left hover:underline">{value}</button> : value}</dd></div>;

export function CarrierFile({ carrier, jobs, onBack, onEdit, onOpenLoad }: { carrier: Customer; jobs: Job[]; onBack: () => void; onEdit: () => void; onOpenLoad: (job: Job) => void }) {
  const slug = companySlugForCurrentPath()!;
  const client = useQueryClient();
  const [tab, setTab] = useState('Overview');
  const [adding, setAdding] = useState(false);
  const fleet = useCarrierFleetRows(slug, carrier.id);
  const records = useQuery({ queryKey: ['operations', slug, 'shippers'], queryFn: () => allOperations.shippers(slug) });
  const invoiceQuery = useQuery({ queryKey: ['operations', slug, 'fee-invoices'], queryFn: () => operations.feeInvoices(slug) });
  const company = useQuery({ queryKey: companySettingsKey(slug), queryFn: () => api.companySettings(slug) });
  const invoices = (invoiceQuery.data ?? []).filter(row => row.carrier_id === carrier.id);
  const issued = invoices.filter(row => row.status === 'SENT' || row.status === 'PAID');
  const owed = issued.filter(row => row.status === 'SENT').reduce((sum, row) => sum + Number(row.total ?? 0), 0);
  const terms = company.data?.data;
  const documents = useCarrierDocuments(slug, carrier.id);
  const papers = documentSummary(documents.data ?? []);
  const record = (records.data as Shipper[] | undefined)?.find(row => row.id === carrier.id);
  const profile = record?.freight;
  const unit = terms?.distance_unit === 'mi' ? 'mi' : 'km';
  const rate = (perKm?: string | null) => perKm == null ? '—' : `$${Number(perUnit(perKm, unit)).toFixed(2)} per ${unit}`;
  // Older carriers without their own fee still charge the company's former standard fee until edited.
  const fee = profile?.fee_percent != null ? `${Number(profile.fee_percent)} %` : terms?.dispatch_fee_percent != null ? `${Number(terms.dispatch_fee_percent)} % (former standard fee)` : null;
  const invoiceActions = useFeeInvoiceActions(slug);
  const loads = jobs.filter(job => job.customerId === carrier.id);
  const sortedLoads = [...loads].sort((a, b) => (b.scheduledTime ?? '').localeCompare(a.scheduledTime ?? ''));
  const open = loads.filter(job => job.lifecycleStatus !== 'COMPLETED' && job.lifecycleStatus !== 'CANCELLED');
  const scope = { kind: 'desk', carrierId: carrier.id } as const;
  const change = (next: string) => { setTab(next); setAdding(false); };
  const addLabel = tab === 'Trucks' ? 'Add truck' : tab === 'Drivers' ? 'Add driver' : '';
  const remove = async () => {
    const message = loads.length ? `${loads.length} load${loads.length === 1 ? '' : 's'} reference this carrier; they keep their saved details but lose the link. This cannot be undone.` : 'This removes the carrier account and its saved details. This cannot be undone.';
    if (!(await confirmDialog({ title: `Delete carrier "${carrier.name}"?`, message, confirmLabel: 'Delete carrier', tone: 'danger' }))) return;
    const record = (records.data as Shipper[] | undefined)?.find(row => row.id === carrier.id);
    if (!record) return;
    await operations.archiveShipper(slug, record);
    await client.invalidateQueries({ queryKey: ['operations', slug, 'shippers'] });
    onBack();
  };
  return <div className="app-page app-list-page flex h-full w-full flex-col overflow-hidden">
    <PageHeader back={{ label: 'All carriers', onClick: onBack }} title={carrier.name} description={[profile?.contact_name, formatPhone(carrier.phone), carrier.email].filter(Boolean).join(' · ') || 'Carrier'} actions={<>
      {addLabel ? <Button type="button" onClick={() => setAdding(true)}><Plus /> {addLabel}</Button> : <Button type="button" variant="outline" onClick={onEdit}>Edit carrier</Button>}
    </>} />
    <div className="page-content flex-1 space-y-6 overflow-y-auto py-6">
      <Tabs label="Carrier file" value={tab} options={TABS} onChange={change} />
      {tab === 'Overview' && <div className="space-y-6">
        <dl className="app-list-summary" aria-label="Carrier at a glance">
          <Stat label="Loads in progress" value={open.length} onClick={() => change('Loads')} />
          <Stat label="Drivers" value={fleet.loading ? '…' : fleet.drivers.length} onClick={() => change('Drivers')} />
          <Stat label="Trucks" value={fleet.loading ? '…' : fleet.trucks.length} onClick={() => change('Trucks')} />
          <Stat label="Documents" value={documents.isPending ? '…' : <span className={`block text-sm font-normal leading-7 ${papers.problems ? 'text-rose-700' : papers.warnings ? 'text-amber-700' : ''}`}>{papers.problems + papers.warnings ? papers.text.split(' · ')[0] : 'All valid'}</span>} onClick={() => change('Documents')} />
        </dl>
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <section className="app-detail-panel"><h2 className="mb-2 text-sm font-semibold">Company</h2>
            <Row label="Status"><Chip tone={carrier.status === 'Inactive' || carrier.status === 'On Hold' ? 'grey' : 'green'}>{carrier.status}</Chip></Row>
            <Row label="Contact">{profile?.contact_name || '—'}</Row><Row label="Phone">{formatPhone(carrier.phone) || '—'}</Row><Row label="Email">{carrier.email || '—'}</Row>
            {carrier.address && <Row label="Address">{carrier.address}</Row>}
            <Row label="Fleet">{fleet.drivers.length} {fleet.drivers.length === 1 ? 'driver' : 'drivers'} · {fleet.trucks.length} {fleet.trucks.length === 1 ? 'truck' : 'trucks'}</Row>
            <Row label="Loads all time">{loads.length}</Row>
          </section>
          <section className="app-detail-panel"><h2 className="mb-2 text-sm font-semibold">Billing</h2>
            <Row label="Dispatch fee">{fee ?? <button type="button" className="text-amber-700 hover:underline" onClick={onEdit}>Not set: edit the carrier</button>}</Row>
            <Row label="Invoices">{terms ? `Weekly, week ends ${terms.invoice_week_ends[0]}${terms.invoice_week_ends.slice(1).toLowerCase()}, due in ${terms.invoice_due_days} days` : '…'}</Row>
            <Row label="Last invoice">{issued[0] ? <button type="button" className="hover:underline" onClick={() => change('Invoices')}>{cad(issued[0].total)} · {invoiceStatus(issued[0])[0]}</button> : 'None yet'}</Row>
            <Row label="Owed now"><span className={issued.some(row => row.overdue) ? 'text-rose-700' : undefined}>{cad(owed)}</span></Row>
          </section>
          <section className="app-detail-panel"><h2 className="mb-2 text-sm font-semibold">Authority and factoring</h2>
            <Row label="US DOT">{profile?.dot_number || '—'}</Row><Row label="MC">{profile?.mc_number || '—'}</Row><Row label="NSC / CVOR">{profile?.nsc_number || '—'}</Row>
            <Row label="Factoring">{profile?.factoring_company ? <>{profile.factoring_company}{profile.factoring_email && <div className="text-xs text-app-muted">{profile.factoring_email}</div>}</> : 'None'}</Row>
            <Row label="Lowest rate">{profile?.min_rate_per_km ? `${rate(profile.min_rate_per_km)} · ${profile.lanes.length} preferred lane${profile.lanes.length === 1 ? '' : 's'}` : '—'}</Row>
            <Row label="Documents"><button type="button" className={`hover:underline ${papers.problems ? 'text-rose-700' : papers.warnings ? 'text-amber-700' : ''}`} onClick={() => change('Documents')}>{documents.isPending ? '…' : papers.text}</button></Row>
          </section>
        </div>
      </div>}
      {tab === 'Documents' && <CarrierDocumentsTab slug={slug} carrierId={carrier.id} />}
      {tab === 'Trucks' && <CarrierTrucks slug={slug} scope={scope} adding={adding} onDone={() => setAdding(false)} />}
      {tab === 'Drivers' && <CarrierDrivers slug={slug} scope={scope} adding={adding} onDone={() => setAdding(false)} />}
      {/* Same columns as the broker's load list (Load, Lane, Broker instead of Carrier, Pickup, Rate, Status); a row opens the load. */}
      {tab === 'Loads' && (loads.length ? <Table label="Loads" onOpen={index => onOpenLoad(sortedLoads[index])} head={['Load', 'Lane', 'Broker', 'Pickup', 'Rate', 'Status']} rows={sortedLoads.map(job => [
        <><span className="font-medium">{job.jobNumber}</span>{job.externalReference && <div className="text-xs text-slate-500">#{job.externalReference}</div>}</>,
        loadLane(job), job.broker?.name || '—', dateTime(job.scheduledTime, terms?.time_zone ?? 'America/Vancouver'),
        loadRate(job) != null ? cad(loadRate(job)) : '—', <OrderStatusBadge order={job} />])} />
        : <p className="px-4 py-12 text-center text-sm text-app-muted">No loads yet for this carrier.</p>)}
      {tab === 'Rates' && <section className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-app-muted">What this carrier needs to make money. Don’t book loads below the lowest rate.</p>
        <Button type="button" size="sm" variant="outline" onClick={onEdit}>Edit rates</Button></div>
        <dl className="app-list-summary" aria-label="Carrier rates">
          <Stat label={`Cost per ${unit}`} value={rate(profile?.cost_per_km)} />
          <Stat label={`Lowest rate per ${unit}`} value={rate(profile?.min_rate_per_km)} />
          <Stat label={`Most empty ${unit === 'mi' ? 'miles' : 'km'} to pickup`} value={profile?.max_deadhead_km != null ? `${Math.round(unit === 'mi' ? profile.max_deadhead_km / 1.609344 : profile.max_deadhead_km)} ${unit}` : '—'} />
        </dl>
        {profile?.lanes.length ? <Table label="Lanes" head={['Lane', `Lowest per ${unit}`, 'Note']} rows={profile.lanes.map(lane => [`${lane.origin} → ${lane.destination}`, rate(lane.min_rate_per_km), lane.note || '—'])} />
          : <p className="px-4 py-12 text-center text-sm text-app-muted">No preferred lanes yet. Add them with Edit rates.</p>}
      </section>}
      {tab === 'Invoices' && <section className="space-y-4"><p className="text-sm text-app-muted">One invoice a week for your fee on the loads this carrier delivered, emailed to {carrier.email || 'the carrier'} as a PDF.</p>
        {invoiceActions.error && <p role="alert" className="text-sm text-app-danger">{invoiceActions.error}</p>}
        {invoiceQuery.isPending ? <p role="status" className="text-sm text-app-muted">Loading invoices…</p>
          : invoices.length ? <Table label="Invoices" head={['Week', 'Invoice', 'Loads', 'Delivered', 'Fee', 'Status', '']} rows={invoices.map((row: FeeInvoice) => {
            const [label, tone] = invoiceStatus(row);
            return [weekLabel(row), row.id ? <a className="hover:underline" href={operations.feeInvoicePdfUrl(slug, row.id)} target="_blank" rel="noopener">{row.number}</a> : '—', row.loads.length, cad(row.gross), cad(row.total), <Chip tone={tone}>{label}</Chip>,
              <InvoiceRowAction row={row} actions={invoiceActions} />];
          })} />
          : <p className="px-4 py-12 text-center text-sm text-app-muted">No invoices yet. One appears after this carrier’s first delivered load.</p>}
      </section>}
      {tab === 'Overview' && <section aria-label="Delete carrier" className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-2">
        <div><h2 className="text-sm font-semibold">Delete carrier</h2><p className="text-sm text-app-muted">Removes the carrier account. Its loads keep their details but lose the link.</p></div>
        <Button type="button" variant="outline" className="text-rose-700" onClick={() => { void remove(); }} aria-label={`Delete ${carrier.name}`}><Trash2 /> Delete</Button>
      </section>}
    </div>
  </div>;
}

