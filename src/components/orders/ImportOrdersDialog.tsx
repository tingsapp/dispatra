import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../ui/button';
import { Dialog, DialogBody, DialogFooter, DialogHeader } from '../ui/Dialog';
import { Select } from '../ui/Select';
import { allOperations, operations, type EmailIntake } from '../../operations/api';
import type { Notify } from '../ui/popupFeedback';
import { EMAIL_ERRORS } from './EmailIntake';

/** Same cap the API applies to an uploaded or emailed spreadsheet. */
const MAX_BYTES = 4_000_000;
const ACCEPT = '.csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const contentBase64 = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1] ?? ''); reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

export function fileProblem(file: File | null) {
  if (!file) return 'Choose a .csv or .xlsx file.';
  if (!/\.(csv|xlsx)$/i.test(file.name)) return 'Choose a .csv or .xlsx file.';
  if (file.size === 0) return 'The file is empty.';
  if (file.size > MAX_BYTES) return 'The file is larger than 4 MB.';
  return null;
}

export type ImportUpload = { shipper_id: string; filename: string; content_base64: string };

/** Choose a Shipper's spreadsheet of orders; the page uploads it and the Order agent reads it like an emailed one. */
export function ImportOrdersDialog({ slug, onClose, onImport }: { slug: string; onClose: () => void; onImport: (upload: ImportUpload) => void }) {
  const shippers = useQuery({ queryKey: ['operations', slug, 'shippers'], queryFn: () => allOperations.shippers(slug) });
  const [shipperId, setShipperId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const options = (shippers.data ?? []).filter(s => s.status === 'ACTIVE' && s.warehouse).map(s => ({ value: s.id, label: s.company_name || s.name }));
  const upload = async () => {
    const problem = !shipperId ? 'Choose the Shipper these orders are for.' : fileProblem(file);
    if (problem) { setError(problem); return; }
    setBusy(true); setError('');
    try { onImport({ shipper_id: shipperId, filename: file!.name, content_base64: await contentBase64(file!) }); }
    catch { setError('Could not read the file. Choose it again.'); setBusy(false); }
  };
  return <Dialog size="form" onClose={() => { if (!busy) onClose(); }}>
    <DialogHeader onClose={onClose} closeDisabled={busy} title="Import orders" description="Upload a Shipper's spreadsheet. The Order agent books each row, or leaves a draft when details are missing." />
    <DialogBody className="space-y-4">
      <div className="text-sm font-medium text-slate-700">Shipper
        <Select aria-label="Shipper" value={shipperId} onValueChange={setShipperId} placeholder={shippers.isPending ? 'Loading Shippers…' : 'Choose a Shipper'} className="mt-1 w-full" options={options} />
      </div>
      {shippers.error && <p role="alert" className="text-sm text-rose-700">{shippers.error.message}</p>}
      <label className="block text-sm font-medium text-slate-700">File
        <input className="app-input mt-1 w-full" type="file" accept={ACCEPT} disabled={busy} onChange={event => { setFile(event.target.files?.[0] ?? null); setError(''); }} />
        <span className="mt-1 block text-xs font-normal text-slate-500">CSV or XLSX, up to 4 MB and 1,000 rows. Column names can be your own.</span>
      </label>
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    </DialogBody>
    <DialogFooter>
      <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
      <Button type="button" loading={busy} onClick={() => void upload()}>Import</Button>
    </DialogFooter>
  </Dialog>;
}

/** Upload a chosen spreadsheet; `busy` stays on from the upload until the Order agent has read it. */
export function useOrderImport(slug: string | undefined, notify: Notify) {
  const [uploading, setUploading] = useState(false);
  const [importing, setImporting] = useState<EmailIntake | null>(null);
  useImportProgress(slug, importing, (message, tone) => { setImporting(null); notify(message, tone); });
  const start = async (upload: ImportUpload) => {
    if (!slug) return;
    setUploading(true);
    try { setImporting(await operations.importOrders(slug, upload)); }
    catch (reason) { notify(`${upload.filename} could not be uploaded. ${reason instanceof Error ? reason.message : ''}`.trim(), 'error'); }
    finally { setUploading(false); }
  };
  return { busy: uploading || !!importing, start };
}

/** Follow a queued import until the agent has read it, then refresh Orders and drafts and say how it went. */
export function useImportProgress(slug: string | undefined, row: EmailIntake | null, onDone: (message: string, tone: Parameters<Notify>[1]) => void) {
  const queryClient = useQueryClient();
  const progress = useQuery({ queryKey: ['operations', slug, 'email-intakes', row?.id], queryFn: () => operations.emailIntake(slug!, row!.id),
    enabled: !!slug && !!row, refetchInterval: query => query.state.data?.status === 'RECEIVED' || !query.state.data ? 5000 : false });
  const status = progress.data?.status;
  useEffect(() => {
    if (!row || !status || status === 'RECEIVED') return;
    void queryClient.invalidateQueries({ queryKey: ['operations', slug, 'orders'] });
    void queryClient.invalidateQueries({ queryKey: ['operations', slug, 'email-intakes'] });
    const name = row.subject.replace(/^Imported file: /, '');
    if (status === 'FAILED') onDone(`${name} could not be read. ${EMAIL_ERRORS[progress.data?.error_code ?? ''] ?? ''}`.trim(), 'error');
    else if (status === 'NOT_AN_ORDER') onDone(`No orders were found in ${name}.`, 'warning');
    else onDone(`${name} was read. Its orders and drafts are in this list.`, 'success');
  }, [row?.id, status]); // eslint-disable-line react-hooks/exhaustive-deps
}
