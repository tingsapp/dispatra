import { ActionButton } from '../ui/button';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { confirmDialog } from '../ui/ConfirmDialog';
import { companySlugForCurrentPath } from '../../lib/pageRoutes';
import { allOperations, operations } from '../../operations/api';
import { catalogToVehicleType, vehicleTypeToCatalog } from '../../operations/adapters';
import { loadBillingConfig } from '../../lib/billingStorage';
import { loadSimplePricingConfig, saveSimplePricingConfig } from '../../lib/simplePricingStorage';
import { toDisplayDimension, toDisplayWeight } from '../../lib/units';
import { VehicleType } from '../../types/simplePricing';
import { VehicleTypeModal } from '../pricing/VehicleTypeModal';
import { listedVehicleTypes } from '../../lib/vehicleTypes';
import { VEHICLE_LOAD_SIZES } from '../../lib/loadSize';
import type { Notify } from '../ui/popupFeedback';

const typeCode = (name: string) => `${name.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'VEHICLE'}_${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

export function VehicleTypesSection({ onNotification, onChanged, freight = false }: { onNotification?: Notify; onChanged?: () => void; freight?: boolean }) {
  const slug = companySlugForCurrentPath();
  const queryClient = useQueryClient();
  const catalogQuery = useQuery({ queryKey: ['operations', slug, 'catalog'], queryFn: () => allOperations.catalog(slug!), enabled: !!slug });
  const [local, setLocal] = useState(() => slug ? [] : loadSimplePricingConfig().vehicles);
  const [editing, setEditing] = useState<VehicleType | null | undefined>(undefined);
  const [units] = useState(() => loadBillingConfig().general);
  const all = slug ? (catalogQuery.data ?? []).filter(row => row.kind === 'VEHICLE_TYPE').map(catalogToVehicleType) : local;
  const types = listedVehicleTypes(all);
  const commit = (vehicles: VehicleType[]) => { saveSimplePricingConfig({ ...loadSimplePricingConfig(), vehicles }); setLocal(vehicles); onChanged?.(); };
  const refresh = async () => { await queryClient.invalidateQueries({ queryKey: ['operations', slug, 'catalog'] }); onChanged?.(); };
  const save = async (type: VehicleType) => {
    try {
      if (slug) {
        const previous = catalogQuery.data?.find(row => row.id === type.id);
        if (previous) await operations.updateCatalog(slug, previous, vehicleTypeToCatalog(type, previous));
        else await operations.createCatalog(slug, 'VEHICLE_TYPE', typeCode(type.name), vehicleTypeToCatalog(type));
        await refresh();
      } else {
        const records = loadSimplePricingConfig().vehicles;
        commit(records.some(record => record.id === type.id) ? records.map(record => record.id === type.id ? type : record) : [...records, type]);
      }
      setEditing(undefined); onNotification?.('Vehicle type saved.', 'success');
    } catch (error) { onNotification?.(error instanceof Error ? error.message : 'Could not save vehicle type.', 'error'); }
  };
  const remove = async (type: VehicleType) => {
    if (!(await confirmDialog({ title: `Delete vehicle type “${type.name}”?`, message: 'It won’t be offered for vehicles anymore. Existing vehicles keep it.', confirmLabel: 'Delete vehicle type', tone: 'danger' }))) return;
    try {
      if (slug) {
        const record = catalogQuery.data?.find(row => row.id === type.id); if (!record) return;
        await operations.deleteCatalog(slug, record); await refresh();
      } else commit(loadSimplePricingConfig().vehicles.map(record => record.id === type.id ? { ...record, active: false } : record));
      onNotification?.(`${type.name} deleted.`, 'success');
    } catch (error) { onNotification?.(error instanceof Error ? error.message : `Could not delete ${type.name}.`, 'error'); }
  };
  const dimension = (cm?: number) => cm == null ? '-' : Number(toDisplayDimension(cm, units).toFixed(1)).toString();
  return <section aria-label={freight ? 'Equipment' : 'Vehicle types'} className="space-y-4">
    {slug && catalogQuery.isPending && <p role="status" className="text-sm text-slate-500">Loading vehicle types…</p>}
    {slug && catalogQuery.error && <p role="alert" className="text-sm text-rose-700">{catalogQuery.error.message}</p>}
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="app-section-title text-slate-900">{freight ? 'Equipment' : 'Vehicle types'}</h2><p className="text-xs text-slate-500 mt-1">{freight ? 'Trailer and truck types offered for your carriers’ trucks and on each load.' : 'Offered when registering or editing a vehicle.'}</p></div>
      <button type="button" onClick={() => setEditing(null)} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white shrink-0"><Plus className="w-3.5 h-3.5" />{freight ? 'Add equipment' : 'Add vehicle type'}</button></div>
    <div className="app-table-shell overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="app-table w-full min-w-[700px] text-left text-xs"><thead className="bg-slate-50 text-slate-500"><tr>
      <th className="px-4 py-3 font-medium">Name</th><th className="px-4 py-3 font-medium">Load sizes</th><th className="px-4 py-3 font-medium">Max payload ({units.weightUnit})</th><th className="px-4 py-3 font-medium">Pallet capacity</th>
      <th className="px-4 py-3 font-medium">Cargo L × W × H ({units.dimensionUnit})</th><th className="px-4 py-3 font-medium">Surcharge</th><th className="px-4 py-3 font-medium">Action</th>
    </tr></thead><tbody>{types.map(type => <tr key={type.id} className="border-t border-slate-100">
      <td className="px-4 py-3 font-medium text-slate-900">{type.name}</td>
      <td className="px-4 py-3 text-slate-600">{(type.loadSizes ?? VEHICLE_LOAD_SIZES).join(' · ')}</td>
      <td className="px-4 py-3 text-slate-600 tabular-nums">{Number(toDisplayWeight(type.payloadCapacityKg, units).toFixed(1)).toLocaleString('en-CA')}</td>
      <td className="px-4 py-3 text-slate-600 tabular-nums">{type.palletCapacity}</td>
      <td className="px-4 py-3 text-slate-600 tabular-nums">{dimension(type.cargoLengthCm)} × {dimension(type.cargoWidthCm)} × {dimension(type.cargoHeightCm)}</td>
      <td className="px-4 py-3 text-slate-600 tabular-nums">${type.baseSurcharge.toFixed(2)}</td>
      <td className="px-4 py-3"><div className="inline-flex items-center gap-1">
        <ActionButton type="button" aria-label={`Delete ${type.name}`} title={`Delete ${type.name}`} onClick={() => remove(type)} className="rounded p-1.5 text-rose-700 hover:bg-rose-50"><Trash2 aria-hidden="true" className="h-3.5 w-3.5" /></ActionButton>
        <button type="button" aria-label={`Edit ${type.name}`} onClick={() => setEditing(type)} className="rounded p-1.5 hover:bg-slate-100 text-slate-500"><Pencil className="w-3.5 h-3.5" /></button>
      </div></td>
    </tr>)}{!types.length && !(slug && catalogQuery.isPending) && <tr><td colSpan={7} className="p-6 text-center text-slate-500">No vehicle types yet.</td></tr>}</tbody></table></div>
    {editing !== undefined && <VehicleTypeModal initialVehicle={editing} onClose={() => setEditing(undefined)} onSave={save} />}
  </section>;
}
