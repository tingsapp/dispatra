import { CarrierPortal } from './CarrierPortal';
import { DeskPortal } from './DeskPortal';

/** /freight/desk is the dispatcher portal; /freight/carrier is the shipper account used as the carrier. Sample data only. */
export default function FreightPreview() {
  const path = location.pathname;
  if (path.startsWith('/freight/desk')) return <DeskPortal />;
  if (path.startsWith('/freight/carrier')) return <CarrierPortal />;
  return <main className="mx-auto max-w-lg space-y-4 px-6 py-24"><h1 className="text-3xl font-medium">Dispatra freight preview</h1><p className="text-slate-600">Sample data only. Nothing is saved.</p>
    <ul className="space-y-2 text-lg"><li><a className="underline underline-offset-4" href="/freight/desk">Dispatcher portal (Dispatra desk) →</a></li><li><a className="underline underline-offset-4" href="/freight/carrier">Carrier account (today's shipper account) →</a></li></ul></main>;
}
