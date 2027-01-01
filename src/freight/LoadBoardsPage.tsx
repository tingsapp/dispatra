import React, { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ExternalLink, PlugZap } from 'lucide-react';
import { PageHeader } from '../components/layout/PageHeader';
import { ProviderLogo } from '../components/integrations/ProviderLogo';
import { Dialog, DialogFooter, DialogHeader, DialogPageHost } from '../components/ui/Dialog';
import { Button } from '../components/ui/button';
import { confirmDialog } from '../components/ui/ConfirmDialog';
import { operations, type Connector } from '../operations/api';
import { Chip } from './ui';

type Provider = { id: string; name: string; initials: string; region: string; description: string; url: string };

/** Load boards the desk searches. V1 searches them by hand; a live connection per board comes later. */
export const LOAD_BOARDS: Provider[] = [
  { id: 'dat', name: 'DAT One', initials: 'DAT', region: 'US and Canada', description: 'The largest North American load board: spot loads, broker credit scores and lane rates.', url: 'https://one.dat.com' },
  { id: 'loadlink', name: 'Loadlink', initials: 'LL', region: 'Canada', description: 'Canada’s main load board for cross-border and in-Canada freight.', url: 'https://www.loadlink.ca' },
  { id: 'truckstop', name: 'Truckstop', initials: 'TS', region: 'US and Canada', description: 'Loads, broker payment history and rate insights.', url: 'https://truckstop.com' },
  { id: '123loadboard', name: '123Loadboard', initials: '123', region: 'US and Canada', description: 'Loads and trucks from brokers and shippers, with a mileage and rate tool.', url: 'https://www.123loadboard.com' },
];

/** ELDs the carriers' trucks run. Connected later to show truck location and driving hours left. */
export const ELDS: Provider[] = [
  { id: 'samsara', name: 'Samsara', initials: 'SA', region: 'US and Canada', description: 'Live truck location, hours of service and driver logs.', url: 'https://www.samsara.com' },
  { id: 'motive', name: 'Motive', initials: 'MO', region: 'US and Canada', description: 'ELD logs, hours of service and GPS tracking, formerly KeepTruckin.', url: 'https://gomotive.com' },
  { id: 'geotab', name: 'Geotab', initials: 'GT', region: 'US and Canada', description: 'Fleet telematics with ELD hours of service and truck location.', url: 'https://www.geotab.com' },
];

