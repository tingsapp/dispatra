import { useState } from 'react';
import { BarChart2, ClipboardPaste, Home, Phone, Plus, Send, Truck, UserPlus, Users } from 'lucide-react';
import { PortalShell } from '../portal/PortalShell';
import { Button, Card } from '../portal/ui';
import { ListSummary } from '../components/layout/ListSummary';
import { BOOKINGS, BROKERS, CARRIERS, EMPTY_TRUCKS, LEADS, MATCHES, money, type Match, type Stage } from './samples';
import { Chip, Row, SampleNote, Table, Tabs, TruckMap, usePath } from './ui';

const BASE = '/freight/desk';
const STAGES: Stage[] = ['Accepted', 'Packet sent', 'Rate con signed', 'On the road', 'Delivered', 'Paid'];
const stageTone = (stage: Stage) => stage === 'Paid' ? 'green' : stage === 'Delivered' ? 'blue' : stage === 'On the road' ? 'blue' : 'amber';
const verdictTone = { 'Take it': 'green', Careful: 'amber', Skip: 'red' } as const;
const PAGES: Record<string, [string, string]> = {
  '': ['Home', 'Trucks that are empty soon and loads that fit them.'],
  loads: ['Loads', 'Every load from paste to paid, by stage.'],
  carriers: ['Carriers', 'Carriers you dispatch for, their trucks and papers.'],
  brokers: ['Brokers', 'Who pays, how fast, and what they paid before.'],
  leads: ['Leads', 'Carriers you are talking to before they sign.'],
  chat: ['Chat', 'Conversations with carriers and their drivers.'],
  analytics: ['Analytics', 'Weekly results for each carrier and for the desk.'],
  profile: ['Profile', 'Your name, phone and password.'],
  settings: ['Settings', 'Company details for the desk.'],
  integration: ['Integration', 'Mailbox and the load boards you paste from.'],
  help: ['Help', 'How a load moves from paste to paid.'],
};

export function DeskPortal() {
  const [path, go] = usePath();
  const page = path.slice(BASE.length + 1);
  const [title, description] = PAGES[page] ?? ['Page not found', 'This preview page does not exist.'];
  const nav = (label: string, slug: string, icon: typeof Home, badge?: number) => ({ label, href: slug ? `${BASE}/${slug}` : BASE, icon, current: page === slug, badge });
  return <PortalShell map={page === ''} homeOnExpand company="Dispatra desk" login="dana@dispatra.com" primary={title} description={description} icon={Home} settings={false}
    account={{ name: 'Dana', role: 'Dispatra desk', profileCurrent: page === 'profile', activeTab: page === 'settings' ? 'rate-cards' : page === 'integration' ? 'integrations' : page,
      onSettings: () => go(`${BASE}/settings`), onIntegration: () => go(`${BASE}/integration`), onHelp: () => go(`${BASE}/help`) }}
    navigation={[nav('Loads', 'loads', Truck, 3), nav('Carriers', 'carriers', Users), nav('Brokers', 'brokers', Users), nav('Leads', 'leads', UserPlus), nav('Chat', 'chat', Users, 2), nav('Analytics', 'analytics', BarChart2)]}
    onNavigate={go} onHome={() => go(BASE)} onSettings={() => go(`${BASE}/profile`)} onLogout={() => go('/freight')} loggingOut={false}
    headerActions={page === '' ? <SampleNote /> : undefined}
    actions={page === 'loads' ? <Button size="sm" onClick={() => go(`${BASE}/loads?paste=1`)}><ClipboardPaste size={15} />Paste a load</Button>
      : page === 'carriers' ? <Button size="sm"><Plus size={15} />Add carrier</Button> : page === 'leads' ? <Button size="sm"><Plus size={15} />Add lead</Button> : page === 'brokers' ? <Button size="sm"><Plus size={15} />Add broker</Button> : undefined}>
    {page === '' && <HomeMap />}
    {page === 'loads' && <Loads />}
    {page === 'carriers' && <Carriers />}
    {page === 'brokers' && <Brokers />}
    {page === 'leads' && <Leads />}
    {page === 'chat' && <Chat />}
    {page === 'analytics' && <Analytics />}
    {page === 'profile' && <Profile />}
    {page === 'settings' && <Settings />}
    {page === 'integration' && <Integration />}
    {page === 'help' && <Help />}
  </PortalShell>;
}

