import { Button, Field, Notice } from './ui';
import { Switch } from '../components/ui/Switch';
import { Select } from '../components/ui/Select';
import { useSettingsDraft } from './useSettingsDraft';
import { TaxSettings } from '../components/settings/TaxSettings';
import { RegionalSettings } from '../components/settings/RegionalSettings';
import { HolidaySettings } from '../components/settings/HolidaySettings';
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

const WEEKDAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'] as const;
const dayName = (day: string) => day[0] + day.slice(1).toLowerCase();
/** Problem with a typed fee, or null: above 0, at most 50, two decimals. Empty is a problem only when `required`. */
export function dispatchFeeError(value: string, required = false) {
  if (!value.trim()) return required ? 'Enter this carrier’s dispatch fee.' : null;
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(value.trim()) || !(Number(value) > 0) || Number(value) > 50) return 'Enter a fee between 0.01 % and 50 %, with at most two decimals.';
  return null;
}

/** Freight desk Settings → Invoices: when fee invoices go out and whether both kinds of invoice send themselves.
 * The fee itself is set on each carrier (2026-12-31); `dispatch_fee_percent` stays readable as the fallback for older carriers. */
export function InvoiceSettingsEditor() {
  const editor = useSettingsDraft();
  const { data } = editor;
  const weekEnds = data.invoice_week_ends ?? 'SUNDAY', dueDays = data.invoice_due_days ?? 7, autoSend = !!data.fee_invoice_auto_send, carrierAuto = !!data.carrier_invoice_auto_send;
  const sendDay = WEEKDAYS[(WEEKDAYS.indexOf(weekEnds) + 1) % 7];
  return <form className="space-y-5" onSubmit={e => { e.preventDefault(); editor.save(); }}>
    <fieldset disabled={editor.pending} className="app-sections">
      <section className="app-panel app-panel-plain space-y-4" aria-labelledby="invoice-terms-heading">
        <div><h2 id="invoice-terms-heading" className="app-section-title">Fee invoices</h2>
          <p className="mt-1 text-xs text-slate-500">Each carrier gets one invoice a week for the loads delivered that week, at the fee set on the carrier. It is emailed as a PDF from your company mailbox.</p></div>
        <div className="grid max-w-xl gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5 text-sm text-slate-700"><span>Week ends on</span>
            <Select className="w-full" aria-label="Week ends on" value={weekEnds} onValueChange={day => editor.patch({ invoice_week_ends: day as typeof weekEnds })} options={WEEKDAYS.map(day => ({ value: day, label: dayName(day) }))} /></div>
          <Field label="Carriers pay within (days)" inputMode="numeric" value={String(dueDays)} onChange={e => editor.patch({ invoice_due_days: Math.min(60, Number(e.target.value.replace(/\D/g, '') || 0)) })} />
        </div>
        <div className="flex max-w-xl items-start justify-between gap-4 border-t border-slate-100 pt-4">
          <div><p id="fee-auto-send-label" className="text-sm font-medium text-slate-900">Send fee invoices automatically</p>
            <p id="fee-auto-send-help" className="mt-0.5 text-xs text-slate-500">{autoSend ? `Each carrier’s invoice is emailed on ${dayName(sendDay)} for the week before.` : `Invoices wait on the Invoices page for you to review and send.`}</p></div>
          <Switch checked={autoSend} aria-labelledby="fee-auto-send-label" aria-describedby="fee-auto-send-help" onCheckedChange={on => editor.patch({ fee_invoice_auto_send: on })} />
        </div>
        <p className="text-xs text-slate-600">Invoices are ready on {dayName(sendDay)} for the week before, and due {dueDays === 0 ? 'on receipt' : `${dueDays} day${dueDays === 1 ? '' : 's'} after they are sent`}.</p>
      </section>
      <section className="app-panel app-panel-plain space-y-4" aria-labelledby="carrier-invoices-heading">
        <div><h2 id="carrier-invoices-heading" className="app-section-title">Carrier invoices</h2>
          <p className="mt-1 text-xs text-slate-500">Each delivered load’s invoice, in the carrier’s name, goes to the broker, or to the carrier’s factoring company, with the rate con, BOL and POD. It is sent from your company mailbox, copying the carrier.</p></div>
        <div className="flex max-w-xl items-start justify-between gap-4">
          <div><p id="carrier-auto-send-label" className="text-sm font-medium text-slate-900">Send carrier invoices automatically</p>
            <p id="carrier-auto-send-help" className="mt-0.5 text-xs text-slate-500">{carrierAuto ? 'The invoice goes out as soon as the signed POD is uploaded.' : 'Review each invoice on the load, then send it.'}</p></div>
          <Switch checked={carrierAuto} aria-labelledby="carrier-auto-send-label" aria-describedby="carrier-auto-send-help" onCheckedChange={on => editor.patch({ carrier_invoice_auto_send: on })} />
        </div>
      </section>
    </fieldset>
    <SaveSettings editor={editor} label="Save" />
  </form>;
}