export const TEST_BOARD_URL = 'https://test-loadboard-pied.vercel.app';
export const SIGNED_IN = 'dispatra:connector-signed-in';
const SIGN_IN_PROVIDER = 'dispatra.sign-in-provider';
export const connectorsKey = (slug: string) => ['operations', slug, 'connectors'];
const when = (iso: string) => new Date(iso).toLocaleString('en-CA', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const STATUS: Record<Connector['status'], [string, 'grey' | 'green' | 'amber' | 'red']> = {
  CONNECTED: ['Connected', 'green'], SYNCING: ['Connected', 'green'], RECONNECT_REQUIRED: ['Reconnect', 'red'], SYNC_FAILED: ['Search failed', 'red'],
  PAUSED: ['Paused', 'amber'], NOT_CONNECTED: ['Not connected', 'grey'], DISCONNECTED: ['Not connected', 'grey'], CONNECTING: ['Connecting…', 'grey'], ACTIVATION_REQUIRED: ['Not available', 'grey'],
};

/** Board address and API key: Test connection checks them with the board, Connect saves them. */
function ConnectDialog({ slug, connector, onClose }: { slug: string; connector: Connector; onClose: () => void }) {
  const cache = useQueryClient();
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(connector.credential_fields.map(field => [field.key, field.key === 'base_url' && connector.id === 'testboard' ? TEST_BOARD_URL : ''])));
  const [tested, setTested] = useState('');
  const [error, setError] = useState('');
  const filled = connector.credential_fields.every(field => values[field.key]?.trim());
  const reset = (key: string, value: string) => { setValues(current => ({ ...current, [key]: value })); setTested(''); setError(''); };
  const test = useMutation({ mutationFn: () => operations.testConnector(slug, connector.id, values, connector.version),
    onMutate: () => { setError(''); setTested(''); }, onSuccess: result => setTested(result.account), onError: failure => setError(failure instanceof Error ? failure.message : 'Could not reach the board.') });
  const connect = useMutation({ mutationFn: () => operations.connectConnector(slug, connector.id, values, connector.version),
    onMutate: () => setError(''), onSuccess: async () => { await cache.invalidateQueries({ queryKey: connectorsKey(slug) }); await cache.invalidateQueries({ queryKey: ['operations', slug, 'load-board'] }); onClose(); },
    onError: failure => setError(failure instanceof Error ? failure.message : 'Could not connect the board.') });
  return <Dialog size="form" onClose={onClose} label={`Connect ${connector.name}`}>
    <DialogHeader onClose={onClose} title={`Connect ${connector.name}`} description={connector.description} />
    <form id="connector-form" noValidate className="app-dialog-body space-y-4 overflow-y-auto p-6 text-sm" onSubmit={event => { event.preventDefault(); if (filled) connect.mutate(); }}>
      {connector.credential_fields.map(field => <label key={field.key} className="block space-y-1.5">
        <span className="text-xs font-medium text-slate-600">{field.label}</span>
        <input className="app-input w-full" type={field.secret ? 'password' : 'url'} autoComplete="off" spellCheck={false} value={values[field.key] ?? ''}
          placeholder={field.secret ? 'Paste the key' : 'https://'} onChange={event => reset(field.key, event.target.value)} />
      </label>)}
      {connector.id === 'testboard' && <p className="text-xs text-app-muted">The test board lists invented loads. Its brokers and phone numbers are not real. See the loads at <a className="underline" href={TEST_BOARD_URL} target="_blank" rel="noopener noreferrer">{TEST_BOARD_URL.replace('https://', '')}</a>.</p>}
      {tested && <p role="status" className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-emerald-800"><CheckCircle2 className="h-4 w-4" aria-hidden="true" />Key works: {tested}.</p>}
      {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-rose-700">{error}</p>}
    </form>
    <DialogFooter>
      <Button type="button" variant="outline" disabled={!filled} loading={test.isPending} onClick={() => test.mutate()}>Test connection</Button>
      <Button type="submit" form="connector-form" disabled={!filled} loading={connect.isPending}>Connect</Button>
    </DialogFooter>
  </Dialog>;
}

/** The board's sign-in page comes back to /{slug}/integrations?code=…&state=… (in the pop-up, or in this tab when pop-ups are blocked):
 *  finish there, tell the window that opened the pop-up, and close. */
function useSignInReturn(slug: string, onError: (message: string) => void) {
  const cache = useQueryClient();
  const done = useRef(false);
  // While finishing, the connection list waits, so it loads once with the new connection.
  const [finishing, setFinishing] = useState(() => { const params = new URLSearchParams(window.location.search); return !!slug && !!(params.get('code') || params.get('error')); });
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code'), state = params.get('state'), failure = params.get('error');
    if (!slug || done.current || (!code && !failure)) return;
    done.current = true;
    const provider = sessionStorage.getItem(SIGN_IN_PROVIDER) ?? 'testboard';
    sessionStorage.removeItem(SIGN_IN_PROVIDER);
    window.history.replaceState(null, '', window.location.pathname);
    const opener = window.opener && !window.opener.closed ? window.opener as Window : null;
    const finish = (error?: string) => {
      if (opener) { opener.postMessage({ type: SIGNED_IN, error }, window.location.origin); window.close(); return; }
      if (error) onError(error);
      setFinishing(false);
      void cache.invalidateQueries({ queryKey: connectorsKey(slug) }); void cache.invalidateQueries({ queryKey: ['operations', slug, 'load-board'] });
    };
    if (failure) return finish(failure === 'access_denied' ? 'Sign-in was cancelled.' : params.get('error_description') || 'The board did not sign you in.');
    operations.finishConnectorSignIn(slug, provider, code!, state ?? '').then(() => finish(), error => finish(error instanceof Error ? error.message : 'Could not connect the board.'));
  }, [cache, onError, slug]);
  return finishing;
}

