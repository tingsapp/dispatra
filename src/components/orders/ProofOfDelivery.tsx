import { useQuery } from '@tanstack/react-query';
import { operations } from '../../operations/api';
import { formatWhen } from './OrderDossierSections';
import { PhotoThumbnails } from '../ui/PhotoViewer';

export const proofAvailable = (status?: string | null) => status === 'COMPLETED';
export const evidenceUrl = (slug: string, id: string) => `/api/v1/companies/${slug}/evidence/${id}`;

/** Proof of delivery for a completed Order: recipient, signature and photos, shared by the shipper and dispatcher order details. */
export function ProofOfDelivery({ slug, orderId, timeZone }: { slug: string; orderId: string; timeZone: string }) {
  const proof = useQuery({ queryKey: ['delivery-proof', slug, orderId], queryFn: () => operations.deliveryProof(slug, orderId) });
  return <section className="rounded-xl border border-slate-200 p-5 space-y-3 text-sm" aria-label="Proof of delivery">
    <h4 className="app-section-title">Proof of delivery</h4>
    {proof.isPending && <p role="status" className="text-slate-500">Loading proof of delivery…</p>}
    {proof.error && <p role="alert" className="text-red-700">{proof.error instanceof Error ? proof.error.message : 'Could not load proof of delivery.'}</p>}
    {proof.data?.length === 0 && <p className="text-slate-500">No proof of delivery recorded.</p>}
    {proof.data?.map(stop => <div key={stop.stop_id} className="space-y-2 border-t border-slate-100 pt-3 first-of-type:border-0 first-of-type:pt-0">
      <div><p className="font-medium text-slate-900">{stop.address.text}</p><p className="text-xs text-slate-500">Delivered {formatWhen(stop.completed_at, timeZone)}</p></div>
      <p className="text-slate-700">{stop.completed_by_dispatcher ? 'Completed by dispatcher – no proof of delivery' : stop.unattended ? 'Unattended – left at a safe place' : `Received by ${stop.recipient_name || 'recipient'}`}</p>
      {stop.labels_scanned != null && <p className={stop.labels_scanned < stop.labels ? 'text-amber-700' : 'text-slate-700'}>Labels scanned {stop.labels_scanned}/{stop.labels}{stop.labels_scanned < stop.labels ? ' · some labels were not scanned' : ''}</p>}
      {stop.evidence.length > 0 && <PhotoThumbnails className="flex flex-wrap gap-3" thumbClassName="h-28 w-44 rounded-lg border border-slate-200 bg-white object-contain"
        photos={stop.evidence.map(item => ({ src: evidenceUrl(slug, item.id), alt: `${item.kind === 'SIGNATURE' ? 'Signature' : 'Photo'} for ${stop.address.text}`, caption: `${item.kind === 'SIGNATURE' ? 'Signature' : 'Photo'} · ${stop.address.text} · ${formatWhen(item.captured_at, timeZone)}` }))}>
        {(_photo, index) => <span className="mt-1 block text-xs text-slate-500">{stop.evidence[index].kind === 'SIGNATURE' ? 'Signature' : 'Photo'} · {formatWhen(stop.evidence[index].captured_at, timeZone)}</span>}
      </PhotoThumbnails>}
    </div>)}
  </section>;
}
