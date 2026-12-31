import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../ui/button';
import { Select } from '../ui/Select';
import { PasswordInput } from '../ui/PasswordInput';
import { operations, type Mailbox } from '../../operations/api';
import { useWorkspaceAccount } from '../../portal/WorkspaceAccount';

const message = (error: unknown, fallback: string) => error instanceof Error && error.message ? error.message : fallback;

/** What the Microsoft/Google sign-in returned with (`?mailbox=` on Settings → Mailbox). */
const SIGN_IN_RESULT: Record<string, { ok: boolean; text: string }> = {
  CONNECTED: { ok: true, text: 'Mailbox connected. Carrier invoices now go out from it.' },
  DECLINED: { ok: false, text: 'Sign-in was cancelled. Nothing changed.' },
  NO_OFFLINE_ACCESS: { ok: false, text: 'The account did not allow Dispatra to stay signed in. Sign in again and accept every permission.' },
  NO_MAILBOX_ADDRESS: { ok: false, text: 'The account has no verified email address.' },
  AUTHENTICATION_FAILED: { ok: false, text: 'The mailbox refused the sign-in. Your administrator may need to allow IMAP and SMTP for this account.' },
  CONNECTION_FAILED: { ok: false, text: 'Could not reach the mailbox server. Try again in a minute.' },
  SMTP_CONNECTION_FAILED: { ok: false, text: 'Could not reach the outgoing mail server. Try again in a minute.' },
  SMTP_AUTHENTICATION_FAILED: { ok: false, text: 'Sending was refused. Your administrator may need to allow SMTP sign-in (Authenticated SMTP) for this account.' },
  PASSWORD_UNREADABLE: { ok: false, text: 'The saved mailbox password can no longer be read. Enter it again.' },
};
const SIGN_IN_LABEL = { MICROSOFT: 'Microsoft', GOOGLE: 'Google' } as const;

/** Known providers fill the servers; Other shows them. Microsoft usually refuses app passwords: use Sign in with Microsoft. */
const PROVIDERS = {
  gmail: { label: 'Gmail', host: 'imap.gmail.com', port: 993, smtp_host: 'smtp.gmail.com', smtp_port: 465, help: 'For Gmail, turn on 2-Step Verification, then create an app password.' },
  icloud: { label: 'iCloud', host: 'imap.mail.me.com', port: 993, smtp_host: 'smtp.mail.me.com', smtp_port: 587, help: 'For iCloud, create an app-specific password in your Apple Account.' },
  yahoo: { label: 'Yahoo', host: 'imap.mail.yahoo.com', port: 993, smtp_host: 'smtp.mail.yahoo.com', smtp_port: 465, help: 'For Yahoo, create an app password in Account security.' },
  zoho: { label: 'Zoho', host: 'imap.zoho.com', port: 993, smtp_host: 'smtp.zoho.com', smtp_port: 465, help: 'For Zoho, turn on IMAP access, then create an app password.' },
  outlook: { label: 'Outlook / Microsoft 365', host: 'outlook.office365.com', port: 993, smtp_host: 'smtp.office365.com', smtp_port: 587, help: 'Microsoft usually blocks app passwords. Use Sign in with Microsoft above instead.' },
} as const;
type Provider = keyof typeof PROVIDERS | 'other';
const providerOf = (host: string): Provider => (Object.keys(PROVIDERS) as (keyof typeof PROVIDERS)[]).find(key => PROVIDERS[key].host === host.trim().toLowerCase()) ?? 'other';
const outgoingHost = (host: string) => host.trim().toLowerCase().startsWith('imap.') ? `smtp.${host.trim().slice(5)}` : host.trim();

/** Settings → Mailbox: the company mailbox carrier invoices are sent from, so brokers see the dispatcher's own address. */
export function MailboxSettings() {
  const slug = useWorkspaceAccount().account.organization!.slug;
  const cache = useQueryClient();
  const mailbox = useQuery({ queryKey: ['operations', slug, 'mailbox'], queryFn: () => operations.mailbox(slug) });
  if (mailbox.isPending) return <p role="status" className="text-sm text-slate-500">Loading mailbox…</p>;
  if (mailbox.error) return <p role="alert" className="text-sm text-rose-700">{mailbox.error.message}</p>;
  return <MailboxForm key={mailbox.data?.version ?? 0} slug={slug} mailbox={mailbox.data ?? null} onSaved={() => cache.invalidateQueries({ queryKey: ['operations', slug, 'mailbox'] })} />;
}

