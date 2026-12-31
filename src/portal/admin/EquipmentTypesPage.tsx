import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type EquipmentType } from '../api';
import { catalogToVehicleType, vehicleTypeToCatalog } from '../../operations/adapters';
import type { CatalogItem } from '../../operations/api';
import { VehicleTypeModal } from '../../components/pricing/VehicleTypeModal';
import { DetailsButton } from '../../components/ui/DetailsButton';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Button } from '../../components/ui/button';
import { confirmDialog } from '../../components/ui/ConfirmDialog';
import { VEHICLE_LOAD_SIZES } from '../../lib/loadSize';
import type { VehicleType } from '../../types/simplePricing';
import { Notice } from '../ui';
import { equipmentKey } from './queryKeys';

/** The platform's one equipment list (Dry van, Reefer, Flatbed…). Every company picks from it for trucks and loads;
 * companies cannot add their own (2026-12-31). A retired type is no longer offered; trucks that have it keep it. */
export function EquipmentTypesPage({ adding, onAddingChange }: { adding: boolean; onAddingChange: (adding: boolean) => void }) {
  const cache = useQueryClient();
  const query = useQuery({ queryKey: equipmentKey, queryFn: api.equipmentTypes });
  const [openId, setOpenId] = useState<string | null>(null);
  const rows = query.data ?? [];
  const open = rows.find(row => row.id === openId);
  const asItem = (row: EquipmentType): CatalogItem => ({ id: row.id, version: row.version, code: row.code, active: row.active, data: row.data, kind: 'VEHICLE_TYPE', platform: true, created_at: row.updated_at });
  const asType = (row: EquipmentType) => catalogToVehicleType(asItem(row));
  const save = useMutation({
    mutationFn: ({ row, type, active }: { row?: EquipmentType; type?: VehicleType; active?: boolean }) => api.saveEquipmentType({
      version: row?.version, active: active ?? row?.active ?? true,
      data: type ? vehicleTypeToCatalog(type, row ? asItem(row) : undefined) : row!.data,
    }, crypto.randomUUID(), row?.id),
    onSuccess: () => { setOpenId(null); onAddingChange(false); return cache.invalidateQueries({ queryKey: equipmentKey }); },
  });
  const retire = async (row: EquipmentType) => {
    if (row.active && !(await confirmDialog({ title: `Retire ${row.data.name}?`, message: 'Companies can no longer pick it for new trucks and loads. Trucks that already have it keep it.', confirmLabel: 'Retire', tone: 'danger' }))) return;
    save.mutate({ row, active: !row.active });
  };
  const kg = (value?: string | null) => value == null ? '—' : `${Math.round(Number(value)).toLocaleString('en-CA')} kg`;
  const cm = (value?: string | null) => value == null ? '—' : Math.round(Number(value)).toString();
  return <div className="space-y-4">
    <Notice error={query.error ?? save.error} />
    {query.isPending ? <p role="status" className="text-sm text-app-muted">Loading equipment…</p>
      : !rows.length ? <p className="app-empty">No equipment types yet. Add the first one.</p>
      : <div className="app-table-shell overflow-x-auto bg-white"><table aria-label="Equipment types" className="app-table w-full text-left">
        <thead><tr><th scope="col">Name</th><th scope="col">Load sizes</th><th scope="col">Payload</th><th scope="col">Pallets</th><th scope="col">Box L × W × H (cm)</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.id} className="cursor-pointer hover:bg-slate-50/80" onClick={event => { if (!(event.target as HTMLElement).closest('button')) setOpenId(row.id); }}>
          <td data-label="Name"><div className="font-medium text-slate-900">{row.data.name}</div><div className="text-xs text-app-muted">{row.data.description}</div></td>
          <td data-label="Load sizes">{(row.data.load_sizes ?? VEHICLE_LOAD_SIZES).join(' · ')}</td>
          <td data-label="Payload" className="tabular-nums">{kg(row.data.payload_kg)}</td>
          <td data-label="Pallets" className="tabular-nums">{row.data.pallet_capacity}</td>
          <td data-label="Box" className="tabular-nums">{cm(row.data.length_cm)} × {cm(row.data.width_cm)} × {cm(row.data.height_cm)}</td>
          <td data-label="Status"><StatusBadge tone={row.active ? 'success' : 'neutral'}>{row.active ? 'Offered' : 'Retired'}</StatusBadge></td>
          <td className="text-right"><div className="inline-flex items-center gap-1">
            <Button type="button" size="sm" variant="ghost" disabled={save.isPending} onClick={() => void retire(row)}>{row.active ? 'Retire' : 'Offer again'}</Button>
            <DetailsButton name={row.data.name} onClick={() => setOpenId(row.id)} /></div></td>
        </tr>)}</tbody>
      </table></div>}
    {(adding || open) && <VehicleTypeModal freight initialVehicle={open ? asType(open) : null} onClose={() => { setOpenId(null); onAddingChange(false); }}
      onSave={type => save.mutateAsync({ row: open, type }).then(() => undefined)} />}
  </div>;
}
