import { ExternalLink } from 'lucide-react';
import { PageHeader } from '../components/layout/PageHeader';
import { ProviderLogo } from '../components/integrations/ProviderLogo';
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
    <ul className="grid gap-3 md:grid-cols-2">
      {providers.map(provider => <li key={provider.id} className="flex flex-col gap-4 rounded-2xl border border-app-border bg-white p-5">
        <div className="flex items-start gap-3">
          <ProviderLogo id={provider.id} initials={provider.initials} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold text-slate-900">{provider.name}</h3><Chip>Not connected</Chip></div>
            <p className="text-xs text-app-muted">{provider.region}</p>
          </div>
        </div>
        <p className="flex-1 text-sm text-slate-600">{provider.description}</p>
        <div className="flex items-center justify-between gap-3 border-t border-app-border pt-4">
          <span className="text-xs text-app-muted">Connect · coming soon</span>
          <a href={provider.url} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-app-border px-3 py-1.5 text-sm font-medium text-slate-900 hover:bg-app-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900">
            Open {provider.name}<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /><span className="sr-only">(opens in a new tab)</span>
          </a>
        </div>
      </li>)}
    </ul>
  </section>;
}

export function LoadBoardsPage() {
  return <div className="app-page app-list-page flex h-full w-full flex-col overflow-hidden">
    <PageHeader title="Integration" description="Load boards you search and the ELDs your carriers' trucks run." />
    <div className="page-content flex-1 space-y-8 overflow-y-auto py-6">
      <ProviderSection id="load-boards-title" title="Load boards" providers={LOAD_BOARDS}
        description="Find a load on the board, call the broker, then add it under Loads. Connecting a board to pull its loads in here is coming soon." />
      <ProviderSection id="elds-title" title="ELD" providers={ELDS}
        description="Connecting a carrier's ELD to show where each truck is and its driving hours left is coming soon." />
    </div>
  </div>;
}
