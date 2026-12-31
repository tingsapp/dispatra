import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, CalendarClock, Eye, FileText, Printer, ReceiptText, Send } from 'lucide-react';
import { ListSummary } from '../components/layout/ListSummary';
import { PageHeader } from '../components/layout/PageHeader';
import { Dialog, DialogFooter, DialogHeader } from '../components/ui/Dialog';
import { Button, buttonVariants } from '../components/ui/button';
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
    : row.email_status === 'FAILED' ? ['Email failed', 'red'] : row.email_status === 'QUEUED' ? ['Sending…', 'blue']
    : row.overdue ? [`Overdue since ${day(row.due_on!)}`, 'red'] : [`Sent · due ${day(row.due_on!)}`, 'blue'];

type InvoiceAction = 'send' | 'resend' | 'paid' | 'unpaid' | 'cancel';
/** Send (email the carrier a PDF from the company mailbox), send again after a failed email, mark paid or unpaid, cancel.
 * Shared by the Invoices page and the carrier file's Invoices tab. */
export function useFeeInvoiceActions(slug: string, onDone?: (saved: unknown, action: InvoiceAction) => void) {
  const cache = useQueryClient();
  const [error, setError] = useState('');
  const act = useMutation({
    mutationFn: async ({ row, action }: { row: FeeInvoice; action: InvoiceAction }) => {
      if (action === 'send') return operations.sendFeeInvoice(slug, row.carrier_id, row.week_start);
      const ref = { id: row.id!, version: row.version! };
      if (action === 'resend') return operations.emailFeeInvoice(slug, ref);
      if (action === 'cancel') return operations.cancelFeeInvoice(slug, ref);
      return operations.markFeeInvoicePaid(slug, ref, action === 'paid');
    },
    onMutate: () => setError(''),
    onSuccess: (saved, { action }) => { onDone?.(saved, action); return cache.invalidateQueries({ queryKey: ['operations', slug, 'fee-invoices'] }); },
    onError: failure => setError(failure instanceof Error ? failure.message : 'Could not update the invoice.'),
  });
  const run = async (row: FeeInvoice, action: InvoiceAction) => {
    const to = row.carrier_email || row.carrier_name;
    if (action === 'send' && !(await confirmDialog({ title: `Email the ${row.carrier_name} invoice?`, message: `A PDF of the invoice goes to ${to} from your company mailbox. This freezes ${loadsText(row.loads.length)} and ${cad(row.total)} for the week of ${weekLabel(row)}.`, confirmLabel: 'Send invoice' }))) return;
    if (action === 'resend' && !(await confirmDialog({ title: `Email invoice ${row.number} again?`, message: `The PDF goes to ${to} from your company mailbox.`, confirmLabel: 'Send again' }))) return;
    if (action === 'cancel' && !(await confirmDialog({ title: `Cancel invoice ${row.number}?`, message: 'Its loads go back to a draft for this week, priced with the carrier’s current fee. Tell the carrier: the emailed copy is not withdrawn.', confirmLabel: 'Cancel invoice', tone: 'danger' }))) return;
    act.mutate({ row, action });
  };
  const busy = (row: FeeInvoice) => act.isPending && act.variables?.row === row;
  return { run, busy, pending: act.isPending, error };
}

/** The one next step for a row: Send a finished week, Send again after a failed email, or Mark paid. */
export function InvoiceRowAction({ row, actions }: { row: FeeInvoice; actions: ReturnType<typeof useFeeInvoiceActions> }) {
  const label = `${row.carrier_name}, ${weekLabel(row)}`;
  if (row.status === 'DRAFT') return <Button type="button" size="sm" variant="outline" loading={actions.busy(row)} disabled={row.fee == null || actions.pending} onClick={() => void actions.run(row, 'send')} aria-label={`Send invoice: ${label}`}><Send className="h-3.5 w-3.5" aria-hidden="true" />Send</Button>;
  if (row.status === 'SENT' && row.email_status === 'FAILED') return <Button type="button" size="sm" variant="outline" loading={actions.busy(row)} disabled={actions.pending} onClick={() => void actions.run(row, 'resend')} aria-label={`Send again: ${label}`}>Send again</Button>;
  if (row.status === 'SENT') return <Button type="button" size="sm" variant="outline" loading={actions.busy(row)} disabled={actions.pending} onClick={() => void actions.run(row, 'paid')} aria-label={`Mark paid: ${label}`}>Mark paid</Button>;
  return null;
}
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

