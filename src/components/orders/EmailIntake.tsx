import { dateTime } from '../../lib/dateTimeFormat';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../ui/button';
import { confirmDialog } from '../ui/ConfirmDialog';
import { Dialog, DialogBody, DialogFooter, DialogHeader } from '../ui/Dialog';
import { Select } from '../ui/Select';
import { Switch } from '../ui/Switch';
import { PasswordInput } from '../ui/PasswordInput';
import { allOperations, operations, type EmailIntakeStatus, type Mailbox } from '../../operations/api';
import { reviewMessages } from '../../lib/emailDraftReview';
import type { FeedbackTone, Notify } from '../ui/popupFeedback';
import { FeedbackMessage } from '../ui/FeedbackMessage';

/** An Order agent draft handed to the order form; saving it links the new Order to the email. */
export type EmailDraft = { intake: { id: string; version: number }; draft: Record<string, unknown> };

export const EMAIL_STATUS: Record<EmailIntakeStatus, { label: string; tone: string }> = {
  RECEIVED: { label: 'Reading email', tone: 'bg-slate-100 text-slate-700' },
  ORDER_CREATED: { label: 'Order created', tone: 'bg-emerald-50 text-emerald-700' },
  NEEDS_REVIEW: { label: 'Draft', tone: 'bg-slate-100 text-slate-700' },
  UNKNOWN_SENDER: { label: 'Draft', tone: 'bg-slate-100 text-slate-700' },
  NOT_AN_ORDER: { label: 'Not an order', tone: 'bg-slate-100 text-slate-600' },
  FAILED: { label: 'Could not read', tone: 'bg-rose-50 text-rose-700' },
  DISCARDED: { label: 'Discarded', tone: 'bg-slate-100 text-slate-500' },
};
export const EMAIL_ERRORS: Record<string, string> = {
  AI_NOT_CONFIGURED: 'The AI service is not configured on the server.', AI_AUTHENTICATION_FAILED: 'The AI service rejected the server key.',
  AI_RATE_LIMITED: 'The AI service is busy. The agent will try again.', AI_UNAVAILABLE: 'The AI service could not be reached.',
  AI_REQUEST_REJECTED: 'The AI service could not read this email.', AI_INVALID_RESULT: 'The AI returned an unreadable result.', AI_NO_RESULT: 'The AI returned no result.',
  MESSAGE_TOO_LARGE: 'The email is larger than 5 MB and was not read.', NO_SENDER: 'The email has no sender address.',
  PASSWORD_UNREADABLE: 'The saved mailbox password can no longer be read. Enter it again.',
};
/** Emails the agent understood as order requests but could not book yet; anything else never becomes a draft. */
export const EMAIL_DRAFT_STATUSES: EmailIntakeStatus[] = ['NEEDS_REVIEW', 'UNKNOWN_SENDER'];
const OPEN: EmailIntakeStatus[] = ['NEEDS_REVIEW', 'UNKNOWN_SENDER', 'FAILED', 'NOT_AN_ORDER'];
export const emailTime = (value?: string | null) => dateTime(value) || '-';
const message = (error: unknown, fallback: string) => error instanceof Error ? error.message : fallback;
const when = emailTime, STATUS = EMAIL_STATUS, ERRORS = EMAIL_ERRORS;

