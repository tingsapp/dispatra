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
  { value: 'optimization', label: 'Route optimization' },
  { value: 'exceptions', label: 'Exceptions & delays' },
  { value: 'fleet', label: 'Fleet & capacities' },
  { value: 'tracking', label: 'Tracking & privacy' },
  { value: 'drivers', label: 'Drivers & telemetry' },
] as const;

export const SUPPORT_TOPIC_OPTIONS = [
  { value: 'Dispatch & route optimization', label: 'Dispatch & route optimization' },
  { value: 'Driver app & GPS connectivity', label: 'Driver app & GPS connectivity' },
  { value: 'Pricing, rate cards & accessorials', label: 'Pricing, rate cards & accessorials' },
  { value: 'Shipper portal & tracking', label: 'Shipper portal & tracking' },
  { value: 'Integrations, mailbox & API', label: 'Integrations, mailbox & API' },
  { value: 'Account & billing', label: 'Account & billing' },
] as const;

export const SUPPORT_PRIORITY_OPTIONS = [
  { value: 'Normal', label: 'Normal — general question' },
  { value: 'High', label: 'High — active delivery impacted' },
  { value: 'Urgent', label: 'Urgent — dispatch blocked' },
] as const;

export const HELP_GUIDES: HelpGuide[] = [
  {
    id: 'faq-1',
    question: 'How do Auto and Manual dispatch and route optimization work?',
    category: 'optimization',
    categoryLabel: 'Route optimization',
    answer:
      'In Auto dispatch, Dispatra assigns ready orders to eligible on-duty drivers whose vehicles fit the load and equipment requirements. In Manual dispatch, orders wait for a dispatcher to assign them from Monitor or Orders. Both modes optimize stop order afterward and validate active route safety before saving changes.',
  },
  {
    id: 'faq-2',
    question: 'How should dispatchers handle At risk or overdue alerts?',
    category: 'exceptions',
    categoryLabel: 'Exceptions & delays',
    answer:
      'Orders with missed pickup or delivery windows, overdue stops, or driver-reported issues appear in Needs attention on the Monitor. Open any alert to inspect the order, reschedule or reassign an unstarted order, or resolve a driver-reported issue with a short note so the order can continue or complete.',
  },
  {
    id: 'faq-3',
    question: 'Which vehicle types does Dispatra use?',
    category: 'fleet',
    categoryLabel: 'Fleet & capacities',
    answer:
      'Vehicle types describe the kind of vehicle used in Canadian and US moving and transportation: Cargo Van, Refrigerated Van, Cube Van, Box Truck, Refrigerated Truck, Flatbed Truck, Dry Van Trailer, Refrigerated Trailer and Flatbed Trailer. Each type carries typical max payload, pallet capacity and cargo dimensions that a vehicle can override. Manage them under Settings → Vehicle types.',
  },
  {
    id: 'faq-4',
    question: 'How do shippers track orders, and what can they see?',
    category: 'tracking',
    categoryLabel: 'Tracking & privacy',
    answer:
      'Shippers sign in to their company portal and open Tracking below Orders, or select Track in order details. The map displays their active orders with progress, ETA, stops and timeline. On a dedicated route, live vehicle position can appear throughout the route; on a shared route, it appears only when heading to that order’s stop. Other shippers’ stops and internal notes are never exposed.',
  },
  {
    id: 'faq-5',
    question: 'What happens when a driver ends their shift or goes off duty?',
    category: 'drivers',
    categoryLabel: 'Drivers & telemetry',
    answer:
      'Drivers control their duty status in the driver app. When they go off duty after completing their stops, live GPS tracking stops immediately so personal device location is never monitored off duty. If uncompleted stops remain, Dispatra flags the order for dispatcher review.',
  },
  {
    id: 'faq-6',
    question: 'What is the Proof of Delivery (POD) policy for unattended deliveries?',
    category: 'exceptions',
    categoryLabel: 'Exceptions & delays',
    answer:
      'Every drop-off may be left unattended when nobody is available to receive it. The driver must confirm safe placement and capture a delivery photo; otherwise the recipient’s name and signature are required.',
  },
];
