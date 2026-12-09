import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type CompanyDetail } from '../api';
import { Button, Field, Notice, useOperationKey } from '../ui';
import { Dialog, DialogBody, DialogFooter, DialogHeader } from '../../components/ui/Dialog';
import { DELETION_REASONS } from '../DeleteAccount';
import { formatWhen } from './format';
import { auditKey, companiesKey, companyKey, dispatchersKey } from './queryKeys';

/** Read-only view of a company account its dispatcher deleted; the platform owner can recover it. */
export function DeletedCompany({ company }: { company: CompanyDetail }) {
  const [recovering, setRecovering] = useState(false);
  const reason = DELETION_REASONS.find(option => option.value === company.deletion_reason)?.label ?? 'No reason recorded';
  return <section className="space-y-5" aria-label="Deleted company account">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="app-section-title">Company details</h2><Button type="button" onClick={() => setRecovering(true)}>Recover account</Button></div>
    <p role="status" className="rounded-lg bg-slate-100 p-3 text-sm text-slate-700">The dispatcher deleted this company account {formatWhen(company.deleted_at)}. No one can sign in until you recover it.</p>
    <dl className="app-panel grid gap-5 text-sm sm:grid-cols-2">
      <Record label="Company name" value={company.name} />
      <Record label="Dispatcher email" value={company.deleted_login_id || 'Not recorded'} />
      <Record label="Company identifier" value={`/${company.slug}/`} />
      <Record label="Company created" value={formatWhen(company.created_at)} />
      <Record label="Reason for deleting" value={reason} />
      {company.deletion_note && <Record label="Dispatcher’s note" value={company.deletion_note} />}
    </dl>
    {recovering && <RecoverDialog company={company} onClose={() => setRecovering(false)} />}
  </section>;
}

function RecoverDialog({ company, onClose }: { company: CompanyDetail; onClose: () => void }) {
  const cache = useQueryClient();
  const operation = useOperationKey();
  const [login, setLogin] = useState(company.deleted_login_id ?? '');
  const recover = useMutation({
    mutationFn: (body: { version: number; login_id: string }) => api.recoverCompany(company.id, body, operation(body)),
    onSuccess: result => {
      cache.setQueryData(companyKey(company.id), result);
      [companiesKey(), auditKey(company.id), dispatchersKey(company.id)].forEach(queryKey => cache.invalidateQueries({ queryKey }));
      onClose();
    },
  });
  const busy = recover.isPending;
  return <Dialog size="form" onClose={() => { if (!busy) onClose(); }} label={`Recover ${company.name}`}>
    <form className="flex min-h-0 flex-1 flex-col" onSubmit={event => { event.preventDefault(); recover.mutate({ version: company.version, login_id: login.trim() }); }}>
      <DialogHeader title={`Recover ${company.name}?`} onClose={onClose} closeDisabled={busy} />
      <DialogBody className="space-y-4">
        <p className="text-sm text-slate-700">The workspace opens again. The dispatcher, shippers and drivers sign in with their old passwords. API keys stay revoked, and a cancelled subscription has to be resumed in Subscriptions.</p>
        <Field label="Dispatcher email" type="email" required maxLength={254} autoComplete="off" disabled={busy} value={login}
          onChange={event => { setLogin(event.target.value.toLowerCase()); recover.reset(); }} />
        <p className="text-xs text-app-muted">Change it if someone registered this email after the deletion.</p>
        <Notice error={recover.error} />
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
        <Button type="submit" loading={busy} disabled={busy || !login.trim()}>{busy ? 'Recovering…' : 'Recover account'}</Button>
      </DialogFooter>
    </form>
  </Dialog>;
}

function Record({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0 space-y-1"><dt className="text-app-muted">{label}</dt><dd className="break-words">{value}</dd></div>;
}