function MailboxSignIn({ slug, mailbox }: { slug: string; mailbox: Mailbox | null }) {
  const [pending, setPending] = useState<'microsoft' | 'google' | null>(null);
  const [error, setError] = useState('');
  const [result] = useState(() => { const params = new URLSearchParams(window.location.search); const code = params.get('mailbox');
    if (code) { params.delete('mailbox'); window.history.replaceState(window.history.state, '', `${window.location.pathname}${params.size ? `?${params}` : ''}${window.location.hash}`); }
    return code ? SIGN_IN_RESULT[code] ?? { ok: false, text: 'Sign-in did not finish. Try again.' } : null; });
  const start = async (provider: 'microsoft' | 'google') => {
    setPending(provider); setError('');
    try { window.location.assign((await operations.mailboxSignIn(slug, provider)).authorization_url); }
    catch (failure) { setError(message(failure, 'Sign-in is not available.')); setPending(null); }
  };
  const signedIn = mailbox && mailbox.auth_kind !== 'PASSWORD' ? SIGN_IN_LABEL[mailbox.auth_kind] : null;
  return <div className="space-y-3">
    {result && <p role={result.ok ? 'status' : 'alert'} className={`rounded-lg p-3 text-sm ${result.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>{result.text}</p>}
    {signedIn && <p className="text-sm text-slate-700">Sending from <span className="font-medium text-slate-900">{mailbox!.username}</span>, signed in with {signedIn}.</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" loading={pending === 'microsoft'} disabled={!!pending} onClick={() => start('microsoft')}>{signedIn === 'Microsoft' ? 'Sign in with Microsoft again' : 'Sign in with Microsoft'}</Button>
      <Button type="button" variant="outline" loading={pending === 'google'} disabled={!!pending} onClick={() => start('google')}>{signedIn === 'Google' ? 'Sign in with Google again' : 'Sign in with Google'}</Button>
    </div>
    {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
  </div>;
}

function MailboxForm({ slug, mailbox, onSaved }: { slug: string; mailbox: Mailbox | null; onSaved: () => void }) {
  const passwordId = useId();
  const signedIn = !!mailbox && mailbox.auth_kind !== 'PASSWORD';
  const [usePassword, setUsePassword] = useState(!signedIn);
  const [form, setForm] = useState({ host: mailbox?.host ?? 'imap.gmail.com', port: String(mailbox?.port ?? 993), username: mailbox?.username ?? '', password: '',
    folder: mailbox?.folder ?? 'INBOX', smtp_host: mailbox?.smtp_host ?? 'smtp.gmail.com', smtp_port: String(mailbox?.smtp_port ?? 465) });
  const [provider, setProvider] = useState<Provider>(() => providerOf(mailbox?.host ?? 'imap.gmail.com'));
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, setPending] = useState<'test' | 'save' | null>(null);
  const busy = pending !== null;
  const choose = (value: string) => { const next = value as Provider; setProvider(next); setResult(null);
    if (next !== 'other') { const p = PROVIDERS[next]; setForm(f => ({ ...f, host: p.host, port: String(p.port), smtp_host: p.smtp_host, smtp_port: String(p.smtp_port) })); } };
  // The outgoing server follows the IMAP server until it is edited.
  const set = (field: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) => { const value = event.target.value;
    setForm(f => ({ ...f, [field]: value, ...(field === 'host' && f.smtp_host === outgoingHost(f.host) ? { smtp_host: outgoingHost(value) } : {}) })); setResult(null); };
  const connection = () => ({ host: form.host.trim(), port: Number(form.port) || 993, username: form.username.trim(), password: form.password || null, folder: form.folder.trim() || 'INBOX',
    smtp_host: form.smtp_host.trim() || null, smtp_port: Number(form.smtp_port) || 465 });
  const test = async () => {
    setPending('test');
    try { const outcome = await operations.testMailbox(slug, connection()); setResult(outcome.ok ? { ok: true, text: 'Connected. Dispatra can send from this mailbox.' } : { ok: false, text: outcome.error ?? 'Could not connect.' }); }
    catch (error) { setResult({ ok: false, text: message(error, 'Could not connect.') }); }
    finally { setPending(null); }
  };
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setPending('save');
    try {
      // Incoming mail is no longer read into orders, so the connection only sends.
      await operations.saveMailbox(slug, { ...connection(), enabled: false, version: mailbox?.version ?? null });
      setResult({ ok: true, text: 'Mailbox saved. Carrier invoices now go out from it.' }); onSaved();
    } catch (error) { setResult({ ok: false, text: message(error, 'Could not save the mailbox.') }); }
    finally { setPending(null); }
  };
  return <form onSubmit={save} className="app-panel app-panel-plain max-w-2xl space-y-5" aria-labelledby="mailbox-heading">
    <div>
      <h2 id="mailbox-heading" className="app-section-title">Company mailbox</h2>
      <p className="mt-1 text-xs text-slate-500">Carrier invoices go to brokers and factoring companies from this address, so replies come back to you.</p>
      {mailbox ? signedIn ? null : <p className="mt-3 text-sm text-slate-700">Sending from <span className="font-medium text-slate-900">{mailbox.username}</span>.</p>
        : <p className="mt-3 text-sm text-amber-800">Not connected. Invoices can’t be emailed until you connect a mailbox.</p>}
    </div>
    <MailboxSignIn slug={slug} mailbox={mailbox} />
    {!usePassword ? <button type="button" className="text-sm font-medium text-app-accent hover:underline" onClick={() => { setUsePassword(true); setResult(null); }}>Use an app password instead</button> : <>
      <p className="flex items-center gap-3 text-xs uppercase tracking-wide text-slate-400"><span className="h-px flex-1 bg-slate-200" />or use an app password<span className="h-px flex-1 bg-slate-200" /></p>
      <fieldset disabled={busy} className="space-y-4">
        <div><span className="app-label">Email provider</span>
          <Select aria-label="Email provider" value={provider} onValueChange={choose} className="w-full"
            options={[...(Object.keys(PROVIDERS) as (keyof typeof PROVIDERS)[]).map(key => ({ value: key, label: PROVIDERS[key].label })), { value: 'other', label: 'Other' }]} /></div>
        {provider === 'other' && <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="block sm:col-span-2"><span className="app-label">IMAP server</span><input className="app-input w-full" required value={form.host} onChange={set('host')} /></label>
          <label className="block"><span className="app-label">IMAP port</span><input className="app-input w-full" required inputMode="numeric" value={form.port} onChange={set('port')} /></label>
          <label className="block sm:col-span-2"><span className="app-label">SMTP server</span><input className="app-input w-full" required value={form.smtp_host} onChange={set('smtp_host')} /></label>
          <label className="block"><span className="app-label">SMTP port</span><input className="app-input w-full" required inputMode="numeric" value={form.smtp_port} onChange={set('smtp_port')} /></label>
        </div>}
        <label className="block"><span className="app-label">Email address</span><input className="app-input w-full" required autoComplete="off" value={form.username} onChange={set('username')} /></label>
        <div><label htmlFor={passwordId} className="app-label">App password</label>
          <PasswordInput id={passwordId} label="App password" className="app-input w-full" autoComplete="new-password" required={!mailbox || signedIn} placeholder={mailbox && !signedIn ? 'Saved, leave blank to keep it' : ''} value={form.password} onChange={set('password')} />
          <span className="mt-1 block text-xs text-slate-500">{provider === 'other' ? 'Use an app password if your provider offers one.' : PROVIDERS[provider].help}</span></div>
      </fieldset>
    </>}
    {result && <p role={result.ok ? 'status' : 'alert'} className={`text-sm ${result.ok ? 'text-emerald-700' : 'text-rose-700'}`}>{result.text}</p>}
    {usePassword && <div className="flex flex-wrap justify-end gap-2">
      <Button loading={pending === 'test'} type="button" variant="outline" disabled={busy || !form.host || !form.username || ((!mailbox || signedIn) && !form.password)} onClick={test}>Test connection</Button>
      <Button loading={pending === 'save'} type="submit" disabled={busy}>{mailbox ? 'Save mailbox' : 'Connect mailbox'}</Button>
    </div>}
  </form>;
}
