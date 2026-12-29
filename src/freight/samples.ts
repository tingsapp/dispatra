/** Preview-only sample data for the freight screens. Nothing here is read from or sent to the API. */
export type Verdict = 'Take it' | 'Careful' | 'Skip';
export type Match = { id: string; verdict: Verdict; from: string; to: string; equipment: string; pickup: string; delivery: string; km: number; emptyKm: number; posted: number; target: number; wayBack: number; truck: string; carrier: string; emptyAt: string; broker: string; brokerNote: string; phone: string; source: string };
export type Stage = 'Offered' | 'Accepted' | 'Packet sent' | 'Rate con signed' | 'On the road' | 'Delivered' | 'Paid';
export type Booking = { id: string; lane: string; carrier: string; truck: string; driver: string; broker: string; rate: number; km: number; pickup: string; stage: Stage; tracking: string };

export const MATCHES: Match[] = [
  { id: 'M-1042', verdict: 'Take it', from: 'Brampton, ON', to: 'Montréal, QC', equipment: "Dry van 53'", pickup: 'Thu 15:00', delivery: 'Fri 08:00', km: 560, emptyKm: 22, posted: 1550, target: 2.3, wayBack: 2.05, truck: 'Truck 12', carrier: 'Lakeshore Haulage', emptyAt: 'Mississauga, Thu 14:00', broker: 'Northline Logistics', brokerNote: 'Credit 92 · pays in 28 days · factor approved', phone: '905-555-0142', source: 'Pasted from Loadlink' },
  { id: 'M-1043', verdict: 'Careful', from: 'Hamilton, ON', to: 'Windsor, ON', equipment: "Reefer 53'", pickup: 'Fri 06:00', delivery: 'Fri 13:00', km: 290, emptyKm: 64, posted: 820, target: 2.45, wayBack: 2.2, truck: 'Truck 3', carrier: 'Patel Transport', emptyAt: 'Burlington, Thu 20:00', broker: 'Maple Freight', brokerNote: 'Credit 81 · pays in 35 days', phone: '416-555-0188', source: 'Pasted from DAT' },
  { id: 'M-1044', verdict: 'Skip', from: 'Oshawa, ON', to: 'Sudbury, ON', equipment: 'Flatbed 48\'', pickup: 'Thu 10:00', delivery: 'Thu 19:00', km: 390, emptyKm: 118, posted: 780, target: 2.6, wayBack: 1.7, truck: 'Truck 7', carrier: 'North Shore Flatbed', emptyAt: 'Whitby, Wed 18:00', broker: 'QuickLane Brokerage', brokerNote: 'Credit 58 · pays in 60 days', phone: '647-555-0119', source: 'Pasted from Loadlink' },
];

export const EMPTY_TRUCKS = [
  { truck: 'Truck 21', carrier: 'Lakeshore Haulage', place: 'London, ON', when: 'Thu 17:00', equipment: "Dry van 53'" },
  { truck: 'Truck 5', carrier: 'Patel Transport', place: 'Kingston, ON', when: 'Fri 09:00', equipment: "Reefer 53'" },
];

export const BOOKINGS: Booking[] = [
  { id: 'L-2207', lane: 'Brampton, ON → Montréal, QC', carrier: 'Lakeshore Haulage', truck: 'Truck 12', driver: 'Sam Ortiz', broker: 'Northline Logistics', rate: 1620, km: 582, pickup: 'Thu 15:00', stage: 'Accepted', tracking: 'MacroPoint' },
  { id: 'L-2203', lane: 'Toronto, ON → Ottawa, ON', carrier: 'Patel Transport', truck: 'Truck 3', driver: 'Ravi Patel', broker: 'Maple Freight', rate: 1180, km: 452, pickup: 'Wed 07:00', stage: 'On the road', tracking: 'None' },
  { id: 'L-2198', lane: 'Cambridge, ON → Detroit, MI', carrier: 'Lakeshore Haulage', truck: 'Truck 21', driver: 'Ana Silva', broker: 'Great Lakes Freight', rate: 960, km: 318, pickup: 'Tue 09:00', stage: 'Delivered', tracking: 'Trucker Tools' },
  { id: 'L-2190', lane: 'Mississauga, ON → Québec, QC', carrier: 'North Shore Flatbed', truck: 'Truck 7', driver: 'Luc Gagnon', broker: 'Northline Logistics', rate: 2140, km: 812, pickup: 'Mon 06:00', stage: 'Paid', tracking: 'None' },
];

