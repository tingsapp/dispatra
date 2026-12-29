import { useState } from 'react';
import { BarChart2, Check, Clock, Home, Plus, Send, Truck, Users, X } from 'lucide-react';
import { PortalShell } from '../portal/PortalShell';
import { Button, Card } from '../portal/ui';
import { ListSummary } from '../components/layout/ListSummary';
import { BOOKINGS, OFFER, WEEK, money } from './samples';
import { Chat } from './DeskPortal';
import { Chip, Row, SampleNote, Table, Tabs, TruckMap, usePath } from './ui';

/** The carrier signs in with today's shipper account (role SHIPPER), shown as "Carrier". */
const BASE = '/freight/carrier';
const PAGES: Record<string, [string, string]> = {
  '': ['Home', 'Your trucks and the loads Dispatra found for them.'],
  offers: ['Offers', 'Loads Dispatra offers you. The first carrier to accept gets the load.'],
  loads: ['Loads', 'Loads you accepted, from rate con to paid.'],
  trucks: ['Trucks', 'Your trucks, trailers and where each one is empty next.'],
  drivers: ['Drivers', 'Your drivers and the truck each one drives.'],
  chat: ['Chat', 'Conversations with your Dispatra dispatcher and your drivers.'],
  earnings: ['Earnings', 'What each load paid and your weekly report.'],
  profile: ['Profile', 'Your name, phone and password.'],
  settings: ['Settings', 'Company, rates and documents.'],
  billing: ['Billing', 'Dispatra dispatch invoices and your card.'],
  integration: ['Integration', 'ELD, mailbox, load boards and factoring.'],
  help: ['Help', 'How offers and payments work.'],
};

export function CarrierPortal() {
  const [path, go] = usePath();
  const page = path.slice(BASE.length + 1);
  const [title, description] = PAGES[page] ?? ['Page not found', 'This preview page does not exist.'];
  const [answer, setAnswer] = useState<'accepted' | 'declined' | null>(null);
  const nav = (label: string, slug: string, icon: typeof Home, badge?: number) => ({ label, href: `${BASE}/${slug}`, icon, current: page === slug, badge });
  return <PortalShell map={page === ''} homeOnExpand company="Lakeshore Haulage" login="sam@lakeshorehaulage.ca" primary={title} description={description} icon={Home} settings={false}
    reading={['profile', 'settings', 'help'].includes(page)} chat={page === 'chat'}
    account={{ name: 'Sam', role: 'Carrier', profileCurrent: page === 'profile', activeTab: page === 'settings' ? 'rate-cards' : page === 'billing' ? 'subscription' : page === 'integration' ? 'integrations' : page,
      onSettings: () => go(`${BASE}/settings`), onSubscription: () => go(`${BASE}/billing`), subscriptionLabel: 'Billing', onIntegration: () => go(`${BASE}/integration`), onHelp: () => go(`${BASE}/help`) }}
    navigation={[nav('Offers', 'offers', Send, answer ? 0 : 1), nav('Loads', 'loads', Truck), nav('Trucks', 'trucks', Truck), nav('Drivers', 'drivers', Users), nav('Chat', 'chat', Users, 1), nav('Earnings', 'earnings', BarChart2)]}
    onNavigate={go} onHome={() => go(BASE)} onSettings={() => go(`${BASE}/profile`)} onLogout={() => go('/freight')} loggingOut={false}
    headerActions={page === '' ? <SampleNote /> : undefined}
    actions={page === 'trucks' ? <Button size="sm"><Plus size={15} />Add truck</Button> : page === 'drivers' ? <Button size="sm"><Plus size={15} />Add driver</Button> : undefined}>
    {page === '' && <TruckMap label="Your trucks" trucks={[
      { id: '12', label: 'Truck 12', lat: 43.59, lng: -79.64, driver: 'Sam Ortiz', status: 'Empty Thu 14:00', meta: 'Mississauga' },
      { id: '21', label: 'Truck 21', lat: 42.98, lng: -81.25, driver: 'Ana Silva', status: 'Empty Thu 17:00', meta: 'London' },
      { id: '9', label: 'Truck 9', lat: 45.5, lng: -73.57, driver: 'Luc Martin', status: 'On a load', meta: 'Montréal → Toronto' }]}
      panel={<><header className="border-b border-app-border px-4 py-3"><h2 className="text-sm font-semibold text-slate-900">Waiting for you</h2><p className="text-xs text-app-muted">{answer ? 'No offers waiting' : '1 offer'}</p></header>
        <div className="min-h-0 flex-1 overflow-y-auto p-3"><OfferCard answer={answer} onAnswer={setAnswer} compact /></div></>} />}
    {page === 'loads' && <Loads />}
    {page === 'chat' && <Chat threads={[{ name: 'Dana · Dispatra', last: 'Offer sent for Truck 12, Brampton to Montréal.', time: '15:20', unread: 1 }, { name: 'Sam Ortiz', last: 'Loaded, leaving Brampton now.', time: '15:42' }]} />}
    <CarrierPages page={page} answer={answer} onAnswer={setAnswer} />
  </PortalShell>;
}

