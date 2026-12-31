import { loadBillingConfig } from './billingStorage';
import { loadCustomers, type Customer } from './customerStorage';
import { loadSimplePricingConfig } from './simplePricingStorage';
import type { Job } from '../types';
import type { BillingConfig } from '../types/billing';
import type { VehicleType } from '../types/simplePricing';

/** Company settings, equipment and carriers the order screens read. Loads are priced at the broker's agreed rate by the
 *  API, so the client computes no price (local-delivery rate cards were retired 2026-12-31). */
export interface WorkspaceContext {
  billing: BillingConfig;
  catalogue: { vehicles: VehicleType[] };
  customers: Customer[];
}

/** Browser-store fallback outside a company workspace; tests use it. */
export const loadWorkspaceContext = (): WorkspaceContext => ({
  billing: loadBillingConfig(),
  catalogue: { vehicles: loadSimplePricingConfig().vehicles },
  customers: loadCustomers(),
});

/** Human summary of an order's price for tables and popovers. */
export const describePrice = (job: Job): { text: string; tone: 'ok' | 'warn' | 'muted' } => {
  const p = job.pricing;
  if (!p) return { text: 'Not priced', tone: 'muted' };
  if (p.status !== 'PRICED') return { text: p.status === 'NEEDS_ATTENTION' ? 'Needs attention' : 'Unavailable', tone: 'warn' };
  return { text: `$${p.total.toFixed(2)} ${p.currency}${p.stage === 'FINAL' ? ' · final' : ''}`, tone: 'ok' };
};
