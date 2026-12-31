import { useRef, useState } from 'react';
import { useQuery, useQueryClient, useQueries } from '@tanstack/react-query';
import { Eye, Send, Trash2, Upload } from 'lucide-react';
import { Dialog, DialogFooter, DialogHeader } from '../components/ui/Dialog';
import { Button } from '../components/ui/button';
import { DatePicker } from '../components/ui/DatePicker';
import { confirmDialog } from '../components/ui/ConfirmDialog';
import { operations, type CarrierDocument } from '../operations/api';
import { UPLOAD_MEDIA, readBase64 } from '../lib/fileUpload';
import { Chip } from './ui';

type Kind = CarrierDocument['kind'];
/** The carrier packet brokers ask for. Required ones count toward Missing; `expires` ones need an expiry date. */
export const DOCUMENT_KINDS: { kind: Kind; name: string; help: string; required: boolean; expires: boolean }[] = [
  { kind: 'DISPATCH_AGREEMENT', name: 'Dispatch agreement', help: 'Signed agreement between you and the carrier.', required: true, expires: false },
  { kind: 'OPERATING_AUTHORITY', name: 'Operating authority', help: 'MC authority letter, or NSC / CVOR certificate.', required: true, expires: true },
  { kind: 'INSURANCE', name: 'Certificate of insurance', help: 'Auto liability and cargo coverage.', required: true, expires: true },
  { kind: 'TAX_FORM', name: 'W-9 or business number', help: 'W-9 for US carriers; GST/BN letter for Canadian.', required: true, expires: false },
  { kind: 'FACTORING_NOA', name: 'Factoring notice (NOA)', help: 'Only if the carrier factors its invoices.', required: false, expires: false },
  { kind: 'VOID_CHEQUE', name: 'Void cheque', help: 'For brokers paying the carrier directly.', required: false, expires: false },
  { kind: 'POWER_OF_ATTORNEY', name: 'Limited power of attorney', help: 'Only if you sign rate cons for the carrier.', required: false, expires: false },
];
const EXPIRING_DAYS = 30;
export type DocState = 'Valid' | 'Expiring' | 'Expired' | 'Missing' | 'No expiry date' | 'Optional';
const TONES: Record<DocState, 'green' | 'amber' | 'red' | 'grey'> = { Valid: 'green', Expiring: 'amber', Expired: 'red', Missing: 'red', 'No expiry date': 'amber', Optional: 'grey' };
const todayIso = () => new Date().toISOString().slice(0, 10);
const daysUntil = (iso: string, today = todayIso()) => Math.round((Date.parse(iso) - Date.parse(today)) / 86_400_000);
const shortDay = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-CA', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });

/** One status rule for the tab, the Overview and the summary: Valid, Expires in N days, Expired, Missing, No expiry date, Optional. */
export function documentState(kind: typeof DOCUMENT_KINDS[number], file: CarrierDocument | undefined, today = todayIso()): { state: DocState; label: string } {
  if (!file) return kind.required ? { state: 'Missing', label: 'Missing' } : { state: 'Optional', label: 'Optional' };
  if (kind.expires && !file.expires_on) return { state: 'No expiry date', label: 'No expiry date' };
  if (file.expires_on) {
    const days = daysUntil(file.expires_on, today);
    if (days < 0) return { state: 'Expired', label: `Expired ${shortDay(file.expires_on)}` };
    if (days <= EXPIRING_DAYS) return { state: 'Expiring', label: days === 0 ? 'Expires today' : `Expires in ${days} day${days === 1 ? '' : 's'}` };
  }
  return { state: 'Valid', label: 'Valid' };
}

/** Counts for the Overview: problems are Missing and Expired; Expiring and No expiry date need attention soon. */
export function documentSummary(files: CarrierDocument[]) {
  const states = DOCUMENT_KINDS.map(kind => documentState(kind, files.find(file => file.kind === kind.kind)).state);
  const count = (state: DocState) => states.filter(value => value === state).length;
  const parts = [count('Missing') && `${count('Missing')} missing`, count('Expired') && `${count('Expired')} expired`,
    count('Expiring') && `${count('Expiring')} expiring soon`, count('No expiry date') && `${count('No expiry date')} without expiry date`].filter(Boolean) as string[];
  return { problems: count('Missing') + count('Expired'), warnings: count('Expiring') + count('No expiry date'), text: parts.join(' · ') || 'All valid' };
}

const documentsQuery = (slug: string, carrierId: string) => ({ queryKey: ['operations', slug, 'carrier-documents', carrierId], queryFn: () => operations.carrierDocuments(slug, carrierId) });
/** The signed-in carrier's own papers (carrier portal). */
export const useOwnCarrierDocuments = (slug: string) => useQuery({ queryKey: ['carrier-own-documents', slug], queryFn: () => operations.ownCarrierDocuments(slug) });
export const useCarrierDocuments = (slug: string, carrierId: string) => useQuery(documentsQuery(slug, carrierId));

