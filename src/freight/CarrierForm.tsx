import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Dialog, DialogFooter, DialogHeader } from '../components/ui/Dialog';
import { Button } from '../components/ui/button';
import { Select } from '../components/ui/Select';
import { operations, type Shipper, type ShipperInput } from '../operations/api';
import { DirectoryPasswordForm } from '../components/entities/DirectoryPasswordForm';
import type { components } from '../portal/schema';
import { dispatchFeeError } from '../portal/CompanySettingsEditors';

type Profile = components['schemas']['CarrierProfile-Input'];
type Status = 'ACTIVE' | 'ON_HOLD' | 'INACTIVE';
type Lane = { origin: string; destination: string; rate: string; note: string };
export type DistanceUnit = 'km' | 'mi';
const KM_PER_MI = 1.609344;
/** Stored per km; shown per the company's unit. */
export const perUnit = (perKm: string | number | null | undefined, unit: DistanceUnit) => perKm == null || perKm === '' ? '' : String(Math.round(Number(perKm) * (unit === 'mi' ? KM_PER_MI : 1) * 100) / 100);
const toPerKm = (value: string, unit: DistanceUnit) => value.trim() === '' ? null : (Number(value) / (unit === 'mi' ? KM_PER_MI : 1)).toFixed(4);
const distance = (km: number | null | undefined, unit: DistanceUnit) => km == null ? '' : String(Math.round(unit === 'mi' ? km / KM_PER_MI : km));
const decimal = (text: string) => text.replace(/[^\d.]/g, '');
const label = 'app-label';

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return <section className="app-detail-panel space-y-4" aria-label={title}>
    <div><h3 className="app-section-title text-slate-900">{title}</h3>{description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}</div>
    <div className="grid gap-4 sm:grid-cols-2">{children}</div>
  </section>;
}
function Input({ label: text, className = '', ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return <label className={`block ${className}`}><span className={label}>{text}</span><input {...props} className="app-input w-full" /></label>;
}

/**
 * New or edited freight carrier: who they are, where the trucks are based, their authority numbers, fee and factoring,
 * and the rates and lanes they want. The email is the carrier's portal login.
 */
export function CarrierForm({ slug, carrier, standardFee, unit, onClose, onSaved }: {
  slug: string; carrier: Shipper | null; standardFee: string | null; unit: DistanceUnit;
  onClose: () => void; onSaved: (saved: Shipper & { initial_password?: string | null }, created: boolean) => void;
}) {
  const saved: Partial<Profile> = carrier?.freight ?? {};
  const [company, setCompany] = useState(carrier?.company_name || carrier?.name || '');
  const [contact, setContact] = useState(saved.contact_name ?? '');
  const [phone, setPhone] = useState(carrier?.phone ?? '');
  const [email, setEmail] = useState(carrier?.email ?? '');
  const [status, setStatus] = useState<Status>((carrier?.status as Status) ?? 'ACTIVE');
  const [dot, setDot] = useState(saved.dot_number ?? '');
  const [mc, setMc] = useState(saved.mc_number ?? '');
  const [nsc, setNsc] = useState(saved.nsc_number ?? '');
  // Required (2026-12-31). A carrier saved before then charges the company's old standard fee, which prefills here until edited.
  const [fee, setFee] = useState(saved.fee_percent != null ? String(Number(saved.fee_percent)) : standardFee != null ? String(Number(standardFee)) : '');
  const [factoring, setFactoring] = useState(saved.factoring_company ?? '');
  const [factoringEmail, setFactoringEmail] = useState(saved.factoring_email ?? '');
  const [cost, setCost] = useState(perUnit(saved.cost_per_km, unit));
  const [lowest, setLowest] = useState(perUnit(saved.min_rate_per_km, unit));
  const [deadhead, setDeadhead] = useState(distance(saved.max_deadhead_km, unit));
  const [lanes, setLanes] = useState<Lane[]>((saved.lanes ?? []).map(lane => ({ origin: lane.origin, destination: lane.destination, rate: perUnit(lane.min_rate_per_km, unit), note: lane.note ?? '' })));
  const [notes, setNotes] = useState(carrier?.instructions ?? '');
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const per = `per ${unit}`;

  const check = () => [
    !company.trim() && 'Enter the company name.',
    !/^\S+@\S+\.\S+$/.test(email.trim()) && 'Enter a valid email.',
    dispatchFeeError(fee, true),
    factoringEmail.trim() && !/^\S+@\S+\.\S+$/.test(factoringEmail.trim()) && 'Enter a valid factoring email, or leave it empty.',
    lanes.some(lane => !lane.origin.trim() || !lane.destination.trim()) && 'Each lane needs a from and a to, or remove it.',
  ].filter((text): text is string => !!text);

  const save = async () => {
    const problems = check();
    setErrors(problems);
    if (problems.length) return;
    const freight: Profile = {
      contact_name: contact.trim(), dot_number: dot.trim(), mc_number: mc.trim(), nsc_number: nsc.trim(), fee_percent: fee.trim() || null,
      factoring_company: factoring.trim(), factoring_email: factoringEmail.trim(), cost_per_km: toPerKm(cost, unit), min_rate_per_km: toPerKm(lowest, unit),
      max_deadhead_km: deadhead.trim() === '' ? null : Math.round(Number(deadhead) * (unit === 'mi' ? KM_PER_MI : 1)),
      lanes: lanes.map(lane => ({ origin: lane.origin.trim(), destination: lane.destination.trim(), min_rate_per_km: toPerKm(lane.rate, unit), note: lane.note.trim() })),
    };
    const input = {
      name: company.trim(), kind: 'BUSINESS', company_name: company.trim(), email: email.trim().toLowerCase(), phone: phone.trim(),
      instructions: notes.trim(), email_updates: carrier?.email_updates ?? true, freight,
    } as ShipperInput;
    setSaving(true);
    try {
      let result = carrier ? await operations.updateShipper(slug, carrier, input, status) : await operations.createShipper(slug, input);
      // A new account starts Active; any other status is a second save.
      if (!carrier && status !== 'ACTIVE') result = { ...await operations.updateShipper(slug, result, input, status), initial_password: (result as { initial_password?: string | null }).initial_password };
      onSaved(result as Shipper & { initial_password?: string | null }, !carrier);
    } catch (error) { setErrors([error instanceof Error ? error.message : 'Could not save the carrier.']); }
    finally { setSaving(false); }
  };
  const patchLane = (index: number, change: Partial<Lane>) => setLanes(rows => rows.map((row, at) => at === index ? { ...row, ...change } : row));

  return <Dialog size="form" onClose={onClose} label={carrier ? `Edit ${carrier.name}` : 'New carrier'}>
    <DialogHeader onClose={onClose} backLabel={carrier ? 'Back' : 'All carriers'} title={carrier ? `Edit ${carrier.name}` : 'New carrier'} />
    <div className="app-dialog-body space-y-4 overflow-y-auto p-6 text-sm">
    <form id="carrier-form" noValidate className="space-y-4" onSubmit={event => { event.preventDefault(); void save(); }}>
      <Section title="Carrier">
        <Input label="Company" className="sm:col-span-2" value={company} onChange={e => setCompany(e.target.value)} />
        <Input label="Full name" value={contact} onChange={e => setContact(e.target.value)} />
        <div><span className={label}>Status</span><Select aria-label="Status" className="w-full" value={status} onValueChange={value => setStatus(value as Status)}
          options={[{ value: 'ACTIVE', label: 'Active' }, { value: 'ON_HOLD', label: 'On hold' }, { value: 'INACTIVE', label: 'Inactive' }]} /></div>
        <Input label="Phone" type="tel" value={phone} onChange={e => setPhone(e.target.value)} />
        <Input label="Email" type="email" value={email} onChange={e => setEmail(e.target.value)} />
      </Section>
      <Section title="Authority">
        <Input label="US DOT number" value={dot} onChange={e => setDot(e.target.value)} />
        <Input label="MC number" value={mc} onChange={e => setMc(e.target.value)} />
        <Input label="NSC or CVOR number" value={nsc} onChange={e => setNsc(e.target.value)} />
      </Section>
      <Section title="Fee and factoring">
        <Input label="Dispatch fee (%)" required inputMode="decimal" value={fee} onChange={e => setFee(decimal(e.target.value))} placeholder="8" />
        <div className="hidden sm:block" />
        <Input label="Factoring company" value={factoring} onChange={e => setFactoring(e.target.value)} />
        <Input label="Factoring email" type="email" value={factoringEmail} onChange={e => setFactoringEmail(e.target.value)} />
      </Section>
      <Section title="Rates and lanes">
        <Input label={`Cost ${per}`} inputMode="decimal" value={cost} onChange={e => setCost(decimal(e.target.value))} />
        <Input label={`Lowest rate ${per}`} inputMode="decimal" value={lowest} onChange={e => setLowest(decimal(e.target.value))} />
        <Input label={`Most empty ${unit === 'mi' ? 'miles' : 'km'} to pickup`} inputMode="numeric" value={deadhead} onChange={e => setDeadhead(e.target.value.replace(/\D/g, ''))} />
        <div className="sm:col-span-2 space-y-2" role="group" aria-label="Preferred lanes">
          <span className={label}>Preferred lanes</span>
          {lanes.length === 0 && null}
          {lanes.map((lane, index) => <div key={index} className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_7rem_auto]">
            <input aria-label={`Lane ${index + 1} from`} className="app-input" placeholder="From" value={lane.origin} onChange={e => patchLane(index, { origin: e.target.value })} />
            <input aria-label={`Lane ${index + 1} to`} className="app-input" placeholder="To" value={lane.destination} onChange={e => patchLane(index, { destination: e.target.value })} />
            <input aria-label={`Lane ${index + 1} lowest rate ${per}`} className="app-input" inputMode="decimal" placeholder={`$ ${per}`} value={lane.rate} onChange={e => patchLane(index, { rate: decimal(e.target.value) })} />
            <button type="button" aria-label={`Remove lane ${index + 1}`} className="justify-self-end rounded-lg p-2 text-rose-700 hover:bg-rose-50" onClick={() => setLanes(rows => rows.filter((_, at) => at !== index))}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
            <input aria-label={`Lane ${index + 1} note`} className="app-input col-span-2 sm:col-span-4" placeholder="Note" value={lane.note} onChange={e => patchLane(index, { note: e.target.value })} />
          </div>)}
          {lanes.length < 30 && <Button type="button" size="sm" variant="outline" onClick={() => setLanes(rows => [...rows, { origin: '', destination: '', rate: '', note: '' }])}><Plus className="h-3.5 w-3.5" aria-hidden="true" />Add lane</Button>}
        </div>
      </Section>
      <Section title="Notes for dispatch">
        <label className="block sm:col-span-2"><span className="sr-only">Notes for dispatch</span><textarea rows={3} className="app-input w-full" value={notes} onChange={e => setNotes(e.target.value)} /></label>
      </Section>
      {errors.length > 0 && <ul role="alert" className="space-y-1 rounded-xl bg-rose-50 px-4 py-3 text-rose-700">{errors.map(text => <li key={text}>{text}</li>)}</ul>}
    </form>
    {/* The carrier's portal login; its own form, saved on its own. */}
    {carrier && <DirectoryPasswordForm key={carrier.id} slug={slug} kind="shipper" record={carrier} />}
    </div>
    <DialogFooter>
      <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
      <Button type="submit" form="carrier-form" loading={saving}>{carrier ? 'Save carrier' : 'Create carrier'}</Button>
    </DialogFooter>
  </Dialog>;
}