export function EmailStatusBadge({ status }: { status: EmailIntakeStatus }) {
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium ${STATUS[status].tone}`}>{STATUS[status].label}</span>;
}

export function IntakeDialog({ slug, id, onClose, onChanged, onNotification, onCompleteDraft, onShowOrder }: {
  slug: string; id: string; onClose: () => void; onChanged: () => void; onNotification: Notify;
  onCompleteDraft: (draft: EmailDraft) => void; onShowOrder: (orderNumber: string) => void;
}) {
  const detail = useQuery({ queryKey: ['operations', slug, 'email-intakes', id], queryFn: () => operations.emailIntake(slug, id) });
  const shippers = useQuery({ queryKey: ['operations', slug, 'shippers'], queryFn: () => allOperations.shippers(slug) });
  const [shipperId, setShipperId] = useState('');
  const [busy, setBusy] = useState(false);
  const row = detail.data;
  const act = async (label: string, run: () => Promise<unknown>) => {
    setBusy(true);
    try { await run(); onChanged(); await detail.refetch(); onNotification(label, 'success'); }
    catch (error) { onNotification(message(error, 'Could not update the email.'), 'error'); }
    finally { setBusy(false); }
  };
  const open = row ? OPEN.includes(row.status) : false;
  return <Dialog size="lg" onClose={onClose}>
    <DialogHeader onClose={onClose} title={row?.subject || 'Order email'} description={row ? `From ${row.from_name ? `${row.from_name} <${row.from_address}>` : row.from_address} · ${when(row.received_at)}` : 'Loading…'} />
    <DialogBody className="space-y-5">
      {detail.error && <p role="alert" className="text-sm text-rose-700">{detail.error.message}</p>}
      {row && <>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <EmailStatusBadge status={row.status} />
          {row.sender_verified ? <span className="inline-flex items-center gap-1 text-emerald-700"><ShieldCheck className="size-4" /> Sender verified</span>
            : !row.shipper_id && <span className="inline-flex items-center gap-1 text-amber-700"><ShieldAlert className="size-4" /> Sender not verified</span>}
          {row.shipper_name && <span className="text-slate-600">· Shipper: <span className="font-medium text-slate-900">{row.shipper_name}</span></span>}
          {row.order_number && <span className="text-slate-600">· Order {row.order_number}</span>}
        </div>
        {row.reply_intent && row.reply_order_number ? <section className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-950">
          <h3 className="text-sm font-semibold">Shipper asks to {row.reply_intent === 'CANCEL' ? 'cancel' : 'change'} {row.reply_order_number}</h3>
          {row.summary && <p className="mt-1 text-sm">{row.summary.replace(/^Asks to \w+ [^:]+: /, '')}</p>}
          <p className="mt-1 text-xs text-amber-800">Nothing was changed. Open the order to {row.reply_intent === 'CANCEL' ? 'cancel' : 'edit'} it, then dismiss this email.</p>
        </section> : row.summary && <p className="text-sm text-slate-700">{row.summary}</p>}
        {row.error_code && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{ERRORS[row.error_code] ?? row.error_code}</p>}
        {!row.reply_intent && reviewMessages(row.missing, row.shipper_id).length > 0 && <section className="rounded-lg border border-amber-200 bg-amber-50 p-3">
          <h3 className="text-sm font-medium text-amber-900">Needed before this can become an Order</h3>
          <ul className="mt-1 list-disc pl-5 text-sm text-amber-900">{reviewMessages(row.missing, row.shipper_id).map(item => <li key={item}>{item}</li>)}</ul>
        </section>}
        {row.status === 'UNKNOWN_SENDER' && <section className="space-y-2">
          <h3 className="text-sm font-medium text-slate-900">Which Shipper sent this?</h3>
          <p className="text-sm text-slate-500">Linking confirms the email is from this Shipper. The Order agent reads it again for them.</p>
          <div className="flex flex-wrap gap-2">
            <Select aria-label="Shipper" value={shipperId} onValueChange={setShipperId} placeholder="Choose a Shipper" className="w-72"
              options={(shippers.data ?? []).filter(s => s.status === 'ACTIVE').map(s => ({ value: s.id, label: s.company_name || s.name }))} />
            <Button type="button" disabled={!shipperId || busy} onClick={() => act('Shipper linked. The Order agent is reading the email again.', () => operations.linkEmailIntakeShipper(slug, row, shipperId))}>Link and read again</Button>
          </div>
        </section>}
        <section>
          <h3 className="text-sm font-medium text-slate-900">Email</h3>
          <pre className="mt-2 max-h-80 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border border-app-border bg-slate-50 p-3 font-sans text-sm text-slate-700">{row.body || '(empty)'}</pre>
        </section>
      </>}
    </DialogBody>
    {row && row.reply_intent && row.status === 'NEEDS_REVIEW' ? <DialogFooter>
      <Button type="button" variant="outline" disabled={busy} onClick={() => act('Email dismissed.', () => operations.discardEmailIntake(slug, row))}>Dismiss</Button>
      {row.reply_order_number && <Button type="button" onClick={() => onShowOrder(row.reply_order_number!)}>Open {row.reply_order_number}</Button>}
    </DialogFooter> : row && <DialogFooter note={row.status === 'NEEDS_REVIEW' ? 'Completing opens the order form with everything the agent found.' : undefined}>
      {open && <Button type="button" variant="outline" disabled={busy} onClick={async () => { if (await confirmDialog({ title: 'Discard this email?', message: 'It leaves the review queue and won’t become an order. Its draft edits are lost.', confirmLabel: 'Discard email', tone: 'danger' })) await act('Email discarded.', () => operations.discardEmailIntake(slug, row)); }}>Discard</Button>}
      {(open || row.status === 'DISCARDED') && row.status !== 'UNKNOWN_SENDER' && <Button type="button" variant="outline" disabled={busy} onClick={() => act('The Order agent is reading the email again.', () => operations.retryEmailIntake(slug, row))}>Read again</Button>}
      {open && row.draft && row.shipper_id && <Button type="button" disabled={busy} onClick={() => onCompleteDraft({ intake: { id: row.id, version: row.version }, draft: row.draft! })}>Complete order</Button>}
      {row.status === 'ORDER_CREATED' && row.order_number && <Button type="button" onClick={() => onShowOrder(row.order_number!)}>Show order</Button>}
    </DialogFooter>}
  </Dialog>;
}

/** Mailbox settings (Settings → Mailbox): the one IMAP mailbox the Order agent reads for this company. */
export function MailboxSettings({ slug }: { slug: string }) {
  const queryClient = useQueryClient();
  const mailboxQuery = useQuery({ queryKey: ['operations', slug, 'mailbox'], queryFn: () => operations.mailbox(slug) });
  if (mailboxQuery.isPending) return <p role="status" className="text-sm text-slate-500">Loading mailbox…</p>;
  if (mailboxQuery.error) return <p role="alert" className="text-sm text-rose-700">{mailboxQuery.error.message}</p>;
  return <div className="space-y-8">
    <MailboxForm key={mailboxQuery.data?.version ?? 0} slug={slug} mailbox={mailboxQuery.data ?? null} onSaved={() => queryClient.invalidateQueries({ queryKey: ['operations', slug, 'mailbox'] })} />
    <UnreadEmails slug={slug} />
  </div>;
}

/** Emails the agent could not read (AI or message errors). They may or may not be orders, so they stay here rather than in Orders. */
function UnreadEmails({ slug }: { slug: string }) {
  const queryClient = useQueryClient();
  const failed = useQuery({ queryKey: ['operations', slug, 'email-intakes', 'failed'], queryFn: () => operations.emailIntakes(slug, ['FAILED']) });
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ message: string; tone?: FeedbackTone } | null>(null);
  if (!failed.data?.length) return null;
  return <section className="max-w-2xl space-y-2">
    <h3 className="app-section-title text-slate-900">Emails that could not be read</h3>
    <p className="text-sm text-slate-500">Open one to read it again or discard it. Emails that are not order requests are ignored and not listed.</p>
    {notice && <FeedbackMessage message={notice.message} tone={notice.tone} onDismiss={() => setNotice(null)} />}
    <ul className="divide-y divide-slate-100 rounded-lg border border-app-border">
      {failed.data.map(row => <li key={row.id}><button type="button" onClick={() => setOpenId(row.id)} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-slate-50">
        <span className="min-w-0"><span className="block truncate font-medium text-slate-800">{row.subject || '(no subject)'}</span>
          <span className="block truncate text-xs text-slate-500">{row.from_address} · {ERRORS[row.error_code ?? ''] ?? row.error_code}</span></span>
        <span className="shrink-0 text-xs text-slate-500">{when(row.received_at)}</span>
      </button></li>)}
    </ul>
    {openId && <IntakeDialog slug={slug} id={openId} onClose={() => setOpenId(null)} onNotification={(message, tone) => setNotice({ message, tone })}
      onChanged={() => queryClient.invalidateQueries({ queryKey: ['operations', slug, 'email-intakes'] })} onCompleteDraft={() => setOpenId(null)} onShowOrder={() => setOpenId(null)} />}
  </section>;
}

/** What the Microsoft/Google sign-in returned with (`?mailbox=` on Settings → Mailbox). */
const SIGN_IN_RESULT: Record<string, { ok: boolean; text: string }> = {
  CONNECTED: { ok: true, text: 'Mailbox connected. New emails are read about once a minute.' },
  DECLINED: { ok: false, text: 'Sign-in was cancelled. Nothing changed.' },
  NO_OFFLINE_ACCESS: { ok: false, text: 'The account did not allow Dispatra to stay signed in. Sign in again and accept every permission.' },
  NO_MAILBOX_ADDRESS: { ok: false, text: 'The account has no verified email address.' },
  AUTHENTICATION_FAILED: { ok: false, text: 'The mailbox refused the sign-in. Your administrator may need to allow IMAP and SMTP for this account.' },
  CONNECTION_FAILED: { ok: false, text: 'Could not reach the mailbox server. Try again in a minute.' },
  SMTP_CONNECTION_FAILED: { ok: false, text: 'Could not reach the outgoing mail server. Try again in a minute.' },
  SMTP_AUTHENTICATION_FAILED: { ok: false, text: 'Reading works, but sending was refused. Your administrator may need to allow SMTP sign-in (Authenticated SMTP) for this account.' },
};
const SIGN_IN_LABEL = { MICROSOFT: 'Microsoft', GOOGLE: 'Google' } as const;

/** Sign in with Microsoft or Google: no app password, and the only way for most Microsoft 365 mailboxes. */
function MailboxSignIn({ slug, mailbox }: { slug: string; mailbox: Mailbox | null }) {
  const [pending, setPending] = useState<'microsoft' | 'google' | null>(null);
  const [error, setError] = useState('');
  const [result] = useState(() => { const params = new URLSearchParams(window.location.search); const code = params.get('mailbox');
    if (code) { params.delete('mailbox'); window.history.replaceState(window.history.state, '', `${window.location.pathname}${params.size ? `?${params}` : ''}${window.location.hash}`); }
    return code ? SIGN_IN_RESULT[code] ?? { ok: false, text: ERRORS[code] ?? 'Sign-in did not finish. Try again.' } : null; });
  const start = async (provider: 'microsoft' | 'google') => {
    setPending(provider); setError('');
    try { window.location.assign((await operations.mailboxSignIn(slug, provider)).authorization_url); }
    catch (failure) { setError(message(failure, 'Sign-in is not available.')); setPending(null); }
  };
  const signedIn = mailbox && mailbox.auth_kind !== 'PASSWORD' ? SIGN_IN_LABEL[mailbox.auth_kind] : null;
  return <div className="space-y-3">
    {result && <p role={result.ok ? 'status' : 'alert'} className={`rounded-lg p-3 text-sm ${result.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>{result.text}</p>}
    {signedIn && <p className="text-sm text-slate-700">Signed in with {signedIn} as <span className="font-medium text-slate-900">{mailbox!.username}</span>.</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" loading={pending === 'microsoft'} disabled={!!pending} onClick={() => start('microsoft')}>{signedIn === 'Microsoft' ? 'Sign in with Microsoft again' : 'Sign in with Microsoft'}</Button>
      <Button type="button" variant="outline" loading={pending === 'google'} disabled={!!pending} onClick={() => start('google')}>{signedIn === 'Google' ? 'Sign in with Google again' : 'Sign in with Google'}</Button>
    </div>
    {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
  </div>;
}

/** Known providers fill the servers; Other shows them. Microsoft usually refuses app passwords: use Sign in with Microsoft. */
const PROVIDERS = {
  gmail: { label: 'Gmail', host: 'imap.gmail.com', port: 993, smtp_host: 'smtp.gmail.com', smtp_port: 465, help: 'For Gmail, turn on 2-Step Verification and IMAP, then create an app password.' },
  icloud: { label: 'iCloud', host: 'imap.mail.me.com', port: 993, smtp_host: 'smtp.mail.me.com', smtp_port: 587, help: 'For iCloud, create an app-specific password in your Apple Account.' },
  yahoo: { label: 'Yahoo', host: 'imap.mail.yahoo.com', port: 993, smtp_host: 'smtp.mail.yahoo.com', smtp_port: 465, help: 'For Yahoo, create an app password in Account security.' },
  zoho: { label: 'Zoho', host: 'imap.zoho.com', port: 993, smtp_host: 'smtp.zoho.com', smtp_port: 465, help: 'For Zoho, turn on IMAP access, then create an app password.' },
  outlook: { label: 'Outlook / Microsoft 365', host: 'outlook.office365.com', port: 993, smtp_host: 'smtp.office365.com', smtp_port: 587, help: 'Microsoft usually blocks app passwords. Use Sign in with Microsoft above instead.' },
} as const;
type Provider = keyof typeof PROVIDERS | 'other';
const providerOf = (host: string): Provider => (Object.keys(PROVIDERS) as (keyof typeof PROVIDERS)[]).find(key => PROVIDERS[key].host === host.trim().toLowerCase()) ?? 'other';

/** Most providers pair imap.<domain> with smtp.<domain>. */
const outgoingHost = (host: string) => host.trim().toLowerCase().startsWith('imap.') ? `smtp.${host.trim().slice(5)}` : host.trim();

function MailboxForm({ slug, mailbox, onSaved }: { slug: string; mailbox: Mailbox | null; onSaved: () => void }) {
  const passwordId = useId();
  const signedIn = !!mailbox && mailbox.auth_kind !== 'PASSWORD';
  const [usePassword, setUsePassword] = useState(!signedIn);
  const [form, setForm] = useState({ host: mailbox?.host ?? 'imap.gmail.com', port: String(mailbox?.port ?? 993), username: mailbox?.username ?? '', password: '',
    folder: mailbox?.folder ?? 'INBOX', enabled: mailbox?.enabled ?? true, smtp_host: mailbox?.smtp_host ?? 'smtp.gmail.com', smtp_port: String(mailbox?.smtp_port ?? 465) });
  const [provider, setProvider] = useState<Provider>(() => providerOf(mailbox?.host ?? 'imap.gmail.com'));
  const choose = (value: string) => { const next = value as Provider; setProvider(next); setResult(null);
    if (next !== 'other') { const p = PROVIDERS[next]; setForm(f => ({ ...f, host: p.host, port: String(p.port), smtp_host: p.smtp_host, smtp_port: String(p.smtp_port) })); } };
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, setPending] = useState<'test' | 'save' | null>(null);
  const busy = pending !== null;
  // The outgoing server follows the IMAP server until it is edited.
  const set = (field: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) => { const value = event.target.value;
    setForm(f => ({ ...f, [field]: value, ...(field === 'host' && f.smtp_host === outgoingHost(f.host) ? { smtp_host: outgoingHost(value) } : {}) })); setResult(null); };
  const connection = () => ({ host: form.host.trim(), port: Number(form.port) || 993, username: form.username.trim(), password: form.password || null, folder: form.folder.trim() || 'INBOX',
    smtp_host: form.smtp_host.trim() || null, smtp_port: Number(form.smtp_port) || 465 });
  const test = async () => {
    setPending('test');
    try { const outcome = await operations.testMailbox(slug, connection()); setResult(outcome.ok ? { ok: true, text: 'Connected. Dispatra can read and send from this mailbox.' } : { ok: false, text: outcome.error ?? 'Could not connect.' }); }
    catch (error) { setResult({ ok: false, text: message(error, 'Could not connect.') }); }
    finally { setPending(null); }
  };
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setPending('save');
    try {
      await operations.saveMailbox(slug, { ...connection(), enabled: form.enabled, version: mailbox?.version ?? null });
      setResult({ ok: true, text: 'Mailbox saved. New emails are read about once a minute.' }); onSaved();
    } catch (error) { setResult({ ok: false, text: message(error, 'Could not save the mailbox.') }); }
    finally { setPending(null); }
  };
  return <form onSubmit={save} className="max-w-2xl space-y-5">
    <div>
      <h3 className="app-section-title text-slate-900">Mailbox</h3>
      <p className="mt-1 text-sm text-slate-500">Emails to this mailbox become orders. Quotes and delivery updates are sent from it too.</p>
      {mailbox && (mailbox.last_error
        ? <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">Dispatra cannot read {mailbox.username}. {ERRORS[mailbox.last_error] ?? (signedIn ? 'Sign in again.' : 'Check the settings and app password.')}</p>
        : <p className="mt-3 text-sm text-slate-600">{mailbox.enabled ? <>Last checked {when(mailbox.last_polled_at)}</> : <>Reading new emails is paused.</>}</p>)}
    </div>
    <MailboxSignIn slug={slug} mailbox={mailbox} />
    {!usePassword ? <>
      <label className="flex items-center gap-2 text-sm text-slate-700"><Switch checked={form.enabled} onCheckedChange={enabled => setForm(f => ({ ...f, enabled }))} /> Read new emails automatically</label>
      <button type="button" className="text-sm font-medium text-app-accent hover:underline" onClick={() => { setUsePassword(true); setResult(null); }}>Use an app password instead</button>
    </> : <>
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
      <label className="block"><span className="app-label">Email address / username</span><input className="app-input w-full" required autoComplete="off" value={form.username} onChange={set('username')} /></label>
      <div><label htmlFor={passwordId} className="app-label">App password</label>
        <PasswordInput id={passwordId} label="App password" className="app-input w-full" autoComplete="new-password" required={!mailbox || signedIn} placeholder={mailbox && !signedIn ? 'Saved, leave blank to keep it' : ''} value={form.password} onChange={set('password')} />
        <span className="mt-1 block text-xs text-slate-500">{provider === 'other' ? 'Use an app password if your provider offers one.' : PROVIDERS[provider].help}</span></div>
      <label className="flex items-center gap-2 text-sm text-slate-700"><Switch checked={form.enabled} onCheckedChange={enabled => setForm(f => ({ ...f, enabled }))} /> Read new emails automatically</label>
    </fieldset>
    </>}
    {result && <p role={result.ok ? 'status' : 'alert'} className={`text-sm ${result.ok ? 'text-emerald-700' : 'text-rose-700'}`}>{result.text}</p>}
    <div className="flex flex-wrap justify-end gap-2">
      {usePassword && <Button loading={pending === 'test'} type="button" variant="outline" disabled={busy || !form.host || !form.username || ((!mailbox || signedIn) && !form.password)} onClick={test}>Test connection</Button>}
      {(usePassword || mailbox) && <Button loading={pending === 'save'} type="submit" disabled={busy}>{mailbox ? 'Save mailbox' : 'Connect mailbox'}</Button>}
    </div>
  </form>;
}
