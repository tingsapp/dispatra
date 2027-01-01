import { ChevronDown, Handshake, Truck, LayoutDashboard } from 'lucide-react';
import { PublicHeader, PublicPageIntro, PublicPageCta } from '../components/home/PublicPageLayout';
import { PublicFooter } from '../components/home/PublicFooter';
import { carrierFaqs, dispatcherFaqs, type Faq } from './publicInformation';

type InformationPath = '/about' | '/help';
const titles = {
  '/about': { eyebrow: 'ABOUT DISPATRA', title: 'A dispatcher for carriers, not a broker', description: 'Dispatra finds and books loads for owner-operators and small fleets in their own name, and builds the desk software that dispatching runs on.' },
  '/help': { eyebrow: 'HELP & FAQS', title: 'Questions about Dispatra', description: 'How we dispatch your trucks, who handles the paperwork, and how the workspace works for dispatch companies.' },
};
export default function PublicInformationPage({ page }: { page: InformationPath }) {
  const content = titles[page];
  return <div className="public-site min-h-dvh bg-app-canvas font-sans text-app-text">
    <PublicHeader />
    <main className="public-page-main">
      <PublicPageIntro {...content} />
      {page === '/about' && <>
        <section aria-labelledby="about-purpose" className="public-purpose">
          <div><p className="home-eyebrow">What we do</p><h2 id="about-purpose">Loaded trucks.<br />Papers in order.</h2></div>
          <div className="public-purpose-copy"><p>Dispatra is a truck dispatch service. Our dispatchers look for loads that fit each carrier’s trucks, call the brokers, negotiate the rate and book the load in the carrier’s name, under the carrier’s own authority. We never act as a broker or book freight in our own name.</p><p>Software does the searching and the paperwork: it watches load boards for loads that match each truck, keeps the rate confirmation, bill of lading and proof of delivery with every load, and sends the invoice to the broker or the carrier’s factoring company. People do the talking. No bot calls, emails or negotiates with a broker.</p><p>Carriers follow every load, document and invoice in their own portal, and drivers use the Dispatra driver app. The same workspace is available to other dispatch companies.</p></div>
        </section>
        <section aria-label="What Dispatra brings together" className="public-feature-grid">{[
          { icon: Handshake, title: 'Dispatcher, not broker', text: 'Every load is booked in the carrier’s name. The broker pays the carrier, or its factoring company.' },
          { icon: Truck, title: 'Built for small fleets', text: 'Owner-operators and fleets with a few trucks: dry vans, reefers, flatbeds, step decks and box trucks.' },
          { icon: LayoutDashboard, title: 'Software for dispatchers', text: 'Dispatch companies can run their own desk on Dispatra, with a portal for every carrier they dispatch.' },
        ].map(({ icon: Icon, title, text }) => <article key={title} className="public-feature-card"><span className="public-feature-icon"><Icon size={21} strokeWidth={1.5} aria-hidden="true" /></span><h3>{title}</h3><p>{text}</p></article>)}</section>
      </>}
      {page === '/help' && <>
        <FaqGroup id="faq-carriers" title="For carriers" items={carrierFaqs} />
        <FaqGroup id="faq-dispatchers" title="For dispatchers" items={dispatcherFaqs} />
      </>}
      <PublicPageCta help={page === '/help'} />
    </main>
    <PublicFooter />
  </div>;
}

function FaqGroup({ id, title, items }: { id: string; title: string; items: Faq[] }) {
  return <section aria-labelledby={id} className="public-faq-group"><h2 id={id}>{title}</h2><div className="home-faq-list public-faqs">{items.map(item => <details key={item.question}><summary>{item.question}<ChevronDown size={16} aria-hidden="true" /></summary><p>{item.answer}</p></details>)}</div></section>;
}