function HomeMap() {
  const [open, setOpen] = useState<string | null>(MATCHES[0].id);
  const [offered, setOffered] = useState<string[]>([]);
  const trucks = [
    { id: '12', label: 'Truck 12', lat: 43.59, lng: -79.64, status: 'Empty Thu 14:00', meta: 'Lakeshore Haulage' },
    { id: '3', label: 'Truck 3', lat: 43.33, lng: -79.8, status: 'Empty Thu 20:00', meta: 'Patel Transport' },
    { id: '7', label: 'Truck 7', lat: 43.88, lng: -78.94, status: 'Empty Wed 18:00', meta: 'North Shore Flatbed' },
    { id: '21', label: 'Truck 21', lat: 42.98, lng: -81.25, status: 'Empty Thu 17:00', meta: 'No match yet' },
    { id: '5', label: 'Truck 5', lat: 44.23, lng: -76.49, status: 'Empty Fri 09:00', meta: 'No match yet' },
  ];
  return <TruckMap label="Desk map" trucks={trucks} panel={<>
    <header className="border-b border-app-border px-4 py-3"><h2 className="text-sm font-semibold text-slate-900">Load matches</h2><p className="text-xs text-app-muted">{MATCHES.length} loads fit trucks that are empty soon</p></header>
    <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
      {MATCHES.map(match => <MatchCard key={match.id} match={match} open={open === match.id} offered={offered.includes(match.id)} onToggle={() => setOpen(open === match.id ? null : match.id)} onOffer={() => setOffered([...offered, match.id])} />)}
      <p className="px-1 pt-3 text-xs font-medium text-app-muted">Empty, no match yet</p>
      {EMPTY_TRUCKS.map(row => <div key={row.truck} className="rounded-xl border border-app-border px-3 py-2 text-sm"><div className="font-medium">{row.truck} · {row.carrier}</div><div className="text-xs text-app-muted">{row.place} · {row.when} · {row.equipment}</div></div>)}
    </div>
  </>} />;
}

function MatchCard({ match, open, offered, onToggle, onOffer }: { match: Match; open: boolean; offered: boolean; onToggle: () => void; onOffer: () => void }) {
  const perKm = match.posted / (match.km + match.emptyKm);
  return <div className={`rounded-xl border ${open ? 'border-slate-300 shadow-sm' : 'border-app-border'} bg-white`}>
    <button type="button" onClick={onToggle} aria-expanded={open} className="w-full px-3 py-2.5 text-left">
      <div className="flex items-center justify-between gap-2"><span className="text-sm font-medium text-slate-900">{match.from} → {match.to}</span><Chip tone={verdictTone[match.verdict]}>{match.verdict}</Chip></div>
      <div className="mt-0.5 text-xs text-app-muted">{match.truck} · {match.equipment} · {money(match.posted)} · {money(perKm)}/km with empty km</div>
    </button>
    {open && <div className="border-t border-app-border px-3 pb-3">
      <Row label="Pickup / delivery">{match.pickup} → {match.delivery}</Row>
      <Row label="Distance">{match.km} km + {match.emptyKm} km empty</Row>
      <Row label="Carrier target">{money(match.target)}/km · way back {money(match.wayBack)}/km</Row>
      <Row label="Broker">{match.broker}<div className="text-xs font-normal text-app-muted">{match.brokerNote}</div></Row>
      <Row label="Source">{match.source}</Row>
      <div className="mt-3 flex gap-2">
        <Button size="sm" variant="outline" asChild><a href={`tel:${match.phone}`}><Phone size={14} />Call broker</a></Button>
        <Button size="sm" disabled={offered} onClick={onOffer}><Send size={14} />{offered ? 'Offered to carrier' : 'Offer to carrier'}</Button>
      </div>
      <p className="mt-2 text-xs text-app-muted">You call the broker yourself. Dispatra only read the load you pasted.</p>
    </div>}
  </div>;
}

