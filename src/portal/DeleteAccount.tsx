import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError, type AccountDeletionCheck, type AccountDeletionInput } from './api';
import { Button, Card, Field, Notice, useOperationKey } from './ui';
import { Dialog, DialogBody, DialogFooter, DialogHeader } from '../components/ui/Dialog';

type Reason = AccountDeletionInput['reason'];
export const DELETION_REASONS: { value: Reason; label: string }[] = [
  { value: 'NOT_NEEDED', label: 'We no longer need dispatch software' },
  { value: 'TOO_EXPENSIVE', label: 'It costs too much' },
  { value: 'MISSING_FEATURES', label: 'It is missing features we need' },
  { value: 'SWITCHING', label: 'We are moving to another tool' },
  { value: 'BUSINESS_CLOSED', label: 'Our business is closing or pausing' },
  { value: 'OTHER', label: 'Another reason' },
];

/** Open work that must be finished or cancelled before the company account can be deleted. */
export function pendingWork(check: AccountDeletionCheck) {
  const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  return [
    check.open_orders && plural(check.open_orders, 'open order', 'open orders'),
    check.open_routes && plural(check.open_routes, 'planned or active route', 'planned or active routes'),
    check.unresolved_issues && plural(check.unresolved_issues, 'unresolved issue', 'unresolved issues'),
    check.email_orders_to_review && plural(check.email_orders_to_review, 'email order waiting for review', 'email orders waiting for review'),
  ].filter((item): item is string => Boolean(item));
}

export function DeleteAccount({ slug, company }: { slug: string; company: string }) {
  const [open, setOpen] = useState(false);
  return <Card plain title="Delete account" description={`Permanently close the ${company} workspace for you, your shippers and your drivers.`}>
    <Button variant="destructive" onClick={() => setOpen(true)}>Delete account</Button>
    {open && <DeleteAccountDialog slug={slug} company={company} onClose={() => setOpen(false)} />}
  </Card>;
}

function DeleteAccountDialog({ slug, company, onClose }: { slug: string; company: string; onClose: () => void }) {
  const queries = useQueryClient();
  // Checked fresh on every open so the popup reflects work finished or added since.
  const check = useQuery({ queryKey: ['account-deletion', slug], queryFn: () => api.accountDeletionCheck(slug), staleTime: 0, gcTime: 0 });
  const operationKey = useOperationKey();
  const [reason, setReason] = useState<Reason | ''>('');
  const [details, setDetails] = useState('');
  const [password, setPassword] = useState('');
  const mutation = useMutation({
    mutationFn: (body: AccountDeletionInput) => api.deleteAccount(slug, body, operationKey({ reason: body.reason, details: body.details })),
    // The session ends with the account, so continue on the sign-in page before any request returns 401.
    onSuccess: () => { queries.clear(); location.replace('/login?account=deleted'); },
    onError: error => { if (error instanceof ApiError && error.status === 409) check.refetch(); },
  });
  const busy = mutation.isPending || mutation.isSuccess;
  const blockers = check.data ? pendingWork(check.data) : [];
  if (!check.data || blockers.length) return <Dialog size="form" onClose={onClose} label="Delete account">
    <DialogHeader title="Delete account" description={company} onClose={onClose} />
    <DialogBody>
      {check.isPending ? <p role="status" className="text-sm text-app-muted">Checking for pending work…</p>
        : check.isError ? <Notice error={check.error} />
        : <div role="status" className="text-sm text-slate-700">
          <p>You can’t delete the account while work is pending. Finish or cancel it first:</p>
          <ul className="mt-3 list-disc space-y-1 pl-5">{blockers.map(item => <li key={item}>{item}</li>)}</ul>
        </div>}
    </DialogBody>
    <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Close</Button></DialogFooter>
  </Dialog>;
  return <Dialog size="form" onClose={() => { if (!busy) onClose(); }} label="Delete account">
    <form className="flex min-h-0 flex-1 flex-col" onSubmit={event => {
      event.preventDefault();
      if (reason) mutation.mutate({ reason, details: details.trim(), password });
    }}>
      <DialogHeader title="Delete account" description={company} onClose={onClose} closeDisabled={busy} />
      <DialogBody className="space-y-5">
        <fieldset disabled={busy} className="space-y-2">
          <legend className="mb-2 text-sm text-slate-700">Why are you deleting your account?</legend>
          {DELETION_REASONS.map(option => <label key={option.value} className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-800 has-[:checked]:border-slate-900">
            <input type="radio" name="deletion-reason" required value={option.value} checked={reason === option.value} onChange={() => { setReason(option.value); mutation.reset(); }} className="size-4 shrink-0 accent-slate-900" />
            {option.label}
          </label>)}
        </fieldset>
        <label className="grid gap-1.5 text-sm text-slate-700">{reason === 'OTHER' ? 'Tell us more' : 'Anything else to share? (optional)'}
          <textarea className="app-input w-full" rows={3} maxLength={1000} required={reason === 'OTHER'} disabled={busy} value={details} onChange={event => setDetails(event.target.value)} />
        </label>
        <Field label="Enter your password to confirm" type="password" autoComplete="current-password" required maxLength={128} disabled={busy} value={password} onChange={event => { setPassword(event.target.value); mutation.reset(); }} />
        <p className="text-sm text-app-muted">Everyone in your company is signed out and the subscription stops. Past orders are kept. This cannot be undone.</p>
        <Notice error={mutation.error} />
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="destructive" loading={busy} disabled={busy}>{busy ? 'Deleting…' : 'Confirm deletion'}</Button>
      </DialogFooter>
    </form>
  </Dialog>;
}
