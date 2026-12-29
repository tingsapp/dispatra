import { useState } from 'react';
import { AlertTriangle, Building2, FileWarning, Package, Phone } from 'lucide-react';
import { SearchInput } from '../components/ui/SearchInput';
import { Select } from '../components/ui/Select';
import { ListSummary } from '../components/layout/ListSummary';
import { PageHeader } from '../components/layout/PageHeader';
import { dateTime } from '../lib/dateTimeFormat';
import { formatPhone } from '../lib/phone';
import type { Job } from '../types';
import { brokerDirectory } from './brokers';
import { money } from './samples';
import { Table } from './ui';

type BrokerFilter = 'all' | 'pods' | 'recent' | 'quiet';
const BROKER_FILTERS: { value: BrokerFilter; label: string }[] = [
  { value: 'all', label: 'All brokers' }, { value: 'pods', label: 'PODs missing' },
  { value: 'recent', label: 'Booked in the last 30 days' }, { value: 'quiet', label: 'No load in 90+ days' },
];

/** Brokers the desk has booked loads with, built from the loads; nothing here is typed in separately. */
export function BrokersPage({ jobs, timeZone, loading = false }: { jobs: Job[]; timeZone: string; loading?: boolean }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<BrokerFilter>('all');
  const brokers = brokerDirectory(jobs);
  const needle = search.trim().toLowerCase();
  const now = Date.now();
  const age = (row: typeof brokers[number]) => (now - (Date.parse(row.lastLoad) || 0)) / 86_400_000;
  const rows = brokers.filter(row => (!needle || [row.name, row.contact, row.phone, row.email].some(text => text.toLowerCase().includes(needle)))
    && (filter === 'all' || (filter === 'pods' ? row.podsMissing > 0 : filter === 'recent' ? age(row) <= 30 : age(row) > 90)));
  const loads = brokers.reduce((sum, row) => sum + row.loads, 0), pods = brokers.reduce((sum, row) => sum + row.podsMissing, 0);
  return <div className="app-page app-list-page flex h-full w-full flex-col overflow-hidden">
    <PageHeader title="Brokers" description="Every broker you have booked a load with: who to call, how much work they send, and loads still missing a POD." />
    <div className="page-content flex-1 space-y-6 overflow-y-auto py-6">
      <ListSummary label="Brokers summary" items={[{ label: 'Brokers', value: brokers.length, icon: Building2 }, { label: 'Loads booked', value: loads, icon: Package }, { label: 'PODs missing', value: pods, icon: FileWarning }]} />
      <div className="app-list-toolbar">
        <SearchInput className="app-list-search" value={search} onChange={setSearch} placeholder="Search brokers by name, contact, phone or email..." aria-label="Search brokers" />
        <div className="app-list-filters"><Select aria-label="Filter brokers" value={filter} onValueChange={value => setFilter(value as BrokerFilter)} align="end" options={BROKER_FILTERS} /></div>
      </div>
      {loading ? <p role="status" className="text-sm text-slate-500">Loading brokers…</p> : brokers.length === 0 ? <div className="rounded-2xl border border-app-border bg-white p-12 text-center">
        <Building2 className="mx-auto mb-3 h-10 w-10 text-slate-300" aria-hidden="true" />
        <h3 className="app-section-title text-slate-800">No brokers yet</h3>
        <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">A broker appears here as soon as you add a load booked with them.</p>
      </div> : <>
        {rows.length === 0 ? <p className="text-sm text-slate-500">No brokers match. Clear the search or pick another filter.</p> :
          <Table label="Brokers" head={['Broker', 'Contact', 'Loads', 'Booked', 'Last load', 'Papers']} rows={rows.map(row => [
            <span className="font-medium">{row.name}</span>,
            <>{row.contact || <span className="text-slate-400">—</span>}{row.phone && <div><a href={`tel:${row.phone}`} className="inline-flex items-center gap-1 text-xs text-slate-600 hover:underline" aria-label={`Call ${row.name}`}><Phone className="h-3 w-3" aria-hidden="true" />{formatPhone(row.phone)}</a></div>}{row.email && <div><a href={`mailto:${row.email}`} className="text-xs text-slate-600 hover:underline">{row.email}</a></div>}</>,
            row.loads,
            <>{money(row.total)}<div className="text-xs text-slate-500">{money(row.total / row.loads)} a load</div></>,
            dateTime(row.lastLoad, timeZone),
            row.podsMissing ? <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700 ring-1 ring-inset ring-rose-200"><AlertTriangle className="h-3 w-3" aria-hidden="true" />{row.podsMissing} POD{row.podsMissing > 1 ? 's' : ''} missing</span> : <span className="text-xs text-slate-500">Up to date</span>,
          ])} />}
      </>}
    </div>
  </div>;
}