function Loads() {
  const [stage, setStage] = useState('All');
  const pasting = new URLSearchParams(location.search).has('paste');
  const [text, setText] = useState('');
  const [read, setRead] = useState(false);
  const rows = BOOKINGS.filter(row => stage === 'All' || row.stage === stage);
  return <>
    {pasting && <Card title="Paste a load" description="Paste the load text from DAT, Loadlink or a broker email. Dispatra reads it and finds trucks that fit.">
      <textarea value={text} onChange={event => setText(event.target.value)} rows={4} className="w-full rounded-xl border border-app-border p-3 text-sm" placeholder="BRAMPTON ON → MONTREAL QC · 53' VAN · 18000 KG · PU THU 15:00 · $1,550 · Northline 905-555-0142" />
      <div className="mt-3 flex gap-2"><Button size="sm" disabled={!text.trim()} onClick={() => setRead(true)}>Read load</Button></div>
      {read && <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm"><Row label="Lane">Brampton, ON → Montréal, QC</Row><Row label="Equipment">Dry van 53' · 18,000 kg</Row><Row label="Posted">$1,550</Row><Row label="Fits">Truck 12 · Lakeshore Haulage · Take it</Row></div>}
    </Card>}
    <ListSummary label="Loads summary" items={[{ label: 'Waiting on carrier', value: 1, icon: Send }, { label: 'Booking', value: 1, icon: ClipboardPaste }, { label: 'On the road', value: 1, icon: Truck }, { label: 'Not paid yet', value: 1, icon: BarChart2 }]} />
    <Tabs label="Stage" value={stage} options={['All', ...STAGES]} onChange={setStage} />
    <Table label="Loads" head={['Load', 'Lane', 'Carrier', 'Broker', 'Rate', 'Pickup', 'Stage']} rows={rows.map(row => [
      <span className="font-medium">{row.id}</span>, row.lane, <>{row.carrier}<div className="text-xs text-app-muted">{row.truck} · {row.driver}</div></>, row.broker, <>{money(row.rate)}<div className="text-xs text-app-muted">{money(row.rate / row.km)}/km</div></>, row.pickup, <Chip tone={stageTone(row.stage)}>{row.stage}</Chip>])} />
  </>;
}

function Carriers() {
  return <>
    <ListSummary label="Carriers summary" items={[{ label: 'Carriers', value: CARRIERS.length, icon: Users }, { label: 'Trucks', value: 7, icon: Truck }, { label: 'In trial', value: 1, icon: UserPlus }, { label: 'Papers to fix', value: 2, icon: ClipboardPaste }]} />
    <Table label="Carriers" head={['Carrier', 'Status', 'Trucks', 'Papers', 'Fee', 'Factoring', 'Loads']} rows={CARRIERS.map(row => [
      <span className="font-medium">{row.name}</span>, <Chip tone={row.status === 'Paying' ? 'green' : row.status.startsWith('Trial') ? 'blue' : 'amber'}>{row.status}</Chip>, row.trucks,
      <span className={row.docs === 'All valid' ? '' : 'text-amber-700'}>{row.docs}</span>, row.fee, row.factoring, row.loads])} />
  </>;
}

export function Brokers() {
  return <Table label="Brokers" head={['Broker', 'Contact', 'Credit', 'Pays in', 'Factoring', 'Loads', 'Paid per km']} rows={BROKERS.map(row => [
    <span className="font-medium">{row.name}</span>, row.contact, <Chip tone={row.credit >= 80 ? 'green' : row.credit >= 65 ? 'amber' : 'red'}>{row.credit}</Chip>, `${row.days} days`, row.factor, row.loads, row.perKm ? money(row.perKm) : '—'])} />;
}

export function Leads() {
  const [stage, setStage] = useState('All');
  return <>
    <Tabs label="Lead stage" value={stage} options={['All', 'Contacted', 'Call booked', 'Trial', 'Lost']} onChange={setStage} />
    <Table label="Leads" head={['Carrier', 'Phone', 'Truck', 'Came from', 'Stage', 'Next step']} rows={LEADS.filter(row => stage === 'All' || row.stage === stage).map(row => [
      <span className="font-medium">{row.name}</span>, row.phone, row.truck, row.source, <Chip tone={row.stage === 'Trial' ? 'blue' : row.stage === 'Lost' ? 'grey' : 'amber'}>{row.stage}</Chip>, row.next])} />
  </>;
}

const THREADS = [
  { name: 'Sam Ortiz · Lakeshore', last: 'Loaded, leaving Brampton now.', time: '15:42', unread: 1 },
  { name: 'Ravi Patel · Patel Transport', last: 'Can you find me something back from Windsor?', time: '13:10', unread: 1 },
  { name: 'Ana Silva · Lakeshore', last: 'POD sent.', time: 'Tue' },
];
export function Chat({ threads = THREADS }: { threads?: typeof THREADS }) {
  const [current, setCurrent] = useState(0);
  return <div className="grid min-h-[480px] overflow-hidden rounded-2xl border border-app-border bg-white md:grid-cols-[280px_1fr]">
    <ul className="border-b border-app-border md:border-b-0 md:border-r">{threads.map((thread, index) => <li key={thread.name}><button type="button" onClick={() => setCurrent(index)} aria-current={current === index || undefined} className={`w-full px-4 py-3 text-left ${current === index ? 'bg-slate-50' : ''}`}>
      <div className="flex justify-between text-sm font-medium"><span>{thread.name}</span><span className="text-xs font-normal text-app-muted">{thread.time}</span></div>
      <div className="truncate text-xs text-app-muted">{thread.last}</div></button></li>)}</ul>
    <div className="flex flex-col p-4"><div className="flex-1 space-y-2"><p className="w-fit max-w-[80%] rounded-2xl bg-slate-100 px-3 py-2 text-sm">{threads[current].last}</p></div>
      <div className="mt-4 flex gap-2"><input className="h-10 flex-1 rounded-full border border-app-border px-4 text-sm" placeholder="Write a message" /><Button size="sm">Send</Button></div></div>
  </div>;
}

function Analytics() {
  return <>
    <ListSummary label="This week" items={[{ label: 'Loads booked', value: 12, icon: Truck }, { label: 'Gross for carriers', value: '$18,940', icon: BarChart2 }, { label: 'Average per km', value: '$2.61', icon: BarChart2 }, { label: 'Dispatch fees', value: '$1,612', icon: BarChart2 }]} />
    <Card title="Weekly carrier reports" description="Sent to each carrier every Monday with the dispatch invoice.">
      <Table label="Weekly carrier reports" head={['Carrier', 'Loads', 'Gross', 'Per km', 'Empty km', 'Fee', 'Invoice']} rows={[
        ['Lakeshore Haulage', 6, '$9,840', '$2.68', '8%', '$885.60', <Chip tone="green">Paid</Chip>],
        ['Patel Transport', 3, '$4,020', '$2.47', '13%', '$0 · trial', <Chip>Trial</Chip>],
        ['North Shore Flatbed', 3, '$5,080', '$2.62', '11%', '$406.40', <Chip tone="amber">Sent</Chip>]]} />
    </Card>
  </>;
}

function Profile() {
  return <Card title="Your details"><Row label="Name">Dana Reid</Row><Row label="Phone">905-555-0100</Row><Row label="Email">dana@dispatra.com</Row><Row label="Role">Agent</Row><div className="mt-4"><Button size="sm" variant="outline">Change password</Button></div></Card>;
}

function Settings() {
  const [tab, setTab] = useState('Company');
  return <>
    <Tabs label="Settings" value={tab} options={['Company', 'Team', 'Fees']} onChange={setTab} />
    {tab === 'Company' && <Card title="Company"><Row label="Name">Dispatra</Row><Row label="Email">contact@dispatra.com</Row><Row label="Phone">1-855-555-0100</Row><Row label="Time zone">Eastern</Row></Card>}
    {tab === 'Team' && <Card title="Team" description="Only admins see this tab."><Table label="Team" head={['Name', 'Role', 'Carriers']} rows={[['Dana Reid', 'Agent', 3], ['Omar Khan', 'Agent', 2], ['You', 'Admin', '—']]} /><div className="mt-4"><Button size="sm" variant="outline"><Plus size={14} />Add agent</Button></div></Card>}
    {tab === 'Fees' && <Card title="Fees" description="Only admins see this tab."><Row label="Default dispatch fee">9% of the load rate</Row><Row label="Free trial">14 days, no fee</Row><Row label="Invoice">Every Monday for last week's loads</Row></Card>}
  </>;
}

function Integration() {
  return <div className="grid gap-4 md:grid-cols-2">
    <Card title="Mailbox" description="Broker emails and rate cons arrive here."><Row label="Address">loads@dispatra.com</Row><Row label="Status"><Chip tone="green">Connected</Chip></Row></Card>
    <Card title="Load boards" description="Each carrier gives your team a seat on their own DAT or Loadlink account. Dispatra never stores their password."><Row label="DAT seats">2 carriers</Row><Row label="Loadlink seats">3 carriers</Row></Card>
  </div>;
}

function Help() {
  return <Card title="How a load moves">
    <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-700">
      <li>Paste a load from DAT, Loadlink or a broker email. Dispatra reads it and shows the trucks it fits.</li>
      <li>Call the broker yourself and agree the rate.</li>
      <li>Offer the load to every matching carrier. The first one to accept gets it.</li>
      <li>Send the carrier packet. The rate con is signed in the carrier's name.</li>
      <li>Track it to delivery, send the POD, and the invoice goes to the broker or the factoring company.</li>
    </ol>
  </Card>;
}
