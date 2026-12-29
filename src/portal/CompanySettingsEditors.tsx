import { Button, Field, Notice } from './ui';
import { Select } from '../components/ui/Select';
import { useSettingsDraft } from './useSettingsDraft';
import { TaxSettings } from '../components/settings/TaxSettings';
import { RegionalSettings } from '../components/settings/RegionalSettings';
import { HolidaySettings } from '../components/settings/HolidaySettings';
import { ExtraTimeSettings, extraTimeError } from '../components/settings/ExtraTimeSettings';
import { StopReasonSettings, stopReasonsError } from '../components/settings/StopReasonSettings';
import { PlannedStopTimeSettings, stopMinutesInvalid } from '../components/settings/PlannedStopTimeSettings';
import { DispatchSettings } from '../components/settings/DispatchSettings';
import { INITIAL_BILLING_CONFIG } from '../lib/billingStorage';
import { companySettingsBilling } from '../lib/serverCompanySettings';
import type { BillingConfig } from '../types/billing';

/** Live company-settings editors for the Settings Taxes, Extra time and Preferences tabs. */
function useBillingDraft(editor: ReturnType<typeof useSettingsDraft>) {
  const { data } = editor;
  const config = companySettingsBilling(data, INITIAL_BILLING_CONFIG);
  // Keep an empty enabled rate visible so the form can validate it before submitting.
  if (data.gst_percent === '') config.companyTax.ratePercent = null;
  if (data.provincial_percent === '') config.companyTax.provincialRatePercent = null;
  const patch = <K extends keyof BillingConfig>(section: K, change: Partial<BillingConfig[K]>) => {
    const next = { ...config, [section]: { ...config[section], ...change } };
    editor.patch({
      gst_enabled: next.companyTax.enabled, gst_percent: next.companyTax.ratePercent == null ? '' : String(next.companyTax.ratePercent),
      provincial_enabled: next.companyTax.provincialEnabled, provincial_percent: next.companyTax.provincialRatePercent == null ? '' : String(next.companyTax.provincialRatePercent),
      currency: next.quoteSettings.currency, time_zone: next.general.timeZone!, distance_unit: next.general.distanceUnit, weight_unit: next.general.weightUnit, dimension_unit: next.general.dimensionUnit,
    });
  };
  return { config, patch };
}

export function TaxEditor({ freight = false }: { freight?: boolean }) {
  const editor = useSettingsDraft();
  const { data } = editor;
  const { config, patch } = useBillingDraft(editor);
  return <form className="space-y-5" onSubmit={e => { e.preventDefault(); editor.save(); }}>
    <fieldset disabled={editor.pending} className="app-sections">
      <section className="app-panel app-panel-plain space-y-4"><h2 className="app-section-title">Tax registration</h2>
        <div className="max-w-md"><Field label="GST/HST registration number" maxLength={100} value={data.tax_registration_number} onChange={e => editor.patch({ tax_registration_number: e.target.value })} /><p className="mt-1 text-xs text-slate-500">{freight ? 'Optional. Printed on your fee invoices to carriers.' : 'Optional. Company tax registration number.'}</p></div>
      </section>
      <TaxSettings editor={{ config, patch }} freight={freight} />
    </fieldset>
    <SaveSettings editor={editor} label="Save taxes" />
  </form>;
}

export function SaveSettings({ editor, label, invalid = false }: { editor: ReturnType<typeof useSettingsDraft>; label: string; invalid?: boolean }) {
  return <div className="mt-auto space-y-3 pt-6">
    <Notice error={editor.error} success={editor.saved ? 'Changes saved.' : undefined} />
    <div className="flex items-center justify-end gap-3">
      {!!editor.error && <Button type="button" variant="outline" disabled={editor.pending} onClick={editor.reload}>Reload saved settings</Button>}
      <Button loading={editor.pending} type="submit" disabled={!editor.dirty || editor.pending || invalid} className="app-action app-primary rounded-full px-4 py-2 text-xs">{editor.pending ? 'Saving…' : label}</Button>
    </div>
  </div>;
}

/** `regionalOnly`: the freight desk has no local routing, auto-dispatch or holiday charges, so only time zone and units apply. */
export function PreferencesEditor({ regionalOnly = false }: { regionalOnly?: boolean }) {
  const editor = useSettingsDraft();
  const { config, patch } = useBillingDraft(editor);
  const invalid = !regionalOnly && stopMinutesInvalid(editor.data);
  const timeZone = editor.data.time_zone ?? 'America/Vancouver';
  return <form className="space-y-5" onSubmit={e => { e.preventDefault(); if (!invalid) editor.save(); }}>
    <fieldset disabled={editor.pending} className="app-sections">
      <RegionalSettings editor={{ config, patch }} />
      {!regionalOnly && <>
      <PlannedStopTimeSettings values={editor.data} onChange={editor.patch} />
      <DispatchSettings spreadWork={!!editor.data.spread_work} onChange={spread_work => editor.patch({ spread_work })} />
      <div className="mt-8 max-w-2xl">
        <HolidaySettings holidays={editor.data.holidays ?? []} timeZone={timeZone} onChange={holidays => editor.patch({ holidays })} />
      </div>
      </>}
    </fieldset>
    <SaveSettings editor={editor} label="Save preferences" invalid={invalid} />
  </form>;
}

