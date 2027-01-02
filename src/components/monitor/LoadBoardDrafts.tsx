import { useRef, useState, type CSSProperties } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, ChevronDown, Phone, RefreshCw, Truck } from 'lucide-react';
import { operations, type BoardDraft, type LoadBoardState } from '../../operations/api';

export const loadBoardKey = (slug: string) => ['operations', slug, 'load-board'];
const place = (p: BoardDraft['listing']['origin']) => [p.city, p.state].filter(Boolean).join(', ');
const money = (rate: BoardDraft['listing']['rate']) => new Intl.NumberFormat('en-US', { style: 'currency', currency: rate.currency, maximumFractionDigits: 0 }).format(rate.amount);
const number = (value: number) => Math.round(value).toLocaleString('en-US');
function pickup(iso: string, timeZone?: string) {
  const at = new Date(iso);
  const day = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  const today = new Date();
  const label = day(at) === day(today) ? 'Today' : day(at) === day(new Date(today.getTime() + 86_400_000)) ? 'Tomorrow'
    : new Intl.DateTimeFormat('en-CA', { timeZone, weekday: 'short', month: 'short', day: 'numeric' }).format(at);
  return `${label} ${new Intl.DateTimeFormat('en-CA', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at)}`;
}
const ago = (iso: string) => { const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000)); return minutes < 1 ? 'just now' : minutes < 60 ? `${minutes} min ago` : `${Math.floor(minutes / 60)} h ago`; };

