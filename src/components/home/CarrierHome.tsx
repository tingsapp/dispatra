import { ArrowRight, ArrowUpRight, Check, FileCheck2, FileText, Handshake, PhoneCall, Radar, ReceiptText, Smartphone, Truck } from 'lucide-react';
import { Button } from '../ui/button';

/** Illustrative sections with sample data only; real loads stay in the workspace. */
const steps = [
  { icon: Radar, title: 'We find the load', text: 'Dispatra watches load boards and matches loads to each truck’s location, equipment and the rate you want.' },
  { icon: PhoneCall, title: 'A dispatcher calls the broker', text: 'A person on our team negotiates the rate and confirms the load with you. No bots call or email brokers.' },
  { icon: Handshake, title: 'Booked in your name', text: 'We send your carrier packet, check the rate confirmation and assign the load to your driver.' },
  { icon: ReceiptText, title: 'Delivered and invoiced', text: 'Your driver delivers with the Dispatra app and takes the proof of delivery. We send the invoice and papers to the broker or your factor.' },
];

export function HomeSteps() {
  return <section id="how-it-works" aria-labelledby="how-title" className="home-section carrier-steps">
    <div className="home-section-heading"><div><p className="home-eyebrow">How it works</p><h2 id="how-title">From load board to paid invoice</h2></div><p>You run the trucks. Our dispatchers do the searching, the calls and the paperwork in between.</p></div>
    <ol className="carrier-step-grid">{steps.map(({ icon: Icon, title, text }, index) => <li key={title} className="carrier-step">
      <div className="carrier-step-top"><span className="carrier-step-num">0{index + 1}</span><Icon size={22} strokeWidth={1.4} aria-hidden="true" /></div>
      <h3>{title}</h3><p>{text}</p>
    </li>)}</ol>
  </section>;
}

const portalLoads = [
  { id: 'L-1044', lane: 'Kamloops → Edmonton', status: 'Booked', rate: '$2,650' },
  { id: 'L-1043', lane: 'Vancouver → Kamloops', status: 'On the way', rate: '$1,150' },
  { id: 'L-1042', lane: 'Calgary → Vancouver', status: 'Delivered', rate: '$3,400' },
];

export function HomePortal() {
  return <section id="carrier-portal" aria-labelledby="portal-title" className="home-team-wrap"><div className="home-section carrier-portal">
    <div className="carrier-portal-copy">
      <p className="home-eyebrow">Your carrier portal</p>
      <h2 id="portal-title">Every load and paper, where you can see it</h2>
      <p>Follow each load from booking to payment, keep your documents current and check every invoice we send.</p>
      <ul>{['Every load with its broker, rate and status', 'Rate confirmation, BOL and POD with each load', 'Documents checked, with a request when one is missing or expired', 'Invoices sent to the broker or your factoring company, papers attached'].map(item => <li key={item}><Check size={15} aria-hidden="true" />{item}</li>)}</ul>
      <a className="home-text-link" href="/shipper">Sign in as a carrier<ArrowRight size={14} aria-hidden="true" /></a>
    </div>
    <figure className="carrier-portal-window" aria-label="Sample carrier portal with loads, documents and a weekly invoice">
      <div className="home-screen-bar"><span aria-hidden="true">● ● ●</span><span>Dispatra / carrier</span></div>
      <div className="carrier-portal-body">
        <div className="carrier-portal-tabs" aria-hidden="true"><span data-active>Loads</span><span>Documents</span><span>Invoices</span></div>
        <table><thead><tr><th>Load</th><th>Lane</th><th>Status</th><th>Rate</th></tr></thead>
          <tbody>{portalLoads.map(load => <tr key={load.id}><td>{load.id}</td><td>{load.lane}</td><td><span className="carrier-status" data-status={load.status}>{load.status}</span></td><td>{load.rate}</td></tr>)}</tbody></table>
        <div className="carrier-portal-cards">
          <div><FileText size={16} aria-hidden="true" /><span><strong>Insurance certificate</strong>Valid until Mar 14, 2027</span><Check size={15} className="carrier-ok" aria-hidden="true" /></div>
          <div><ReceiptText size={16} aria-hidden="true" /><span><strong>Invoice · L-1042</strong>Sent to the broker with BOL and POD</span><span className="carrier-status" data-status="Sent">Sent</span></div>
        </div>
      </div>
    </figure>
  </div></section>;
}

export function HomeForDispatchers() {
  return <section aria-labelledby="for-dispatchers-title" className="carrier-dispatchers"><div className="home-section">
    <div><p className="home-eyebrow">For dispatchers</p><h2 id="for-dispatchers-title">Run a dispatch desk of your own?</h2><p>The software our dispatchers work in is available to dispatch companies: carriers and their documents, trucks and drivers, brokers, load papers and invoicing, with a portal for every carrier.</p></div>
    <Button asChild variant="secondary" className="hero-get-started carrier-dispatchers-button"><a href="/plans"><span>Dispatra for dispatchers</span><span className="hero-get-started-icon"><ArrowUpRight className="size-4" aria-hidden="true" /></span></a></Button>
  </div></section>;
}
