import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CalendarClock, FileText, Printer, ReceiptText, Send } from 'lucide-react';
import { ListSummary } from '../components/layout/ListSummary';
import { PageHeader } from '../components/layout/PageHeader';
import { Dialog, DialogFooter, DialogHeader } from '../components/ui/Dialog';
import { Button } from '../components/ui/button';
import { confirmDialog } from '../components/ui/ConfirmDialog';
import { operations, type FeeInvoice } from '../operations/api';
import { api } from '../portal/api';
import { companySettingsKey } from '../portal/WorkspaceAccount';
import { Chip } from './ui';
import { SearchInput } from '../components/ui/SearchInput';
import { Select } from '../components/ui/Select';

type Filter = 'All' | 'This week' | 'To send' | 'Unpaid' | 'Overdue' | 'Paid';
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'All', label: 'All invoices' }, { value: 'This week', label: 'This week' }, { value: 'To send', label: 'To send' },
  { value: 'Unpaid', label: 'Unpaid' }, { value: 'Overdue', label: 'Overdue' }, { value: 'Paid', label: 'Paid' },
];
export const cad = (value: string | number | null | undefined) => value == null ? '—' : Number(value).toLocaleString('en-CA', { style: 'currency', currency: 'CAD' });
const day = (iso: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) => new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-CA', { timeZone: 'UTC', ...options });
/** "Dec 21 – 27", or "Dec 28 – Jan 3" across months. */
export const weekLabel = (row: Pick<FeeInvoice, 'week_start' | 'week_end'>) => {
  const sameMonth = row.week_start.slice(0, 7) === row.week_end.slice(0, 7);
  return `${day(row.week_start)} – ${sameMonth ? day(row.week_end, { day: 'numeric' }) : day(row.week_end)}`;
};
const loadsText = (count: number) => `${count} load${count === 1 ? '' : 's'}`;
export const invoiceStatus = (row: FeeInvoice): [string, 'grey' | 'blue' | 'green' | 'red' | 'amber'] =>
  row.status === 'OPEN' ? ['This week', 'amber'] : row.status === 'DRAFT' ? ['To send', 'grey'] : row.status === 'PAID' ? ['Paid', 'green']
    : row.overdue ? [`Overdue since ${day(row.due_on!)}`, 'red'] : [`Sent · due ${day(row.due_on!)}`, 'blue'];
const matches = (row: FeeInvoice, filter: Filter) => filter === 'All' || (filter === 'This week' ? row.status === 'OPEN' : filter === 'To send' ? row.status === 'DRAFT'
  : filter === 'Unpaid' ? row.status === 'SENT' : filter === 'Overdue' ? row.status === 'SENT' && row.overdue : row.status === 'PAID');
const rowKey = (row: FeeInvoice) => row.id ?? `${row.carrier_id}:${row.week_start}`;
const escape = (text: string) => text.replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]!));

/** Opens the invoice as a plain page and prints it, so it can be saved as a PDF and emailed to the carrier. */
function printInvoice(row: FeeInvoice, company: { name: string; address: string; email: string; phone: string; tax: string }) {
  const page = window.open('', '_blank');
  if (!page) return;
  const lines = row.loads.map(load => `<tr><td>${escape(load.number)}</td><td>${day(load.delivered_at)}</td><td>${escape(load.lane)}</td><td>${escape(load.broker)} #${escape(load.reference)}</td><td class="n">${cad(load.rate)}</td></tr>`).join('');
  page.document.write(`<!doctype html><html><head><title>${escape(row.number ?? 'Invoice draft')}</title><style>
    body{font:14px system-ui,sans-serif;color:#0f172a;margin:40px}h1{font-size:22px;margin:0}table{width:100%;border-collapse:collapse;margin-top:24px}
    th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #e2e8f0}.n{text-align:right}.muted{color:#64748b}.top{display:flex;justify-content:space-between;gap:24px}
    .totals{margin-left:auto;width:320px;margin-top:16px}.totals td{border:0;padding:3px 8px}.total td{font-weight:600;border-top:1px solid #0f172a}</style></head><body>
    <div class="top"><div><h1>${escape(company.name)}</h1><div class="muted">${escape(company.address)}<br>${escape(company.email)} ${escape(company.phone)}${company.tax ? `<br>GST/HST ${escape(company.tax)}` : ''}</div></div>
    <div class="n"><h1>Invoice ${escape(row.number ?? '(draft)')}</h1><div class="muted">Dispatch fee · week of ${weekLabel(row)}<br>${row.sent_at ? `Issued ${day(row.sent_at)} · due ${day(row.due_on!)}` : 'Not sent yet'}</div></div></div>
    <p><strong>Bill to:</strong> ${escape(row.carrier_name)}${row.carrier_email ? ` · ${escape(row.carrier_email)}` : ''}</p>
    <table><thead><tr><th>Load</th><th>Delivered</th><th>Lane</th><th>Broker</th><th class="n">Rate</th></tr></thead><tbody>${lines}</tbody></table>
    <table class="totals"><tr><td>Loads delivered</td><td class="n">${cad(row.gross)}</td></tr><tr><td>Dispatch fee (${Number(row.fee_percent)} %)</td><td class="n">${cad(row.fee)}</td></tr>
    <tr><td>Tax</td><td class="n">${cad(row.tax)}</td></tr><tr class="total"><td>Amount due</td><td class="n">${cad(row.total)}</td></tr></table></body></html>`);
  page.document.close();
  page.focus();
  page.print();
}

