import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { allOperations, operations } from '../operations/api';
import { useOrderTracking } from '../components/orders/OrderTracking';
import { TrackingSummary, TrackingDetails } from '../components/orders/TrackingSections';
import { ShipperTrackingMap } from '../components/orders/ShipperTrackingMap';
import { ChatDialog } from '../components/chat/OrderChat';
import { Button, Notice } from './ui';
import { CarrierLoadFacts, CarrierNewLoads, plannedTimes, type CarrierOrder } from '../freight/CarrierLoads';

/** The same authorized Shipper orders feed powers selection and order details. */
export function ShipperTracking({ slug, orderId, onSelect, logoutError }: { slug: string; orderId: string | null; onSelect: (id: string) => void; logoutError?: unknown }) {
  const orders = useQuery({ queryKey: ['shipper-orders', slug], queryFn: () => allOperations.orders(slug) });
  const preferences = useQuery({ queryKey: ['booking-preferences', slug], queryFn: () => operations.bookingPreferences(slug) });
  const profile = useQuery({ queryKey: ['shipper-profile', slug], queryFn: () => operations.ownShipper(slug) });
  const rows = orders.data ?? [];
  const selected = orderId ? rows.find(order => order.id === orderId) : rows.find(order => ['ASSIGNED', 'IN_PROGRESS'].includes(order.status)) ?? rows[0];
  const { query: tracking, now } = useOrderTracking(slug, selected?.id);
  const timeZone = preferences.data?.time_zone ?? 'America/Vancouver';
  const error = orders.error || preferences.error;
  const pending = orders.isPending || preferences.isPending;
  const freightLoad = selected && (selected as unknown as CarrierOrder).facts?.broker ? selected as unknown as CarrierOrder : undefined;
  const [chatOrder, setChatOrder] = useState<{ id: string; number: string } | null>(null);
  return <>
    <ShipperTrackingMap slug={slug} tracking={tracking.error ? undefined : tracking.data} orders={rows} selectedOrderId={selected?.id} onSelect={onSelect} warehouse={profile.data?.warehouse ?? undefined} timeZone={timeZone} locationReady={!profile.isPending} viewReady={!pending && (!selected || !tracking.isPending)} />
    <div className="shipper-tracking-overlays" role="region" aria-label="Tracking">
      <section className="shipper-tracking-card shipper-tracking-summary" aria-label="Order progress">
      <div className="shipper-tracking-scroll">
      <Notice error={logoutError} />
      {error ? <><Notice error={error} /><Button variant="outline" onClick={() => Promise.all([orders.refetch(), preferences.refetch()])}>Try again</Button></>
        : pending ? <p role="status" className="text-sm text-app-muted">Loading tracking…</p>
        : !rows.length ? <div className="py-4 text-center">
          <MapPin className="mx-auto mb-3 h-8 w-8 text-slate-300" />
          <h2 className="app-section-title">No loads yet</h2>
          <p className="mt-1 text-sm text-app-muted">Loads your dispatcher books for you appear here.</p>
        </div> : <>
      <CarrierNewLoads orders={rows as unknown as CarrierOrder[]} selectedId={selected?.id} timeZone={timeZone} onSelect={onSelect} />
      {!selected ? <Notice error={new Error('This order is unavailable. Search for one of your orders to track.')} />
        : tracking.isPending ? <p role="status" className="text-sm text-app-muted">Loading tracking…</p>
        : tracking.error ? <><Notice error={tracking.error} /><Button variant="outline" onClick={() => tracking.refetch()}>Retry tracking</Button></>
        : tracking.data && <>
          <TrackingSummary tracking={tracking.data} timeZone={timeZone} title={selected.number} showDriver={false} />
          {freightLoad && <div className="mt-4"><CarrierLoadFacts order={freightLoad} feePercent={preferences.data?.dispatch_fee_percent} /></div>}
          <section className="mt-5" aria-label="Stops and timeline">
            <TrackingDetails tracking={tracking.data} timeZone={timeZone} now={now} showLocationStatus={false} showDriverContact
              onMessageDriver={() => setChatOrder({ id: selected.id, number: selected.number })} plannedTimes={freightLoad ? plannedTimes(freightLoad, timeZone) : undefined} />
          </section>
        </>}
      </>}
      </div>
      </section>
    </div>
    {chatOrder && <ChatDialog slug={slug} orderId={chatOrder.id} orderNumber={chatOrder.number} initialKind="DRIVER_SHIPPER" driverOnly onClose={() => setChatOrder(null)} />}
  </>;
}