export const CARRIERS = [
  { name: 'Lakeshore Haulage', status: 'Paying', trucks: 3, docs: 'Insurance expires in 21 days', fee: '9%', factoring: 'Apex Capital', loads: 14 },
  { name: 'Patel Transport', status: 'Trial day 9 of 14', trucks: 2, docs: 'All valid', fee: '0% in trial', factoring: 'RTS Financial', loads: 4 },
  { name: 'North Shore Flatbed', status: 'Paying', trucks: 1, docs: 'All valid', fee: '8%', factoring: 'None', loads: 9 },
  { name: 'Kaur Express', status: 'Waiting review', trucks: 1, docs: 'CVOR missing', fee: '9%', factoring: 'Not set', loads: 0 },
];

export const BROKERS = [
  { name: 'Northline Logistics', contact: 'Dana · 905-555-0142', credit: 92, days: 28, factor: 'Approved', loads: 11, perKm: 2.71 },
  { name: 'Maple Freight', contact: 'Chris · 416-555-0188', credit: 81, days: 35, factor: 'Approved', loads: 6, perKm: 2.48 },
  { name: 'Great Lakes Freight', contact: 'Jordan · 519-555-0164', credit: 88, days: 30, factor: 'Approved', loads: 3, perKm: 2.9 },
  { name: 'QuickLane Brokerage', contact: 'Sam · 647-555-0119', credit: 58, days: 60, factor: 'Not approved', loads: 0, perKm: 0 },
];

export const LEADS = [
  { name: 'Singh Roadlines', phone: '905-555-0131', truck: "Dry van 53'", source: 'Referral', stage: 'Call booked', next: 'Thu 11:00' },
  { name: 'Bear Creek Hotshot', phone: '705-555-0177', truck: 'Hotshot', source: 'Cold outreach', stage: 'Contacted', next: 'Fri' },
  { name: 'Patel Transport', phone: '416-555-0188', truck: "Reefer 53'", source: 'Content', stage: 'Trial', next: 'Day 10 check-in' },
  { name: 'Tremblay Cargo', phone: '514-555-0102', truck: 'Box truck', source: 'Ads', stage: 'Lost', next: 'Has own dispatcher' },
];

export const OFFER = { lane: 'Brampton, ON → Montréal, QC', when: 'Thu 15:00 pickup · Fri 08:00 delivery', equipment: "Dry van 53' · 18,000 kg · full load", price: 1620, perKm: 2.78, target: 2.3, emptyKm: 22, broker: 'Northline Logistics', brokerNote: 'Pays in 28 days · your factoring company accepts them', fee: 145.8, truck: 'Truck 12', driver: 'Sam Ortiz', expires: '9:41' };

export const WEEK = { gross: 6480, loads: 4, perKm: 2.64, emptyPct: 9, fee: 583.2, rows: [
  { day: 'Mon', lane: 'Mississauga → Kingston', rate: 1240, km: 262, paid: 'Paid by factor' },
  { day: 'Tue', lane: 'Kingston → Montréal', rate: 980, km: 290, paid: 'Paid by factor' },
  { day: 'Wed', lane: 'Montréal → Brampton', rate: 1520, km: 560, paid: 'Sent to factor' },
  { day: 'Thu', lane: 'Brampton → Montréal', rate: 1620, km: 582, paid: 'On the road' },
] };

export const money = (value: number) => value.toLocaleString('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: value % 1 ? 2 : 0 });