// One card per load: lane and pay on top, load details under them, then a footer with the suggested truck, the broker and the actions.
function Party({ icon: Icon, label, title, detail }: { icon: typeof Truck; label: string; title: string; detail: string }) {
  return <div className="flex min-w-0 items-start gap-2.5">
    <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500"><Icon className="h-3.5 w-3.5" aria-hidden="true" /></span>
    <div className="min-w-0">
      <p className="truncate text-sm text-slate-800" title={title}><span className="mr-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</span><span className="font-medium">{title}</span></p>
      <p className="truncate text-xs text-app-muted" title={detail}>{detail}</p>
    </div>
  </div>;
}
function DraftCard({ draft, timeZone, onDismiss, dismissing, leaving, index }: { draft: BoardDraft; timeZone?: string; onDismiss: () => void; dismissing: boolean; leaving: boolean; index: number }) {
  const card = useRef<HTMLLIElement>(null);
  const { listing, truck } = draft;
  const lane = `${place(listing.origin)} → ${place(listing.destination)}`;
  const phone = listing.broker.phone.replace(/[^\d+]/g, '');
  const load = [listing.equipment.name, `${listing.load_type === 'FULL' ? 'Full' : 'Partial'}${listing.length_ft ? ` ${listing.length_ft} ft` : ''}`, listing.weight_lbs ? `${number(listing.weight_lbs)} lb` : '', listing.commodity].filter(Boolean).join(' · ');
  const truckDetail = [truck.driver_name && `Unit ${truck.unit_number}`, `${number(draft.deadhead_miles)} mi empty`, truck.carrier_name].filter(Boolean).join(' · ');
  const brokerDetail = [listing.broker.mc && `MC ${listing.broker.mc}`, listing.broker.contact].filter(Boolean).join(' · ');
  return <li ref={card} data-leaving={leaving || undefined} style={{ '--board-card-delay': `${Math.min(index, 8) * 45}ms` } as CSSProperties} className="board-card rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-[border-color,box-shadow] hover:border-slate-300 hover:shadow-[0_4px_14px_rgba(15,23,42,0.06)]">
    <div className="flex items-start gap-4 px-5 pt-4">
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold leading-6 text-slate-900" title={lane}>{lane}</p>
        <p className="truncate text-sm text-app-muted">Pickup {pickup(listing.pickup.earliest, timeZone)}{listing.trip_miles ? ` · ${number(listing.trip_miles)} mi` : ''}<span title={`Posted on ${draft.board}`}> · Posted {ago(listing.posted_at ?? draft.found_at)}</span></p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-lg font-semibold leading-6 tracking-tight text-slate-900">{money(listing.rate)}</p>
        {listing.rate.per_mile != null && <p className="text-sm font-medium text-emerald-700">{listing.rate.per_mile.toFixed(2)}/mi</p>}
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 px-5 pb-3.5 pt-2">
      <div className="flex min-w-0 basis-full flex-wrap items-center gap-x-3 gap-y-1.5 @xl:basis-0 @xl:flex-1">
        <p className="min-w-0 truncate text-sm text-slate-700" title={load}>{load}</p>
        {listing.comments && <p className="max-w-full truncate rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800" title={listing.comments}>{listing.comments}</p>}
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <button type="button" aria-label={`Ignore ${lane}`} disabled={dismissing || leaving} onClick={() => { card.current?.style.setProperty('--board-card-height', `${card.current.offsetHeight}px`); onDismiss(); }} className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-slate-500">Ignore</button>
        {phone && <a href={`tel:${phone}`} aria-label={`Call ${listing.broker.name} about ${lane}`} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500"><Phone className="h-3 w-3" aria-hidden="true" />Call</a>}
      </div>
    </div>
    <div className="grid gap-3 rounded-b-xl border-t border-slate-100 bg-slate-50/60 px-5 py-3 @lg:grid-cols-2 @lg:gap-6">
      <Party icon={Truck} label="Suggested" title={truck.driver_name ?? `Unit ${truck.unit_number}`} detail={truckDetail} />
      <Party icon={Building2} label="Broker" title={listing.broker.name} detail={brokerDetail} />
    </div>
  </li>;
}

const leaveMs = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 320;

/** Monitor panel: loads a connected board lists near the company's free trucks, best match first. */
export function LoadBoardDrafts({ slug, timeZone, onOpenIntegration }: { slug: string; timeZone?: string; onOpenIntegration: () => void }) {
  const cache = useQueryClient();
  const [open, setOpen] = useState(() => typeof window === 'undefined' || window.matchMedia?.('(min-width: 1024px)').matches !== false);
  const [error, setError] = useState('');
  const [leaving, setLeaving] = useState<string[]>([]);
  const query = useQuery({ queryKey: loadBoardKey(slug), queryFn: () => operations.loadBoard(slug), refetchInterval: 60_000 });
  const refresh = useMutation({ mutationFn: () => operations.refreshLoadBoard(slug), onMutate: () => setError(''),
    onSuccess: state => cache.setQueryData(loadBoardKey(slug), state), onError: failure => setError(failure instanceof Error ? failure.message : 'Could not search the board.') });
  // An ignored card slides away while the request runs, and leaves the list once both are done.
  const dismiss = useMutation({ mutationFn: (draft: BoardDraft) => Promise.all([operations.dismissBoardDraft(slug, draft), new Promise(done => setTimeout(done, leaveMs()))]).then(([saved]) => saved),
    onMutate: draft => { setError(''); setLeaving(ids => [...ids, draft.id]); },
    onSuccess: saved => cache.setQueryData<LoadBoardState>(loadBoardKey(slug), state => state && { ...state, drafts: state.drafts.filter(row => row.id !== saved.id) }),
    onSettled: (_saved, _failure, draft) => setLeaving(ids => ids.filter(id => id !== draft.id)),
    onError: failure => { setError(failure instanceof Error ? failure.message : 'Could not dismiss the draft.'); void query.refetch(); } });
  const state = query.data;
  const drafts = state?.drafts ?? [];
  const boards = state?.boards ?? [];
  const searched = boards.map(row => row.last_sync_at).filter(Boolean).sort().at(-1);
  const problem = boards.find(row => row.error || row.status === 'RECONNECT_REQUIRED');
  if (query.isSuccess && boards.length === 0) return null;

  // Open, it fills the Monitor beside Active loads (the whole width on small screens); closed, it is a small bar at the top right.
  return <section aria-label="Load board" data-open={open} className={`absolute flex flex-col overflow-hidden app-map-menu rounded-2xl border border-app-border shadow-sm ${open ? 'inset-x-3 bottom-3 top-20 z-30 sm:inset-x-6 lg:bottom-5 lg:left-[29rem] lg:right-6 lg:top-5 lg:z-20' : 'right-3 top-20 z-20 w-auto sm:right-6 lg:top-5'}`}>
    <div className={`flex shrink-0 items-center gap-2 ${open ? 'px-5 py-3.5' : 'px-3 py-3 lg:px-4 min-[1200px]:px-5 min-[1200px]:py-3.5'}`}>
      <button type="button" aria-expanded={open} aria-label={open ? undefined : `Load board, ${drafts.length} draft${drafts.length === 1 ? '' : 's'}`} onClick={() => setOpen(value => !value)} className="flex min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-slate-500">
        <Truck className={`h-4 w-4 shrink-0 text-slate-700 ${open ? 'hidden' : 'lg:hidden'}`} aria-hidden="true" />
        <h2 className={`font-semibold text-slate-900 ${open ? 'text-base' : 'hidden text-sm lg:block min-[1200px]:text-base'}`}>Load board</h2>
        {drafts.length > 0 && <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-white">{drafts.length}</span>}
        <span className={`ml-2 hidden truncate text-sm text-app-muted ${open ? 'sm:inline' : 'min-[1200px]:inline'}`} aria-live="polite">{refresh.isPending ? 'Searching…' : searched ? `Near your free trucks · searched ${ago(searched)}` : 'Near your free trucks'}</span>
        <ChevronDown className={`ml-auto h-4 w-4 shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : 'hidden lg:block'}`} aria-hidden="true" />
      </button>
      <button type="button" aria-label="Search the board now" title="Search now" disabled={refresh.isPending} onClick={() => refresh.mutate()} className={`rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-slate-500 ${open ? '' : 'hidden lg:block'}`}><RefreshCw className={`h-4 w-4 ${refresh.isPending ? 'animate-spin' : ''}`} aria-hidden="true" /></button>
    </div>
    <div data-open={open} inert={!open} aria-hidden={!open || undefined} className="board-body min-h-0">
      <div className="flex min-h-0 flex-col overflow-hidden border-t border-slate-100">
      <p className="px-5 pt-2.5 text-xs text-app-muted sm:hidden">{refresh.isPending ? 'Searching…' : searched ? `Near your free trucks · searched ${ago(searched)}` : 'Near your free trucks'}</p>
      {(error || problem) && <p role="alert" className="mx-4 mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error || problem?.error || 'Reconnect the board under Integration.'}{problem?.status === 'RECONNECT_REQUIRED' && <> <button type="button" className="font-medium underline" onClick={onOpenIntegration}>Open Integration</button></>}</p>}
      {query.isPending && <div role="status" className="space-y-2.5 p-3 sm:p-4"><span className="sr-only">Searching the board…</span>
        {[0, 1, 2].map(row => <div key={row} aria-hidden="true" className="board-skeleton h-[7.5rem] rounded-xl border border-slate-200/80" />)}
      </div>}
      {query.isError && <p role="alert" className="px-5 py-8 text-sm text-rose-700">Could not load drafts. <button type="button" className="underline" onClick={() => void query.refetch()}>Try again</button></p>}
      {query.isSuccess && drafts.length === 0 && !problem && <p className="px-5 py-8 text-sm text-app-muted">No loads near your free trucks right now. Dispatra searches again every few minutes.</p>}
      {drafts.length > 0 && <ul className={`@container min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3 sm:p-4`}>
        {drafts.map((draft, index) => <DraftCard key={draft.id} draft={draft} index={index} timeZone={timeZone} onDismiss={() => dismiss.mutate(draft)} leaving={leaving.includes(draft.id)} dismissing={dismiss.isPending && dismiss.variables?.id === draft.id} />)}
      </ul>}
      </div>
    </div>
  </section>;
}
