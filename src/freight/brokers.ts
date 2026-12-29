import type { Job } from '../types';

export type BrokerRow = { key: string; name: string; contact: string; phone: string; email: string; loads: number; total: number; lastLoad: string; podsMissing: number };

/** One spelling per broker: case, spaces and a trailing period do not make a new broker. */
export const brokerKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ').replace(/\.$/, '');

/**
 * Brokers the desk has booked loads with, built from the loads themselves (cancelled loads left out).
 * Contact details come from the most recent load that has them.
 */
export function brokerDirectory(jobs: Job[]): BrokerRow[] {
  const rows = new Map<string, BrokerRow>();
  const newestFirst = [...jobs].filter(job => job.broker?.name && job.lifecycleStatus !== 'CANCELLED')
    .sort((a, b) => (Date.parse(b.scheduledTime) || 0) - (Date.parse(a.scheduledTime) || 0)); // scheduledTime is the API's ISO instant
  for (const job of newestFirst) {
    const broker = job.broker!, key = brokerKey(broker.name);
    const row = rows.get(key) ?? { key, name: broker.name.trim(), contact: '', phone: '', email: '', loads: 0, total: 0, lastLoad: job.scheduledTime, podsMissing: 0 };
    row.contact ||= broker.contact?.trim() ?? ''; row.phone ||= broker.phone?.trim() ?? ''; row.email ||= broker.email?.trim() ?? '';
    row.loads += 1;
    row.total += job.pricing?.status === 'PRICED' ? job.pricing.total : 0;
    if (job.lifecycleStatus === 'COMPLETED' && job.outcome !== 'NOT_DELIVERED' && !job.papers?.pod) row.podsMissing += 1;
    rows.set(key, row);
  }
  return [...rows.values()].sort((a, b) => b.loads - a.loads || a.name.localeCompare(b.name));
}