/** Connect by signing in on the board's own page in a pop-up: no key to copy. Falls back to this tab when pop-ups are blocked. */
function useSignIn(slug: string, onError: (message: string) => void) {
  const cache = useQueryClient();
  const [waiting, setWaiting] = useState<string | null>(null);
  const popup = useRef<Window | null>(null);
  useEffect(() => {
    const listen = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.data?.type !== SIGNED_IN) return;
      setWaiting(null);
      if (event.data.error) onError(String(event.data.error));
      void cache.invalidateQueries({ queryKey: connectorsKey(slug) }); void cache.invalidateQueries({ queryKey: ['operations', slug, 'load-board'] });
    };
    window.addEventListener('message', listen);
    const watch = window.setInterval(() => { if (popup.current?.closed) { popup.current = null; setWaiting(null); } }, 700);
    return () => { window.removeEventListener('message', listen); window.clearInterval(watch); };
  }, [cache, onError, slug]);
  const start = async (row: Connector) => {
    onError('');
    // Open the window inside the click, before any await, or the browser blocks it.
    const opened = window.open('', 'dispatra-sign-in', 'popup,width=480,height=680');
    setWaiting(row.id);
    try {
      const { authorization_url } = await operations.connectorSignIn(slug, row.id, row.version);
      sessionStorage.setItem(SIGN_IN_PROVIDER, row.id);
      if (opened && !opened.closed) { popup.current = opened; opened.location.href = authorization_url; opened.focus(); }
      else window.location.assign(authorization_url);
    } catch (failure) {
      opened?.close(); setWaiting(null);
      onError(failure instanceof Error ? failure.message : 'Could not start sign-in.');
    }
  };
  return { start, waiting };
}

/** A board or ELD Dispatra cannot connect to yet: Connect explains why and links to its website. */
// A short notice, so a pop-up over the page rather than a page of its own.
function ComingSoonDialog({ provider, onClose }: { provider: Provider; onClose: () => void }) {
  return <DialogPageHost.Provider value={null}><Dialog size="form" onClose={onClose} label={`Connect ${provider.name}`}>
    <DialogHeader onClose={onClose} title={`Connect ${provider.name}`} description={provider.description} />
    <div className="app-dialog-body space-y-3 p-6 text-sm text-slate-700">
      <p>{provider.name} can’t be connected yet. It opens up once {provider.name} approves Dispatra as a partner, and we’ll let you know when it does.</p>
      <p>Until then, use {provider.name} on its own website.</p>
    </div>
    <DialogFooter>
      <a href={provider.url} target="_blank" rel="noopener noreferrer" className="app-row-button hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900">Open {provider.name}<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /><span className="sr-only">(opens in a new tab)</span></a>
      <Button type="button" onClick={onClose}>Close</Button>
    </DialogFooter>
  </Dialog></DialogPageHost.Provider>;
}

function Card({ id, initials, name, detail, status, description, note, children }: { id: string; initials: string; name: string; detail: string; status: [string, 'grey' | 'green' | 'amber' | 'red']; description: string; note?: React.ReactNode; children: React.ReactNode }) {
  return <li className="app-detail-panel flex min-w-0 flex-col gap-3">
    <div className="flex items-center gap-3">
      <ProviderLogo id={id} initials={initials} />
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-sm font-semibold text-slate-900">{name}</h3>
        <p className="truncate text-xs text-app-muted">{detail}</p>
      </div>
      <Chip tone={status[1]}>{status[0]}</Chip>
    </div>
    <p className="line-clamp-2 flex-1 text-sm text-slate-600">{description}</p>
    <div className="mt-auto flex min-h-9 items-center gap-2 border-t border-slate-100 pt-3">
      <div className="min-w-0 flex-1 truncate text-xs text-app-muted">{note}</div>
      {children}
    </div>
  </li>;
}

