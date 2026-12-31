export type HelpCategory = 'optimization' | 'exceptions' | 'fleet' | 'tracking' | 'drivers';

export interface HelpGuide {
  id: string;
  question: string;
  category: HelpCategory;
  categoryLabel: string;
  answer: string;
}

export const HELP_TOPIC_OPTIONS = [
  { value: 'all', label: 'All topics' },
  { value: 'optimization', label: 'Loads & dispatch' },
  { value: 'exceptions', label: 'Papers & delays' },
  { value: 'fleet', label: 'Trucks & equipment' },
  { value: 'tracking', label: 'Carriers & billing' },
  { value: 'drivers', label: 'Drivers' },
] as const;

export const SUPPORT_TOPIC_OPTIONS = [
  { value: 'Loads & dispatch', label: 'Loads & dispatch' },
  { value: 'Carriers & trucks', label: 'Carriers & trucks' },
  { value: 'Papers & fee invoices', label: 'Papers & fee invoices' },
  { value: 'Driver app', label: 'Driver app' },
  { value: 'Load boards & ELDs', label: 'Load boards & ELDs' },
  { value: 'Account & billing', label: 'Account & billing' },
] as const;

export const SUPPORT_PRIORITY_OPTIONS = [
  { value: 'Normal', label: 'Normal — general question' },
  { value: 'High', label: 'High — a load on the road is affected' },
  { value: 'Urgent', label: 'Urgent — I can’t dispatch' },
] as const;

export const HELP_GUIDES: HelpGuide[] = [
  {
    id: 'faq-1',
    question: 'How do I add a load?',
    category: 'optimization',
    categoryLabel: 'Loads & dispatch',
    answer:
      'Open Loads and select New load. Enter the broker, lane, pickup and delivery times, equipment, weight and agreed rate, then pick the carrier. Once the carrier confirms, assign a driver on the load page or from the Loads list.',
  },
  {
    id: 'faq-2',
    question: 'What should I do when a load is running late?',
    category: 'exceptions',
    categoryLabel: 'Papers & delays',
    answer:
      'Loads that miss a pickup or delivery time show under Attention on Loads and on the Monitor. Open the load, check its progress updates, and message the carrier or driver from the load page so the conversation stays with the load.',
  },
  {
    id: 'faq-3',
    question: 'Which papers does each load need?',
    category: 'exceptions',
    categoryLabel: 'Papers & delays',
    answer:
      'Every load tracks three papers: the rate con, signed before the truck rolls; the BOL, signed at pickup; and the POD, signed by the receiver. Mark each one received on the load page. The broker pays the carrier on the POD, so chase it as soon as the load is delivered.',
  },
  {
    id: 'faq-4',
    question: 'How are trucks matched to loads?',
    category: 'fleet',
    categoryLabel: 'Trucks & equipment',
    answer:
      'Every truck has a type, payload and inside size. Settings → Equipment holds the usual payload and size for each type, and each truck can set its own. Dispatra uses them to show which trucks fit a load.',
  },
  {
    id: 'faq-5',
    question: 'What do carriers see, and how is my fee billed?',
    category: 'tracking',
    categoryLabel: 'Carriers & billing',
    answer:
      'Each carrier signs in to its own account and sees only its own loads, trucks, drivers, papers and fee invoices. Once a week, every carrier with delivered loads gets one invoice for your dispatch fee, the percentage set under Settings → Dispatch fee.',
  },
  {
    id: 'faq-6',
    question: 'What happens when a driver goes off duty?',
    category: 'drivers',
    categoryLabel: 'Drivers',
    answer:
      'Drivers set their duty status in the driver app. When they go off duty, location sharing stops, so their phone is never tracked off duty. If a load is still open, it shows under Attention for you to check.',
  },
];