/** Carriers whose papers need attention, for the menu badge: urgent when any is missing or expired. */
export function useCarrierPaperAlerts(slug: string, carrierIds: string[]) {
  const results = useQueries({ queries: carrierIds.map(id => documentsQuery(slug, id)) });
  const summaries = results.filter(result => result.data).map(result => documentSummary(result.data!));
  return { count: summaries.filter(row => row.problems + row.warnings > 0).length, urgent: summaries.some(row => row.problems > 0) };
}

const MEDIA = UPLOAD_MEDIA;

function UploadDialog({ slug, carrierId, own = false, kind, replacing, onClose, onDone }: { slug: string; carrierId: string; own?: boolean; kind: Kind; replacing?: CarrierDocument; onClose: () => void; onDone: () => void }) {
  const meta = DOCUMENT_KINDS.find(row => row.kind === kind);
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [expires, setExpires] = useState(replacing?.expires_on ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const name = meta?.name ?? 'Other document';
  const upload = async () => {
    if (!file) { setError('Choose a PDF, JPG or PNG file.'); return; }
    const media = MEDIA[file.type];
    if (!media) { setError('Upload a PDF, JPG or PNG file.'); return; }
    if (file.size > 5_000_000) { setError('Files can be at most 5 MB.'); return; }
    if (meta?.expires && !expires) { setError(`Enter the date this ${name.toLowerCase()} expires.`); return; }
    setSaving(true); setError('');
    try {
      const body = { kind, file_name: file.name.slice(0, 200), media_type: media, content_base64: await readBase64(file), expires_on: expires || null };
      await (own ? operations.uploadOwnCarrierDocument(slug, body) : operations.uploadCarrierDocument(slug, carrierId, body));
      onDone();
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not upload the file.'); }
    finally { setSaving(false); }
  };
  return <Dialog onClose={onClose} size="md" label={`Upload ${name}`}>
    <DialogHeader onClose={onClose} title={`${replacing ? 'Replace' : 'Upload'} ${name.toLowerCase()}`} description={replacing ? `Replaces ${replacing.file_name}.` : 'PDF, JPG or PNG, up to 5 MB.'} />
    <div className="app-dialog-body space-y-4 p-6 text-sm">
      <div><input ref={input} type="file" accept="application/pdf,image/png,image/jpeg" className="sr-only" aria-label="File" onChange={event => { setFile(event.target.files?.[0] ?? null); setError(''); }} />
        <Button type="button" variant="outline" onClick={() => input.current?.click()}><Upload className="h-3.5 w-3.5" aria-hidden="true" />{file ? 'Choose another file' : 'Choose file'}</Button>
        {file && <span className="ml-3 text-slate-700">{file.name} · {(file.size / 1_000_000).toFixed(1)} MB</span>}</div>
      {(meta?.expires || kind === 'OTHER') && <div className="max-w-xs"><span className="app-label">Expires on{!meta?.expires && <span className="font-normal text-slate-400"> (optional)</span>}</span>
        <DatePicker aria-label="Expires on" value={expires} onValueChange={setExpires} placeholder="Pick a date" /></div>}
      {error && <p role="alert" className="text-rose-700">{error}</p>}
    </div>
    <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="button" loading={saving} onClick={() => void upload()}>Upload</Button></DialogFooter>
  </Dialog>;
}

/** The carrier's paperwork: status for each packet document, View opens the file, Upload or Replace adds it. */
/** The carrier file's papers. `own`: the carrier portal, where a carrier views and uploads its own papers but never deletes them. */
export function CarrierDocumentsTab({ slug, carrierId, own = false }: { slug: string; carrierId: string; own?: boolean }) {
  const cache = useQueryClient();
  const desk = useQuery({ ...documentsQuery(slug, carrierId), enabled: !own });
  const mine = useQuery({ queryKey: ['carrier-own-documents', slug], queryFn: () => operations.ownCarrierDocuments(slug), enabled: own });
  const query = own ? mine : desk;
  const [uploading, setUploading] = useState<{ kind: Kind; replacing?: CarrierDocument } | null>(null);
  const [request, setRequest] = useState<{ state: 'idle' | 'sending' | 'done' | 'error'; text?: string }>({ state: 'idle' });
  const files = query.data ?? [];
  const refresh = () => cache.invalidateQueries({ queryKey: own ? ['carrier-own-documents', slug] : ['operations', slug, 'carrier-documents', carrierId] });
  const remove = async (file: CarrierDocument) => {
    if (!(await confirmDialog({ title: `Delete ${file.file_name}?`, message: 'The file is removed from this carrier. This cannot be undone.', confirmLabel: 'Delete file', tone: 'danger' }))) return;
    await operations.deleteCarrierDocument(slug, file);
    await refresh();
  };
  const view = (file: CarrierDocument) => <a href={own ? operations.ownCarrierDocumentUrl(slug, file.id) : operations.carrierDocumentUrl(slug, file.id)} target="_blank" rel="noopener" className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100" aria-label={`View ${file.file_name}`}><Eye className="h-3.5 w-3.5" aria-hidden="true" />View</a>;
  const fileLine = (file: CarrierDocument) => <div className="mt-0.5 text-xs text-slate-500">{file.file_name} · uploaded {shortDay(file.created_at)}{file.expires_on ? ` · expires ${shortDay(file.expires_on)}` : ''}</div>;
  if (query.isPending) return <p role="status" className="text-sm text-slate-500">Loading documents…</p>;
  if (query.isError) return <p role="alert" className="text-sm text-rose-700">Could not load documents. <button type="button" className="underline" onClick={() => void query.refetch()}>Try again</button></p>;
  const others = files.filter(file => file.kind === 'OTHER');
  // What the carrier is asked for: required papers that are missing or expired, plus any that lack their expiry date.
  const needed = DOCUMENT_KINDS.filter(kind => ['Missing', 'Expired', 'No expiry date'].includes(documentState(kind, files.find(file => file.kind === kind.kind)).state));
  const ask = async () => {
    const names = needed.map(kind => kind.name);
    if (!(await confirmDialog({ title: 'Ask the carrier for documents?', message: `The carrier gets a notification in its portal, and an email when it has email updates on, asking it to upload: ${names.join(', ')}.`, confirmLabel: 'Send request' }))) return;
    setRequest({ state: 'sending' });
    try { const done = await operations.requestCarrierDocuments(slug, carrierId, needed.map(kind => kind.kind)); setRequest({ state: 'done', text: `Asked the carrier for ${names.length === 1 ? names[0].toLowerCase() : `${names.length} documents`}${done.emailed ? ', by notification and email' : ' in its portal'}.` }); }
    catch (failure) { setRequest({ state: 'error', text: failure instanceof Error ? failure.message : 'Could not send the request.' }); }
  };
  return <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-slate-500">{own ? 'Upload the papers your dispatcher asks for.' : 'The carrier packet brokers ask for. Upload them yourself, or ask the carrier to upload them in its portal.'} Expiring documents are flagged {EXPIRING_DAYS} days ahead.</p>
      <div className="flex flex-wrap gap-2">
        {!own && needed.length > 0 && <Button type="button" size="sm" variant="outline" loading={request.state === 'sending'} onClick={() => void ask()}><Send className="h-3.5 w-3.5" aria-hidden="true" />Request from carrier</Button>}
        <Button type="button" size="sm" variant="outline" onClick={() => setUploading({ kind: 'OTHER' })}><Upload className="h-3.5 w-3.5" aria-hidden="true" />Upload other</Button></div></div>
    {request.state === 'done' && <p role="status" className="text-sm text-app-success">{request.text}</p>}
    {request.state === 'error' && <p role="alert" className="text-sm text-app-danger">{request.text}</p>}
    <div className="app-table-shell overflow-x-auto bg-white"><table aria-label="Documents" className="app-table w-full text-left">
      <thead><tr><th className="px-4 py-3 font-medium">Document</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3"><span className="sr-only">Actions</span></th></tr></thead>
      <tbody>
        {DOCUMENT_KINDS.map(kind => {
          const file = files.find(row => row.kind === kind.kind);
          const { state, label } = documentState(kind, file);
          return <tr key={kind.kind}>
            <td className="px-4 py-3"><div className="font-medium">{kind.name}</div>{file ? fileLine(file) : <div className="mt-0.5 text-xs text-slate-500">{kind.help}</div>}</td>
            <td className="px-4 py-3 whitespace-nowrap"><Chip tone={TONES[state]}>{label}</Chip></td>
            <td className="px-4 py-3"><div className="flex items-center justify-end gap-1">
              {file && view(file)}
              <Button type="button" size="sm" variant="outline" aria-label={`${file ? 'Replace' : 'Upload'} ${kind.name}`} onClick={() => setUploading({ kind: kind.kind, replacing: file })}>{file ? 'Replace' : 'Upload'}</Button>
              {file && !own && <button type="button" aria-label={`Delete ${file.file_name}`} className="rounded-lg p-1.5 text-rose-700 hover:bg-rose-50" onClick={() => void remove(file)}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>}
            </div></td>
          </tr>;
        })}
        {others.map(file => <tr key={file.id}>
          <td className="px-4 py-3"><div className="font-medium">Other document</div>{fileLine(file)}</td>
          <td className="px-4 py-3 whitespace-nowrap"><Chip tone={TONES[documentState({ kind: 'OTHER', name: '', help: '', required: false, expires: false }, file).state]}>{documentState({ kind: 'OTHER', name: '', help: '', required: false, expires: false }, file).label}</Chip></td>
          <td className="px-4 py-3"><div className="flex items-center justify-end gap-1">{view(file)}
            {!own && <button type="button" aria-label={`Delete ${file.file_name}`} className="rounded-lg p-1.5 text-rose-700 hover:bg-rose-50" onClick={() => void remove(file)}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>}</div></td>
        </tr>)}
      </tbody>
    </table></div>
    {uploading && <UploadDialog slug={slug} carrierId={carrierId} own={own} kind={uploading.kind} replacing={uploading.replacing} onClose={() => setUploading(null)} onDone={() => { setUploading(null); void refresh(); }} />}
  </section>;
}
