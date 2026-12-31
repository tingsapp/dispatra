import { useState } from 'react';
import { AlertTriangle, Building2, Package, Phone } from 'lucide-react';
import { DetailsButton } from '../components/ui/DetailsButton';
import { SearchInput } from '../components/ui/SearchInput';
import { Select } from '../components/ui/Select';
import { ListSummary } from '../components/layout/ListSummary';
import { PageHeader } from '../components/layout/PageHeader';
import { dateTime } from '../lib/dateTimeFormat';
import { formatPhone } from '../lib/phone';
import type { Job } from '../types';
import { brokerDirectory, brokerKey, loadLane } from './brokers';
import { Dialog, DialogBody, DialogHeader } from '../components/ui/Dialog';
import { OrderStatusBadge } from '../components/orders/OrderStatusBadge';
import { Mail } from 'lucide-react';
import { Row, Table } from './ui';

const money = (value: number) => value.toLocaleString('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: value % 1 ? 2 : 0 });
import { StatusBadge } from '../components/ui/StatusBadge';

type BrokerSort = 'loads' | 'last';
const BROKER_SORTS: { value: BrokerSort; label: string }[] = [{ value: 'loads', label: 'Most loads' }, { value: 'last', label: 'Last load' }];

/** Brokers the desk has booked loads with, built from the loads; nothing here is typed in separately. */
export function BrokersPage({ jobs, timeZone, loading = false, onOpenLoad }: { jobs: Job[]; timeZone: string; loading?: boolean; onOpenLoad?: (job: Job) => void }) {
  const [search, setSearch] = useState('');
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [sort, setSort] = useState<BrokerSort>('loads');
  const brokers = brokerDirectory(jobs);
  const needle = search.trim().toLowerCase();
  const last = (row: typeof brokers[number]) => Date.parse(row.lastLoad) || 0;
  const rows = brokers.filter(row => !needle || [row.name, row.contact, row.phone, row.email].some(text => text.toLowerCase().includes(needle)))
    .sort((a, b) => sort === 'loads' ? b.loads - a.loads || last(b) - last(a) : last(b) - last(a) || b.loads - a.loads);
  const loads = brokers.reduce((sum, row) => sum + row.loads, 0);
  const opened = brokers.find(row => row.key === openKey);
  const brokerLoads = opened ? jobs.filter(job => job.broker?.name && brokerKey(job.broker.name) === opened.key).sort((a, b) => (b.scheduledTime ?? '').localeCompare(a.scheduledTime ?? '')) : [];
  return <div className="app-page app-list-page flex h-full w-full flex-col overflow-hidden">
    {opened && <Dialog size="lg" onClose={() => setOpenKey(null)} label={opened.name}>
      <DialogHeader backLabel="All brokers" onClose={() => setOpenKey(null)} title={opened.name} description={[opened.contact, formatPhone(opened.phone), opened.email].filter(Boolean).join(' · ') || 'Broker'} />
      <DialogBody className="space-y-6">
        <dl className="app-list-summary" aria-label="Broker at a glance">
          <div><dt>Loads booked</dt><dd>{opened.loads}</dd></div>
          <div><dt>Booked</dt><dd>{money(opened.total)}</dd></div>
          <div><dt>Average a load</dt><dd>{money(opened.total / Math.max(opened.loads, 1))}</dd></div>
          <div><dt>PODs missing</dt><dd className={opened.podsMissing ? '!text-app-danger' : undefined}>{opened.podsMissing}</dd></div>
        </dl>
        <section aria-label="Contact" className="app-detail-panel max-w-xl"><h2 className="mb-2 text-sm font-semibold">Contact</h2>
          <Row label="Contact">{opened.contact || '—'}</Row>
          <Row label="Phone">{opened.phone ? <a href={`tel:${opened.phone}`} className="inline-flex items-center gap-1 text-app-accent hover:underline"><Phone className="h-3.5 w-3.5" aria-hidden="true" />{formatPhone(opened.phone)}</a> : '—'}</Row>
          <Row label="Email">{opened.email ? <a href={`mailto:${opened.email}`} className="inline-flex items-center gap-1 text-app-accent hover:underline"><Mail className="h-3.5 w-3.5" aria-hidden="true" />{opened.email}</a> : '—'}</Row>
          <Row label="Last load">{dateTime(opened.lastLoad, timeZone)}</Row>
        </section>
        <section aria-label="Broker loads"><h2 className="mb-3 text-sm font-semibold">Loads</h2>
          <Table label="Broker loads" onOpen={onOpenLoad ? index => onOpenLoad(brokerLoads[index]) : undefined} head={['Load', 'Lane', 'Carrier', 'Pickup', 'Rate', 'Status']} rows={brokerLoads.map(job => [
            <><span className="font-medium">{job.jobNumber}</span><div className="text-xs text-slate-500">#{job.externalReference}</div></>,
            loadLane(job), job.customerName || '—', dateTime(job.scheduledTime, timeZone),
            job.bookingFacts?.imported_total != null ? money(Number(job.bookingFacts.imported_total)) : '—', <OrderStatusBadge order={job} />])} />
        </section>
      </DialogBody>
    </Dialog>}
    <PageHeader title="Brokers" description="Every broker you have booked a load with: who to call, how much work they send, and loads still missing a POD." />
    <div className="page-content flex-1 space-y-6 overflow-y-auto py-6">
      <ListSummary label="Brokers summary" items={[{ label: 'Brokers', value: brokers.length, icon: Building2 }, { label: 'Loads booked', value: loads, icon: Package }]} />
      <div className="app-list-toolbar">
        <SearchInput className="app-list-search" value={search} onChange={setSearch} placeholder="Search brokers by name, contact, phone or email..." aria-label="Search brokers" />
        <div className="app-list-filters"><Select aria-label="Sort brokers" value={sort} onValueChange={value => setSort(value as BrokerSort)} align="end" options={BROKER_SORTS} /></div>
      </div>
      {loading ? <p role="status" className="text-sm text-slate-500">Loading brokers…</p> : brokers.length === 0 ? <div className="p-12 text-center">
        <Building2 className="mx-auto mb-3 h-10 w-10 text-slate-300" aria-hidden="true" />
        <h3 className="app-section-title text-slate-800">No brokers yet</h3>
        <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">A broker appears here as soon as you add a load booked with them.</p>
      </div> : <>
        {rows.length === 0 ? <p className="text-sm text-slate-500">No brokers match. Clear the search.</p> :
          <Table label="Brokers" onOpen={index => setOpenKey(rows[index].key)} head={['Broker', 'Contact', 'Loads', 'Booked', 'Last load', 'Papers', '']} rows={rows.map(row => [
            <span className="font-medium">{row.name}</span>,
            <>{row.contact || <span className="text-slate-400">—</span>}{row.phone && <div><a href={`tel:${row.phone}`} className="inline-flex items-center gap-1 text-xs text-slate-600 hover:underline" aria-label={`Call ${row.name}`}><Phone className="h-3 w-3" aria-hidden="true" />{formatPhone(row.phone)}</a></div>}{row.email && <div><a href={`mailto:${row.email}`} className="text-xs text-slate-600 hover:underline">{row.email}</a></div>}</>,
            row.loads,
            <>{money(row.total)}<div className="text-xs text-slate-500">{money(row.total / row.loads)} a load</div></>,
            dateTime(row.lastLoad, timeZone),
            row.podsMissing ? <StatusBadge tone="danger"><AlertTriangle className="size-3" aria-hidden="true" />{row.podsMissing} POD{row.podsMissing > 1 ? 's' : ''} missing</StatusBadge> : <StatusBadge tone="success">Up to date</StatusBadge>,
            <DetailsButton name={row.name} onClick={() => setOpenKey(row.key)} />,
          ])} />}
      </>}
    </div>
  </div>;
}
