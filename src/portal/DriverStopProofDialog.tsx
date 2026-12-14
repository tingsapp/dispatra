import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { operations } from '../operations/api';
import { confirmDialog } from '../components/ui/ConfirmDialog';
import { evidenceUrl } from '../components/orders/ProofOfDelivery';
import { Dialog, DialogBody, DialogHeader } from '../components/ui/Dialog';
import { useEntityDialog } from '../components/entities/useEntityDialog';
import { SignaturePad } from './SignaturePad';
import { Button, Notice } from './ui';
import { withOpenIssues } from '../components/orders/openIssues';
import { openIssuesAt, type DriverDayStop, type DriverRoute, type DriverVisit } from './driverDayPlan';

const contentBase64 = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1] ?? ''); reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

/** Upload POD for the arrived delivery on the driver dashboard. */
export function DriverStopProofDialog({ slug, row, route, onClose }: { slug: string; row: DriverDayStop; route: DriverRoute; onClose: () => void }) {
  useEntityDialog(true, onClose);
  const cache = useQueryClient();
  const done = async () => {
    await Promise.all(['driver-orders', 'driver-routes', 'driver-profile'].map(key => cache.invalidateQueries({ queryKey: [key, slug] })));
    onClose();
  };
  return <Dialog size="form" onClose={onClose}>
    <DialogHeader title="Upload POD" description={`${row.order.number} · Delivery · ${row.stop.address.text}`} onClose={onClose} />
    <DialogBody>
      <ol>{row.visit && <StopProofControls slug={slug} orderNumber={row.order.number} openIssues={openIssuesAt(route, row.order, row.visit)} route={route} visit={row.visit} onChange={done} />}</ol>
    </DialogBody>
  </Dialog>;
}

function StopProofControls({ slug, orderNumber, openIssues = [], route, visit, onChange }: { slug: string; orderNumber: string; openIssues?: string[]; route: DriverRoute; visit: DriverVisit; onChange: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [recipient, setRecipient] = useState('');
  const [unattended, setUnattended] = useState(false);
  const [safePlacement, setSafePlacement] = useState(false);
  const cache = useQueryClient();
  const evidenceQuery = useQuery({ queryKey: ['driver-evidence', slug, visit.stop_id], queryFn: () => operations.stopEvidence(slug, visit.stop_id), enabled: visit.stop.kind === 'DROPOFF' && route.status === 'IN_PROGRESS' && !!visit.arrived_at && visit.status !== 'COMPLETED' });
  const evidence = evidenceQuery.data ?? [];
  const signature = [...evidence].reverse().find(item => item.kind === 'SIGNATURE');
  const photo = [...evidence].reverse().find(item => item.kind === 'PHOTO');
  const call = async (action: () => Promise<unknown>) => { setBusy(true); setError(undefined); try { await action(); await onChange(); } catch (cause) { setError(cause); } finally { setBusy(false); } };
  const save = async (kind: 'PHOTO' | 'SIGNATURE', content: string, mediaType: 'image/png' | 'image/jpeg') => {
    setBusy(true); setError(undefined);
    try { const saved = await operations.uploadEvidence(slug, visit.stop_id, kind, content, mediaType); if (typeof saved.id !== 'string') throw new Error('Evidence response was incomplete.'); await cache.invalidateQueries({ queryKey: ['driver-evidence', slug, visit.stop_id] }); }
    catch (cause) { setError(cause); } finally { setBusy(false); }
  };
  const uploadPhoto = async (file?: File) => {
    if (!file) return;
    if (file.size > 2_000_000 || !['image/png', 'image/jpeg'].includes(file.type)) { setError(new Error('Choose a PNG or JPEG photo up to 2 MB.')); return; }
    await save('PHOTO', await contentBase64(file), file.type as 'image/png' | 'image/jpeg');
  };
  const linked = route.items?.filter(item => item.delivery_id === visit.stop_id) ?? [];
  const quantities = Object.fromEntries(linked.map(item => [item.id, item.quantity]));
  const proofReady = unattended ? safePlacement && !!photo : !!recipient.trim() && !!signature && (!visit.stop.photo_required || !!photo);
  const evidenceIds = [signature, photo].filter(Boolean).map(item => item!.id);
  return <li className="rounded-lg border border-slate-200 p-4 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-medium">{visit.position + 1}. Delivery</p><p className="text-sm text-slate-600">{visit.stop.address.text}</p></div><span className="text-xs text-slate-500">{visit.status === 'COMPLETED' ? 'Completed' : 'Arrived'}</span></div>
    <Notice error={error || evidenceQuery.error} />
    <div className="space-y-3">
      {visit.stop.unattended_allowed && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={unattended} onChange={event => setUnattended(event.target.checked)} />Recipient not available – leave unattended</label>}
      {unattended ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={safePlacement} onChange={event => setSafePlacement(event.target.checked)} />Safe placement confirmed</label> : <>
        <label className="block text-sm">Recipient name<input className="app-input mt-1 w-full" value={recipient} onChange={event => setRecipient(event.target.value)} required /></label>
        {signature ? <div className="space-y-1"><p className="text-sm">Signature saved</p><img src={evidenceUrl(slug, signature.id)} alt="Saved signature" className="h-24 rounded-lg border border-slate-200 bg-white object-contain" /></div> : <SignaturePad disabled={busy} onSave={content => save('SIGNATURE', content, 'image/png')} />}
      </>}
      {(unattended || visit.stop.photo_required) && <label className="block text-sm">{unattended ? 'Delivery photo' : 'Required delivery photo'}<input className="app-input mt-1 w-full" type="file" accept="image/png,image/jpeg" capture="environment" disabled={busy} onChange={event => void uploadPhoto(event.target.files?.[0])} /></label>}
      {photo && <img src={evidenceUrl(slug, photo.id)} alt="Saved delivery photo" className="h-24 rounded-lg border border-slate-200 bg-white object-contain" />}
      <Button type="button" disabled={busy || !proofReady} onClick={() => void confirmDialog(withOpenIssues(
        { title: `Complete delivery for ${orderNumber}?`, message: 'Your proof of delivery is submitted and this delivery is marked completed. This can’t be undone.', confirmLabel: 'Complete delivery' },
        openIssues)).then(ok => ok && call(() => operations.completeStop(slug, route, visit.id, { quantities, recipient_name: unattended ? '' : recipient.trim(), unattended, safe_placement: unattended && safePlacement, evidence_ids: unattended ? (photo ? [photo.id] : []) : evidenceIds })))}>Confirm delivery</Button>
    </div>
  </li>;
}

