import { NotificationChat } from '../components/chat/NotificationChat';
import { LiveNotices } from '../components/chat/LiveNotices';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { operations } from '../operations/api';
import { BarChart2, ClipboardList, UserRound, Shield, Plus, MapPin, MessageSquare, Send, Truck, Users } from 'lucide-react';
import { CarrierPages } from '../freight/CarrierPortal';
import { CarrierDrivers, CarrierTrucks } from '../freight/CarrierFleet';
import { PortalShell } from './PortalShell';
import { CustomerProfile } from './ProfilePage';
import { PasswordPage } from './PasswordPage';
import { ShipperOrders } from './ShipperOrders';
import { ShipperTracking } from './ShipperTracking';
import { Button, Notice } from './ui';
import { NotificationBell } from './Notifications';
import { useSync } from './sync';
import { useCompanyChannel, useChatInbox } from '../chat/api';
import { ChatWorkspace } from '../components/chat/ChatWorkspace';

export const shipperPages = [
  { path: 'tracking', label: 'Home', icon: MapPin },
  { path: 'offers', label: 'Offers', icon: Send },
  { path: 'orders', label: 'Loads', icon: ClipboardList },
  { path: 'trucks', label: 'Trucks', icon: Truck },
  { path: 'drivers', label: 'Drivers', icon: Users },
  { path: 'messages', label: 'Chat', icon: MessageSquare },
  { path: 'earnings', label: 'Earnings', icon: BarChart2 },
  { path: 'profile', label: 'Profile', icon: UserRound },
  { path: 'settings', label: 'Settings', icon: UserRound },
  { path: 'billing', label: 'Billing', icon: UserRound },
  { path: 'integration', label: 'Integration', icon: UserRound },
  { path: 'help', label: 'Help', icon: UserRound },
];
const IN_MENU = ['offers', 'orders', 'trucks', 'drivers', 'messages', 'earnings'];
const DESCRIPTIONS: Record<string, string> = {
  tracking: 'Your trucks and loads on the map.', offers: 'Loads Dispatra offers you. The first carrier to accept gets the load.', orders: 'Loads you accepted, from rate con to paid.',
  trucks: 'Your trucks and where each one is empty next.', drivers: 'Your drivers and the truck each one drives.', messages: 'Conversations with your Dispatra dispatcher and your drivers.',
  earnings: 'What each load paid and your weekly report.', profile: 'Your details and account security.', settings: 'Company, rates and documents.',
  billing: 'Dispatra dispatch invoices and your card.', integration: 'ELD, mailbox, load boards and factoring.', help: 'How offers and payments work.',
};export function ShipperPortal({ slug, company, login, onLogout, loggingOut, logoutError }: {
  slug: string; company: string; login: string; onLogout: () => void; loggingOut: boolean; logoutError: unknown;
}) {
  const [notificationChat, setNotificationChat] = useState<string | null>(null);
  const [profileSection, setProfileSection] = useState<'details' | 'security'>('details');
  const [newOrderOpen, setNewOrderOpen] = useState(false);
  const [url, setUrl] = useState(() => new URL(location.href));
  useEffect(() => { const sync = () => setUrl(new URL(location.href)); window.addEventListener('popstate', sync); return () => window.removeEventListener('popstate', sync); }, []);
  const go = (href: string) => { if (href !== location.pathname + location.search) history.pushState(null, '', href); setUrl(new URL(location.href)); window.scrollTo(0, 0); };
  useSync(slug, 'SHIPPER');
  const profile = useQuery({ queryKey: ['shipper-profile', slug], queryFn: () => operations.ownShipper(slug) });
  const base = `/${slug}/shipper`;
  const suffix = url.pathname.replace(/\/+$/, '').split('/')[3];
  const page = shipperPages.find(item => item.path === suffix) ?? (url.searchParams.has('draft') ? shipperPages[2] : shipperPages[0]);
  const [offerAnswer, setOfferAnswer] = useState<'accepted' | 'declined' | null>(null);
  const [adding, setAdding] = useState(false);
  useEffect(() => setAdding(false), [page.path]);
  const href = (path: string) => path === 'tracking' ? base : `${base}/${path}`;
  const preferences = useQuery({ queryKey: ['booking-preferences', slug], queryFn: () => operations.bookingPreferences(slug), enabled: page.path === 'messages' });
  const orderChats = useChatInbox(slug);
  const orderUnread = orderChats.data?.filter(row => row.kind === 'DRIVER_SHIPPER').reduce((sum,row) => sum + row.unread,0) ?? 0;
  const companyChat = useCompanyChannel(slug, undefined, profile.data?.id);
  const unreadMessages = companyChat.data?.unread ?? 0;
  return <PortalShell company={company} login={login} primary={page.label} icon={page.icon} settings={false} homeOnExpand
    headerActions={<NotificationBell slug={slug} surface={page.path === 'tracking' ? 'white' : true} onOpen={row => { if (row.conversation_id) setNotificationChat(row.conversation_id); else go(base); }} />}
    actions={page.path === 'trucks' ? <Button size="sm" onClick={() => setAdding(true)}><Plus size={15} />Add truck</Button> : page.path === 'drivers' ? <Button size="sm" onClick={() => setAdding(true)}><Plus size={15} />Add driver</Button> : undefined}
    reading={['profile', 'settings', 'help'].includes(page.path)} map={page.path === 'tracking'} chat={page.path === 'messages'}
    account={{ logoUrl: profile.data?.logo_url, name: profile.data?.name || login, role: 'Carrier', profileCurrent: page.path === 'profile', activeTab: page.path === 'settings' ? 'rate-cards' : page.path === 'billing' ? 'subscription' : page.path === 'integration' ? 'integrations' : page.path,
      onSettings: () => go(href('settings')), onSubscription: () => go(href('billing')), subscriptionLabel: 'Billing', onIntegration: () => go(href('integration')), onHelp: () => go(href('help')) }}
    description={DESCRIPTIONS[page.path]}
    navigation={shipperPages.filter(item => IN_MENU.includes(item.path)).map(item => ({ ...item, href: href(item.path), current: item.path === page.path, badge: item.path === 'messages' ? unreadMessages : item.path === 'orders' ? orderUnread : item.path === 'offers' && !offerAnswer ? 1 : 0 }))}
    onNavigate={go} onHome={() => go(base)} onSettings={() => go(`${base}/profile`)} onLogout={onLogout} loggingOut={loggingOut}>
    {page.path !== 'tracking' && <Notice error={logoutError} />}
    {page.path === 'profile' && <>
      <div className="flex items-center gap-2" aria-label="Profile sections">
        <button type="button" className="app-tab inline-flex items-center gap-2" aria-pressed={profileSection === 'details'} onClick={() => setProfileSection('details')}><UserRound size={14} />Details</button>
        <button type="button" className="app-tab inline-flex items-center gap-2" aria-pressed={profileSection === 'security'} onClick={() => setProfileSection('security')}><Shield size={14} />Security</button>
      </div>
      <div hidden={profileSection !== 'details'}><CustomerProfile slug={slug} /></div>
      {profileSection === 'security' && <PasswordPage plain />}
    </>}
    {page.path === 'orders' && <ShipperOrders draftId={url.searchParams.get('draft')} slug={slug} open={newOrderOpen} onClose={() => setNewOrderOpen(false)} onNavigate={go} />}
    {page.path === 'messages' && (profile.error ? <><Notice error={profile.error} /><Button variant="outline" onClick={() => profile.refetch()}>Try again</Button></> : profile.data ? <div className="min-h-0 flex-1"><ChatWorkspace slug={slug} shipperId={profile.data.id} timeZone={preferences.data?.time_zone} onOpenOrder={id => go(`${base}/tracking?order=${encodeURIComponent(id)}`)} /></div> : <p role="status" className="text-sm text-app-muted">Loading chat…</p>)}
    {page.path === 'drivers' && <CarrierDrivers slug={slug} adding={adding} onDone={() => setAdding(false)} />}
    {page.path === 'trucks' && <CarrierTrucks slug={slug} adding={adding} onDone={() => setAdding(false)} />}
    <CarrierPages page={page.path} answer={offerAnswer} onAnswer={setOfferAnswer} />
    {page.path === 'tracking' && <ShipperTracking slug={slug} orderId={url.searchParams.get('order')} logoutError={logoutError} onSelect={id => go(`${base}/tracking?order=${encodeURIComponent(id)}`)} />}
    <LiveNotices slug={slug} onOpen={row => { if (row.conversation_id) setNotificationChat(row.conversation_id); else if (row.order_id) go(`${base}/tracking?order=${encodeURIComponent(row.order_id)}`); }} />
    {notificationChat && <NotificationChat key={notificationChat} slug={slug} identity={notificationChat} onClose={() => setNotificationChat(null)} />}
  </PortalShell>;
}
