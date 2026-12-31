import { Select } from '../ui/Select';
import { cardClass, labelClass } from './BillingFields';
import { BillingEditor } from './useBillingSettings';
// Canadian zones, then US zones from east to west.
const TIME_ZONES = ['America/Vancouver', 'America/Edmonton', 'America/Winnipeg', 'America/Toronto', 'America/Halifax', 'America/St_Johns',
  'America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu', 'UTC'];
export function RegionalSettings({ editor }: { editor: Pick<BillingEditor, 'config' | 'patch'> }) {
  const { config, patch } = editor;
  return <section className={`${cardClass} app-panel-plain`} aria-labelledby="regional-settings-heading">
    <h2 id="regional-settings-heading" className="app-section-title text-slate-900">Time zone and units</h2>
    <p className="text-xs text-slate-500 mt-0.5 mb-4">
      How dates, distances and weights show across Dispatra. Saved loads and rates don’t change.
    </p>

    <div className="grid grid-cols-1 gap-x-4 gap-y-5 sm:grid-cols-2">
      <div>
        <label className={labelClass}>Currency</label>
        <Select
          aria-label="Currency"
          className="w-full"
          value={config.quoteSettings.currency}
          onValueChange={currency => patch('quoteSettings', { currency: currency as 'CAD' | 'USD' })}
          options={[
            { value: 'CAD', label: 'CAD, Canadian Dollar' },
            { value: 'USD', label: 'USD, US Dollar' }
          ]}
        />
        <p className="text-xs text-slate-500 mt-1">Amounts are not converted. Saved loads keep their currency.</p>
      </div>
      <div>
        <label className={labelClass}>Time zone</label>
        <Select aria-label="Time zone" className="w-full" value={config.general.timeZone ?? 'America/Vancouver'} onValueChange={timeZone => patch('general', { timeZone })} options={TIME_ZONES.map(value => ({ value, label: value.replace(/^(America|Pacific)\//, '').replaceAll('_', ' ') }))} />
      </div>
    </div>
    <div className="mt-5 grid grid-cols-1 gap-x-4 gap-y-5 sm:grid-cols-3">
      <div>
        <label className={labelClass}>Distance unit</label>
        <Select
          aria-label="Distance unit"
          className="w-full"
          value={config.general.distanceUnit}
          onValueChange={(v) => patch('general', { distanceUnit: v as 'km' | 'mi' })}
          options={[
            { value: 'km', label: 'km, Kilometres' },
            { value: 'mi', label: 'mi, Miles' }
          ]}
        />
      </div>
      <div>
        <label className={labelClass}>Weight unit</label>
        <Select
          aria-label="Weight unit"
          className="w-full"
          value={config.general.weightUnit}
          onValueChange={(v) => patch('general', { weightUnit: v as 'kg' | 'lb' })}
          options={[
            { value: 'kg', label: 'kg, Kilograms' },
            { value: 'lb', label: 'lb, Pounds' }
          ]}
        />
      </div>
      <div>
        <label className={labelClass}>Dimension unit</label>
        <Select
          aria-label="Dimension unit"
          className="w-full"
          value={config.general.dimensionUnit}
          onValueChange={(v) => patch('general', { dimensionUnit: v as 'cm' | 'in' })}
          options={[
            { value: 'cm', label: 'cm, Centimetres' },
            { value: 'in', label: 'in, Inches' }
          ]}
        />
      </div>
    </div>
  </section>;
}