export function ExtraTimeEditor() {
  const editor = useSettingsDraft();
  const minutes = editor.data.extra_time_minutes, amount = String(editor.data.extra_time_amount);
  const reasons = editor.data.stop_reasons ?? [];
  const problem = extraTimeError(minutes, amount) ?? stopReasonsError(reasons);
  return <form className="w-full max-w-6xl space-y-5" onSubmit={e => { e.preventDefault(); if (!problem) editor.save(); }}>
    <fieldset disabled={editor.pending} className="space-y-5">
      <div className="max-w-2xl">
        <ExtraTimeSettings minutes={minutes} amount={amount} onChange={change => editor.patch({
          ...(change.minutes !== undefined && { extra_time_minutes: change.minutes }), ...(change.amount !== undefined && { extra_time_amount: change.amount }) })} />
      </div>
      <StopReasonSettings rows={reasons} onChange={stop_reasons => editor.patch({ stop_reasons })} />
      {problem && <p role="alert" className="text-sm text-red-600">{problem}</p>}
    </fieldset>
    <SaveSettings editor={editor} label="Save extra time" invalid={!!problem} />
  </form>;
}

const WEEKDAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'] as const;
const dayName = (day: string) => day[0] + day.slice(1).toLowerCase();
/** Problem with a typed fee, or null: empty means not set yet; otherwise above 0, at most 50, two decimals. */
export function dispatchFeeError(value: string) {
  if (!value.trim()) return null;
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(value.trim()) || !(Number(value) > 0) || Number(value) > 50) return 'Enter a fee between 0.01 % and 50 %, with at most two decimals.';
  return null;
}

/** Freight desk: what the dispatcher charges carriers and when fee invoices go out. */
export function DispatchFeeEditor() {
  const editor = useSettingsDraft();
  const { data } = editor;
  const fee = data.dispatch_fee_percent == null ? '' : String(data.dispatch_fee_percent); // kept as typed, so "8." can become "8.5"
  const problem = dispatchFeeError(fee);
  const weekEnds = data.invoice_week_ends ?? 'SUNDAY', dueDays = data.invoice_due_days ?? 7;
  const sendDay = WEEKDAYS[(WEEKDAYS.indexOf(weekEnds) + 1) % 7];
  const example = !problem && fee ? 2000 * Number(fee) / 100 : null;
  return <form className="space-y-5" onSubmit={e => { e.preventDefault(); if (!problem) editor.save(); }}>
    <fieldset disabled={editor.pending} className="app-sections">
      <section className="app-panel app-panel-plain space-y-4" aria-labelledby="dispatch-fee-heading">
        <div><h2 id="dispatch-fee-heading" className="app-section-title">Dispatch fee</h2>
          <p className="mt-1 text-xs text-slate-500">Your fee as a percentage of each delivered load’s agreed rate. Most dispatchers charge 5–10 %.</p></div>
        <div className="max-w-xs"><Field label="Fee (% of the load rate)" inputMode="decimal" placeholder="8" value={fee}
          onChange={e => { const text = e.target.value.replace(/[^\d.]/g, ''); editor.patch({ dispatch_fee_percent: text === '' ? null : text }); }} /></div>
        {problem ? <p role="alert" className="text-xs text-red-600">{problem}</p>
          : example != null ? <p className="text-xs text-slate-600">On a $2,000 load you earn ${example.toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}, plus the tax set under Taxes.</p>
          : <p className="text-xs text-amber-700">Not set yet. Fee invoices can’t be made until you enter your fee.</p>}
      </section>
      <section className="app-panel app-panel-plain space-y-4" aria-labelledby="invoice-terms-heading">
        <div><h2 id="invoice-terms-heading" className="app-section-title">Fee invoices</h2>
          <p className="mt-1 text-xs text-slate-500">Each carrier gets one invoice a week for the loads delivered that week.</p></div>
        <div className="grid max-w-xl gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5 text-sm text-slate-700"><span>Week ends on</span>
            <Select className="w-full" aria-label="Week ends on" value={weekEnds} onValueChange={day => editor.patch({ invoice_week_ends: day as typeof weekEnds })} options={WEEKDAYS.map(day => ({ value: day, label: dayName(day) }))} /></div>
          <Field label="Carriers pay within (days)" inputMode="numeric" value={String(dueDays)} onChange={e => editor.patch({ invoice_due_days: Math.min(60, Number(e.target.value.replace(/\D/g, '') || 0)) })} />
        </div>
        <p className="text-xs text-slate-600">Invoices are ready on {dayName(sendDay)} for the week before, and due {dueDays === 0 ? 'on receipt' : `${dueDays} day${dueDays === 1 ? '' : 's'} after you send them`}.</p>
      </section>
    </fieldset>
    <SaveSettings editor={editor} label="Save fee" invalid={!!problem} />
  </form>;
}
