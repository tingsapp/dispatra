import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ExternalLink, PlugZap } from 'lucide-react';
import { PageHeader } from '../components/layout/PageHeader';
import { ProviderLogo } from '../components/integrations/ProviderLogo';
import { Dialog, DialogFooter, DialogHeader } from '../components/ui/Dialog';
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

function ProviderSection({ id, title, description, providers }: { id: string; title: string; description: string; providers: Provider[] }) {
  return <section aria-labelledby={id} className="space-y-3">
    <div>
      <h2 id={id} className="app-section-title text-slate-900">{title}</h2>
      <p className="mt-1 text-sm text-app-muted">{description}</p>
    </div>
    <ul className="grid gap-4 md:grid-cols-2">
      {providers.map(provider => <li key={provider.id} className="app-detail-panel flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <ProviderLogo id={provider.id} initials={provider.initials} />
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-slate-900">{provider.name}</h3>
            <p className="text-xs text-app-muted">{provider.region}</p>
          </div>
        </div>
        <p className="flex-1 text-sm text-slate-600">{provider.description}</p>
        <div className="mt-auto flex items-center justify-between gap-3 pt-1">
          <span className="text-xs text-app-muted">Connecting soon</span>
          <a href={provider.url} target="_blank" rel="noopener noreferrer" className="app-row-button shrink-0 whitespace-nowrap hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900">
            Open {provider.name}<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /><span className="sr-only">(opens in a new tab)</span>
          </a>
        </div>
      </li>)}
    </ul>
  </section>;
}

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
  const [finishing, setFinishing] = useState(() => { const params = new URLSearchParams(window.location.search); return !!(params.get('code') || params.get('error')); });
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code'), state = params.get('state'), failure = params.get('error');
    if (done.current || (!code && !failure)) return;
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

/** Live load board connections: status, account, last search, Connect / Disconnect. */
function ConnectedBoards({ slug }: { slug: string }) {
  const cache = useQueryClient();
  const [error, setError] = useState('');
  const finishing = useSignInReturn(slug, setError);
  const query = useQuery({ queryKey: connectorsKey(slug), queryFn: () => operations.connectors(slug), enabled: !finishing });
  const [open, setOpen] = useState<Connector | null>(null);
  const disconnect = useMutation({ mutationFn: (row: Connector) => operations.disconnectConnector(slug, row.id, row.version!),
    onMutate: () => setError(''), onSuccess: () => cache.invalidateQueries({ queryKey: connectorsKey(slug) }), onError: failure => setError(failure instanceof Error ? failure.message : 'Could not disconnect.') });
  const boards = (query.data ?? []).filter(row => row.kind === 'load_board');
  const signIn = useSignIn(slug, setError);
  if (finishing) return <p role="status" className="text-sm text-app-muted">Finishing sign-in…</p>;
  if (query.isPending) return <p role="status" className="text-sm text-app-muted">Loading connections…</p>;
  if (query.isError) return <p role="alert" className="text-sm text-rose-700">Could not load connections. <button type="button" className="underline" onClick={() => void query.refetch()}>Try again</button></p>;
  return <>
    <ul className="grid gap-4 md:grid-cols-2">
      {boards.map(row => {
        const [label, tone] = STATUS[row.status];
        const live = row.status === 'CONNECTED' || row.status === 'SYNCING';
        return <li key={row.id} className="app-detail-panel flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <ProviderLogo id={row.id} initials={row.initials} />
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold text-slate-900">{row.name}</h3>
              <p className="text-xs text-app-muted">{row.account ?? 'Test data'}</p>
            </div>
            <Chip tone={tone}>{label}</Chip>
          </div>
          <p className="flex-1 text-sm text-slate-600">{live ? row.message : row.description}</p>
          {signIn.waiting === row.id && <p role="status" className="text-xs text-app-muted">Finish signing in on {row.name} in the window that opened.</p>}
          {live && <p className="text-xs text-app-muted">{row.last_sync_at ? `Last search ${when(row.last_sync_at)}` : 'First search runs when the Monitor opens.'}</p>}
          <div className="mt-auto flex items-center justify-end gap-2 pt-1">
            {row.status !== 'NOT_CONNECTED' && row.status !== 'DISCONNECTED' && row.version != null && <Button type="button" size="sm" variant="outline" loading={disconnect.isPending && disconnect.variables?.id === row.id}
              onClick={async () => { if (await confirmDialog({ title: `Disconnect ${row.name}?`, message: 'Dispatra stops searching this board. Drafts already on the Monitor stay until they expire.', confirmLabel: 'Disconnect', tone: 'danger' })) disconnect.mutate(row); }}>Disconnect</Button>}
            {!live && row.status !== 'PAUSED' && row.sign_in && <button type="button" className="mr-auto text-xs text-app-muted underline-offset-2 hover:text-slate-800 hover:underline" onClick={() => setOpen(row)}>Use an API key</button>}
            {!live && row.status !== 'PAUSED' && <Button type="button" size="sm" loading={signIn.waiting === row.id} onClick={() => row.sign_in ? void signIn.start(row) : setOpen(row)}><PlugZap className="h-3.5 w-3.5" aria-hidden="true" />{signIn.waiting === row.id ? 'Waiting for sign-in…' : row.status === 'RECONNECT_REQUIRED' ? 'Reconnect' : 'Connect'}</Button>}
          </div>
        </li>;
      })}
    </ul>
    {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    {open && <ConnectDialog slug={slug} connector={open} onClose={() => setOpen(null)} />}
  </>;
}

export function LoadBoardsPage({ slug }: { slug?: string }) {
  return <div className="app-page app-list-page flex h-full w-full flex-col overflow-hidden">
    <PageHeader title="Integration" description="Load boards you search and the ELDs your carriers' trucks run." />
    <div className="page-content flex-1 space-y-8 overflow-y-auto py-6">
      {slug && <section aria-labelledby="connected-boards-title" className="space-y-3">
        <div>
          <h2 id="connected-boards-title" className="app-section-title text-slate-900">Connected boards</h2>
          <p className="mt-1 text-sm text-app-muted">Dispatra searches a connected board near your free trucks every few minutes and puts the matches on the Monitor as drafts.</p>
        </div>
        <ConnectedBoards slug={slug} />
      </section>}
      <ProviderSection id="load-boards-title" title="Load boards" providers={LOAD_BOARDS}
        description="Find a load on the board, call the broker, then add it under Loads. A live connection to these boards comes once you have an account with them." />
      <ProviderSection id="elds-title" title="ELD" providers={ELDS}
        description="Connecting a carrier's ELD to show where each truck is and its driving hours left is coming soon." />
    </div>
  </div>;
}