/** Load boards and ELDs in one card grid each: live connectors first (Connect / Disconnect), then the ones still coming. */
function Integrations({ slug }: { slug?: string }) {
  const cache = useQueryClient();
  const [error, setError] = useState('');
  const finishing = useSignInReturn(slug ?? '', setError);
  const query = useQuery({ queryKey: connectorsKey(slug ?? ''), queryFn: () => operations.connectors(slug!), enabled: !!slug && !finishing });
  const [open, setOpen] = useState<Connector | null>(null);
  const [soon, setSoon] = useState<Provider | null>(null);
  const disconnect = useMutation({ mutationFn: (row: Connector) => operations.disconnectConnector(slug!, row.id, row.version!),
    onMutate: () => setError(''), onSuccess: () => cache.invalidateQueries({ queryKey: connectorsKey(slug!) }), onError: failure => setError(failure instanceof Error ? failure.message : 'Could not disconnect.') });
  const signIn = useSignIn(slug ?? '', setError);
  const live = query.data ?? [];

  const liveCard = (row: Connector) => {
    const connected = row.status === 'CONNECTED' || row.status === 'SYNCING';
    const region = [...LOAD_BOARDS, ...ELDS].find(item => item.id === row.id)?.region ?? (row.id === 'testboard' ? 'Test data' : 'US and Canada');
    const note = signIn.waiting === row.id ? `Finish signing in on ${row.name} in the window that opened.`
      : connected ? (row.kind === 'load_board' ? (row.last_sync_at ? `Last search ${when(row.last_sync_at)}` : 'First search runs when the Monitor opens.') : row.message)
      : row.sign_in && row.status !== 'PAUSED' ? <button type="button" className="underline-offset-2 hover:text-slate-800 hover:underline" onClick={() => setOpen(row)}>Use an API key</button> : null;
    return <Card key={row.id} id={row.id} initials={row.initials} name={row.name} detail={connected && row.account ? row.account : region} status={STATUS[row.status]} description={row.description} note={note}>
      {row.status !== 'NOT_CONNECTED' && row.status !== 'DISCONNECTED' && row.version != null && <Button type="button" size="sm" variant="outline" loading={disconnect.isPending && disconnect.variables?.id === row.id}
        onClick={async () => { if (await confirmDialog({ title: `Disconnect ${row.name}?`, message: row.kind === 'load_board' ? 'Dispatra stops searching this board. Drafts already on the Monitor stay until they expire.' : 'Dispatra stops reading drivers’ hours from this ELD.', confirmLabel: 'Disconnect', tone: 'danger' })) disconnect.mutate(row); }}>Disconnect</Button>}
      {!connected && row.status !== 'PAUSED' && <Button type="button" size="sm" loading={signIn.waiting === row.id} onClick={() => row.sign_in ? void signIn.start(row) : setOpen(row)}><PlugZap className="h-3.5 w-3.5" aria-hidden="true" />{signIn.waiting === row.id ? 'Waiting…' : row.status === 'RECONNECT_REQUIRED' ? 'Reconnect' : 'Connect'}</Button>}
    </Card>;
  };
  const soonCard = (provider: Provider) => <Card key={provider.id} id={provider.id} initials={provider.initials} name={provider.name} detail={provider.region} status={['Coming soon', 'grey']} description={provider.description}>
    <Button type="button" size="sm" variant="outline" onClick={() => setSoon(provider)}><PlugZap className="h-3.5 w-3.5" aria-hidden="true" />Connect</Button>
  </Card>;
  const section = (id: string, title: string, description: string, kind: Connector['kind'], providers: Provider[]) => {
    const rows = live.filter(row => row.kind === kind);
    return <section aria-labelledby={id} className="space-y-3">
      <div>
        <h2 id={id} className="app-section-title text-slate-900">{title}</h2>
        <p className="mt-1 text-sm text-app-muted">{description}</p>
      </div>
      {slug && query.isPending && !finishing && <p role="status" className="text-sm text-app-muted">Loading connections…</p>}
      <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {rows.map(liveCard)}
        {providers.filter(provider => !rows.some(row => row.id === provider.id)).map(soonCard)}
      </ul>
    </section>;
  };
  return <>
    {finishing && <p role="status" className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-app-muted">Finishing sign-in…</p>}
    {query.isError && <p role="alert" className="text-sm text-rose-700">Could not load connections. <button type="button" className="underline" onClick={() => void query.refetch()}>Try again</button></p>}
    {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
    {section('load-boards-title', 'Load boards', 'A connected board is searched near your free trucks every few minutes; matches appear on the Monitor as drafts.', 'load_board', LOAD_BOARDS)}
    {section('elds-title', 'ELD', 'A connected ELD shows where each truck is and the driver’s hours left.', 'eld', ELDS)}
    {open && slug && <ConnectDialog slug={slug} connector={open} onClose={() => setOpen(null)} />}
    {soon && <ComingSoonDialog provider={soon} onClose={() => setSoon(null)} />}
  </>;
}

export function LoadBoardsPage({ slug }: { slug?: string }) {
  return <div className="app-page app-list-page flex h-full w-full flex-col overflow-hidden">
    <PageHeader title="Integration" description="Connect the load boards you search and the ELDs your carriers' trucks run." />
    <div className="page-content flex-1 space-y-8 overflow-y-auto py-6">
      <Integrations slug={slug} />
    </div>
  </div>;
}
