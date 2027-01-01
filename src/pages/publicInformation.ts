export type Faq = { question: string; answer: string };

/** Questions from carriers who want Dispatra to dispatch their trucks. */
export const carrierFaqs: Faq[] = [
  { question: 'Is Dispatra a broker?', answer: 'No. Dispatra is a dispatcher. Every load is booked in your company’s name under your own authority, and the broker pays you, or your factoring company if you use one. We never book freight in our own name.' },
  { question: 'Who talks to the brokers?', answer: 'People on our dispatch team. They call the broker, negotiate the rate and confirm the load with you. No bot calls, emails or negotiates with brokers on your behalf.' },
  { question: 'How does my driver get the load?', answer: 'Once a load is booked, it is assigned to your driver in the Dispatra driver app with the pickup, delivery and load details. The driver updates progress and takes the proof of delivery in the app.' },
  { question: 'Who handles the paperwork?', answer: 'We keep the rate confirmation, bill of lading and proof of delivery with each load, and send your invoice with those papers to the broker, or to your factoring company if you use one. You can see all of it in your carrier portal.' },
  { question: 'What do you need from me to start?', answer: 'Your company details, your operating authority and insurance papers, and your trucks and drivers. You upload documents in your carrier portal, and we ask you when one is missing or expired.' },
  { question: 'Which trucks do you dispatch?', answer: 'Dry vans, reefers, flatbeds and step decks, plus straight box trucks, reefer box trucks and flatbed trucks.' },
];

/** Questions from dispatch companies about the Dispatra software. */
export const dispatcherFaqs: Faq[] = [
  { question: 'What does the dispatch workspace include?', answer: 'Carriers with their documents, trucks and drivers; brokers; loads with their rate confirmations, bills of lading and proofs of delivery; carrier invoices to brokers; and invoices emailed with a PDF from your own mailbox. Carriers get their own portal and drivers use the Dispatra driver app.' },
  { question: 'How is the software priced?', answer: 'Monthly rates are per registered vehicle. Visit Plans for the current price and currency, or contact our team for a quote. Your company’s saved agreement governs its subscription.' },
  { question: 'How does the free trial work?', answer: 'Check Plans for current free trial availability and length. When available, your trial starts after you verify your email, and no credit card is needed to start. Continued access after the trial needs a paid subscription and a valid payment method.' },
  { question: 'Does Dispatra connect to load boards?', answer: 'Load board connections use each board’s official access, never a bot reading the website. Ask our team which boards are available for your account today.' },
  { question: 'How do carriers and drivers sign in?', answer: 'Your company creates its carrier and driver accounts. Each person then signs in with their role on the Sign in page: Dispatcher, Carrier or Driver.' },
  { question: 'Can the website chat look up my load?', answer: 'No. The website chat answers general questions about Dispatra. For a load or account question, sign in to your workspace or contact your dispatcher. Our team can help with platform questions at contact@dispatra.com.' },
];

export const faqs: Faq[] = [...carrierFaqs, ...dispatcherFaqs];