/** Weekly dispatch fee invoices per carrier, worked out by the API from delivered broker loads and each carrier's fee. */
export function InvoicesPage({ slug }: { slug: string }) {
  const query = useQuery({ queryKey: ['operations', slug, 'fee-invoices'], queryFn: () => operations.feeInvoices(slug) });
  const company = useQuery({ queryKey: companySettingsKey(slug), queryFn: () => api.companySettings(slug) });
  const [filter, setFilter] = useState<Filter>('All');
  const [search, setSearch] = useState('');
  const [week, setWeek] = useState('');
  const [openKey, setOpenKey] = useState<string | null>(null);
  const rows = query.data ?? [];
  const actions = useFeeInvoiceActions(slug, (saved, action) => { if (action === 'send' && saved && typeof saved === 'object' && 'id' in saved) setOpenKey(String(saved.id)); if (action === 'cancel') setOpenKey(null); });
  const { run, error } = actions;
  const feeMissing = rows.some(row => (row.status === 'DRAFT' || row.status === 'OPEN') && row.fee == null);
  const needle = search.trim().toLowerCase();
  const weeks = [...new Map(rows.map(row => [row.week_start, row])).values()].sort((a, b) => b.week_start.localeCompare(a.week_start));
  const shown = rows.filter(row => matches(row, filter) && (!week || row.week_start === week)
    && (!needle || [row.carrier_name, row.number ?? '', ...row.loads.map(load => `${load.number} ${load.broker} ${load.reference}`)].some(text => text.toLowerCase().includes(needle))));
  const sum = (list: FeeInvoice[]) => list.reduce((total, row) => total + Number(row.total ?? 0), 0);
  const unpaid = rows.filter(row => row.status === 'SENT');
  const open = rows.find(row => rowKey(row) === openKey);
  useEffect(() => { if (openKey) { window.scrollTo?.(0, 0); document.querySelectorAll('main').forEach(node => node.scrollTo?.(0, 0)); } }, [openKey]);
  const settings = company.data?.data;
  const address = typeof settings?.address === 'string' ? settings.address : settings?.address?.text ?? '';

  // An invoice opens as its own page in place of the list (no popup); All invoices returns to the list.
  if (open) return <div className="app-page app-list-page flex h-full w-full flex-col overflow-hidden">
    <header className="app-page-header page-content shrink-0">
      <div className="min-w-0 flex-1 basis-72">
        <button type="button" onClick={() => setOpenKey(null)} className="mb-3 inline-flex items-center gap-1.5 rounded-lg text-sm text-app-muted hover:text-slate-900"><ArrowLeft className="h-4 w-4" aria-hidden="true" />All invoices</button>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><h1 className="app-page-title">{open.number ? `Invoice ${open.number}` : open.status === 'OPEN' ? 'This week so far' : 'Invoice draft'}</h1><Chip tone={invoiceStatus(open)[1]}>{invoiceStatus(open)[0]}</Chip></div>
        <p className="mt-2 text-base leading-6 text-app-muted">{open.carrier_name} · dispatch fee for the week of {weekLabel(open)}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {open.status === 'SENT' && <Button type="button" variant="outline" className="text-rose-700" disabled={actions.pending} onClick={() => void run(open, 'cancel')}>Cancel invoice</Button>}
        {open.status === 'PAID' && <Button type="button" variant="outline" disabled={actions.pending} onClick={() => void run(open, 'unpaid')}>Mark unpaid</Button>}
        {open.id ? <a href={operations.feeInvoicePdfUrl(slug, open.id)} target="_blank" rel="noopener" className={buttonVariants({ variant: 'outline' })}><Eye className="h-3.5 w-3.5" aria-hidden="true" />View PDF</a>
          : <Button type="button" variant="outline" disabled={open.fee == null} onClick={() => printInvoice(open, { name: settings?.company_name ?? '', address, email: settings?.email ?? '', phone: settings?.phone ?? '', tax: settings?.tax_registration_number ?? '' })}><Printer className="h-3.5 w-3.5" aria-hidden="true" />Preview</Button>}
        {open.status === 'DRAFT' && <Button type="button" loading={actions.pending} disabled={open.fee == null} onClick={() => void run(open, 'send')}><Send className="h-3.5 w-3.5" aria-hidden="true" />Send invoice</Button>}
        {open.status === 'SENT' && open.email_status === 'FAILED' && <Button type="button" variant="outline" loading={actions.pending} onClick={() => void run(open, 'resend')}>Send again</Button>}
        {open.status === 'SENT' && <Button type="button" loading={actions.pending} onClick={() => void run(open, 'paid')}>Mark paid</Button>}
      </div>
    </header>
    <div className="page-content flex-1 space-y-6 overflow-y-auto pb-10 pt-2 text-sm">
      <dl className="app-list-summary" aria-label="Invoice totals">
        {[['Loads delivered', cad(open.gross)], [`Dispatch fee${open.fee_percent != null ? ` · ${Number(open.fee_percent)} %` : ''}`, cad(open.fee)], ['Tax', cad(open.tax)], ['Amount due', cad(open.total)]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd className="!text-xl">{value}</dd></div>)}
      </dl>
      <section aria-label="Loads on this invoice" className="space-y-3">
        <h2 className="app-section-title">Loads on this invoice</h2>
        <div className="app-table-shell overflow-x-auto bg-white"><table aria-label="Invoice loads" className="app-table w-full text-left">
          <thead><tr className="text-left text-xs text-slate-500"><th className="py-2 pr-3 font-medium">Load</th><th className="py-2 pr-3 font-medium">Delivered</th><th className="py-2 pr-3 font-medium">Lane</th><th className="py-2 pr-3 font-medium">Broker</th><th className="py-2 text-right font-medium">Rate</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{open.loads.map(load => <tr key={load.id}><td className="py-2 pr-3 font-medium">{load.number}</td><td className="py-2 pr-3 whitespace-nowrap">{day(load.delivered_at)}</td><td className="py-2 pr-3">{load.lane}</td><td className="py-2 pr-3">{load.broker}<div className="text-xs text-slate-500">#{load.reference}</div></td><td className="py-2 text-right tabular-nums">{cad(load.rate)}</td></tr>)}</tbody>
        </table></div>
        {open.status === 'OPEN' && <p className="text-xs text-slate-500">The week isn’t over. You can send this invoice after {day(open.week_end, { weekday: 'long', month: 'short', day: 'numeric' })}.</p>}
        {open.email_status === 'FAILED' && <p role="alert" className="text-sm text-app-danger">The email to {open.carrier_email} failed. {open.email_error}</p>}
        {open.email_status === 'SENT' && open.sent_at && <p className="text-xs text-slate-500">Emailed to {open.carrier_email} with the PDF.</p>}
        {error && <p role="alert" className="text-sm text-app-danger">{error}</p>}
      </section>
    </div>
  </div>;

  return <div className="app-page app-list-page flex h-full w-full flex-col overflow-hidden">
    <PageHeader title="Invoices" description="Your weekly dispatch fee to each carrier, from the loads they delivered. You bill your fee only; the broker pays the carrier for the freight." />
    <div className="page-content flex-1 space-y-6 overflow-y-auto py-6">
      {feeMissing && <div role="alert" className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        <AlertTriangle className="h-4 w-4" aria-hidden="true" />Some carriers have no dispatch fee yet. Edit the carrier and enter its fee to price its invoices.</div>}
      <ListSummary label="Invoices summary" items={[
        { label: 'To send', value: rows.filter(row => row.status === 'DRAFT').length, icon: Send },
        { label: 'Unpaid', value: cad(sum(unpaid)), icon: ReceiptText },
        { label: 'Overdue', value: unpaid.filter(row => row.overdue).length, icon: AlertTriangle },
        { label: 'This week so far', value: cad(sum(rows.filter(row => row.status === 'OPEN'))), icon: CalendarClock },
      ]} />
      {error && <p role="alert" className="text-sm text-app-danger">{error}</p>}
      {(rows.length > 0 || week) && <div className="app-list-toolbar">
        <SearchInput className="app-list-search" value={search} onChange={setSearch} placeholder="Search carrier, invoice or load..." aria-label="Search invoices" />
        <div className="app-list-filters">
          <Select aria-label="Filter by week" value={week} onValueChange={setWeek} align="end" options={[{ value: '', label: 'All weeks' }, ...weeks.map(row => ({ value: row.week_start, label: weekLabel(row) }))]} />
          <Select aria-label="Filter by status" value={filter} onValueChange={value => setFilter(value as Filter)} align="end" options={FILTERS} />
        </div>
      </div>}
      {query.isPending ? <p role="status" className="text-sm text-slate-500">Loading invoices…</p>
        : query.isError ? <p role="alert" className="text-sm text-app-danger">Could not load invoices. <button type="button" className="underline" onClick={() => void query.refetch()}>Try again</button></p>
        : rows.length === 0 ? <div className="p-12 text-center">
          <FileText className="mx-auto mb-3 h-10 w-10 text-slate-300" aria-hidden="true" />
          <h3 className="app-section-title text-slate-800">No invoices yet</h3>
          <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">Each week, every carrier with delivered loads gets an invoice here for your fee.</p>
        </div> : <>
          {shown.length === 0 ? <p className="px-4 py-12 text-center text-sm text-app-muted">No invoices match. Clear the search or pick another filter.</p> :
            <div className="app-table-shell overflow-x-auto bg-white"><table aria-label="Invoices" className="app-table w-full text-left">
              <thead><tr><th className="px-4 py-3 font-medium">Carrier</th><th className="px-4 py-3 font-medium">Week</th><th className="px-4 py-3 font-medium">Fee</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>{shown.map(row => {
                const [label, tone] = invoiceStatus(row);
                return <tr key={rowKey(row)} className="cursor-pointer hover:bg-slate-50" onClick={() => setOpenKey(rowKey(row))}>
                  <td className="px-4 py-3"><div className="font-medium">{row.carrier_name}</div>{row.number && <div className="text-xs text-slate-500">{row.number}</div>}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{weekLabel(row)}<div className="text-xs text-slate-500">{loadsText(row.loads.length)}</div></td>
                  <td className="px-4 py-3 whitespace-nowrap tabular-nums">{cad(row.total)}<div className="text-xs text-slate-500">{row.fee_percent == null ? `of ${cad(row.gross)} delivered` : `${Number(row.fee_percent)} % of ${cad(row.gross)}`}</div></td>
                  <td className="px-4 py-3"><Chip tone={tone}>{label}</Chip></td>
                  <td className="px-4 py-3 text-right" onClick={event => event.stopPropagation()}><InvoiceRowAction row={row} actions={actions} /></td>
                </tr>;
              })}</tbody>
            </table></div>}
        </>}
    </div>
  </div>;
}
