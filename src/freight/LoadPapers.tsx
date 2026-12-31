import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Circle, FileText } from 'lucide-react';
import { operations, type CarrierInvoice } from '../operations/api';
import { dateTime } from '../lib/dateTimeFormat';
import { readBase64, uploadProblem, UPLOAD_ACCEPT, UPLOAD_MEDIA } from '../lib/fileUpload';
import type { Job } from '../types';

type PaperKey = 'rate_con' | 'bol' | 'pod';
const PAPERS: { key: PaperKey; name: string; help: string }[] = [
  { key: 'rate_con', name: 'Rate con', help: 'Signed before the truck rolls.' },
  { key: 'bol', name: 'BOL', help: 'Signed by the shipper at pickup.' },
  { key: 'pod', name: 'POD', help: 'Signed by the receiver; the broker pays on it.' },
];

/** What the invoice line says: where it is, or why it can't go yet. */
export function invoiceLine(invoice: CarrierInvoice, zone?: string): string {
  const to = invoice.factoring_company ? `${invoice.factoring_company} (${invoice.send_to})` : invoice.send_to;
  if (invoice.status === 'SENT') return `Sent to ${to}${invoice.sent_at ? ` on ${dateTime(invoice.sent_at, zone)}` : ''}.`;
  if (invoice.status === 'QUEUED') return `Sending to ${to}…`;
  if (invoice.status === 'FAILED') return invoice.error ?? 'It could not be sent. Try again.';
  if (invoice.blocker) return invoice.automatic && invoice.blocker.includes('POD') ? `${invoice.blocker} The invoice then goes out by itself.` : invoice.blocker;
  return `Ready for ${to}${invoice.cc ? `, copying the carrier` : ''}, with the ${invoice.attached.length === 3 ? 'rate con, BOL and POD' : 'papers uploaded'}.`;
}

/** A freight load's papers and the carrier's invoice to the broker, on the load page. */
export function PapersCard({ slug, job, zone, Card }: { slug: string; job: Job; zone?: string; Card: (props: { title: string; icon: typeof FileText; aside?: React.ReactNode; children: React.ReactNode }) => React.ReactNode }) {
  const cache = useQueryClient();
  const files = useQuery({ queryKey: ['operations', slug, 'paper-files', job.id, job.version], queryFn: () => operations.paperFiles(slug, job.id) });
  const invoice = useQuery({ queryKey: ['operations', slug, 'carrier-invoice', job.id, job.version], queryFn: () => operations.carrierInvoice(slug, job.id), retry: false,
    refetchInterval: query => query.state.data?.status === 'QUEUED' ? 5000 : false });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState<PaperKey>('pod');
  const refresh = () => Promise.all([cache.invalidateQueries({ queryKey: ['operations', slug, 'orders'] }), cache.invalidateQueries({ queryKey: ['operations', slug, 'paper-files', job.id] }),
    cache.invalidateQueries({ queryKey: ['operations', slug, 'carrier-invoice', job.id] })]);
  const run = async (what: string, action: () => Promise<unknown>, fallback: string) => {
    setBusy(what); setError('');
    try { await action(); await refresh(); } catch (failure) { setError(failure instanceof Error ? failure.message : fallback); } finally { setBusy(null); }
  };
  const upload = (file: File) => {
    const problem = uploadProblem(file);
    if (problem) { setError(problem); return; }
    void run(target, async () => operations.uploadPaper(slug, job.id, { version: job.version ?? 1, paper: target, file_name: file.name.slice(0, 200), media_type: UPLOAD_MEDIA[file.type], content_base64: await readBase64(file) }), 'Could not upload the file.');
  };
  const choose = (key: PaperKey) => { setTarget(key); input.current?.click(); };
  const mark = (key: PaperKey, received: boolean) => run(key, () => operations.markPaper(slug, { id: job.id, version: job.version ?? 1 }, key, received), 'Could not update the paper.');
  const data = invoice.data;
  const canSend = !!data && !data.blocker && data.status !== 'QUEUED';

  return <Card title="Papers" icon={FileText} aside={`${PAPERS.filter(({ key }) => job.papers?.[key]).length} of ${PAPERS.length} received`}>
    <input ref={input} type="file" accept={UPLOAD_ACCEPT} className="sr-only" aria-label="Paper file" tabIndex={-1}
      onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) upload(file); }} />
    <ul className="space-y-1">
      {PAPERS.map(({ key, name, help }) => {
        const at = job.papers?.[key], file = files.data?.find(row => row.kind === key);
        return <li key={key} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
          {at ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" /> : <Circle className="h-4 w-4 shrink-0 text-slate-300" aria-hidden="true" />}
          <div className="min-w-0 flex-1"><div className="font-medium text-slate-900">{name}</div>
            <div className="break-words text-xs text-slate-500">{file ? <a className="text-app-accent hover:underline" href={operations.paperFileUrl(slug, job.id, key)} target="_blank" rel="noopener">{file.file_name}</a> : at ? `Received ${dateTime(at, zone)}, no file` : help}</div></div>
          {busy === key ? <span className="text-xs text-slate-500" role="status">Saving…</span> : <div className="flex shrink-0 gap-1.5">
            <button type="button" disabled={!!busy} className="app-row-button" onClick={() => choose(key)} aria-label={`${file ? 'Replace' : 'Upload'} ${name}`}>{file ? 'Replace' : 'Upload'}</button>
            {at ? <button type="button" disabled={!!busy} className="app-row-button" onClick={() => { void mark(key, false); }} aria-label={`Mark ${name} not received`}>Undo</button>
              : <button type="button" disabled={!!busy} className="app-row-button" onClick={() => { void mark(key, true); }} aria-label={`Mark ${name} received without a file`}>Received</button>}
          </div>}
        </li>;
      })}
    </ul>
    {error && <p role="alert" className="mt-2 text-xs text-rose-700">{error}</p>}
    {data && <div className="mt-3 space-y-2 border-t border-slate-100 pt-3" aria-label="Carrier invoice">
      <p className="text-sm font-medium text-slate-900">Carrier invoice</p>
      <p className={`text-xs ${data.status === 'FAILED' ? 'text-rose-700' : data.status === 'SENT' ? 'text-emerald-700' : 'text-slate-500'}`} role={data.status === 'FAILED' ? 'alert' : undefined}>{invoiceLine(data, zone)}</p>
      <div className="flex flex-wrap gap-2">
        <a className="app-row-button" href={operations.carrierInvoicePdfUrl(slug, job.id)} target="_blank" rel="noopener">View invoice</a>
        <button type="button" className="app-row-button" disabled={!canSend || !!busy}
          onClick={() => { void run('send', () => operations.sendCarrierInvoice(slug, job.id), 'Could not send the invoice.'); }}>
          {busy === 'send' ? 'Sending…' : data.status === 'SENT' || data.status === 'FAILED' ? 'Send again' : 'Send invoice'}</button>
      </div>
    </div>}
  </Card>;
}
