import { useEffect, useRef, useState } from 'react';
import { Phone, Smartphone } from 'lucide-react';
import { ORDER_LIFECYCLE_LABELS, type OrderLifecycle } from '../domain/operations';
import { formatWhen } from '../components/orders/OrderDossierSections';
import { Dialog, DialogBody, DialogHeader } from '../components/ui/Dialog';
import { useEntityDialog } from '../components/entities/useEntityDialog';
import { OrderChat } from '../components/chat/OrderChat';
import { Tabs } from '../components/ui/Tabs';
import { Button } from './ui';
import { formatPhone, phoneHref } from '../lib/phone';
import type { DriverOrder } from './driverDayPlan';
import { driverAppDownloadUrl, driverAppLauncher, driverAppOrderUrl } from './driverAppLaunch';

const statusLabel = (status: string) => ORDER_LIFECYCLE_LABELS[status as OrderLifecycle] ?? status;

export function DriverOrderDialog({ timeZone, slug, order, onClose }: {
  timeZone: string; slug: string; order: DriverOrder; onClose: () => void;
}) {
  useEntityDialog(true, onClose);
  const [checkingApp, setCheckingApp] = useState(false);
  const [appNotInstalled, setAppNotInstalled] = useState(false);
  const cancelLaunchRef = useRef<(() => void) | null>(null);
  const done = order.status === 'COMPLETED';
  const downloadUrl = driverAppDownloadUrl();

  useEffect(() => () => { cancelLaunchRef.current?.(); }, []);
  useEffect(() => {
    cancelLaunchRef.current?.();
    cancelLaunchRef.current = null;
    setCheckingApp(false);
    setAppNotInstalled(false);
  }, [order.id]);

  const handleStartRoute = () => {
    cancelLaunchRef.current?.();
    setAppNotInstalled(false);
    setCheckingApp(true);
    cancelLaunchRef.current = driverAppLauncher.launch(driverAppOrderUrl(slug, order.id), {
      onOpened: () => {
        cancelLaunchRef.current = null;
        setCheckingApp(false);
      },
      onNotInstalled: () => {
        cancelLaunchRef.current = null;
        setCheckingApp(false);
        setAppNotInstalled(true);
      },
    });
  };
  return <Dialog size="md" onClose={onClose}>
    <DialogHeader onClose={onClose} title={<><span>{order.number}</span><span className="px-2 py-0.5 text-xs font-medium rounded-full bg-slate-100 text-slate-700">{statusLabel(order.status)}</span></>} description={`${order.service_name || 'Delivery'} · scheduled ${formatWhen(order.scheduled_at, timeZone)}`} />
    <DialogBody className="space-y-5">
      <Tabs label={`${order.number} details`} keepMounted={false} items={[
        { id: 'order', label: 'Order', content: <div className="space-y-5">
      <section className="rounded-xl border border-slate-200 p-5 space-y-4 text-sm">
        <h4 className="app-section-title">Stops</h4>
        {order.stops.map((stop, index) => {
          const items = order.items.filter(item => (stop.kind === 'PICKUP' ? item.pickup_id : item.delivery_id) === stop.id);
          return <div key={stop.id} className="space-y-1 border-t border-slate-100 pt-3 first-of-type:border-0 first-of-type:pt-0">
            <p className="font-medium text-slate-900"><span className={`mr-2 inline-block h-2 w-2 rounded-full ${stop.kind === 'PICKUP' ? 'bg-emerald-500' : 'bg-app-accent'}`} />{index + 1}. {stop.kind === 'PICKUP' ? 'Pickup' : 'Delivery'} · {stop.address.text}</p>
            {(stop.contact_name || stop.phone) && <p className="text-slate-600">{stop.contact_name}{phoneHref(stop.phone) ? <> · <a className="inline-flex items-center gap-1 text-inherit hover:underline" href={phoneHref(stop.phone)} aria-label={`Call ${stop.contact_name || 'stop contact'}`}><Phone className="h-3 w-3" aria-hidden="true" />{formatPhone(stop.phone)}</a></> : stop.phone ? <> · {formatPhone(stop.phone)}</> : null}</p>}
            {(stop.window_start || stop.window_end) && <p className="text-xs text-slate-500">{stop.kind === 'PICKUP' ? 'Ready' : 'Deliver'} {stop.window_start ? `from ${formatWhen(stop.window_start, timeZone)}` : ''} {stop.window_end ? `by ${formatWhen(stop.window_end, timeZone)}` : ''}</p>}
            {stop.instructions && <p className="text-xs text-slate-600">Instructions: {stop.instructions}</p>}
            {stop.liftgate && <p className="text-xs font-medium text-slate-700">Power liftgate needed</p>}
            {items.length > 0 && <p className="text-xs text-slate-500">{items.map(item => `${item.quantity} × ${item.description || 'package'}${item.fragile ? ' (fragile)' : ''}`).join(', ')}</p>}
          </div>;
        })}
      </section>
      <section className="rounded-xl border border-slate-200 p-5 space-y-3 text-sm">
        <h4 className="app-section-title">Delivery</h4>
        {done ? (
          <p className="text-emerald-700">Delivered {formatWhen(order.completed_at, timeZone)}.</p>
        ) : (
          <div className="space-y-3">
            <p className="text-slate-600">Start and complete routes in the Dispatra Driver app.</p>
            <Button type="button" loading={checkingApp} disabled={checkingApp} onClick={handleStartRoute}>
              <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{checkingApp ? 'Opening driver app…' : 'Start route'}</span>
            </Button>
            {appNotInstalled && (
              <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 space-y-1.5">
                <p className="font-medium">Dispatra Driver app is not installed on this device.</p>
                <p>Download and install the Dispatra Driver app to start routes and complete deliveries.</p>
                {downloadUrl && (
                  <a href={downloadUrl} target="_blank" rel="noopener noreferrer" className="inline-block font-medium text-app-accent underline underline-offset-2">
                    Download driver app
                  </a>
                )}
              </div>
            )}
          </div>
        )}
      </section>
        </div> },
        { id: 'message', label: 'Message', content: <OrderChat slug={slug} orderId={order.id} orderNumber={order.number} driverOnly /> },
      ]} />
    </DialogBody>
  </Dialog>;
}