export function OfferCard({ answer, onAnswer, compact = false }: { answer: 'accepted' | 'declined' | null; onAnswer: (value: 'accepted' | 'declined') => void; compact?: boolean }) {
  return <section aria-label="Offer" className={compact ? 'rounded-xl border border-app-border bg-white p-3' : 'app-panel'}>
    <div className="flex items-start justify-between gap-3"><div><h2 className="text-base font-semibold text-slate-900">{OFFER.lane}</h2><p className="text-sm text-app-muted">{OFFER.when}</p></div>
      {answer ? <Chip tone={answer === 'accepted' ? 'green' : 'grey'}>{answer === 'accepted' ? 'Accepted' : 'Declined'}</Chip> : <Chip tone="amber"><Clock size={12} className="mr-1" />{OFFER.expires} left</Chip>}</div>
    <div className="mt-2 text-2xl font-semibold text-slate-900">{money(OFFER.price)} <span className="text-sm font-normal text-app-muted">{money(OFFER.perKm)}/km · your target {money(OFFER.target)}/km</span></div>
    <Row label="Load">{OFFER.equipment}</Row>
    <Row label="Truck">{OFFER.truck} · {OFFER.driver} · {OFFER.emptyKm} km empty</Row>
    <Row label="Broker">{OFFER.broker}<div className="text-xs font-normal text-app-muted">{OFFER.brokerNote}</div></Row>
    <Row label="Dispatch fee">{money(OFFER.fee)} (9%)</Row>
    {!answer && <div className="mt-3 flex gap-2"><Button size="sm" onClick={() => onAnswer('accepted')}><Check size={14} />Accept</Button><Button size="sm" variant="outline" onClick={() => onAnswer('declined')}><X size={14} />Decline</Button></div>}
    {answer === 'accepted' && <p className="mt-3 text-sm text-emerald-700">Accepted. Dispatra is sending your carrier packet to the broker. The rate con will be in your company's name.</p>}
  </section>;
}

function Loads() {
  const [stage, setStage] = useState('All');
  const rows = BOOKINGS.filter(row => row.carrier === 'Lakeshore Haulage');
  return <>
    <Tabs label="Stage" value={stage} options={['All', 'Booking', 'On the road', 'Delivered', 'Paid']} onChange={setStage} />
    <Table label="Loads" head={['Load', 'Lane', 'Truck', 'Rate', 'Pickup', 'Broker tracking', 'Stage']} rows={rows.filter(row => stage === 'All' || row.stage === stage || (stage === 'Booking' && ['Accepted', 'Packet sent', 'Rate con signed'].includes(row.stage))).map(row => [
      <span className="font-medium">{row.id}</span>, row.lane, <>{row.truck}<div className="text-xs text-app-muted">{row.driver}</div></>, money(row.rate), row.pickup, row.tracking, <Chip tone={row.stage === 'Paid' ? 'green' : row.stage === 'Delivered' || row.stage === 'On the road' ? 'blue' : 'amber'}>{row.stage}</Chip>])} />
  </>;
}

function Settings() {
  const [tab, setTab] = useState('Company');
  return <>
    <Tabs label="Settings" value={tab} options={['Company', 'Rates', 'Documents']} onChange={setTab} />
    {tab === 'Company' && <Card title="Company"><Row label="Legal name">Lakeshore Haulage Inc.</Row><Row label="CVOR / NSC">123-456-789</Row><Row label="US DOT / MC">DOT 3456789 · MC 123456</Row><Row label="Equipment">3 trucks · dry van, reefer</Row></Card>}
    {tab === 'Rates' && <Card title="Rates" description="Dispatra only offers loads that meet these."><Row label="Cost per km">$1.62</Row><Row label="Target per km">$2.30</Row><Row label="Lowest per km">$2.05</Row><Row label="Lanes">Ontario, Québec, US Midwest</Row><Row label="Home time">Home every weekend</Row></Card>}
    {tab === 'Documents' && <Card title="Documents" description="Sent to brokers in your carrier packet."><Table label="Documents" head={['Document', 'Expires', 'Status']} rows={[
      ['Insurance certificate', 'Jan 19, 2027', <Chip tone="amber">Expires in 21 days</Chip>], ['Operating authority', '—', <Chip tone="green">Valid</Chip>], ['W-9 / void cheque', '—', <Chip tone="green">Valid</Chip>], ['Dispatch agreement', '—', <Chip tone="green">Signed</Chip>]]} /></Card>}
  </>;
}

/** Carrier pages that have no shipper-portal counterpart yet. Sample data. */
export function CarrierPages({ page, answer, onAnswer }: { page: string; answer: 'accepted' | 'declined' | null; onAnswer: (value: 'accepted' | 'declined') => void }) {
  const setAnswer = onAnswer;
  return <>
    {page === 'offers' && <>
      <OfferCard answer={answer} onAnswer={setAnswer} />
      <Card title="Earlier offers"><Table label="Earlier offers" head={['Lane', 'Price', 'Your answer']} rows={[
        ['Toronto, ON → Ottawa, ON', money(1180), <Chip tone="green">Accepted</Chip>], ['Hamilton, ON → Windsor, ON', money(820), <Chip>Declined</Chip>], ['Kingston, ON → Montréal, QC', money(980), <Chip tone="amber">Taken by another carrier</Chip>]]} /></Card>
    </>}
    {page === 'earnings' && <>
      <ListSummary label="This week" items={[{ label: 'Gross', value: money(WEEK.gross), icon: BarChart2 }, { label: 'Loads', value: WEEK.loads, icon: Truck }, { label: 'Per km', value: money(WEEK.perKm), icon: BarChart2 }, { label: 'Empty km', value: `${WEEK.emptyPct}%`, icon: Clock }]} />
      <Table label="This week's loads" head={['Day', 'Lane', 'Rate', 'Per km', 'Payment']} rows={WEEK.rows.map(row => [row.day, row.lane, money(row.rate), money(row.rate / row.km), row.paid])} />
      <p className="text-sm text-app-muted">Dispatch fee this week: {money(WEEK.fee)} (9%), billed on Monday under Billing.</p>
    </>}
    {page === 'profile' && <Card title="Your details"><Row label="Name">Sam Ortiz</Row><Row label="Phone">905-555-0151</Row><Row label="Email">sam@lakeshorehaulage.ca</Row><div className="mt-4"><Button size="sm" variant="outline">Change password</Button></div></Card>}
    {page === 'settings' && <Settings />}
    {page === 'billing' && <>
      <Card title="Card on file"><Row label="Card">Visa ending 4242</Row><Row label="Charged">Every Monday for last week's loads</Row></Card>
      <Card title="Dispatch invoices"><Table label="Dispatch invoices" head={['Week', 'Loads', 'Gross', 'Fee', 'Status']} rows={[
        ['Dec 21–27', 4, money(6480), money(583.2), <Chip tone="amber">Due Mon</Chip>], ['Dec 14–20', 5, money(7120), money(640.8), <Chip tone="green">Paid</Chip>], ['Dec 7–13', 3, money(4310), '$0 · trial', <Chip>Trial</Chip>]]} /></Card>
    </>}
    {page === 'integration' && <div className="grid gap-4 md:grid-cols-2">
      <Card title="ELD" description="Live truck positions for the map and for broker tracking."><Row label="Provider">Samsara</Row><Row label="Status"><Chip tone="green">Connected</Chip></Row></Card>
      <Card title="Load boards" description="Give Dispatra a seat on your own account. Never share your password."><Row label="Loadlink">Seat for Dispatra · active</Row><Row label="DAT">Not added</Row></Card>
      <Card title="Factoring" description="Broker invoices go here when a load is delivered."><Row label="Company">Apex Capital</Row><Row label="Status"><Chip tone="green">Set</Chip></Row></Card>
      <Card title="Mailbox" description="Rate cons and PODs are copied here."><Row label="Address">dispatch@lakeshorehaulage.ca</Row></Card>
    </div>}
    {page === 'help' && <Card title="How it works"><ol className="list-decimal space-y-2 pl-5 text-sm text-slate-700">
      <li>Set your rates and documents once under Settings.</li>
      <li>Dispatra finds loads that fit your trucks and calls the broker for you. Offers come to Offers and your phone.</li>
      <li>Accept or decline. The rate con is always in your company's name.</li>
      <li>After delivery the broker invoice goes to your factoring company. Dispatra bills its fee every Monday.</li>
    </ol></Card>}
  </>;
}
