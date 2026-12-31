import { INITIAL_BILLING_CONFIG } from '../lib/billingStorage';
import type { WorkspaceContext } from '../lib/workspaceContext';
import type { CatalogItem, Shipper } from './api';
import { catalogToVehicleType, shipperToCustomer } from './adapters';
import type { components } from '../portal/schema';

type Settings = components['schemas']['SettingsView'];
const n = (value: number | string | null | undefined) => Number(value ?? 0);
/** Company setup order, then code, so every equipment list reads the same. */
const catalogOrder = (a: CatalogItem, b: CatalogItem) => a.created_at.localeCompare(b.created_at) || a.code.localeCompare(b.code);

/** The order screens' context from API settings, equipment and carriers only. */
export function apiWorkspaceContext(settings: Settings, catalog: CatalogItem[], shippers: Shipper[]): WorkspaceContext {
  const base = structuredClone(INITIAL_BILLING_CONFIG);
  const data = settings.data;
  return {
    billing: { ...base,
      companyTax: { enabled: data.gst_enabled, ratePercent: n(data.gst_percent), provincialEnabled: data.provincial_enabled, provincialRatePercent: n(data.provincial_percent) },
      general: { ...base.general, timeZone: data.time_zone, distanceUnit: data.distance_unit, weightUnit: data.weight_unit, dimensionUnit: data.dimension_unit, holidays: data.holidays },
      quoteSettings: { ...base.quoteSettings, currency: data.currency, taxRegistrationNumber: data.tax_registration_number },
      dispatch: { ...base.dispatch, maxActiveOrdersPerDriver: data.maximum_active_orders },
    },
    catalogue: { vehicles: catalog.filter(item => item.kind === 'VEHICLE_TYPE').sort(catalogOrder).map(catalogToVehicleType) },
    customers: shippers.map(shipperToCustomer),
  };
}