/** Weekly dispatch fee invoices per carrier, worked out by the API from delivered broker loads and the company's fee. */
export function InvoicesPage({ slug, onOpenSettings }: { slug: string; onOpenSettings: () => void }) {
  const cache = useQueryClient();
  const key = ['operations', slug, 'fee-invoices'];
  const query = useQuery({ queryKey: key, queryFn: () => operations.feeInvoices(slug) });
  const company = useQuery({ queryKey: companySettingsKey(slug), queryFn: () => api.companySettings(slug) });
  const [filter, setFilter] = useState<Filter>('All');
  const [search, setSearch] = useState('');
  const [week, setWeek] = useState('');
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [error, setError] = useState('');
  const rows = query.data ?? [];
  const refresh = () => cache.invalidateQueries({ queryKey: key });
  const act = useMutation({
    mutationFn: async ({ row, action }: { row: FeeInvoice; action: 'send' | 'paid' | 'unpaid' | 'cancel' }) => {
      if (action === 'send') return operations.sendFeeInvoice(slug, row.carrier_id, row.week_start);
      const ref = { id: row.id!, version: row.version! };
      if (action === 'cancel') return operations.cancelFeeInvoice(slug, ref);
      return operations.markFeeInvoicePaid(slug, ref, action === 'paid');
    },
    onMutate: () => setError(''),
    onSuccess: (saved, { action }) => { if (action === 'send' && saved && 'id' in saved) setOpenKey(String(saved.id)); if (action === 'cancel') setOpenKey(null); return refresh(); },
    onError: failure => setError(failure instanceof Error ? failure.message : 'Could not update the invoice.'),
  });
  const run = async (row: FeeInvoice, action: 'send' | 'paid' | 'unpaid' | 'cancel') => {
    if (action === 'send' && !(await confirmDialog({ title: `Mark the ${row.carrier_name} invoice sent?`, message: `This freezes ${loadsText(row.loads.length)} and ${cad(row.total)} for the week of ${weekLabel(row)}. Print it first to email the carrier.`, confirmLabel: 'Mark sent' }))) return;
    if (action === 'cancel' && !(await confirmDialog({ title: `Cancel invoice ${row.number}?`, message: 'Its loads go back to a draft for this week, priced with your current fee.', confirmLabel: 'Cancel invoice', tone: 'danger' }))) return;
    act.mutate({ row, action });
  };
  const feeMissing = rows.some(row => (row.status === 'DRAFT' || row.status === 'OPEN') && row.fee == null);
  const needle = search.trim().toLowerCase();
  const weeks = [...new Map(rows.map(row => [row.week_start, row])).values()].sort((a, b) => b.week_start.localeCompare(a.week_start));
  const shown = rows.filter(row => matches(row, filter) && (!week || row.week_start === week)
    && (!needle || [row.carrier_name, row.number ?? '', ...row.loads.map(load => `${load.number} ${load.broker} ${load.reference}`)].some(text => text.toLowerCase().includes(needle))));
  const sum = (list: FeeInvoice[]) => list.reduce((total, row) => total + Number(row.total ?? 0), 0);
  const unpaid = rows.filter(row => row.status === 'SENT');
  const open = rows.find(row => rowKey(row) === openKey);
  const settings = company.data?.data;
  const address = typeof settings?.address === 'string' ? settings.address : settings?.address?.text ?? '';

  return <div className="app-page app-list-page flex h-full w-full flex-col overflow-hidden">
    <PageHeader title="Invoices" description="Your weekly dispatch fee to each carrier, from the loads they delivered. You bill your fee only; the broker pays the carrier for the freight." />
    <div className="page-content flex-1 space-y-6 overflow-y-auto py-6">
      {feeMissing && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        <span className="inline-flex items-center gap-2"><AlertTriangle className="h-4 w-4" aria-hidden="true" />Set your dispatch fee to price these invoices.</span>
        <Button type="button" size="sm" variant="outline" onClick={onOpenSettings}>Set fee</Button></div>}
      <ListSummary label="Invoices summary" items={[
        { label: 'To send', value: rows.filter(row => row.status === 'DRAFT').length, icon: Send },
        { label: 'Unpaid', value: cad(sum(unpaid)), icon: ReceiptText },
        { label: 'Overdue', value: unpaid.filter(row => row.overdue).length, icon: AlertTriangle },
        { label: 'This week so far', value: cad(sum(rows.filter(row => row.status === 'OPEN'))), icon: CalendarClock },
      ]} />
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="app-list-toolbar">
        <SearchInput className="app-list-search" value={search} onChange={setSearch} placeholder="Search carrier, invoice or load..." aria-label="Search invoices" />
        <div className="app-list-filters">
          <Select aria-label="Filter by week" value={week} onValueChange={setWeek} align="end" options={[{ value: '', label: 'All weeks' }, ...weeks.map(row => ({ value: row.week_start, label: weekLabel(row) }))]} />
          <Select aria-label="Filter by status" value={filter} onValueChange={value => setFilter(value as Filter)} align="end" options={FILTERS} />
        </div>
      </div>
      {query.isPending ? <p role="status" className="text-sm text-slate-500">Loading invoices…</p>
        : query.isError ? <p role="alert" className="text-sm text-red-600">Could not load invoices. <button type="button" className="underline" onClick={() => void query.refetch()}>Try again</button></p>
        : rows.length === 0 ? <div className="rounded-2xl border border-app-border bg-white p-12 text-center">
          <FileText className="mx-auto mb-3 h-10 w-10 text-slate-300" aria-hidden="true" />
          <h3 className="app-section-title text-slate-800">No invoices yet</h3>
          <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">Each week, every carrier with delivered loads gets an invoice here for your fee.</p>
        </div> : <>
          {shown.length === 0 ? <p className="text-sm text-slate-500">No invoices match. Clear the search or pick another filter.</p> :
            <div className="overflow-x-auto rounded-2xl border border-app-border bg-white"><table aria-label="Invoices" className="w-full text-sm">
              <thead><tr className="border-b border-app-border text-left text-xs text-slate-500"><th className="px-4 py-3 font-medium">Carrier</th><th className="px-4 py-3 font-medium">Week</th><th className="px-4 py-3 font-medium">Fee</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody className="divide-y divide-slate-100">{shown.map(row => {
                const [label, tone] = invoiceStatus(row);
                const busy = act.isPending && act.variables?.row === row;
                return <tr key={rowKey(row)} className="cursor-pointer hover:bg-slate-50" onClick={() => setOpenKey(rowKey(row))}>
                  <td className="px-4 py-3"><div className="font-medium">{row.carrier_name}</div>{row.number && <div className="text-xs text-slate-500">{row.number}</div>}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{weekLabel(row)}<div className="text-xs text-slate-500">{loadsText(row.loads.length)}</div></td>
                  <td className="px-4 py-3 whitespace-nowrap tabular-nums">{cad(row.total)}<div className="text-xs text-slate-500">{row.fee_percent == null ? `of ${cad(row.gross)} delivered` : `${Number(row.fee_percent)} % of ${cad(row.gross)}`}</div></td>
                  <td className="px-4 py-3"><Chip tone={tone}>{label}</Chip></td>
                  <td className="px-4 py-3 text-right" onClick={event => event.stopPropagation()}>
                    {row.status === 'DRAFT' && <Button type="button" size="sm" variant="outline" loading={busy} disabled={row.fee == null || act.isPending} onClick={() => void run(row, 'send')} aria-label={`Mark sent: ${row.carrier_name}, ${weekLabel(row)}`}>Mark sent</Button>}
                    {row.status === 'SENT' && <Button type="button" size="sm" variant="outline" loading={busy} disabled={act.isPending} onClick={() => void run(row, 'paid')} aria-label={`Mark paid: ${row.carrier_name}, ${weekLabel(row)}`}>Mark paid</Button>}
                  </td>
                </tr>;
              })}</tbody>
            </table></div>}
        </>}
    </div>
    {open && <Dialog onClose={() => setOpenKey(null)} size="lg" label={`Invoice for ${open.carrier_name}`}>
      <DialogHeader onClose={() => setOpenKey(null)} title={`${open.number ? `Invoice ${open.number}` : open.status === 'OPEN' ? 'This week so far' : 'Invoice draft'} · ${open.carrier_name}`}
        description={`Dispatch fee for the week of ${weekLabel(open)}. ${invoiceStatus(open)[0]}.`} />
      <div className="app-dialog-body space-y-4 overflow-y-auto p-6 text-sm">
        <div className="overflow-x-auto"><table aria-label="Invoice loads" className="w-full">
          <thead><tr className="text-left text-xs text-slate-500"><th className="py-2 pr-3 font-medium">Load</th><th className="py-2 pr-3 font-medium">Delivered</th><th className="py-2 pr-3 font-medium">Lane</th><th className="py-2 pr-3 font-medium">Broker</th><th className="py-2 text-right font-medium">Rate</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{open.loads.map(load => <tr key={load.id}><td className="py-2 pr-3 font-medium">{load.number}</td><td className="py-2 pr-3 whitespace-nowrap">{day(load.delivered_at)}</td><td className="py-2 pr-3">{load.lane}</td><td className="py-2 pr-3">{load.broker}<div className="text-xs text-slate-500">#{load.reference}</div></td><td className="py-2 text-right tabular-nums">{cad(load.rate)}</td></tr>)}</tbody>
        </table></div>
        <dl className="ml-auto grid max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-1 tabular-nums">
          <dt className="text-slate-500">Loads delivered</dt><dd className="text-right">{cad(open.gross)}</dd>
          <dt className="text-slate-500">Dispatch fee{open.fee_percent != null && ` (${Number(open.fee_percent)} %)`}</dt><dd className="text-right">{cad(open.fee)}</dd>
          <dt className="text-slate-500">Tax</dt><dd className="text-right">{cad(open.tax)}</dd>
          <dt className="border-t border-slate-200 pt-1 font-medium">Amount due</dt><dd className="border-t border-slate-200 pt-1 text-right font-medium">{cad(open.total)}</dd>
        </dl>
        {open.status === 'OPEN' && <p className="text-xs text-slate-500">The week isn’t over. You can mark this invoice sent after {day(open.week_end, { weekday: 'long', month: 'short', day: 'numeric' })}.</p>}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      </div>
      <DialogFooter>
        {open.status === 'SENT' && <Button type="button" variant="outline" className="mr-auto text-rose-700" disabled={act.isPending} onClick={() => void run(open, 'cancel')}>Cancel invoice</Button>}
        {open.status === 'PAID' && <Button type="button" variant="outline" className="mr-auto" disabled={act.isPending} onClick={() => void run(open, 'unpaid')}>Mark unpaid</Button>}
        <Button type="button" variant="outline" disabled={open.fee == null} onClick={() => printInvoice(open, { name: settings?.company_name ?? '', address, email: settings?.email ?? '', phone: settings?.phone ?? '', tax: settings?.tax_registration_number ?? '' })}><Printer className="h-3.5 w-3.5" aria-hidden="true" />Print or save PDF</Button>
        {open.status === 'DRAFT' && <Button type="button" loading={act.isPending} disabled={open.fee == null} onClick={() => void run(open, 'send')}>Mark sent</Button>}
        {open.status === 'SENT' && <Button type="button" loading={act.isPending} onClick={() => void run(open, 'paid')}>Mark paid</Button>}
      </DialogFooter>
    </Dialog>}
  </div>;
}
